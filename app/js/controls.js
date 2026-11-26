// Design-system pickers that replace the browser's native select and date popups.
// One popover at a time; on phones it becomes a bottom sheet over a scrim.
import { h, icon, fullDate } from "./ui.js";

const phone = matchMedia("(max-width: 760px)");
let open = null; // { el, close }

function closeOpen() { open?.close(); }
addEventListener("resize", closeOpen);

// mounts `panel` under `anchor`; returns close()
function popover(anchor, panel, { onclose, label } = {}) {
  closeOpen();
  const sheet = phone.matches;
  // the tap that closes a sheet must not also press whatever lies under the dimmed page
  const swallow = e => { e.preventDefault(); e.stopPropagation(); };
  const scrim = sheet ? h("div", { class: "scrim", onpointerdown: swallow, onclick: e => { swallow(e); close(); } }) : null;
  const pop = h("div", { class: "pop" + (sheet ? " pop--sheet" : ""), role: "dialog", "aria-label": label }, panel);
  const away = e => { if (!pop.contains(e.target) && !anchor.contains(e.target)) close(); };
  const key = e => { if (e.key === "Escape") { e.preventDefault(); close(); anchor.focus(); } };
  const scroll = e => { if (!pop.contains(e.target)) close(); };
  function close() {
    if (open?.el !== pop) return;
    open = null; pop.remove(); scrim?.remove();
    removeEventListener("pointerdown", away, true); removeEventListener("keydown", key, true); removeEventListener("scroll", scroll, true);
    anchor.setAttribute("aria-expanded", "false");
    onclose?.();
  }
  if (scrim) document.body.append(scrim);
  document.body.append(pop);
  if (!sheet) {
    const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, ht = pop.offsetHeight;
    const left = Math.min(Math.max(8, r.left), innerWidth - w - 8);
    const below = r.bottom + 6 + ht <= innerHeight - 8 || r.top < ht + 14;
    pop.style.left = left + "px";
    pop.style.top = (below ? r.bottom + 6 : r.top - ht - 6) + "px";
  }
  // a sheet is closed by its scrim; a popover by a tap anywhere else
  setTimeout(() => { if (open?.el === pop) { if (!sheet) addEventListener("pointerdown", away, true); addEventListener("scroll", scroll, true); } });
  addEventListener("keydown", key, true);
  anchor.setAttribute("aria-expanded", "true");
  open = { el: pop, close };
  return close;
}

// any panel under a trigger (a sheet on phones); returns close()
export const openPanel = (anchor, panel, { label, onclose } = {}) => popover(anchor, panel, { label, onclose });

// listbox menu: options [[value, label, sub?]]
export function openMenu(anchor, { options, value, onpick, label }) {
  let idx = Math.max(0, options.findIndex(o => o[0] === value));
  const items = options.map(([v, l, sub, off], i) => h("button", {
    type: "button", class: "menu__opt", role: "option", "aria-selected": String(v === value), tabIndex: -1, disabled: !!off, "aria-disabled": off ? "true" : null,
    onclick: () => { close(); onpick(v); anchor.focus(); }, onmousemove: () => focusAt(i),
  }, h("span", { class: "menu__label" }, l, sub && h("span", { class: "menu__sub" }, sub)), v === value ? icon("check", "i--16") : null));
  const list = h("div", { class: "menu", role: "listbox", "aria-label": label, onkeydown: e => {
    if (e.key === "ArrowDown") { e.preventDefault(); focusAt(Math.min(items.length - 1, idx + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); focusAt(Math.max(0, idx - 1)); }
    else if (e.key === "Home") { e.preventDefault(); focusAt(0); }
    else if (e.key === "End") { e.preventDefault(); focusAt(items.length - 1); }
    else if (e.key.length === 1) { const j = options.findIndex((o, k) => k > idx && String(o[1]).toLowerCase().startsWith(e.key.toLowerCase())); const k = j >= 0 ? j : options.findIndex(o => String(o[1]).toLowerCase().startsWith(e.key.toLowerCase())); if (k >= 0) focusAt(k); }
  } }, items);
  function focusAt(i) { idx = i; items[i]?.focus({ preventScroll: false }); }
  const close = popover(anchor, list, { label });
  focusAt(idx);
}

// a trigger that opens a menu; `render(value)` gives its inner content
export function dropdown({ cls, value, options, onpick, label, render }) {
  const btn = h("button", { type: "button", class: cls, "aria-haspopup": "listbox", "aria-expanded": "false", "aria-label": label,
    onclick: () => openMenu(btn, { options, value, label, onpick }),
    onkeydown: e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); btn.click(); } } }, render(value));
  return btn;
}

// filter-bar item: quiet text control
export function fbSelect({ key, value, options, onchange, set = !!value }) {
  const cur = options.find(o => o[0] === value) || options[0];
  return dropdown({ cls: "fb" + (set ? " is-set" : ""), value, options, onpick: onchange, label: key || cur[1],
    render: () => [key && h("span", { class: "fb__key" }, key), cur[1], icon("chev-d", "i--16")] });
}

