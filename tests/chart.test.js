import { test } from "node:test";
import assert from "node:assert/strict";
import { indexer, xAt, idxAt, segDist } from "../app/js/chart.js";

// hourly bars with a weekend gap after the third one
const H = 3600, bars = [0, H, 2 * H, 50 * H, 51 * H].map(time => ({ time }));
// a time scale like Lightweight Charts': whole indexes only, 10 px per bar
const chart = { timeScale: () => ({ logicalToCoordinate: i => Number.isInteger(i) ? i * 10 : null, coordinateToLogical: x => Math.round(x / 10) }) };

test("times map to fractional bar indexes and back, across a gap", () => {
  const ix = indexer(bars);
  assert.equal(ix.toIdx(H), 1);
  assert.equal(ix.toIdx(1.5 * H), 1.5);
  assert.equal(ix.toIdx(26 * H), 2.5, "half way through the weekend gap is half way between its bars");
  assert.equal(ix.toTime(2.5), 26 * H);
  for (const t of [0, 0.25 * H, 30 * H, 51 * H]) assert.equal(ix.toTime(ix.toIdx(t)), t);
});

test("outside the data the step of the first two bars extrapolates", () => {
  const ix = indexer(bars);
  assert.equal(ix.toIdx(-2 * H), -2);
  assert.equal(ix.toIdx(53 * H), 6);
  assert.equal(ix.toTime(6), 53 * H);
});

test("pixels between bars stay fractional (a brush does not snap into steps)", () => {
  assert.equal(xAt(chart, 1.5), 15);
  assert.equal(idxAt(chart, 13), 1.3);
  assert.equal(idxAt(chart, 17), 1.7);
  for (const x of [0, 4, 23, 31]) assert.ok(Math.abs(xAt(chart, idxAt(chart, x)) - x) < 1e-9);
});

test("distance from a point to a segment", () => {
  const a = { x: 0, y: 0 }, b = { x: 10, y: 0 };
  assert.equal(segDist({ x: 5, y: 3 }, a, b), 3);
  assert.equal(segDist({ x: -4, y: 3 }, a, b), 5, "beyond an end it is the distance to that end");
  assert.equal(segDist({ x: 2, y: 2 }, a, a), Math.hypot(2, 2), "a zero-length segment is a point");
});
