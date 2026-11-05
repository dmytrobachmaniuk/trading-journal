// Fills empty screenshot slots with pictures drawn from real candles (spec 006). Only empty slots are
// written, and every picture is marked `generated` so it is never taken for a real screenshot.
import { SLOTS, saveShot, saveTrade, getKeys } from "./db.js";
import { getCandles, wallToSec, TF_MIN } from "./candles.js";
import { compress } from "./images.js";

const UP = { M1: "M5", M5: "M15", M15: "H1", M30: "H4", H1: "H4", H4: "D1", D1: "W1" };
const hasPosition = t => t.pair && t.open && t.entry != null && (t.sl != null || t.tp != null);
const empty = t => SLOTS.filter(s => !t.shots?.[s]);

// trades the run would touch, and the incomplete ones it cannot (no position yet)
export function plan(trades) {
  const open = trades.filter(t => empty(t).length);
  return { todo: open.filter(hasPosition), noPosition: open.filter(t => !hasPosition(t)) };
}

// exit: the whole trade on its timeframe; ltf / htf: the moment of entry on its timeframe and one up,
// candles up to the open and the position projected over empty space
async function picture(t, slot, keys) {
  const base = TF_MIN[t.tf] ? t.tf : "M15", tf = slot === "htf" ? UP[base] || base : base, step = TF_MIN[tf] * 60;
  const from = wallToSec(t.openAt || t.open + "T08:00"), to = wallToSec(t.closeAt || (t.close || t.open) + "T20:00");
  const now = Math.floor(Date.now() / 1000) - new Date().getTimezoneOffset() * 60;
  let bars = await getCandles({ pair: t.pair, tf, from: from - 120 * step, to: Math.min(to + 60 * step, now), keys, near: t.entry });
  if (slot !== "exit") bars = bars.filter(b => b.time <= from);
  if (bars.length < 10) throw new Error(`no ${tf} candles`);
  const { drawShot } = await import("./chart.js");
  const label = { exit: "exit", htf: "idea", ltf: "idea" }[slot];
  // about 90 candles of context before the open; the exit view also shows a little of what came after
  const dur = (to - from) / step, view = slot === "exit" ? { left: 90, right: Math.max(15, dur * 0.4) } : { left: 90, right: 10 };
  const blob = await drawShot({ bars, view, pair: t.pair, pos: { entry: t.entry, sl: t.sl, slInit: t.slInit, tp: t.tp, from, to },
    title: `${t.pair} · ${tf} · ${(t.openAt || t.open).replace("T", " ")} · ${label} · drawn by Space` });
  return { ...(await compress(blob)), generated: true };
}

// onStep(text) reports progress; returns { drawn, failed: [text] }
export async function fillShots(trades, onStep) {
  const keys = await getKeys(), { todo } = plan(trades), failed = [];
  let drawn = 0;
  for (const [i, t] of todo.entries()) {
    const shots = { ...t.shots };
    for (const slot of empty(t)) {
      onStep?.(`${i + 1} / ${todo.length} · ${t.pair} ${t.open} · ${slot}`);
      try { await saveShot(t.id, slot, await picture(t, slot, keys)); shots[slot] = true; drawn++; }
      catch (e) { failed.push(`${t.pair} ${t.open} ${slot}: ${e.message}`); }
    }
    if (Object.keys(shots).length !== Object.keys(t.shots || {}).length) await saveTrade({ ...t, shots });
  }
  return { drawn, failed };
}
