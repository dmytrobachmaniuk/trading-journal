// Tiny SVG charts. Colours come from CSS classes, so themes just work.
import { h } from "./ui.js";

const NS = "http://www.w3.org/2000/svg";
function s(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}
const nice = (lo, hi) => {
  const span = hi - lo || 1, step = Math.pow(10, Math.floor(Math.log10(span / 4)));
  const st = [1, 2, 2.5, 5, 10].map(m => m * step).find(x => span / x <= 5);
  return { lo: Math.floor(lo / st) * st, hi: Math.ceil(hi / st) * st, st };
};

function axis(lo, hi, W, H, pad, fmt) {
  const g = s("g");
  const { st } = nice(lo, hi);
  const y = v => pad.t + (hi - v) / (hi - lo) * (H - pad.t - pad.b);
  for (let v = lo; v <= hi + 1e-9; v += st) {
    g.append(s("line", { class: Math.abs(v) < 1e-9 ? "zero" : "grid-line", x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v) }),
      s("text", { x: pad.l - 6, y: y(v) + 4, "text-anchor": "end" }, fmt(+v.toFixed(6))));
  }
  return { g, y };
}

// Catmull-Rom → cubic Bézier, gentle tension
function smooth(pts) {
  if (pts.length < 3) return pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2, t = 6;
    d += `C${(p1[0] + (p2[0] - p0[0]) / t).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / t).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / t).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / t).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export function line(points, { fmt = v => v + "%", label = p => "", W = 720, H = 240 } = {}) {
  if (!points.length) return h("div", { class: "muted" }, "No data");
  const pad = { t: 10, r: 10, b: 22, l: 44 };
  const ys = points.map(p => p.y);
  const { lo, hi } = nice(Math.min(0, ...ys), Math.max(0, ...ys));
  const { g, y } = axis(lo, hi, W, H, pad, fmt);
  const n = points.length;
  const x = i => pad.l + (n === 1 ? 0.5 : i / (n - 1)) * (W - pad.l - pad.r);
  const d = smooth(points.map((p, i) => [x(i), y(p.y)]));
  const area = `${d}L${x(n - 1).toFixed(1)},${y(lo)}L${x(0).toFixed(1)},${y(lo)}Z`;
  const gid = "g" + Math.random().toString(36).slice(2, 8);
  const every = Math.ceil(n / 8);
  const dots = n > 80 ? [] : points.map((p, i) => s("circle", { cx: x(i), cy: y(p.y), r: 3.5, class: "dotp" }));
  const hits = points.map((p, i) => s("rect", { x: x(i) - (W / n) / 2, y: pad.t, width: W / n, height: H - pad.t - pad.b, fill: "transparent" }, s("title", null, label(p))));
  return h("div", { class: "chart" }, s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" },
    s("defs", null, s("linearGradient", { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 },
      s("stop", { offset: "0", style: "stop-color:var(--accent);stop-opacity:.32" }), s("stop", { offset: "1", style: "stop-color:var(--accent);stop-opacity:0" }))),
    g, s("path", { d: area, fill: `url(#${gid})` }), s("path", { class: "line", d }), dots,
    points.map((p, i) => i % every === 0 || (i === n - 1 && i % every > every / 2) ? s("text", { x: x(i), y: H - 6, "text-anchor": "middle" }, p.xLabel ?? p.x) : null), hits));
}

export function bars(items, { fmt = v => v + "%", W = 720, H = 220, title = it => "" } = {}) {
  if (!items.length) return h("div", { class: "muted" }, "No data");
  const pad = { t: 10, r: 10, b: 26, l: 44 };
  const vs = items.map(i => i.value);
  const { lo, hi } = nice(Math.min(0, ...vs), Math.max(0, ...vs));
  const { g, y } = axis(lo, hi, W, H, pad, fmt);
  const slot = (W - pad.l - pad.r) / items.length, bw = Math.min(46, slot * 0.62);
  return h("div", { class: "chart" }, s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" }, g, items.map((it, i) => {
    const cx = pad.l + slot * (i + 0.5), top = y(Math.max(0, it.value)), bot = y(Math.min(0, it.value));
    return s("g", null,
      s("rect", { class: it.cls || (it.value >= 0 ? "bar-pos" : "bar-neg"), x: cx - bw / 2, y: top, width: bw, height: Math.max(2, bot - top), rx: Math.min(10, bw / 2) }, s("title", null, title(it))),
      s("text", { x: cx, y: H - 8, "text-anchor": "middle" }, it.label));
  })));
}

const DOW = ["M", "T", "W", "T", "F", "S", "S"];
// month grids from first to last month that has a day; days coloured by daily result
export function calendar(dayMap, monthKeys, { fmt = v => v + "%" } = {}) {
  if (!monthKeys.length) return h("div", { class: "muted" }, "No data");
  return h("div", { class: "cal" }, monthKeys.map(key => {
    const [y, m] = key.split("-").map(Number);
    const first = (new Date(y, m - 1, 1).getDay() + 6) % 7, len = new Date(y, m, 0).getDate();
    const cells = [...DOW.map(d => h("span", { class: "pad" }, d)), ...Array.from({ length: first }, () => h("span", { class: "pad" }))];
    for (let d = 1; d <= len; d++) {
      const k = `${key}-${String(d).padStart(2, "0")}`, v = dayMap.get(k);
      cells.push(h("span", { class: v == null ? "" : v > 0 ? "pos" : v < 0 ? "neg" : "flat", title: v == null ? k : `${k}: ${fmt(+v.toFixed(2))}` }, d));
    }
    const name = new Date(y, m - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
    return h("div", { class: "cal-month" }, h("h3", null, name), h("div", { class: "cal-grid" }, cells));
  }));
}
