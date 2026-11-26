// Which edge of a drawn position is the take and which the stop, decided by a script, not by the model.
const TARGET = ["green", "teal"], STOP = ["red", "pink", "orange"];

// v: { entry, upper, lower, upperColor, lowerColor, sl, tp } as read from a screenshot.
// Colours win when they are the TradingView defaults; otherwise null (undecided).
export function byColour(v) {
  const up = v.upperColor, lo = v.lowerColor;
  if (TARGET.includes(up) && STOP.includes(lo)) return "long";
  if (STOP.includes(up) && TARGET.includes(lo)) return "short";
  if (TARGET.includes(up) && !TARGET.includes(lo)) return "long";
  if (TARGET.includes(lo) && !TARGET.includes(up)) return "short";
  if (STOP.includes(up) && !STOP.includes(lo)) return "short";
  if (STOP.includes(lo) && !STOP.includes(up)) return "long";
  return null;
}

// The candles after the open say which edge was touched first; the trade's result says
// whether that edge was the take (win) or the stop (loss). bars: [{time, high, low}], from: open in seconds.
export function byCandles({ upper, lower }, bars, from, result) {
  if (upper == null || lower == null || (result !== "win" && result !== "lose")) return null;
  for (const b of bars) {
    if (b.time < from) continue;
    const hitUp = b.high >= upper, hitLo = b.low <= lower;
    if (hitUp && hitLo) return null; // both inside one candle: cannot tell
    if (hitUp) return result === "win" ? "long" : "short";
    if (hitLo) return result === "win" ? "short" : "long";
  }
  return null;
}

export const levelsFor = (dir, { upper, lower }) => dir === "long" ? { tp: upper, sl: lower } : { tp: lower, sl: upper };
