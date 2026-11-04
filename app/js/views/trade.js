import { h, icon, range, pct, rr, money, tone, toast, daysLabel, RESULT, DIR, isoToday } from "../ui.js";
import { enrich, days } from "../calc.js";
import { newId, saveTrade, deleteTrade, saveShot, deleteShot, getShot, SLOTS } from "../db.js";
import { compress, imageFrom } from "../images.js";

export const keepOnData = true;
const SLOT_TITLE = { exit: "Exit moment", htf: "Idea · higher TF", ltf: "Idea · entry TF" };

let pasteTarget = null; // set while a trade page is on screen
addEventListener("paste", e => {
  if (!pasteTarget?.isConnected) return;
  const f = imageFrom(e.clipboardData);
  if (f) { e.preventDefault(); pasteTarget.dispatchEvent(new CustomEvent("image", { detail: f })); }
});

function lastAccount(ctx) {
  const t = [...ctx.rich].reverse().find(t => t.accountId && ctx.accounts[t.accountId]);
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
    status.replaceChildren(ic ? icon(ic, "i--16") : h("span", { class: "spin" }), t);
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
    ...watch.map(p => h("button", { type: "button", class: "chip", "aria-pressed": String(d.pair === p), onclick: () => set("pair", p) }, p)),
    !watch.includes(d.pair) && d.pair ? h("button", { type: "button", class: "chip", "aria-pressed": "true" }, d.pair) : null,
    others.length ? h("label", { class: "chip chip--more" }, watch.length ? "" : "Pick", icon("chev-d", "i--16"),
      h("select", { "aria-label": "More pairs", onchange: e => e.target.value && set("pair", e.target.value) },
        h("option", { value: "" }, "More pairs…"), others.map(p => h("option", { value: p, selected: p === d.pair }, p)))) : null].filter(Boolean));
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
  const dateInput = (k, label) => h("label", { class: "field" }, h("span", { class: "field__label" }, label),
    h("span", { class: "input-wrap" }, h("input", { class: "input input--num", type: "date", value: d[k] || "", "aria-label": label,
      onchange: e => set(k, e.target.value || (k === "close" ? null : "")) })));

  const del = h("button", { class: "btn btn--danger", style: "margin-left: -12px", onclick: remove }, icon("trash"), created ? "Delete trade" : "Discard");
  const form = h("div", { class: "trade-form" },
    field("Pair", pairChips),
    h("div", { class: "pair2" }, field("Direction", dirSeg), field("Result", resSeg)),
    h("div", { class: "pair2" },
      h("label", { class: "field" }, h("span", { class: "field__label" }, "RR"), rrWrap, created ? null : rrHint),
      h("label", { class: "field" }, h("span", { class: "field__label" }, "Risk"), h("span", { class: "input-wrap" }, riskInput, h("span", { class: "input-wrap__affix" }, "%")))),
    field("Entry timeframe", tfSeg),
    h("div", { class: "pair2" }, dateInput("open", "Opened"), dateInput("close", "Closed")),
    h("label", { class: "field" }, h("span", { class: "field__label" }, "Account"),
      h("span", { class: "input-wrap" }, h("select", { class: "input", "aria-label": "Account", onchange: e => {
        d.accountId = e.target.value || null;
        if (!created && ctx.accounts[d.accountId]) { d.risk = ctx.accounts[d.accountId].risk; riskInput.value = d.risk; }
        touch();
      } }, h("option", { value: "" }, "No account"), accs.map(a => h("option", { value: a.id, selected: a.id === d.accountId }, a.name))), icon("chev-d"))),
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
    if (data) el.replaceChildren(h("img", { class: "slot__img", src: data.data, alt: `${SLOT_TITLE[slot]}${d.pair ? ", " + d.pair : ""}`, decoding: "async" }),
      h("div", { class: "slot__bar" }, btn("expand", "View", () => view(slot)), btn("replace", "Replace", () => pick(slot)), btn("x", "", () => removeShot(slot), "Remove")));
    else if (loading) el.replaceChildren(h("span", { class: "t-small c-2", style: "font-weight: 700" }, "Loading…"), h("span", { class: "slot__progress" }, h("span", { style: "width: 60%" })));
    else if (sel === slot) el.replaceChildren(icon("clip", "i--24"), h("span", null, "Paste here"),
      h("span", { class: "hstack", style: "gap: 4px" }, h("span", { class: "kbd" }, "Ctrl"), h("span", { class: "kbd" }, "V")),
      h("span", { class: "slot__actions" }, h("button", { type: "button", class: "btn btn--quiet btn--sm", style: "color: inherit", onclick: e => { e.stopPropagation(); pick(slot); } }, icon("upload", "i--16"), "Upload")));
    else el.replaceChildren(icon("image", "i--24"), h("span", null, "Empty"), h("span", { class: "t-small", style: "font-weight: 600" }, "Click to select · or drop a file"));
    count.textContent = `${SLOTS.filter(filled).length} / 3`;
  }
  function removeShot(slot) { delete img[slot]; shotChanged(slot); }
  async function put(slot, file) {
    try {
      img[slot] = await compress(file); shotChanged(slot);
      select(SLOTS.find(s => !filled(s)) || slot);
    } catch (e) { toast(e.message, "err"); }
  }
  function pick(slot) {
    const inp = h("input", { type: "file", accept: "image/*", onchange: () => inp.files[0] && put(slot, inp.files[0]) });
    inp.click();
  }
  const slotGrid = h("div", { class: "slots slots--trade", role: "listbox", "aria-label": "Screenshots" }, SLOTS.map((slot, i) => {
    labels[slot] = h("span", { class: "t-label", id: "lbl-" + slot }, SLOT_TITLE[slot]);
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
      im.src = img[have[i]].data; im.alt = SLOT_TITLE[have[i]];
      title.textContent = `${SLOT_TITLE[have[i]]}${number() ? ` · #${number()}` : ""}${d.pair ? " " + d.pair : ""}`;
      thumbs.replaceChildren(...have.map((s, j) => h("button", { class: "viewer__thumb", "aria-current": String(j === i), "aria-label": SLOT_TITLE[s], onclick: () => { i = j; show(); } }, h("img", { src: img[s].data, alt: "" }))));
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

  // ---------- autosave ----------
  function problem() {
    if (!d.pair) return "Pick a pair to start";
    if (d.rr === "" || isNaN(+d.rr)) return "Enter RR to save";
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
        h("div", { class: "hstack" }, h("h2", { class: "t-sub" }, "Screenshots"), count, h("span", { class: "spacer" }),
          h("span", { class: "t-small c-3 hstack", style: "gap: 6px; font-weight: 600" }, "Select a slot, then ", h("span", { class: "kbd" }, "Ctrl"), h("span", { class: "kbd" }, "V"))),
        slotGrid)));
  return root;
}
