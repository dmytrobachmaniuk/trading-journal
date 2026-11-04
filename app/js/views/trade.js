import { h, select, range, pct, money, tone, toast, icon, RESULT, DIR, isoToday } from "../ui.js";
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

export function render(ctx, { id }) {
  const existing = id && ctx.trades.find(t => t.id === id);
  if (id && !existing) return h("div", { class: "empty" }, "Trade not found. ", h("a", { href: "#/journal" }, "Back to journal"));
  const accId = existing ? existing.accountId : lastAccount(ctx);
  const watch = ctx.lists.pairs.find(p => p.watch && !p.hidden)?.name || null;
  const d = existing ? { ...existing, shots: { ...existing.shots } } :
    { accountId: accId, pair: watch, dir: "long", result: "win", rr: "", risk: ctx.accounts[accId]?.risk ?? 1, tf: null, open: isoToday(), close: null, shots: {} };
  const img = {};            // slot → {data,w,h} shown on screen
  const changed = new Set(); // slots to write or delete on save
  let dirty = !existing, focusSlot = null;

  const root = h("div", { class: "trade-page" });
  const hero = h("div", { class: "hero" });
  const errEl = h("span", { class: "err" });
  const saveBtn = h("button", { class: "btn primary", onclick: save }, existing ? "Save changes" : "Save trade");
  const redraws = [];
  const touch = () => { dirty = true; saveBtn.disabled = false; redraws.forEach(f => f()); drawHero(); };
  const set = (k, v) => { d[k] = v; touch(); };

  function drawHero() {
    const acc = ctx.accounts[d.accountId];
    const p = (+d.rr || 0) * (+d.risk || 0);
    const n = existing ? ctx.rich.find(t => t.id === existing.id)?.n : null;
    hero.className = "hero " + d.result;
    hero.replaceChildren(
      h("div", null,
        h("div", { class: "kicker" }, n ? `Trade #${n}` : "New trade"),
        h("h1", null, d.pair || "Pick a pair"),
        h("div", { class: "tags" },
          h("span", { class: "pill " + d.dir }, DIR[d.dir]),
          h("span", { class: "pill " + d.result }, RESULT[d.result]),
          h("span", { class: "pill tag num" }, range(d.open, d.close) || "no date"),
          d.open && h("span", { class: "pill tag" }, days(d.open, d.close) + " d"),
          acc && h("span", { class: "pill tag" }, acc.name))),
      h("div", { class: "big num" },
        h("b", { class: tone(p) }, pct(p)),
        h("span", null, (+d.rr || 0) + "R" + (acc ? " · " + money(p / 100 * acc.startEquity, true) : ""))));
  }

  const chips = (key, opts, big) => {
    const wrap = h("div", { class: "chips" + (big ? " big" : "") });
    const draw = () => wrap.replaceChildren(...opts.map(([v, label]) =>
      h("button", { type: "button", class: "chip " + v + (d[key] === v ? " on" : ""), onclick: () => onChip(key, v) }, label)));
    redraws.push(draw); draw(); return wrap;
  };
  const rrInput = h("input", { type: "number", step: "0.01", value: d.rr, placeholder: "e.g. 1.5", inputMode: "decimal", oninput: e => set("rr", e.target.value === "" ? "" : +e.target.value) });
  function onChip(key, v) {
    d[key] = v;
    if (key === "result") {
      const x = Math.abs(+d.rr || 0);
      d.rr = v === "lose" ? -(x || 1) : v === "be" ? 0 : x || "";
      rrInput.value = d.rr;
    }
    touch();
  }
  const field = (label, ...val) => h("div", { class: "field" }, h("label", null, label), h("div", { class: "row2" }, ...val));
  const accs = Object.values(ctx.accounts).sort((a, b) => a.name.localeCompare(b.name));
  const pairs = ctx.lists.pairs.filter(p => !p.hidden || p.name === d.pair).sort((a, b) => b.watch - a.watch);
  const others = pairs.filter(p => !p.watch);

  const riskInput = h("input", { type: "number", step: "0.01", min: "0.01", max: "10", value: d.risk, inputMode: "decimal", oninput: e => set("risk", +e.target.value) });
  const panels = h("div", { class: "panels" },
    h("div", { class: "panel" }, h("h2", null, "Setup"),
      field("Account", select(d.accountId || "", [["", "No account"], ...accs.map(a => [a.id, a.name])], v => {
        d.accountId = v || null; if (!existing && ctx.accounts[v]) { d.risk = ctx.accounts[v].risk; riskInput.value = d.risk; } touch();
      })),
      field("Pair", chips("pair", pairs.filter(p => p.watch).map(p => [p.name, p.name])),
        others.length ? select(others.some(p => p.name === d.pair) ? d.pair : "", [["", "Other…"], ...others.map(p => [p.name, p.name])], v => { if (v) set("pair", v); }) : null),
      field("Direction", chips("dir", Object.entries(DIR), true)),
      field("Entry TF", chips("tf", ctx.lists.tfs.map(t => [t, t])))),
    h("div", { class: "panel" }, h("h2", null, "Outcome"),
      field("Result", chips("result", Object.entries(RESULT), true)),
      h("div", { class: "row2", style: "display:flex;gap:14px;flex-wrap:wrap" },
        field("RR", rrInput), field("Risk %", riskInput)),
      field("Opened", h("input", { type: "date", value: d.open, required: true, onchange: e => set("open", e.target.value) })),
      field("Closed", h("input", { type: "date", value: d.close || "", onchange: e => set("close", e.target.value || null) }), h("span", { class: "muted", style: "font-size:13px" }, "empty = same day"))));

  // screenshots
  const slotEls = {};
  function drawSlot(slot) {
    const el = slotEls[slot], data = img[slot];
    el.classList.toggle("has", !!data);
    if (!data) { el.replaceChildren(h("div", null, d.shots[slot] && !changed.has(slot) ? "Loading…" : "Paste (Ctrl+V), drop or click to add")); return; }
    el.replaceChildren(h("img", { src: data.data, alt: SLOT_TITLE[slot], loading: "lazy" }),
      h("div", { class: "shot-tools" },
        h("button", { class: "btn", onclick: e => { e.stopPropagation(); pick(slot); } }, "Replace"),
        h("button", { class: "btn danger", onclick: e => { e.stopPropagation(); delete img[slot]; d.shots[slot] = false; changed.add(slot); touch(); drawSlot(slot); } }, "Remove")));
  }
  async function put(slot, file) {
    try {
      img[slot] = await compress(file); d.shots[slot] = true; changed.add(slot); touch(); drawSlot(slot);
    } catch (e) { toast(e.message, "err"); }
  }
  function pick(slot) {
    const inp = h("input", { type: "file", accept: "image/*", onchange: () => inp.files[0] && put(slot, inp.files[0]) });
    inp.click();
  }
  const shots = h("div", { class: "shots" }, SLOTS.map(slot => {
    const el = slotEls[slot] = h("div", {
      class: "drop", tabIndex: 0,
      onclick: () => img[slot] ? view(slot) : pick(slot),
      onfocus: () => { focusSlot = slot; el.classList.add("focus"); },
      onblur: () => el.classList.remove("focus"),
      ondragover: e => { e.preventDefault(); el.classList.add("over"); },
      ondragleave: () => el.classList.remove("over"),
      ondrop: e => { e.preventDefault(); el.classList.remove("over"); const f = imageFrom(e.dataTransfer); if (f) put(slot, f); },
    });
    drawSlot(slot);
    return h("div", { class: "shot" + (slot === "exit" ? " wide" : "") }, h("h3", null, icon("image", 16), SLOT_TITLE[slot]), el);
  }));
  root.addEventListener("image", e => put(focusSlot && document.activeElement === slotEls[focusSlot] ? focusSlot : SLOTS.find(s => !img[s]) || "exit", e.detail));
  pasteTarget = root;
  if (existing) for (const slot of SLOTS) if (existing.shots?.[slot])
    getShot(existing.id, slot).then(s => { if (s && !changed.has(slot)) { img[slot] = s; drawSlot(slot); } });

  function view(start) {
    const have = SLOTS.filter(s => img[s]);
    let i = have.indexOf(start);
    const im = h("img"), cap = h("div", { class: "vcap" });
    const show = () => { im.src = img[have[i]].data; cap.textContent = SLOT_TITLE[have[i]] + `  ·  ${i + 1}/${have.length}`; };
    const close = () => { v.remove(); removeEventListener("keydown", key); };
    const step = k => { i = (i + k + have.length) % have.length; show(); };
    const key = e => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); };
    const v = h("div", { class: "viewer", onclick: e => { if (e.target === v || e.target === im) close(); } }, im, cap,
      have.length > 1 && [h("button", { class: "vbtn prev", onclick: () => step(-1) }, "‹"), h("button", { class: "vbtn next", onclick: () => step(1) }, "›")]);
    addEventListener("keydown", key); show(); document.body.append(v);
  }

  function save() {
    errEl.textContent = "";
    if (!d.open) return errEl.textContent = "Open date is required.";
    if (d.close && d.close < d.open) return errEl.textContent = "Close date is before open date.";
    if (d.rr === "" || isNaN(+d.rr)) return errEl.textContent = "Enter RR (0 for break-even).";
    if (!(+d.risk > 0 && +d.risk <= 10)) return errEl.textContent = "Risk must be between 0 and 10%.";
    const t = { ...d, id: d.id || newId("trades"), rr: +d.rr, risk: +d.risk, createdAt: d.createdAt || Date.now(),
      close: d.close && d.close !== d.open ? d.close : null };
    for (const s of SLOTS) if (!t.shots[s]) delete t.shots[s];
    saveTrade(t);
    for (const s of changed) img[s] ? saveShot(t.id, s, img[s]) : deleteShot(t.id, s);
    const n = enrich([...ctx.trades.filter(x => x.id !== t.id), t], ctx.accounts).find(x => x.id === t.id).n;
    toast(existing ? `Trade #${n} saved` : `Trade #${n} added`);
    dirty = false;
    ctx.go("#/journal");
  }
  function remove() {
    if (!confirm("Delete this trade and its screenshots? Later trades will be renumbered.")) return;
    deleteTrade(existing); toast("Trade deleted"); ctx.go("#/journal");
  }

  saveBtn.disabled = !dirty;
  drawHero();
  root.append(
    h("a", { class: "btn ghost back", href: "#/journal" }, icon("back", 18), "Journal"),
    hero, panels, shots,
    h("div", { class: "form-actions" }, saveBtn, h("a", { class: "btn ghost", href: "#/journal" }, "Cancel"), errEl,
      h("span", { class: "spacer" }), existing && h("button", { class: "btn danger", onclick: remove }, "Delete")));
  return root;
}
