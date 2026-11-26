// Position chart: TradingView Lightweight Charts styled like the owner's TradingView screenshots
// (no grid, lilac up candles with an outline, solid down candles; white in the light theme, the
// app's own dark surface in the dark theme, switching live with the theme).
// The position (entry, stop zone, target zone between open and close) is fixed. On top of it the
// owner can draw: trend lines, horizontal lines, rectangles and freehand strokes. Drawings are kept
// in time/price coordinates, so they stay in place across timeframes.
const LWC = "https://cdn.jsdelivr.net/npm/lightweight-charts@5.2.1/dist/lightweight-charts.standalone.production.mjs";
let lib;
const load = () => lib ||= import(LWC);

const THEMES = {
  light: { text: "#787b86", up: "#b39ddb", down: "#000000", outline: "#000000", wick: "#5d606b", cross: "#9598a1", crossLabel: "#131722",
    stop: "rgba(120, 123, 134, 0.14)", target: "rgba(91, 110, 245, 0.13)", line: "rgba(80, 83, 94, 0.75)",
    tpLabel: "#5b6ef5", entryLabel: "#131722", entryText: "#ffffff", slLabel: "#787b86", ink: "#5b5bd6", inkSoft: "rgba(91, 91, 214, 0.07)" },
  // black down candles turn into light ones on the dark surface, like an inverted screenshot
  dark: { text: "#8a91a3", up: "#a99bf2", down: "#e6e8ef", outline: "#e6e8ef", wick: "#8a91a3", cross: "#555c6b", crossLabel: "#2b313d",
    stop: "rgba(230, 232, 239, 0.08)", target: "rgba(139, 133, 255, 0.18)", line: "rgba(230, 232, 239, 0.55)",
    tpLabel: "#8b85ff", entryLabel: "#eceef4", entryText: "#0e1118", slLabel: "#5a6172", ink: "#9d98ff", inkSoft: "rgba(157, 152, 255, 0.08)" },
};
const isDark = () => document.documentElement.dataset.theme === "dark" ||
  (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
const PRECISION = { EURUSD: 5, GBPUSD: 5, USDCHF: 5, NZDUSD: 5, USDCAD: 5, USDJPY: 3, XAU: 2, GER40: 1, US100: 1, US500: 1, STX50: 1 };

// time (sec) ↔ fractional bar index; outside the data it extrapolates by one bar step
export function indexer(bars) {
  const t = bars.map(b => b.time), step = t.length > 1 ? t[1] - t[0] : 60;
  const toIdx = s => {
    if (s <= t[0]) return (s - t[0]) / step;
    if (s >= t.at(-1)) return t.length - 1 + (s - t.at(-1)) / step;
    let lo = 0, hi = t.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= s) lo = m; else hi = m; }
    return lo + (s - t[lo]) / (t[hi] - t[lo]);
  };
  const toTime = i => {
    const f = Math.floor(i), fr = i - f;
    const at = k => k < 0 ? t[0] + k * step : k >= t.length ? t.at(-1) + (k - t.length + 1) * step : t[k];
    return Math.round(at(f) + (at(f + 1) - at(f)) * fr);
  };
  return { toIdx, toTime };
}

// logicalToCoordinate only answers whole bar indexes; interpolate between neighbours
export function xAt(chart, i) {
  const ts = chart.timeScale(), f = Math.floor(i), a = ts.logicalToCoordinate(f), b = ts.logicalToCoordinate(f + 1);
  return a == null || b == null ? null : a + (b - a) * (i - f);
}

// coordinateToLogical rounds to the nearest bar, which turns strokes into steps; this is the fractional inverse of xAt
export function idxAt(chart, x) {
  const ts = chart.timeScale(), i = ts.coordinateToLogical(x);
  if (i == null) return null;
  const a = ts.logicalToCoordinate(i), b = ts.logicalToCoordinate(i + 1);
  return a == null || b == null || b === a ? i : i + (x - a) / (b - a);
}

// distance from point p to segment ab, in pixels
export function segDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const k = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
}

