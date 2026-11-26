import { test } from "node:test";
import assert from "node:assert/strict";
import { byColour, byCandles, levelsFor } from "../app/js/levels.js";

const pos = { entry: 3535, upper: 3575, lower: 3455 };

test("default TradingView colours decide the direction", () => {
  assert.equal(byColour({ upperColor: "green", lowerColor: "red" }), "long");
  assert.equal(byColour({ upperColor: "red", lowerColor: "teal" }), "short");
  assert.equal(byColour({ upperColor: "blue", lowerColor: "grey" }), null, "custom colours stay undecided");
});

test("the edge the candles touch first plus the result decide the rest", () => {
  const bars = [{ time: 0, high: 3600, low: 3400 }, { time: 10, high: 3540, low: 3500 }, { time: 20, high: 3545, low: 3450 }, { time: 30, high: 3580, low: 3500 }];
  assert.equal(byCandles(pos, bars, 10, "win"), "short");
  assert.equal(byCandles(pos, bars, 10, "lose"), "long");
  assert.equal(byCandles(pos, bars, 10, "be"), null);
  assert.equal(byCandles(pos, [{ time: 10, high: 3600, low: 3400 }], 10, "win"), null, "both edges in one candle");
  assert.deepEqual(levelsFor("short", pos), { tp: 3455, sl: 3575 });
});
