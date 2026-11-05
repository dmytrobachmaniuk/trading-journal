// Hand-drawn SVG charts. Colours come from CSS classes, so themes just work.
import { h, pct } from "./ui.js";

const NS = "http://www.w3.org/2000/svg";
function s(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}
// a "nice" axis step giving about four lines, at any magnitude: a step capped at 100 made a
// 1,000,000,000% curve draw ten million grid lines and froze the page
export const step = span => {
  if (!(span > 0) || !isFinite(span)) return 1;
  const mag = 10 ** Math.floor(Math.log10(span / 4));
  return [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => span / x <= 4) || 10 * mag;
};

// equity curve by trade: hairline grid, zero line, soft area, accent line, dot on the last point
export function equity(points, { W = 628, H = 250 } = {}) {
  if (!points.length) return h("p", { class: "t-small c-3" }, "No trades");
  const ys = points.map(p => p.y), padL = 44, padT = 8, padB = 8;
  let lo = Math.min(0, ...ys), hi = Math.max(0, ...ys);
  const st = step(hi - lo || 1);
  lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st || st;
  const x = i => padL + (points.length === 1 ? 0.5 : i / (points.length - 1)) * (W - padL - 4);
  const y = v => padT + (hi - v) / (hi - lo) * (H - padT - padB);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.y).toFixed(1)}`).join("");
  const area = `${line}L${x(points.length - 1).toFixed(1)} ${y(0)}L${x(0).toFixed(1)} ${y(0)}Z`;
  const grid = [], labels = [];
  for (let v = lo; v <= hi + 1e-9; v += st) {
    if (Math.abs(v) > 1e-9) grid.push(`M${padL} ${y(v).toFixed(1)}H${W}`);
    labels.push(s("text", { class: "chart__axis", x: 0, y: y(v), dy: 4 }, v === 0 ? "0" : (v > 0 ? "+" : "−") + Math.abs(+v.toFixed(2)) + "%"));
  }
  const last = points.at(-1);
  const hits = points.map((p, i) => s("rect", { x: x(i) - (W / points.length) / 2, y: 0, width: W / points.length, height: H, fill: "transparent" }, s("title", null, p.title)));
  return s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Equity curve from 0% to ${pct(last.y)} over ${points.length} trades` },
    s("path", { class: "chart__grid", d: grid.join("") }), s("path", { class: "chart__zero", d: `M${padL} ${y(0)}H${W}` }),
    s("path", { class: "chart__area", d: area }), s("path", { class: "chart__line", d: line }),
    s("circle", { class: "chart__dot", cx: x(points.length - 1), cy: y(last.y), r: 4 }), labels, hits);
}

// profit-by-month bars (zero baseline) + value / month labels underneath
export function monthBars(items, { W = 600, H = 170 } = {}) {
  if (!items.length) return h("p", { class: "t-small c-3" }, "No trades");
  const max = Math.max(...items.map(i => Math.abs(i.value)), 0.01);
  const hasNeg = items.some(i => i.value < 0), hasPos = items.some(i => i.value > 0);
  const zero = hasNeg && hasPos ? H * max / (max * 2) : hasNeg ? 4 : H - 4;
  const scale = (hasNeg && hasPos ? H / 2 - 4 : H - 8) / max;
  const slot = W / items.length, bw = Math.min(40, slot * 0.56);
  let pos = "", neg = "", be = "";
  items.forEach((it, i) => {
    const cx = slot * (i + 0.5), hgt = Math.max(2, Math.abs(it.value) * scale);
    const top = it.value >= 0 ? zero - hgt : zero, r = Math.min(4, bw / 4);
    const d = it.value >= 0
      ? `M${cx - bw / 2} ${zero}V${top + r}q0 -${r} ${r} -${r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${zero}Z`
      : `M${cx - bw / 2} ${zero}V${zero + hgt - r}q0 ${r} ${r} ${r}h${bw - 2 * r}q${r} 0 ${r} -${r}V${zero}Z`;
    if (it.value > 0) pos += d; else if (it.value < 0) neg += d; else be += `M${cx - bw / 2} ${zero - 1}h${bw}v2h-${bw}Z`;
  });
  return h("div", null,
    s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Profit by month" },
      s("path", { class: "chart__zero", d: `M0 ${zero}H${W}` }), s("path", { class: "bar--pos", d: pos }), s("path", { class: "bar--neg", d: neg }), s("path", { class: "bar--be", d: be })),
    h("div", { class: "mbars-labels", style: `grid-template-columns: repeat(${items.length}, minmax(0, 1fr))` },
      items.map(it => h("span", { title: it.title }, h("span", { class: "num " + it.cls, style: "font-size: 12px; font-weight: 750" }, it.short),
        h("span", { style: "font-size: 11px; font-weight: 700; color: var(--text-3)" }, it.label)))));
}

// one month of days coloured by daily result
export function calendarMonth(dayMap, key) {
  const [y, m] = key.split("-").map(Number);
  const first = (new Date(y, m - 1, 1).getDay() + 6) % 7, len = new Date(y, m, 0).getDate();
  const cells = ["M", "T", "W", "T", "F", "S", "S"].map(d => h("span", { class: "cal__h" }, d));
  for (let i = 0; i < first; i++) cells.push(h("span", { class: "cal__d cal__d--none" }));
  for (let d = 1; d <= len; d++) {
    const k = `${key}-${String(d).padStart(2, "0")}`, v = dayMap.get(k);
    const cls = v == null ? "" : +v.toFixed(2) > 0 ? " cal__d--win" : +v.toFixed(2) < 0 ? " cal__d--loss" : " cal__d--be";
    cells.push(h("span", { class: "cal__d num" + cls, title: v == null ? null : `${d}: ${pct(v)}` }, d));
  }
  return h("div", { class: "cal", style: "gap: 3px" }, cells);
}
