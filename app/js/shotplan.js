// What a drawn screenshot shows (spec 006), kept free of Firebase and the DOM so it can be tested.
import { wallToSec, TF_MIN } from "./candles.js";

export const SLOTS = ["exit", "htf", "ltf"];
// the "higher timeframe" idea picture is one step up from the trade's own
export const UP = { M1: "M5", M5: "M15", M15: "H1", M30: "H4", H1: "H4", H4: "D1", D1: "W1" };
// slots: the trade on its own timeframe, then one and two steps up
export const slotTf = (tf, slot) => !TF_MIN[tf] ? null : slot === "exit" ? tf : slot === "htf" ? UP[tf] || tf : UP[UP[tf] || tf] || UP[tf] || tf;
const FALLBACK = { exit: "Entry TF", htf: "Higher TF", ltf: "Higher TF +2" };
export const slotTitle = (slot, tf) => { const t = slotTf(tf, slot); return !t ? FALLBACK[slot] : slot === "exit" ? `${t} · entry` : t; };
export const hasPosition = t => !!(t.pair && t.open && t.entry != null && (t.sl != null || t.tp != null));
export const emptySlots = t => SLOTS.filter(s => !t.shots?.[s]);

// trades the run would touch, and the incomplete ones it cannot (no position yet)
export function plan(trades) {
  const open = trades.filter(t => emptySlots(t).length);
  return { todo: open.filter(hasPosition), noPosition: open.filter(t => !hasPosition(t)) };
}

// exit: the whole trade on its timeframe; htf / ltf: the moment of entry one and two timeframes up,
// candles up to the open and the position projected over empty space. `now` is wall-clock seconds.
export function shotSpec(t, slot, now) {
  const base = TF_MIN[t.tf] ? t.tf : "M15", tf = slotTf(base, slot), step = TF_MIN[tf] * 60;
  const from = wallToSec(t.openAt || t.open + "T08:00"), to = wallToSec(t.closeAt || (t.close || t.open) + "T20:00");
  const dur = (to - from) / step;
  return {
    tf, from, to, idea: slot !== "exit",
    load: { from: from - 120 * step, to: Math.min(to + 60 * step, now) },
    // about 90 candles of context before the open; the exit view also shows a little of what came after
    view: slot === "exit" ? { left: 90, right: Math.max(15, dur * 0.4) } : { left: 90, right: 10 },
    title: `${t.pair} · ${tf} · ${(t.openAt || t.open).replace("T", " ")} · ${slot === "exit" ? "exit" : "idea"} · drawn by Space`,
  };
}
