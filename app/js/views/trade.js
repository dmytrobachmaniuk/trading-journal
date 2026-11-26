import { h, icon, pairIcon, range, pct, rr, money, tone, toast, daysLabel, RESULT, DIR, isoToday } from "../ui.js";
import { enrich, days } from "../calc.js";
import { newId, saveTrade, deleteTrade, saveShot, deleteShot, getShot, getKeys, SLOTS } from "../db.js";
import { getCandles, wallToSec, secToWall, TF_MIN } from "../candles.js";
import { readScreenshot } from "../gemini.js";
import { compress, imageFrom } from "../images.js";
import { slotTitle } from "../shotplan.js";
import { byColour, byCandles, levelsFor } from "../levels.js";
import { dropdown, selectField, dateField } from "../controls.js";
import { allNews, tradeNews, covered, newsPrefs, IMPACT } from "../news.js";

export const keepOnData = true;
export const unmount = () => { liveChart?.destroy(); liveChart = null; };

let pasteTarget = null; // set while a trade page is on screen
let liveChart = null;   // the chart of the trade page on screen, removed on the next render
// chart keys while no field is being typed in: Ctrl/Cmd+Z removes the last drawing,
// Delete/Backspace removes the selected one, Esc deselects
addEventListener("keydown", e => {
  if (!liveChart || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === "KeyZ") { if (liveChart.undo()) e.preventDefault(); }
  else if (e.key === "Delete" || e.key === "Backspace") { if (liveChart.deleteSelected()) e.preventDefault(); }
  else if (e.key === "Escape") liveChart.deselect();
});
addEventListener("paste", e => {
  if (!pasteTarget?.isConnected) return;
  const f = imageFrom(e.clipboardData);
  if (f) { e.preventDefault(); pasteTarget.dispatchEvent(new CustomEvent("image", { detail: f })); }
});

function lastAccount(ctx) {
  const t = [...ctx.rich].reverse().find(t => t.accountId && ctx.accounts[t.accountId] && ctx.accounts[t.accountId].status !== "archive");
  return t?.accountId || Object.values(ctx.accounts).find(a => a.status !== "archive")?.id || null;
}

// radiogroup of options; outcome-coded when `kind` is "result"
function seg(opts, value, onpick, { label, lg, kind } = {}) {
  const wrap = h("div", { class: "seg seg--block" + (lg ? " seg--lg" : ""), role: "radiogroup", "aria-label": label });
  const draw = v => wrap.replaceChildren(...opts.map(([val, text, ic]) =>
    h("button", { type: "button", class: "seg__opt" + (kind ? " seg__opt--" + (val === "lose" ? "loss" : val) : ""), role: "radio", "aria-checked": String(v === val),
      style: lg ? "" : "min-height: 40px; padding: 0 6px", onclick: () => onpick(val) }, ic && icon(ic, "i--16"), text)));
  draw(value); wrap.draw = draw;
  return wrap;
}

