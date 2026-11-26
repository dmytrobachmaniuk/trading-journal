import { test } from "node:test";
import assert from "node:assert/strict";
import { plan, shotSpec, emptySlots, hasPosition, UP } from "../app/js/shotplan.js";
import { wallToSec, TF_MIN } from "../app/js/candles.js";

const pos = { pair: "XAU", open: "2026-02-18", entry: 4927.15, sl: 4906.46, tp: 4970.21, openAt: "2026-02-18T14:20", closeAt: "2026-02-18T16:30", tf: "M15" };

test("only trades with a position and an empty slot are drawn", () => {
  const trades = [
    { id: "full", ...pos, shots: { exit: true, htf: true, ltf: true } },
    { id: "two", ...pos, shots: { exit: true } },
    { id: "noPos", pair: "XAU", open: "2026-02-18", shots: {} },
    { id: "falseFlags", ...pos, shots: { exit: false, htf: false, ltf: false } },
  ];
  const { todo, noPosition } = plan(trades);
  assert.deepEqual(todo.map(t => t.id), ["two", "falseFlags"]);
  assert.deepEqual(noPosition.map(t => t.id), ["noPos"]);
  assert.deepEqual(emptySlots(trades[1]), ["htf", "ltf"]);
  assert.deepEqual(emptySlots(trades[3]), ["exit", "htf", "ltf"], "a false flag counts as empty");
});

test("a position needs an entry and a stop or a take", () => {
  assert.equal(hasPosition({ ...pos, sl: null }), true);
  assert.equal(hasPosition({ ...pos, sl: null, tp: null }), false);
  assert.equal(hasPosition({ ...pos, entry: null }), false);
  assert.equal(hasPosition({ ...pos, entry: 0 }), true, "an entry of 0 is still a price");
});

test("exit is the trade's own timeframe, then one and two steps up", () => {
  const now = wallToSec("2026-11-05T12:00");
  assert.equal(shotSpec(pos, "exit", now).tf, "M15");
  assert.equal(shotSpec(pos, "ltf", now).tf, "H4");
  assert.equal(shotSpec(pos, "htf", now).tf, "H1");
  assert.equal(shotSpec({ ...pos, tf: "H1" }, "htf", now).tf, "H4");
  assert.equal(shotSpec({ ...pos, tf: "H1" }, "ltf", now).tf, "D1");
  assert.equal(shotSpec({ ...pos, tf: null }, "exit", now).tf, "M15", "no timeframe falls back to M15");
  for (const tf of Object.keys(UP)) assert.ok(TF_MIN[UP[tf]] > TF_MIN[tf]);
});

test("the window loads context before the open and never asks for the future", () => {
  const now = wallToSec("2026-02-18T17:00"), s = shotSpec(pos, "exit", now);
  assert.equal(s.from, wallToSec("2026-02-18T14:20"));
  assert.equal(s.load.from, s.from - 120 * 15 * 60);
  assert.equal(s.load.to, now, "a trade closed 30 minutes ago loads up to now, not 60 bars past the close");
  assert.ok(s.load.to <= now);
});

test("ideas stop at the open; the exit shows what came after", () => {
  const now = wallToSec("2026-11-05T12:00");
  const idea = shotSpec(pos, "ltf", now), exit = shotSpec(pos, "exit", now);
  assert.equal(idea.idea, true);
  assert.equal(exit.idea, false);
  assert.ok(exit.view.right >= 15);
  assert.match(exit.title, /^XAU · M15 · 2026-02-18 14:20 · exit · drawn by Space$/);
  assert.match(idea.title, /· idea ·/);
});

test("a trade without times is framed on its day", () => {
  const s = shotSpec({ pair: "EURUSD", open: "2026-03-12", entry: 1.15, sl: 1.16, tf: "M15" }, "exit", wallToSec("2026-11-05T12:00"));
  assert.equal(s.from, wallToSec("2026-03-12T08:00"));
  assert.equal(s.to, wallToSec("2026-03-12T20:00"));
});
