// Small DOM and formatting helpers.

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else if (k in el && k !== "list" && k !== "type" && !k.startsWith("aria")) el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}

export const $ = (s, root = document) => root.querySelector(s);

// <svg class="i"><use href="#i-name"/></svg> from the sprite in index.html
export function icon(name, cls = "") {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("class", "i " + cls);
  s.setAttribute("aria-hidden", "true");
  const u = document.createElementNS("http://www.w3.org/2000/svg", "use");
  u.setAttribute("href", "#i-" + name);
  s.append(u);
  return s;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const THIS_YEAR = String(new Date().getFullYear());
export const monthLabel = key => MONTH[+key.slice(5, 7) - 1] + (key.slice(0, 4) === THIS_YEAR ? "" : " " + key.slice(0, 4));
export const monthShort = key => MON[+key.slice(5, 7) - 1];
export const dayMon = s => s ? `${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]}` : "";
export const fullDate = s => s ? `${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}` : "";
export const dateLabel = fullDate;
// "3 → 4 Nov", "30 Oct → 2 Nov", "4 Nov"
export function range(open, close) {
  if (!close || close === open) return dayMon(open);
  return open.slice(5, 7) === close.slice(5, 7) ? `${+open.slice(8, 10)} → ${dayMon(close)}` : `${dayMon(open)} → ${dayMon(close)}`;
}
export const daysLabel = n => n === 0 ? "same day" : n === 1 ? "1 day" : n + " days";

const MINUS = "−";
const fix = (x, d = 2) => Math.abs(x).toFixed(d);
const sign = x => x > 0 ? "+" : x < 0 ? MINUS : "";
export const pct = x => sign(+x.toFixed(2)) + fix(x) + "%";
export const rr = x => sign(+x.toFixed(2)) + (Number.isInteger(+x.toFixed(2)) ? Math.abs(x) : fix(x)) + " R";
export const rrFixed = x => sign(+x.toFixed(2)) + fix(x);
export const money = (x, signed = false) => (signed ? sign(+x.toFixed(2)) : x < 0 ? MINUS : "") + "$" + Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const tone = x => +x.toFixed(2) > 0 ? "profit" : +x.toFixed(2) < 0 ? "loss" : "be";
export const resultTone = r => r === "win" ? "profit" : r === "lose" ? "loss" : "be";

export const RESULT = { win: "Win", lose: "Lose", be: "BE" };
export const DIR = { long: "Long", short: "Short" };
export const STATUS = { notStarted: "Not started", ongoing: "Ongoing", live: "Live", waitingPayment: "Waiting payment", archive: "Archive" };
export const BADGE = { notStarted: "badge--notstarted", ongoing: "badge--ongoing", live: "badge--live", waitingPayment: "badge--waiting", archive: "" };

export function toast(msg, kind = "", action) {
  const box = document.getElementById("toasts");
  box.replaceChildren();
  const el = h("div", { class: "toast" + (kind === "err" ? " toast--err" : ""), role: kind === "err" ? "alert" : "status" }, h("span", null, msg),
    action && h("button", { class: "toast__action", onclick: () => { action.run(); el.remove(); } }, action.label));
  box.append(el);
  setTimeout(() => el.remove(), 4000);
}

// filter-bar item: quiet text control with a native select over it
export function fbSelect({ key, value, options, onchange, set = !!value, label }) {
  const cur = options.find(o => o[0] === value) || options[0];
  return h("label", { class: "fb" + (set ? " is-set" : "") },
    key && h("span", { class: "fb__key" }, key), label || cur[1], icon("chev-d", "i--16"),
    h("select", { "aria-label": key || label || cur[1], onchange: e => onchange(e.target.value) },
      options.map(([v, l]) => h("option", { value: v, selected: v === value }, l))));
}

export function select(value, options, onchange, attrs = {}) {
  return h("select", { ...attrs, onchange: e => onchange(e.target.value) },
    options.map(([v, label]) => h("option", { value: v, selected: v === value }, label)));
}

export const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