class Overlay {
  constructor(pos, ix, style, drawings) { Object.assign(this, { pos, ix, style, drawings, draft: null, hover: -1, selected: -1, width: 0, bg: "#fff" }); }
  attached({ chart, series, requestUpdate }) { this.chart = chart; this.series = series; this.requestUpdate = requestUpdate; }
  detached() {}
  updateAllViews() {}
  pt(t, p) { return { x: xAt(this.chart, this.ix.toIdx(t)), y: this.series.priceToCoordinate(p) }; }
  box() {
    const p = this.pos, x1 = xAt(this.chart, this.ix.toIdx(p.from)), x2 = xAt(this.chart, this.ix.toIdx(p.to));
    const y = v => v == null ? null : this.series.priceToCoordinate(v);
    // a stop later moved to breakeven keeps the original risk as the zone and shows the moved stop as a line
    const moved = p.slInit != null && p.slInit !== p.sl;
    return { x1, x2: Math.max(x2, x1 + 4), ye: y(p.entry), ys: y(moved ? p.slInit : p.sl), yt: y(p.tp), ym: moved ? y(p.sl) : null };
  }
  // a rectangle as its four edges in pixels
  edges(d) { const a = this.pt(...d.a), b = this.pt(...d.b); return { l: Math.min(a.x, b.x), r: Math.max(a.x, b.x), t: Math.min(a.y, b.y), b: Math.max(a.y, b.y) }; }
  // grab points of a drawing: line ends, the horizontal line's middle, rectangle corners and edge middles
  handles(d) {
    if (d.k === "line") return [{ key: "a", ...this.pt(...d.a) }, { key: "b", ...this.pt(...d.b) }];
    if (d.k === "h") return [{ key: "p", x: this.width / 2, y: this.series.priceToCoordinate(d.p) }];
    if (d.k === "rect") {
      const e = this.edges(d), mx = (e.l + e.r) / 2, my = (e.t + e.b) / 2;
      return [{ key: "lt", x: e.l, y: e.t }, { key: "rt", x: e.r, y: e.t }, { key: "lb", x: e.l, y: e.b }, { key: "rb", x: e.r, y: e.b },
        { key: "l", x: e.l, y: my }, { key: "r", x: e.r, y: my }, { key: "t", x: mx, y: e.t }, { key: "b", x: mx, y: e.b }];
    }
    return [];
  }
  // pixel distance from point q to drawing d (inside a rectangle counts as on it)
  dist(d, q) {
    if (d.k === "h") { const y = this.series.priceToCoordinate(d.p); return y == null ? 1e9 : Math.abs(q.y - y); }
    if (d.k === "line") return segDist(q, this.pt(...d.a), this.pt(...d.b));
    if (d.k === "rect") { const e = this.edges(d); return q.x >= e.l - 4 && q.x <= e.r + 4 && q.y >= e.t - 4 && q.y <= e.b + 4 ? 0 : 1e9; }
    let best = 1e9;
    for (let i = 1; i < d.pts.length; i++) best = Math.min(best, segDist(q, this.pt(...d.pts[i - 1]), this.pt(...d.pts[i])));
    return best;
  }
  paneViews() {
    const self = this;
    return [{ zOrder: () => "bottom", renderer: () => ({ draw(target) {
      const g = self.box(), S = self.style;
      target.useMediaCoordinateSpace(({ context: c, mediaSize }) => {
        self.width = mediaSize.width;
        if (g.x1 != null && g.ye != null) {
          const zone = (yTo, fill) => { if (yTo == null) return; c.fillStyle = fill; c.fillRect(g.x1, Math.min(g.ye, yTo), g.x2 - g.x1, Math.abs(yTo - g.ye)); };
          zone(g.ys, S.stop); zone(g.yt, S.target);
          c.strokeStyle = S.line; c.lineWidth = 1; c.setLineDash([3, 3]);
          c.beginPath(); c.moveTo(g.x1, g.ye + 0.5); c.lineTo(g.x2, g.ye + 0.5); c.stroke(); c.setLineDash([]);
          if (g.ym != null && Math.abs(g.ym - g.ye) > 2) {
            c.strokeStyle = S.slLabel; c.setLineDash([6, 4]);
            c.beginPath(); c.moveTo(g.x1, Math.round(g.ym) + 0.5); c.lineTo(g.x2, Math.round(g.ym) + 0.5); c.stroke(); c.setLineDash([]);
          }
        }
        const all = self.draft ? [...self.drawings, self.draft] : self.drawings;
        all.forEach((d, i) => {
          const hot = i === self.hover || i === self.selected;
          c.strokeStyle = S.ink; c.lineWidth = d.k === "rect" ? 1 : hot ? 2 : 1.5; c.lineCap = "round"; c.lineJoin = "round";
          if (d.k === "h") {
            const y = self.series.priceToCoordinate(d.p); if (y == null) return;
            c.beginPath(); c.moveTo(0, Math.round(y) + 0.5); c.lineTo(mediaSize.width, Math.round(y) + 0.5); c.stroke();
          } else if (d.k === "line") {
            const a = self.pt(...d.a), b = self.pt(...d.b); if (a.x == null || b.x == null) return;
            c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
          } else if (d.k === "rect") {
            const e = self.edges(d); if (e.l == null || isNaN(e.l)) return;
            c.fillStyle = S.inkSoft; c.fillRect(e.l, e.t, e.r - e.l, e.b - e.t);
            if (hot) { c.fillStyle = S.inkSoft; c.fillRect(e.l, e.t, e.r - e.l, e.b - e.t); }
            c.strokeRect(Math.round(e.l) + 0.5, Math.round(e.t) + 0.5, Math.round(e.r - e.l), Math.round(e.b - e.t));
          } else if (d.k === "brush") {
            // a smooth curve through the midpoints of the recorded points
            const q = d.pts.map(([t, p]) => self.pt(t, p)).filter(v => v.x != null && v.y != null);
            if (q.length < 2) return;
            c.beginPath(); c.moveTo(q[0].x, q[0].y);
            for (let j = 1; j < q.length - 1; j++) c.quadraticCurveTo(q[j].x, q[j].y, (q[j].x + q[j + 1].x) / 2, (q[j].y + q[j + 1].y) / 2);
            c.lineTo(q.at(-1).x, q.at(-1).y);
            c.stroke();
          }
          // the selected drawing shows its grab points, like TradingView
          if (i === self.selected) for (const hd of self.handles(d)) {
            if (hd.x == null || hd.y == null) continue;
            c.beginPath(); c.arc(hd.x, hd.y, 4.5, 0, Math.PI * 2);
            c.fillStyle = self.bg; c.fill(); c.lineWidth = 1.5; c.strokeStyle = S.ink; c.stroke();
          }
        });
      });
    } }) }];
  }
}

