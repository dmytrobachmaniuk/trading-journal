import { test } from "node:test";
import assert from "node:assert/strict";
import { pct, rr, rrFixed, money, tone, range, daysLabel, dayMon, fullDate, monthLabel } from "../app/js/ui.js";

const M = "−"; // the typographic minus the journal shows

test("percent, R and money carry a sign and a real minus", () => {
  assert.equal(pct(1.1), "+1.10%");
  assert.equal(pct(-1), `${M}1.00%`);
  assert.equal(pct(0), "0.00%");
  assert.equal(pct(-0.001), "0.00%", "a rounding crumb is not a loss");
  assert.equal(rr(2), "+2 R");
  assert.equal(rr(-1), `${M}1 R`);
  assert.equal(rr(1.857), "+1.86 R");
  assert.equal(rrFixed(1.5), "+1.50");
  assert.equal(money(5601), "$5,601.00");
  assert.equal(money(-55.5), `${M}$55.50`);
  assert.equal(money(55.5, true), "+$55.50");
});

test("tone follows the rounded value", () => {
  assert.equal(tone(0.004), "be");
  assert.equal(tone(0.01), "profit");
  assert.equal(tone(-2), "loss");
});

test("dates read like the journal", () => {
  assert.equal(dayMon("2026-11-04"), "4 Nov");
  assert.equal(fullDate("2026-03-05"), "5 Mar 2026");
  assert.equal(range("2026-11-03", "2026-11-04"), "3 → 4 Nov");
  assert.equal(range("2026-10-30", "2026-11-02"), "30 Oct → 2 Nov");
  assert.equal(range("2025-11-30", "2026-11-02"), "30 Nov → 2 Nov", "the same month a year later is not the same month");
  assert.equal(range("2026-11-04", null), "4 Nov");
  assert.equal(range("2026-11-04", "2026-11-04"), "4 Nov");
  assert.equal(daysLabel(0), "same day");
  assert.equal(daysLabel(1), "1 day");
  assert.equal(daysLabel(3), "3 days");
  const y = new Date().getFullYear();
  assert.equal(monthLabel(`${y}-03`), "March");
  assert.equal(monthLabel(`${y - 1}-03`), `March ${y - 1}`);
});