// form select inside .input-wrap
export function selectField({ value, options, onchange, label, small, placeholder = "Choose…" }) {
  return dropdown({ cls: "input-wrap select" + (small ? " input-wrap--sm" : ""), value, options, onpick: onchange, label,
    render: v => { const o = options.find(x => x[0] === v); return [h("span", { class: o ? "" : "c-3" }, o ? o[1] : placeholder), icon("chev-d", small ? "i--16" : "")]; } });
}

// ---------- calendar ----------
const pad = n => String(n).padStart(2, "0");
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const todayIso = () => { const t = new Date(); return iso(t.getFullYear(), t.getMonth(), t.getDate()); };
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function openCalendar(anchor, { value, onpick, clearable, min, label = "Pick a date" }) {
  const base = value || min || todayIso();
  let y = +base.slice(0, 4), m = +base.slice(5, 7) - 1, focus = base;
  const title = h("span", { class: "calpop__title" });
  const grid = h("div", { class: "calpop__grid", role: "grid", "aria-label": label });
  function draw() {
    title.textContent = `${MONTH[m]} ${y}`;
    const first = (new Date(y, m, 1).getDay() + 6) % 7, len = new Date(y, m + 1, 0).getDate(), today = todayIso();
    const cells = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map(d => h("span", { class: "calpop__dow", "aria-hidden": "true" }, d));
    const prevLen = new Date(y, m, 0).getDate();
    for (let i = first - 1; i >= 0; i--) cells.push(h("span", { class: "calpop__day is-out", "aria-hidden": "true" }, prevLen - i));
    for (let d = 1; d <= len; d++) {
      const k = iso(y, m, d), off = min && k < min;
      cells.push(h("button", { type: "button", class: "calpop__day num" + (k === today ? " is-today" : ""), "aria-selected": String(k === value), "data-iso": k,
        tabIndex: k === focus ? 0 : -1, disabled: off, "aria-label": fullDate(k), onclick: () => pick(k) }, d));
    }
    const tail = (7 - cells.slice(7).length % 7) % 7;
    for (let d = 1; d <= tail; d++) cells.push(h("span", { class: "calpop__day is-out", "aria-hidden": "true" }, d));
    grid.replaceChildren(...cells);
  }
  const shift = k => { m += k; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } focus = iso(y, m, Math.min(+focus.slice(8, 10), new Date(y, m + 1, 0).getDate())); draw(); };
  function moveFocus(days) {
    const d = new Date(+focus.slice(0, 4), +focus.slice(5, 7) - 1, +focus.slice(8, 10) + days);
    focus = iso(d.getFullYear(), d.getMonth(), d.getDate());
    if (d.getMonth() !== m || d.getFullYear() !== y) { y = d.getFullYear(); m = d.getMonth(); }
    draw(); grid.querySelector(`[data-iso="${focus}"]`)?.focus();
  }
  grid.addEventListener("keydown", e => {
    const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in map) { e.preventDefault(); moveFocus(map[e.key]); }
    else if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); shift(e.key === "PageUp" ? -1 : 1); grid.querySelector(`[data-iso="${focus}"]`)?.focus(); }
  });
  function pick(k) { close(); onpick(k); anchor.focus(); }
  const panel = h("div", { class: "calpop" },
    h("div", { class: "calpop__head" }, title, h("span", { class: "spacer" }),
      h("button", { type: "button", class: "iconbtn", "aria-label": "Previous month", onclick: () => shift(-1) }, icon("chev-l")),
      h("button", { type: "button", class: "iconbtn", "aria-label": "Next month", onclick: () => shift(1) }, icon("chev-r"))),
    grid,
    h("div", { class: "calpop__foot" },
      h("button", { type: "button", class: "btn btn--quiet btn--sm", onclick: () => pick(todayIso()) }, "Today"),
      clearable && h("button", { type: "button", class: "btn btn--quiet btn--sm", onclick: () => { close(); onpick(null); anchor.focus(); } }, clearable === true ? "Clear" : clearable)));
  draw();
  const close = popover(anchor, panel, { label });
  grid.querySelector(`[data-iso="${focus}"]`)?.focus();
}

// date field inside .input-wrap: "4 Nov 2026" + calendar icon
export function dateField({ value, onchange, label, placeholder = "Pick a date", clearable, min, small }) {
  const btn = h("button", { type: "button", class: "input-wrap select" + (small ? " input-wrap--sm" : ""), "aria-haspopup": "dialog", "aria-expanded": "false", "aria-label": label,
    onclick: () => openCalendar(btn, { value, onpick: onchange, clearable, min, label }) },
    h("span", { class: "num" + (value ? "" : " c-3") }, value ? fullDate(value) : placeholder), icon("cal", small ? "i--16" : ""));
  return btn;
}