export function render(ctx, { id }) {
  liveChart?.destroy(); liveChart = null;
  const existing = id && ctx.trades.find(t => t.id === id);
  if (id && !existing) return h("div", { class: "empty" }, h("h2", { class: "empty__title" }, "Trade not found"), h("a", { class: "btn btn--secondary", href: "#/journal" }, "Back to journal"));
  const accId = existing ? existing.accountId : lastAccount(ctx);
  const watch = ctx.lists.pairs.filter(p => p.watch && !p.hidden).map(p => p.name);
  const d = existing ? { ...existing, shots: { ...existing.shots } } :
    { accountId: accId, pair: watch[0] || null, dir: "long", result: "win", rr: "", risk: ctx.accounts[accId]?.risk ?? 1, tf: null, open: isoToday(), close: null, shots: {} };
  d.id = d.id || newId("trades");
  d.createdAt = d.createdAt || Date.now();
  const img = {};            // slot → {data,w,h} shown on screen
  const pending = new Set(); // slots changed before a new trade first became valid
  let created = !!existing, sel = SLOTS.find(s => !d.shots[s]) || null, timer = null, saveSeq = 0;

  const title = slotTitle;
  const root = h("div", { class: "trade-page" });
  const status = h("span", { class: "autosave", role: "status" });
  const hero = h("section", { class: "trade-hero" });
  const redraws = [];
  // every change saves: choices at once, typing after a short pause
  const touch = (wait = 0) => {
    redraws.forEach(f => f()); drawHero();
    clearTimeout(timer);
    if (!problem()) setStatus("saving");
    timer = setTimeout(persist, wait);
  };
  const set = (k, v, wait = 0) => { d[k] = v; touch(wait); };

  function setStatus(kind, text) {
    const map = { missing: ["autosave--missing", "alert", text], saving: ["autosave--saving", null, "Saving…"], saved: ["", "check", "Saved"],
      offline: ["autosave--offline", "cloud-off", "Saved offline · will sync"], error: ["autosave--error", "alert", text || "Not saved"] };
    const [cls, ic, t] = map[kind];
    status.className = "autosave " + cls;
    // a long message shortens with an ellipsis instead of running into the arrows; the whole text is the tooltip
    status.title = t;
    status.replaceChildren(ic ? icon(ic, "i--16") : h("span", { class: "spin" }), h("span", { class: "autosave__text" }, t));
  }

  const number = () => created ? enrich([...ctx.trades.filter(x => x.id !== d.id), { ...d, rr: +d.rr || 0 }], ctx.accounts).find(x => x.id === d.id).n : null;
  const signedRR = () => d.rr === "" ? null : +d.rr;

  function drawHero() {
    const acc = ctx.accounts[d.accountId], r = signedRR();
    const p = r == null ? null : r * (+d.risk || 0), n = number();
    const head = (n ? `Trade #${n}` : "New trade") + (d.pair ? ` · ${d.pair} ${DIR[d.dir]}` : "");
    hero.replaceChildren(...[
      h("div", { class: "vstack", style: "gap: 2px" }, h("span", { class: "t-label" }, head),
        p == null ? [h("span", { class: "t-hero c-3" }, "—"), h("span", { class: "t-small c-3" }, "Appears once RR is in")]
          : h("span", { class: "t-hero " + tone(p) }, pct(p))),
      p != null && acc && h("div", { class: "stat" }, h("span", { class: "stat__v " + tone(p) }, money(p / 100 * acc.startEquity, true)), h("span", { class: "stat__k" }, "Profit")),
      r != null && h("div", { class: "stat" }, h("span", { class: "stat__v" }, d.result === "be" && !r ? "BE" : rr(r)), h("span", { class: "stat__k" }, `at ${+(+d.risk || 0).toFixed(2)}% risk`)),
      d.open && h("div", { class: "stat" }, h("span", { class: "stat__v" }, daysLabel(days(d.open, d.close))), h("span", { class: "stat__k" }, range(d.open, d.close)))].filter(Boolean));
  }

  // ---------- form ----------
  const field = (label, ...ctl) => h("div", { class: "field" }, h("span", { class: "field__label" }, label), ...ctl);
  const pairs = ctx.lists.pairs.filter(p => !p.hidden || p.name === d.pair);
  const others = pairs.filter(p => !p.watch).map(p => p.name);
  if (d.pair && !watch.includes(d.pair) && !others.includes(d.pair)) others.push(d.pair);
  const pairChips = h("div", { class: "chips" });
  const drawPairs = () => pairChips.replaceChildren(...[
    ...watch.map(p => h("button", { type: "button", class: "chip", "aria-pressed": String(d.pair === p), onclick: () => set("pair", p) }, pairIcon(p, 18), p)),
    !watch.includes(d.pair) && d.pair ? h("button", { type: "button", class: "chip", "aria-pressed": "true" }, pairIcon(d.pair, 18), d.pair) : null,
    others.length ? dropdown({ cls: "chip chip--more", value: d.pair, label: "More pairs", options: others.map(p => [p, p]), onpick: v => set("pair", v),
      render: () => [watch.length ? "More" : "Pick", icon("chev-d", "i--16")] }) : null].filter(Boolean));
  redraws.push(drawPairs); drawPairs();

  const dirSeg = seg([["long", "Long", "long"], ["short", "Short", "short"]], d.dir, v => { d.dir = v; dirSeg.draw(v); touch(); }, { label: "Direction" });
  const resSeg = seg([["win", "Win"], ["lose", "Lose"], ["be", "BE"]], d.result, v => {
    d.result = v;
    const x = Math.abs(+d.rr || 0);
    d.rr = v === "lose" ? -(x || 1) : v === "be" ? 0 : x || "";
    rrInput.value = d.rr === "" ? "" : v === "be" ? d.rr : Math.abs(d.rr);
    resSeg.draw(v); touch();
  }, { label: "Result", kind: "result" });

  // RR: the sign comes from the result (Win +, Lose −); BE takes a signed value
  const rrSign = h("span", { class: "input-wrap__sign" });
  const rrHint = h("span", { class: "field__hint field__hint--warn" }, "Needed to save");
  const rrInput = h("input", { class: "input input--num", inputMode: "decimal", placeholder: "0.00", "aria-label": "RR", value: d.rr === "" ? "" : d.result === "be" ? d.rr : Math.abs(d.rr),
    oninput: e => {
      const v = e.target.value.replace(",", ".");
      if (v === "" || isNaN(+v)) { d.rr = ""; touch(450); return; }
      d.rr = d.result === "lose" ? -Math.abs(+v) : d.result === "win" ? Math.abs(+v) : +v;
      touch(450);
    } });
  const rrWrap = h("span", { class: "input-wrap" }, rrSign, rrInput, h("span", { class: "input-wrap__affix" }, "R"));
  const drawRR = () => {
    rrSign.textContent = d.result === "win" ? "+" : d.result === "lose" ? "−" : "";
    rrSign.className = "input-wrap__sign " + (d.result === "win" ? "profit" : d.result === "lose" ? "loss" : "be");
    rrWrap.classList.toggle("is-warn", d.rr === "");
    rrHint.hidden = d.rr !== "";
  };
  redraws.push(drawRR); drawRR();
  const riskInput = h("input", { class: "input input--num", inputMode: "decimal", value: d.risk, "aria-label": "Risk", oninput: e => set("risk", +e.target.value.replace(",", "."), 450) });
  const tfSeg = seg(ctx.lists.tfs.map(t => [t, t]), d.tf, v => { d.tf = v; tfSeg.draw(v); touch(); }, { label: "Entry timeframe" });
  const accs = Object.values(ctx.accounts).sort((a, b) => a.name.localeCompare(b.name));
  // date fields redraw themselves after a pick
  const dateInput = (k, label) => {
    const wrap = h("div", { class: "field" }, h("span", { class: "field__label" }, label));
    const draw = () => wrap.replaceChildren(wrap.firstChild, dateField({ value: d[k], label,
      placeholder: k === "close" ? "Same day" : "Pick a date", clearable: k === "close" ? "Same day" : false, min: k === "close" ? d.open : null,
      onchange: v => { set(k, v || (k === "close" ? null : "")); draw(); } }));
    draw(); redraws.push(draw); return wrap;
  };

  const accountField = () => {
    const wrap = h("div", { class: "field" }, h("span", { class: "field__label" }, "Account"));
    const draw = () => wrap.replaceChildren(wrap.firstChild, selectField({ value: d.accountId || "", label: "Account",
      options: [["", "No account"], ...accs.filter(a => a.status !== "archive" || a.id === d.accountId).map(a => [a.id, a.name, "start $" + a.startEquity.toLocaleString("en-US") + " · risk " + a.risk + "%"]),
        ...accs.filter(a => a.status === "archive" && a.id !== d.accountId).map(a => [a.id, a.name, "archived", true])],
      onchange: v => {
        d.accountId = v || null;
        if (!created && ctx.accounts[d.accountId]) { d.risk = ctx.accounts[d.accountId].risk; riskInput.value = d.risk; }
        touch(); draw();
      } }));
    draw(); return wrap;
  };
  const del = h("button", { class: "btn btn--danger", style: "margin-left: -12px", onclick: remove }, icon("trash"), created ? "Delete trade" : "Discard");
  const form = h("div", { class: "trade-form" },
    field("Pair", pairChips),
    h("div", { class: "pair2" }, field("Direction", dirSeg), field("Result", resSeg)),
    h("div", { class: "pair2" },
      h("label", { class: "field" }, h("span", { class: "field__label" }, "RR"), rrWrap, created ? null : rrHint),
      h("label", { class: "field" }, h("span", { class: "field__label" }, "Risk"), h("span", { class: "input-wrap" }, riskInput, h("span", { class: "input-wrap__affix" }, "%")))),
    field("Entry timeframe", tfSeg),
    h("div", { class: "pair2" }, dateInput("open", "Opened"), dateInput("close", "Closed")),
    accountField(),
    h("div", { style: "padding-top: 12px; border-top: 1px solid var(--line); margin-top: 4px" }, del));

  // ---------- screenshots: one selected slot is the paste target ----------
  const slotEls = {}, labels = {};
  const count = h("span", { class: "t-small c-3 num", style: "font-weight: 700" });
  const writeShot = slot => img[slot] ? saveShot(d.id, slot, img[slot]) : deleteShot(d.id, slot);
  const filled = s => !!img[s];
  function select(slot, focus) {
    sel = slot;
    for (const s of SLOTS) {
      slotEls[s].setAttribute("aria-selected", String(s === slot));
      slotEls[s].tabIndex = s === slot ? 0 : -1;
      labels[s].style.color = s === slot ? "var(--accent-text)" : "";
      if (!filled(s)) drawSlot(s);
    }
    if (focus) slotEls[slot].focus();
  }
  function shotChanged(slot) {
    d.shots[slot] = filled(slot);
    if (created) writeShot(slot); else pending.add(slot);
    drawSlot(slot); touch();
  }
  function drawSlot(slot) {
    const el = slotEls[slot], data = img[slot], loading = !data && d.shots[slot] && !pending.has(slot);
    el.className = "slot" + (data ? " is-filled" : "") + (loading ? " is-loading" : "");
    const btn = (ic, text, fn, aria) => h("button", { type: "button", class: "slot__btn", "aria-label": aria || text, onclick: e => { e.stopPropagation(); select(slot); fn(); } }, icon(ic, "i--16"), text);
    if (data) el.replaceChildren(h("img", { class: "slot__img", src: data.data, alt: `${title(slot)}${d.pair ? ", " + d.pair : ""}`, decoding: "async" }),
      data.generated ? h("span", { class: "slot__tag", title: "Drawn by Space from the candles; paste a real screenshot over it any time" }, "drawn") : null,
      h("div", { class: "slot__bar" }, btn("expand", "View", () => view(slot)), btn("replace", "Replace", () => pick(slot)), btn("x", "", () => removeShot(slot), "Remove")));
    else if (loading) el.replaceChildren(h("span", { class: "t-small c-2", style: "font-weight: 700" }, "Loading…"), h("span", { class: "slot__progress" }, h("span", { style: "width: 60%" })));
    else if (sel === slot) el.replaceChildren(icon("clip", "i--24"), h("span", null, "Paste here"),
      h("span", { class: "hstack kbd-hint", style: "gap: 4px" }, h("span", { class: "kbd" }, "Ctrl"), h("span", { class: "kbd" }, "V")),
      h("span", { class: "slot__actions" }, h("button", { type: "button", class: "btn btn--quiet btn--sm", style: "color: inherit", onclick: e => { e.stopPropagation(); pick(slot); } }, icon("upload", "i--16"), "Upload")));
    else el.replaceChildren(icon("image", "i--24"), h("span", null, "Empty"), h("span", { class: "t-small", style: "font-weight: 600" }, "Click to select · or drop a file"));
    count.textContent = `${SLOTS.filter(filled).length} / 3`;
  }
  function removeShot(slot) { delete img[slot]; shotChanged(slot); }
  async function put(slot, file) {
    try {
      img[slot] = await compress(file); shotChanged(slot);
      select(SLOTS.find(s => !filled(s)) || slot);
      // a trade without a position gets it from its first screenshot
      if (!hasPosition()) readShot(slot, { auto: true });
    } catch (e) { toast(e.message, "err"); }
  }
  function pick(slot) {
    const inp = h("input", { type: "file", accept: "image/*", onchange: () => inp.files[0] && put(slot, inp.files[0]) });
    inp.click();
  }
  const slotGrid = h("div", { class: "slots slots--trade", role: "listbox", "aria-label": "Screenshots" }, SLOTS.map((slot, i) => {
    labels[slot] = h("span", { class: "t-label", id: "lbl-" + slot }, title(slot));
    const el = slotEls[slot] = h("div", { class: "slot", id: "slot-" + slot, role: "option", tabIndex: -1, "aria-labelledby": "lbl-" + slot, "aria-selected": "false",
      onclick: () => select(slot),
      onkeydown: e => {
        const k = e.key;
        if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(k)) { e.preventDefault(); select(SLOTS[(i + (k === "ArrowRight" || k === "ArrowDown" ? 1 : 2)) % 3], true); }
        else if (k === "Enter") { e.preventDefault(); pick(slot); }
        else if ((k === "Delete" || k === "Backspace") && filled(slot)) { e.preventDefault(); removeShot(slot); }
        else if (k === " " && filled(slot)) { e.preventDefault(); view(slot); }
      },
      ondragover: e => { e.preventDefault(); el.classList.add("is-dragover"); },
      ondragleave: () => el.classList.remove("is-dragover"),
      ondrop: e => { e.preventDefault(); el.classList.remove("is-dragover"); const f = imageFrom(e.dataTransfer); if (f) { select(slot); put(slot, f); } } });
    return h("div", { class: "slot-wrap" + (slot === "exit" ? " slot-wrap--wide" : "") }, h("div", { class: "slot-wrap__head" }, labels[slot]), el);
  }));
  SLOTS.forEach(drawSlot);
  if (sel) select(sel);
  root.addEventListener("image", e => put(sel || SLOTS.find(s => !filled(s)) || "exit", e.detail));
  pasteTarget = root;
  if (existing) for (const slot of SLOTS) if (existing.shots?.[slot])
    getShot(existing.id, slot).then(s => { if (s && !(slot in img)) { img[slot] = s; drawSlot(slot); } });

  function view(start) {
    const have = SLOTS.filter(filled);
    let i = Math.max(0, have.indexOf(start));
    const im = h("img", { alt: "" }), title = h("span"), thumbs = h("div", { class: "viewer__thumbs" });
    const show = () => {
      im.src = img[have[i]].data; im.alt = title(have[i]);
      title.textContent = `${title(have[i])}${number() ? ` · #${number()}` : ""}${d.pair ? " " + d.pair : ""}`;
      thumbs.replaceChildren(...have.map((s, j) => h("button", { class: "viewer__thumb", "aria-current": String(j === i), "aria-label": title(s), onclick: () => { i = j; show(); } }, h("img", { src: img[s].data, alt: "" }))));
    };
    const close = () => { v.remove(); removeEventListener("keydown", key, true); slotEls[have[i]]?.focus(); };
    const step = k => { i = (i + k + have.length) % have.length; show(); };
    const key = e => { if (e.key === "Escape") { e.stopPropagation(); close(); } if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); };
    const v = h("div", { class: "viewer viewer--overlay", role: "dialog", "aria-modal": "true", "aria-label": "Screenshot viewer" },
      h("div", { class: "viewer__top" }, title, h("span", { class: "t-small", style: "opacity: .7" }, `${have.length > 1 ? "← → to browse · " : ""}Esc to close`), h("span", { class: "spacer" }),
        h("button", { class: "viewer__btn", "aria-label": "Close", onclick: close }, icon("x"))),
      h("div", { class: "viewer__stage", onclick: e => { if (e.target === e.currentTarget) close(); } }, im,
        have.length > 1 && [h("button", { class: "viewer__nav viewer__prev", "aria-label": "Previous", onclick: () => step(-1) }, icon("chev-l")),
          h("button", { class: "viewer__nav viewer__next", "aria-label": "Next", onclick: () => step(1) }, icon("chev-r"))]),
      have.length > 1 && thumbs);
    addEventListener("keydown", key, true); show(); document.body.append(v); v.querySelector(".viewer__btn").focus();
  }

  // ---------- Gemini: read the position from a screenshot ----------
  // A trade without a position takes what Gemini reads at once (with Undo); a trade that already
  // has one (e.g. synced from the broker) only gets a proposal to apply by hand.
  const proposal = h("div");
  const readBtn = h("button", { type: "button", class: "btn btn--secondary btn--sm", onclick: () => readShot() }, icon("star", "i--16"), "Read with Gemini");
  const hasPosition = () => d.entry != null && (d.sl != null || d.tp != null);
  async function readShot(slotArg, { auto = false } = {}) {
    const slot = slotArg || ((sel && img[sel]) ? sel : SLOTS.find(filled));
    if (!slot) return toast("Add a screenshot first", "err");
    const keys = await getKeys();
    if (!keys.gemini) { if (!auto) toast("Add your Gemini key in Settings → Integrations", "err"); return; }
    readBtn.setAttribute("aria-busy", "true"); readBtn.replaceChildren(h("span", { class: "spin" }), "Reading…");
    try {
      const v = await settleLevels(await readScreenshot(img[slot].data, keys.gemini, (i, n) => readBtn.replaceChildren(h("span", { class: "spin" }), n > 1 ? `Reading… ${i}/${n}` : "Reading…")));
      if (auto && !hasPosition() && v.entry != null) {
        const before = Object.fromEntries(["pair", "dir", "tf", "entry", "sl", "tp", "openAt", "closeAt", "open", "close", "rr"].map(k => [k, d[k]]));
        applyRead(v);
        toast(`Position read from ${title(slot)} — check it on the chart`, "", { label: "Undo", run: () => {
          Object.assign(d, before);
          dirSeg.draw(d.dir); tfSeg.draw(d.tf); rrInput.value = d.rr === "" || d.rr == null ? "" : d.result === "be" ? d.rr : Math.abs(d.rr);
          touch(); drawChart();
        } });
      } else if (!auto || !hasPosition()) showProposal(v, slot);
    } catch (e) { toast(e.message, "err"); }
    finally { readBtn.removeAttribute("aria-busy"); readBtn.replaceChildren(icon("star", "i--16"), "Read with Gemini"); }
  }
  // every read value can be corrected before it is applied
  function showProposal(v, slot) {
    v = { ...v };
    const box = (k, el) => h("label", { class: "field", style: "gap: 4px" }, h("span", { class: "field__label" }, k), h("div", { class: "input-wrap input-wrap--sm" }, el));
    const text = (k, key, attrs = {}) => box(k, h("input", { class: "input", value: v[key] ?? "", "aria-label": k, ...attrs,
      oninput: e => { v[key] = e.target.value.trim() || null; } }));
    const num = (k, key) => text(k, key, { class: "input input--num", inputMode: "decimal",
      oninput: e => { const x = parseFloat(e.target.value.replace(",", ".")); v[key] = isNaN(x) ? null : x; } });
    const time = (k, key) => text(k, key, { type: "datetime-local", value: v[key] || "" });
    // pair, direction and timeframe pick from the app's own lists, like the trade form
    const pick = (k, key, opts) => {
      const wrap = h("label", { class: "field", style: "gap: 4px" }, h("span", { class: "field__label" }, k));
      const draw = () => wrap.replaceChildren(wrap.firstChild, selectField({ value: v[key] ?? "", label: k, small: true, options: opts,
        onchange: x => { v[key] = x || null; draw(); } }));
      draw(); return wrap;
    };
    const pairs = ctx.lists.pairs.filter(p => p.watch && !p.hidden).map(p => [p.name, p.name]);
    if (v.pair && !pairs.some(o => o[0] === v.pair)) pairs.push([v.pair, v.pair]);
    const tfs = ctx.lists.tfs.map(t => [t, t]);
    if (v.tf && !ctx.lists.tfs.includes(v.tf)) v.tf = null;
    proposal.replaceChildren(h("div", { class: "panel", style: "margin-top: 12px" },
      h("div", { class: "panel__head" }, h("h3", { class: "panel__title" }, `Read from ${title(slot)}`), h("span", { class: "t-small c-3" }, v.model.replace("models/", ""))),
      h("div", { class: "panel__body vstack", style: "gap: 14px" },
        h("div", { style: "display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 12px; align-items: end" },
          pick("Pair", "pair", pairs), pick("Direction", "dir", [["long", DIR.long], ["short", DIR.short]]), pick("Timeframe", "tf", tfs),
          num("Entry", "entry"), num("Stop", "sl"), num("Take", "tp"),
          time("Opened", "openAt"), time("Closed", "closeAt")),
        h("div", { class: "hstack" },
          h("button", { class: "btn btn--primary", onclick: () => { applyRead(v); proposal.replaceChildren(); } }, icon("check"), "Apply"),
          h("button", { class: "btn btn--quiet", onclick: () => proposal.replaceChildren() }, "Dismiss")))));
  }
  const okTime = s => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s || "");
  function applyRead(v) {
    if (v.pair) d.pair = v.pair;
    if (v.dir) { d.dir = v.dir; dirSeg.draw(d.dir); }
    if (v.tf && ctx.lists.tfs.includes(v.tf)) { d.tf = v.tf; tfSeg.draw(d.tf); }
    for (const k of ["entry", "sl", "tp"]) if (v[k] != null) d[k] = v[k];
    if (okTime(v.openAt)) { d.openAt = v.openAt; d.open = v.openAt.slice(0, 10); }
    if (okTime(v.closeAt)) { d.closeAt = v.closeAt; const c = v.closeAt.slice(0, 10); d.close = c > d.open ? c : null; }
    planRR(); touch(); drawChart();
  }
  // planned RR from the drawn position, unless the broker already gave the real result
  function planRR() {
    if (d.pnl == null && d.entry != null && d.sl != null && d.tp != null && d.entry !== d.sl) {
      const reward = Math.abs(d.tp - d.entry) / Math.abs(d.entry - d.sl);
      if (d.result === "win") d.rr = +reward.toFixed(2); else if (d.result === "lose" && d.rr === "") d.rr = -1;
      rrInput.value = d.rr === "" ? "" : Math.abs(d.rr);
    }
  }
  // Gemini mixes up the zones: the script decides by the zone colours, then by which edge the
  // candles touched first together with the trade's result; Gemini's own guess is the last resort
  async function settleLevels(v) {
    if (v.entry == null || v.upper == null || v.lower == null || !(v.upper > v.entry && v.lower < v.entry)) return v;
    let dir = byColour(v);
    if (!dir && v.pair && (v.openAt || d.openAt)) try {
      const tf = v.tf && TF_MIN[v.tf] ? v.tf : "M15", step = TF_MIN[tf] * 60, from = wallToSec(v.openAt || d.openAt);
      const now = Math.floor(Date.now() / 1000) - new Date().getTimezoneOffset() * 60;
      const bars = await getCandles({ pair: v.pair, tf, from, to: Math.min(from + 400 * step, now), keys: await getKeys(), near: v.entry });
      dir = byCandles(v, bars, from, d.result);
    } catch {}
    return dir ? { ...v, dir, ...levelsFor(dir, v) } : v;
  }

  // ---------- chart: the fixed position over real candles, timeframes and drawing tools ----------
  // Firestore cannot hold arrays inside arrays, so a brush stroke is stored as a flat list
  const packDrawings = list => list.map(x => x.k === "brush" ? { k: "brush", f: x.pts.flat() } : x);
  const unpackDrawings = list => (list || []).map(x => x.k === "brush" ? { k: "brush", pts: Array.from({ length: x.f.length / 2 }, (_, i) => [x.f[2 * i], x.f[2 * i + 1]]) } : x);
  const chartBox = h("div", { class: "pchart" });
  const chartMsg = h("p", { class: "t-small c-3", style: "margin: 8px 0 0" });
  const VIEW_TFS = ["M5", "M15", "H1", "H4", "D1", "W1"];
  let viewTf = VIEW_TFS.includes(d.tf) ? d.tf : d.tf === "M30" ? "H1" : "M15", tool = "cursor", chartSeq = 0;
  const tfSwitch = h("div", { class: "seg", role: "radiogroup", "aria-label": "Chart timeframe" });
  const drawTf = () => tfSwitch.replaceChildren(...VIEW_TFS.map(t => h("button", { type: "button", class: "seg__opt", role: "radio", "aria-checked": String(t === viewTf),
    style: "min-height: 32px; padding: 0 10px", onclick: () => { if (t !== viewTf) { viewTf = t; drawTf(); drawChart(); } } }, t)));
  drawTf();
  const TOOLS = [["cursor", "Cursor", "cursor"], ["line", "Trend line", "trend"], ["h", "Horizontal line", "hline"], ["rect", "Rectangle", "rect"], ["brush", "Brush", "brush"], ["erase", "Eraser", "eraser"]];
  const toolSwitch = h("div", { class: "seg", role: "radiogroup", "aria-label": "Drawing tool" });
  const drawTools = () => toolSwitch.replaceChildren(...TOOLS.map(([k, label, ic]) => h("button", { type: "button", class: "seg__opt", role: "radio", "aria-checked": String(k === tool),
    title: label, "aria-label": label, style: "min-height: 32px; padding: 0 9px", onclick: () => { tool = k; drawTools(); liveChart?.setTool(k); } }, icon(ic, "i--16"))));
  drawTools();
  // on a phone these show their icons only, so a Delete button appearing does not push the row out
  const toolBtn = (ic, label, title, onclick, extra = {}) => h("button", { type: "button", class: "btn btn--quiet btn--sm", title, "aria-label": label, onclick, ...extra }, icon(ic, "i--16"), h("span", { class: "lbl" }, label));
  const clearBtn = toolBtn("trash", "Clear", "Remove all drawings", () => liveChart?.clear());
  const undoBtn = toolBtn("undo", "Undo", "Undo the last drawing (Ctrl+Z)", () => liveChart?.undo());
  // phones have no Delete key: the selected drawing gets its own button
  const delBtn = toolBtn("x", "Delete", "Delete the selected drawing (Delete)", () => liveChart?.deleteSelected(), { hidden: true });
  const toolbar = h("div", { class: "chart-tools" }, tfSwitch, h("span", { class: "spacer" }), h("div", { class: "chart-tools__draw" }, toolSwitch, delBtn, undoBtn, clearBtn));
  async function drawChart() {
    const seq = ++chartSeq;
    liveChart?.destroy(); liveChart = null; chartBox.replaceChildren();
    if (d.entry == null || (d.sl == null && d.tp == null) || !d.pair || !d.open) {
      chartMsg.textContent = "Entry, stop and take come from the broker sync or from Read with Gemini; then the position shows here.";
      chartBox.hidden = true; toolbar.hidden = true; return;
    }
    chartBox.hidden = false; toolbar.hidden = false;
    const tf = viewTf, step = TF_MIN[tf] * 60;
    const from = wallToSec(d.openAt || d.open + "T08:00"), to = wallToSec(d.closeAt || (d.close || d.open) + (d.closeAt ? "" : "T20:00"));
    const now = Math.floor(Date.now() / 1000) - new Date().getTimezoneOffset() * 60; // wall clock, like the candles
    chartMsg.textContent = "Loading candles…";
    try {
      const bars = await getCandles({ pair: d.pair, tf, from: from - 90 * step, to: Math.min(Math.max(to + 50 * step, from + 150 * step), now), keys: await getKeys(), near: d.entry });
      if (seq !== chartSeq) return;
      if (!bars.length) { chartMsg.textContent = "No candles for this date."; return; }
      const mounted = await (await import("../chart.js")).mountChart(chartBox, {
        bars, pair: d.pair, pos: { entry: d.entry, sl: d.sl, slInit: d.slInit, tp: d.tp, from, to }, drawings: unpackDrawings(d.drawings),
        onDrawings: list => { d.drawings = packDrawings(list); touch(); },
        onToolDone: () => { tool = "cursor"; drawTools(); },
        onSelect: on => { delBtn.hidden = !on; },
      });
      // the page may have changed while the chart library loaded
      if (seq !== chartSeq || !chartBox.isConnected) { mounted.destroy(); return; }
      liveChart = mounted;
      if (tool !== "cursor") liveChart.setTool(tool);
      chartMsg.textContent = `${d.pair} · ${tf} · drawings are saved with the trade`;
    } catch (e) { if (seq === chartSeq) { chartMsg.textContent = e.message; chartBox.hidden = true; } }
  }

  // ---------- autosave ----------
  function problem() {
    if (!d.pair) return "Pick a pair to start";
    if (d.rr === "" || isNaN(+d.rr)) return "Enter RR to save";
    if (Math.abs(+d.rr) > 100) return "RR must be between −100 and 100";
    if (!d.open) return "Pick the open date";
    if (d.close && d.close < d.open) return "Close date is before open";
    if (!(+d.risk > 0 && +d.risk <= 10)) return "Risk must be 0–10%";
    return null;
  }
  function persist() {
    const p = problem();
    if (p) { setStatus("missing", p); return; }
    const t = { ...d, rr: +d.rr, risk: +d.risk, close: d.close && d.close !== d.open ? d.close : null, shots: { ...d.shots } };
    for (const s of SLOTS) if (!t.shots[s]) delete t.shots[s];
    const seq = ++saveSeq;
    saveTrade(t).then(() => { if (seq === saveSeq) setStatus("saved"); });
    if (!navigator.onLine) setStatus("offline");
    if (!created) {
      created = true;
      pending.forEach(writeShot); pending.clear();
      history.replaceState(null, "", "#/trade/" + d.id);
      del.replaceChildren(icon("trash"), "Delete trade"); rrHint.remove(); drawHero(); drawNav();
    }
  }
  function remove() {
    clearTimeout(timer);
    if (!created) { ctx.go("#/journal"); return; }
    if (!confirm("Delete this trade and its screenshots? Later trades will be renumbered.")) return;
    deleteTrade({ id: d.id, shots: d.shots }); toast("Trade deleted"); ctx.go("#/journal");
  }

  // ---------- header: back, status, previous / next ----------
  const nav = h("span", { class: "hstack", style: "gap: 0" });
  function drawNav() {
    const n = number(), byN = k => ctx.rich.find(t => t.n === k);
    const prev = n && byN(n - 1), next = n && byN(n + 1);
    nav.replaceChildren(
      h("button", { class: "btn btn--quiet btn--icon", "aria-label": prev ? `Previous trade #${n - 1}` : "Previous trade", disabled: !prev, onclick: () => ctx.go("#/trade/" + prev.id) }, icon("chev-l")),
      h("button", { class: "btn btn--quiet btn--icon", "aria-label": next ? `Next trade #${n + 1}` : "Next trade", disabled: !next, onclick: () => ctx.go("#/trade/" + next.id) }, icon("chev-r")));
  }
  drawNav();
  // ---------- news around the trade (spec 009), when the option is on ----------
  const newsBox = h("section", { class: "section", hidden: true });
  function drawNews() {
    const np = newsPrefs(ctx.lists);
    if (!np.on || !d.pair || !d.open) return (newsBox.hidden = true);
    const data = allNews(drawNews);
    newsBox.hidden = false;
    const head = h("div", { class: "section__head" }, h("h2", { class: "t-sub" }, "News"), h("span", { class: "t-small c-3" }, "Forex Factory"));
    if (!data) return newsBox.replaceChildren(head, h("p", { class: "t-small c-3" }, "Loading…"));
    if (!covered(d, data.since)) return newsBox.replaceChildren(head, h("p", { class: "t-small c-3" }, data.error ? "News is unavailable right now." : `News is collected from ${data.since ? range(data.since) : "now"} on; this trade is older.`));
    // only red-folder events belong on a trade
    const list = tradeNews(d, data.events, { minImpact: 3 });
    newsBox.replaceChildren(head, list.length ? h("div", { class: "list news" }, ...list.map(e => h("div", { class: "news__row" + (e.during ? " is-during" : "") },
      h("span", { class: "news__time num" }, e.wall.slice(11)), h("span", { class: "impact impact--" + e.impact, title: IMPACT[e.impact] + " impact" }),
      h("span", { class: "news__cur" }, e.cur), h("span", { class: "news__title" }, e.title),
      h("span", { class: "news__nums t-small c-3 num" }, [e.f && "f " + e.f, e.p && "p " + e.p].filter(Boolean).join(" · ")),
      e.during ? h("span", { class: "news__tag" }, "during") : null)))
      : h("p", { class: "t-small c-3" }, `No high-impact news for ${d.pair} around this trade.`));
  }
  const p0 = problem();
  if (created) setStatus("saved"); else setStatus("missing", p0 || "Enter RR to save");
  drawHero();
  root.append(
    h("div", { class: "pagehead", style: "margin-left: -10px" },
      h("a", { class: "btn btn--quiet", href: "#/journal", style: "padding: 0 10px 0 6px" }, icon("chev-l"), "Journal"),
      h("span", { class: "spacer" }), status, h("span", { class: "filterbar__sep", "aria-hidden": "true" }), nav),
    hero,
    h("div", { class: "trade-grid" }, form,
      h("section", { class: "vstack", style: "gap: 12px" },
        h("div", { class: "hstack shots-head" }, h("h2", { class: "t-sub" }, "Screenshots"), count, h("span", { class: "spacer" }),
          h("span", { class: "t-small c-3 hstack kbd-hint", style: "gap: 6px; font-weight: 600" }, "Select a slot, then ", h("span", { class: "kbd" }, "Ctrl"), h("span", { class: "kbd" }, "V")), readBtn),
        slotGrid, proposal)),
    newsBox,
    h("section", { class: "section" }, h("div", { class: "section__head" }, h("h2", { class: "t-sub" }, "Position on chart")), toolbar, chartBox, chartMsg));
  drawChart();
  drawNews();
  return root;
}
