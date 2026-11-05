import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  numberTrades, enrich, days, filterTrades, stats, byMonth, byKey, byDay, equity,
  balance, periodRange, monthsBetween,
} from "../app/js/calc.js";

const snap = JSON.parse(readFileSync(new URL("./fixtures/notion-snapshot.json", import.meta.url)));
const accounts = { fp: { id: "fp", name: "Funding Pips", startEquity: 5000, risk: 1, payouts: [] } };
// createdAt follows Notion order so same-day ties keep the Notion sequence
const trades = snap.trades.map(([no, open, close, acc, dir, pair, result, rr, risk], i) => ({
  id: "t" + i, accountId: acc ? "fp" : null, open, close, dir, pair, result, rr, risk,
  createdAt: no * 1000 + i,
}));
const rich = enrich(trades, accounts);
const fp = rich.filter(t => t.accountId === "fp");

test("numbers are 1..N by open date then createdAt, no gaps", () => {
  const nums = rich.map(t => t.n).sort((a, b) => a - b);
  assert.deepEqual(nums, Array.from({ length: 77 }, (_, i) => i + 1));
  const first = rich.find(t => t.n === 1);
  assert.equal(first.open, "2026-02-04");
  const last = rich.find(t => t.n === 77);
  assert.equal(last.open, "2026-09-18");
});

test("inserting an earlier trade shifts later numbers", () => {
  const extra = { id: "x", accountId: "fp", open: "2026-02-03", close: null, rr: 1, risk: 1, result: "win", createdAt: 9e12 };
  const n = numberTrades([...trades, extra]);
  assert.equal(n.get("x"), 1);
  assert.equal(n.get(rich.find(t => t.n === 1).id), 2);
});

test("profit and days", () => {
  const t = enrich([{ id: "a", accountId: "fp", open: "2026-09-11", close: null, rr: 1.1, risk: 1, result: "win", createdAt: 1 }], accounts)[0];
  assert.equal(t.profitPct, 1.1);
  assert.equal(t.profitMoney, 55);
  assert.equal(days("2026-09-18", "2026-09-21"), 3);
  assert.equal(days("2026-09-18", null), 0);
});

test("Funding Pips totals match Notion", () => {
  const s = stats(fp);
  assert.equal(s.count, 51);
  assert.equal(s.wins, 21);
  assert.equal(s.losses, 24);
  assert.equal(s.be, 6);
  assert.equal(Math.round(s.winRatio * 100), 47);
  assert.equal(s.netPct.toFixed(2), "12.02");
  assert.equal(s.netMoney.toFixed(2), "601.00");
  assert.equal(s.avgWinRR.toFixed(2), "1.74");
  assert.equal(balance(accounts.fp, fp), 5601);
});

test("a real dollar result overrides RR × risk", () => {
  const t = enrich([{ id: "p", accountId: "fp", open: "2026-11-02", close: "2026-11-04", rr: 1.7, risk: 1, result: "win", pnl: 85.02, createdAt: 1 }], accounts)[0];
  assert.equal(t.profitMoney, 85.02);
  assert.equal(+t.profitPct.toFixed(4), 1.7004);
  assert.equal(balance(accounts.fp, [t]), 5085.02);
});

test("balance subtracts payouts", () => {
  assert.equal(balance({ ...accounts.fp, payouts: [{ date: "2026-10-01", amount: 100 }] }, fp), 5501);
});

test("max drawdown is peak to trough of cumulative profit", () => {
  const mk = (rr, i) => ({ id: "d" + i, open: `2026-01-${String(i + 1).padStart(2, "0")}`, rr, risk: 1, result: rr > 0 ? "win" : "lose", createdAt: i });
  const s = stats(enrich([2, -1, -1.5, 3, -4, 1].map(mk), {}));
  // curve 2,1,-0.5,2.5,-1.5,-0.5 → peak 2.5, trough -1.5
  assert.equal(s.maxDD, 4);
});

test("month groups match Notion month sums", () => {
  const m = Object.fromEntries(byMonth(fp).map(g => [g.key, +g.sumPct.toFixed(2)]));
  assert.equal(m["2026-09"], -0.2);
  assert.equal(m["2026-08"], 5.42);
  assert.equal(m["2026-05"], -4);
});

test("byMonth fills empty months with zero", () => {
  const g = byMonth([
    { open: "2026-01-05", profitPct: 1, rr: 1, risk: 1 },
    { open: "2026-03-05", profitPct: 2, rr: 2, risk: 1 },
  ], { fill: true });
  assert.deepEqual(g.map(x => x.key), ["2026-01", "2026-02", "2026-03"]);
  assert.equal(g[1].sumPct, 0);
});

test("filters by period, account, pair, direction, result", () => {
  const sep = filterTrades(rich, { from: "2026-09-01", to: "2026-09-30" });
  assert.equal(sep.length, 10);
  assert.equal(filterTrades(rich, { pair: "XAU", dir: "long", result: "win" }).length > 0, true);
  assert.equal(filterTrades(rich, { accountId: "none" }).length, 26);
});

test("period ranges", () => {
  const now = new Date("2026-11-04T12:00:00");
  assert.deepEqual(periodRange("month", now), { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(periodRange("quarter", now), { from: "2026-10-01", to: "2026-12-31" });
  assert.deepEqual(periodRange("week", now), { from: "2026-11-02", to: "2026-11-08" });
  assert.equal(monthsBetween("2026-02-04", "2026-09-18"), 8);
});

test("equity curve, byKey, byDay", () => {
  const e = equity(fp);
  assert.equal(e.length, 51);
  assert.equal(e.at(-1).y.toFixed(2), "12.02");
  const pairs = byKey(fp, t => t.pair || "—");
  assert.ok(pairs.find(p => p.key === "XAU").count > 0);
  const d = byDay(fp);
  assert.equal(+d.get("2026-09-01").toFixed(2), 2.7);
});

test("500 trades recompute fast", () => {
  const many = Array.from({ length: 500 }, (_, i) => ({ ...trades[i % 77], id: "m" + i, createdAt: i }));
  const t0 = performance.now();
  const r = enrich(many, accounts);
  stats(r); byMonth(r); equity(r); byKey(r, t => t.pair); byDay(r);
  assert.ok(performance.now() - t0 < 50);
});
