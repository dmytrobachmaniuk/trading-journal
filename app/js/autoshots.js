// Fills empty screenshot slots with pictures drawn from real candles (spec 006). Only empty slots are
// written, and every picture is marked `generated` so it is never taken for a real screenshot.
import { saveShot, saveTrade, getKeys } from "./db.js";
import { getCandles } from "./candles.js";
import { compress } from "./images.js";
import { plan, shotSpec, emptySlots } from "./shotplan.js";

export { plan };

async function picture(t, slot, keys) {
  const now = Math.floor(Date.now() / 1000) - new Date().getTimezoneOffset() * 60;
  const s = shotSpec(t, slot, now);
  let bars = await getCandles({ pair: t.pair, tf: s.tf, from: s.load.from, to: s.load.to, keys, near: t.entry });
  if (s.idea) bars = bars.filter(b => b.time <= s.from);
  if (bars.length < 10) throw new Error(`no ${s.tf} candles`);
  const { drawShot } = await import("./chart.js");
  const blob = await drawShot({ bars, view: s.view, pair: t.pair, title: s.title,
    pos: { entry: t.entry, sl: t.sl, slInit: t.slInit, tp: t.tp, from: s.from, to: s.to } });
  return { ...(await compress(blob)), generated: true };
}

// onStep(text) reports progress; returns { drawn, failed: [text] }
export async function fillShots(trades, onStep) {
  const keys = await getKeys(), { todo } = plan(trades), failed = [];
  let drawn = 0;
  for (const [i, t] of todo.entries()) {
    const shots = { ...t.shots };
    let here = 0;
    for (const slot of emptySlots(t)) {
      onStep?.(`${i + 1} / ${todo.length} · ${t.pair} ${t.open} · ${slot}`);
      try { await saveShot(t.id, slot, await picture(t, slot, keys)); shots[slot] = true; drawn++; here++; }
      catch (e) { failed.push(`${t.pair} ${t.open} ${slot}: ${e.message}`); }
    }
    if (here) await saveTrade({ ...t, shots });
  }
  return { drawn, failed };
}