// mounts into `el`; tools: "cursor" (select, move, reshape) | "line" | "h" | "rect" | "brush" | "erase"
// `size` fixes the chart's pixel size and `theme` its colours (pictures); otherwise it fills `el` and follows the app
export async function mountChart(el, { bars, pos, pair, drawings = [], onDrawings, onToolDone, onSelect, size, theme, fontSize = 11, view }) {
  const { createChart, CandlestickSeries, CrosshairMode, LineStyle } = await load();
  const prec = PRECISION[pair] ?? 2;
  const chart = createChart(el, {
    autoSize: !size, ...size,
    layout: { fontSize, fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif' },
    grid: { vertLines: { visible: false }, horzLines: { visible: false } },
    rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, rightOffset: 8, barSpacing: 9 },
    crosshair: { mode: CrosshairMode.Normal },
  });
  const series = chart.addSeries(CandlestickSeries, {
    priceLineVisible: false, lastValueVisible: false, priceFormat: { type: "price", precision: prec, minMove: 1 / 10 ** prec },
  });
  series.setData(bars);
  const ix = indexer(bars);
  const ov = new Overlay({ ...pos }, ix, THEMES.light, drawings.map(d => ({ ...d })));
  series.attachPrimitive(ov);
  // keep entry, stop and take inside the price scale
  series.applyOptions({ autoscaleInfoProvider: base => {
    const r = base(), ps = [ov.pos.entry, ov.pos.sl, ov.pos.slInit, ov.pos.tp].filter(v => v != null);
    if (!r || !ps.length) return r;
    return { ...r, priceRange: { minValue: Math.min(r.priceRange.minValue, ...ps), maxValue: Math.max(r.priceRange.maxValue, ...ps) } };
  } });
  // price labels on the axis only, like TradingView's position tool
  const label = (price, color, text = "#ffffff") => price == null ? null : series.createPriceLine({ price, color, lineVisible: false, axisLabelVisible: true, axisLabelColor: color, axisLabelTextColor: text, title: "" });
  let labels = [];
  const drawLabels = () => {
    const S = ov.style;
    labels.forEach(l => l && series.removePriceLine(l));
    labels = [label(ov.pos.tp, S.tpLabel), label(ov.pos.entry, S.entryLabel, S.entryText), label(ov.pos.slInit ?? ov.pos.sl, S.slLabel)];
  };
  // colours follow the app theme; the background is the panel's own colour
  function applyTheme() {
    const S = THEMES[theme || (isDark() ? "dark" : "light")];
    ov.style = S; ov.bg = getComputedStyle(el).backgroundColor;
    chart.applyOptions({ layout: { background: { type: "solid", color: getComputedStyle(el).backgroundColor }, textColor: S.text },
      crosshair: { vertLine: { color: S.cross, style: LineStyle.Dashed, labelBackgroundColor: S.crossLabel }, horzLine: { color: S.cross, style: LineStyle.Dashed, labelBackgroundColor: S.crossLabel } } });
    series.applyOptions({ upColor: S.up, downColor: S.down, borderUpColor: S.outline, borderDownColor: S.outline, wickUpColor: S.wick, wickDownColor: S.wick });
    drawLabels(); ov.requestUpdate?.();
  }
  applyTheme();
  const themeObs = new MutationObserver(applyTheme);
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const osTheme = matchMedia("(prefers-color-scheme: dark)");
  osTheme.addEventListener("change", applyTheme);
  // frame the trade: some bars before open and after close
  const i1 = ix.toIdx(pos.from), i2 = ix.toIdx(pos.to), pad = Math.max(12, (i2 - i1) * 0.8);
  const left = view?.left ?? pad * 2, right = view?.right ?? pad;
  // autoSize scrolls to the last bar once the width is known, so frame again after the first resize
  const frame = () => chart.timeScale().setVisibleLogicalRange({ from: i1 - left, to: i2 + right });
  frame();
  const onSize = () => { frame(); chart.timeScale().unsubscribeSizeChange(onSize); };
  chart.timeScale().subscribeSizeChange(onSize);
  setTimeout(frame, 60);

  // ---------- drawing and editing ----------
  // cursor mode: click a drawing to select it, drag it to move, drag a grab point to reshape it;
  // clicking empty chart deselects and pans as usual
  let tool = "cursor", drawing = false, drag = null;
  const local = e => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const priceAt = y => +series.coordinateToPrice(y).toFixed(prec + 2);
  const toTP = q => [ix.toTime(idxAt(chart, q.x)), priceAt(q.y)];
  const commit = () => onDrawings?.(ov.drawings.map(d => ({ ...d })));
  const lock = on => chart.applyOptions({ handleScroll: !on, handleScale: !on });
  const nearest = q => {
    let best = -1, bd = 7;
    ov.drawings.forEach((d, i) => { const dd = ov.dist(d, q); if (dd < bd) { bd = dd; best = i; } });
    return best;
  };
  const handleAt = q => ov.selected < 0 ? null : ov.handles(ov.drawings[ov.selected]).find(hd => hd.x != null && Math.hypot(q.x - hd.x, q.y - hd.y) <= 7) || null;
  // on a touch screen a finger drawing or dragging a shape must not scroll the page or pan the chart
  const touch = () => { el.style.touchAction = tool !== "cursor" || ov.selected >= 0 ? "none" : ""; };
  const select = i => { const was = ov.selected; ov.selected = i; ov.requestUpdate(); touch(); if ((was >= 0) !== (i >= 0)) onSelect?.(i >= 0); };
  const HCURSOR = { a: "move", b: "move", p: "ns-resize", lt: "nwse-resize", rb: "nwse-resize", rt: "nesw-resize", lb: "nesw-resize", l: "ew-resize", r: "ew-resize", t: "ns-resize" };
  const cursorFor = hd => hd.key === "b" && ov.drawings[ov.selected]?.k === "rect" ? "ns-resize" : HCURSOR[hd.key] || "move";
  function setTool(t) {
    tool = t; ov.hover = -1; if (t !== "cursor") select(-1); ov.requestUpdate(); touch();
    lock(t !== "cursor");
    el.style.cursor = t === "cursor" ? "" : t === "erase" ? "not-allowed" : "crosshair";
  }
  const clone = d => JSON.parse(JSON.stringify(d));
  function reshape(d, o, key, q, start) {
    if (key === "move") {
      const dIdx = idxAt(chart, q.x) - idxAt(chart, start.x), dP = priceAt(q.y) - priceAt(start.y);
      const shift = ([t, p]) => [ix.toTime(ix.toIdx(t) + dIdx), +(p + dP).toFixed(prec + 2)];
      if (d.k === "h") d.p = +(o.p + dP).toFixed(prec + 2);
      else if (d.k === "brush") d.pts = o.pts.map(shift);
      else { d.a = shift(o.a); d.b = shift(o.b); }
    } else if (d.k === "line") d[key] = toTP(q);
    else if (d.k === "h") d.p = priceAt(q.y);
    else if (d.k === "rect") {
      let T1 = Math.min(o.a[0], o.b[0]), T2 = Math.max(o.a[0], o.b[0]), P1 = Math.max(o.a[1], o.b[1]), P2 = Math.min(o.a[1], o.b[1]);
      const [t, p] = toTP(q);
      if (key.includes("l")) T1 = t; if (key.includes("r")) T2 = t;
      if (key.includes("t")) P1 = p; if (key.includes("b")) P2 = p;
      d.a = [T1, P1]; d.b = [T2, P2];
    }
  }
  const onDown = e => {
    const q = local(e);
    if (tool === "cursor") {
      const hd = handleAt(q), i = hd ? ov.selected : nearest(q);
      if (i < 0) { if (ov.selected >= 0) select(-1); return; } // empty chart: deselect, let the chart pan
      e.preventDefault(); e.stopPropagation();
      select(i);
      drag = { i, key: hd ? hd.key : "move", start: q, orig: clone(ov.drawings[i]), moved: false };
      lock(true); try { el.setPointerCapture(e.pointerId); } catch {}
      return;
    }
    e.preventDefault(); e.stopPropagation();
    if (tool === "erase") {
      const i = nearest(q);
      if (i >= 0) { ov.drawings.splice(i, 1); ov.hover = -1; select(-1); commit(); }
      return;
    }
    const tp = toTP(q);
    if (tool === "h") { ov.drawings.push({ k: "h", p: tp[1] }); setTool("cursor"); select(ov.drawings.length - 1); commit(); onToolDone?.(); return; }
    drawing = true; try { el.setPointerCapture(e.pointerId); } catch {}
    ov.draft = tool === "brush" ? { k: "brush", pts: [tp] } : { k: tool, a: tp, b: tp };
  };
  const onMove = e => {
    const q = local(e);
    if (drag) {
      if (Math.hypot(q.x - drag.start.x, q.y - drag.start.y) > 2) drag.moved = true;
      if (drag.moved) { reshape(ov.drawings[drag.i], drag.orig, drag.key, q, drag.start); ov.requestUpdate(); }
      return;
    }
    if (tool === "cursor") {
      const hd = handleAt(q), i = hd ? ov.selected : nearest(q);
      el.style.cursor = hd ? cursorFor(hd) : i >= 0 ? "pointer" : "";
      if (i !== ov.hover) { ov.hover = i; ov.requestUpdate(); }
      return;
    }
    if (tool === "erase") { const i = nearest(q); if (i !== ov.hover) { ov.hover = i; ov.requestUpdate(); } return; }
    if (!drawing) return;
    if (ov.draft.k === "brush") {
      const coalesced = e.getCoalescedEvents?.() || [];
      for (const ev of coalesced.length ? coalesced : [e]) {
        const p = local(ev), pl = ov.pt(...ov.draft.pts.at(-1));
        if (Math.hypot(p.x - pl.x, p.y - pl.y) >= 1.5) ov.draft.pts.push(toTP(p));
      }
    } else ov.draft.b = toTP(q);
    ov.requestUpdate();
  };
  const onUp = () => {
    if (drag) { const moved = drag.moved; drag = null; lock(false); if (moved) commit(); return; }
    if (!drawing) return;
    drawing = false;
    const d = ov.draft; ov.draft = null;
    const tiny = d.k === "brush" ? d.pts.length < 2 : (() => { const a = ov.pt(...d.a), b = ov.pt(...d.b); return Math.hypot(a.x - b.x, a.y - b.y) < 4; })();
    if (!tiny) { ov.drawings.push(d); commit(); }
    if (tool !== "brush") { setTool("cursor"); if (!tiny) select(ov.drawings.length - 1); onToolDone?.(); }
    ov.requestUpdate();
  };
  el.addEventListener("pointerdown", onDown, true);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onUp);
  el.geometry = () => ov.box(); // for checks in the browser console
  el.drawState = () => ({ drawings: ov.drawings, selected: ov.selected, handles: ov.selected < 0 ? [] : ov.handles(ov.drawings[ov.selected]) });

  return {
    setTool,
    clear: () => { ov.drawings = []; select(-1); commit(); },
    undo: () => { if (!ov.drawings.length) return false; ov.drawings.pop(); ov.hover = -1; select(-1); commit(); return true; },
    deleteSelected: () => { if (ov.selected < 0) return false; ov.drawings.splice(ov.selected, 1); ov.hover = -1; select(-1); commit(); return true; },
    shot: () => chart.takeScreenshot(),
    deselect: () => { if (ov.selected < 0) return false; select(-1); return true; },
    destroy: () => { themeObs.disconnect(); osTheme.removeEventListener("change", applyTheme); chart.remove(); },
  };
}

