import { test } from "node:test";
import assert from "node:assert/strict";
import { step } from "../app/js/charts.js";

const lines = span => Math.floor(span / step(span)) + 1;

test("an axis gets a handful of grid lines at any scale (a huge profit froze the Dashboard)", () => {
  for (const span of [0.3, 1, 5, 12.5, 37, 100, 480, 1e4, 1e9, 3.7e15]) {
    const n = lines(span);
    assert.ok(n >= 2 && n <= 6, `${span}% spans ${n} lines with step ${step(span)}`);
  }
});

test("steps stay round numbers", () => {
  assert.equal(step(5), 2);
  assert.equal(step(10), 2.5);
  assert.equal(step(37), 10);
  assert.equal(step(1e9), 250000000);
});

test("nothing to scale gives a harmless step", () => {
  assert.equal(step(0), 1);
  assert.equal(step(NaN), 1);
  assert.equal(step(Infinity), 1);
});