// a fixed-size light picture of the position, for screenshot slots the trader never filled;
// `title` is written in the top-left corner, like TradingView's symbol line
export async function drawShot({ bars, pos, pair, title, view, width = 1600, height = 900 }) {
  const el = document.createElement("div");
  el.style.cssText = `position: fixed; left: ${-width - 50}px; top: 0; width: ${width}px; height: ${height}px; background: #ffffff; pointer-events: none`;
  document.body.append(el);
  let c;
  try {
    c = await mountChart(el, { bars, pos, pair, size: { width, height }, theme: "light", fontSize: 14, view });
    await new Promise(r => setTimeout(r, 120));
    const canvas = c.shot(), g = canvas.getContext("2d"), k = canvas.width / width;
    if (title) {
      g.font = `700 ${Math.round(18 * k)}px -apple-system, "Segoe UI", Roboto, sans-serif`; g.textBaseline = "top";
      g.fillStyle = "rgba(255, 255, 255, 0.85)"; g.fillRect(0, 0, g.measureText(title).width + 32 * k, 44 * k);
      g.fillStyle = "#131722"; g.fillText(title, 16 * k, 14 * k);
    }
    return await new Promise((ok, bad) => canvas.toBlob(b => b ? ok(b) : bad(new Error("Could not draw the picture")), "image/png"));
  } finally { c?.destroy(); el.remove(); }
}
