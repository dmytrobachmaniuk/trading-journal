import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

// candle times are the broker's wall clock; pin the zone so conversions are checkable
process.env.TZ = "Europe/Kiev";
const { wallToSec, secToWall, capitalEpic, sourceFor, getCandles, TF_MIN } = await import("../app/js/candles.js");

const keys = { capKey: "k", capEmail: "e@x", capPass: "p" };
let calls;
const json = (status, body, headers = {}) => ({ ok: status < 400, status, headers: { get: k => headers[k] }, json: async () => body });

// a Capital.com stand-in: sessions per host, prices for whatever window is asked
function capital({ demoAccount = true, expireOnce = false, refuse = 0 } = {}) {
  let expired = expireOnce;
  globalThis.fetch = async (url, init = {}) => {
    calls.push(url);
    if (url.endsWith("/session")) {
      if (refuse-- > 0) return json(429, { errorCode: "error.too-many.requests" });
      if (!demoAccount && url.includes("demo-api")) return json(400, { errorCode: "error.null.accountId" });
      return json(200, {}, { CST: "cst", "X-SECURITY-TOKEN": "tok" });
    }
    if (expired) { expired = false; return json(401, { errorCode: "error.invalid.session.token" }); }
    const u = new URL(url), from = Date.parse(u.searchParams.get("from") + "Z"), to = Date.parse(u.searchParams.get("to") + "Z");
    const prices = [];
    for (let t = from; t <= to && prices.length < 1000; t += 3600_000) {
      // the price tells which UTC hour it is: 100 + hour
      const hour = new Date(t).getUTCHours(), p = { bid: 99 + hour, ask: 101 + hour };
      prices.push({ snapshotTimeUTC: new Date(t).toISOString().slice(0, 19), openPrice: p, highPrice: { bid: p.bid + 4, ask: p.ask + 4 }, lowPrice: { bid: p.bid - 4, ask: p.ask - 4 }, closePrice: p });
    }
    return json(200, { prices });
  };
}

beforeEach(() => { calls = []; });

test("wall-clock strings and seconds round-trip", () => {
  assert.equal(secToWall(wallToSec("2026-03-05T17:45")), "2026-03-05T17:45");
  assert.equal(wallToSec("2026-03-05"), wallToSec("2026-03-05T00:00"));
  assert.equal(wallToSec("2026-03-05 17:45:00"), wallToSec("2026-03-05T17:45"));
});

test("journal pairs map to Capital.com epics", () => {
  assert.equal(capitalEpic("XAU"), "GOLD");
  assert.equal(capitalEpic("GER40"), "DE40");
  assert.equal(capitalEpic("STX50"), "EU50");
  assert.equal(capitalEpic("EURUSD"), "EURUSD");
  assert.equal(capitalEpic("BTC"), null);
});

test("Capital.com is preferred, Twelve Data covers forex only, nothing without keys", () => {
  assert.equal(sourceFor("GER40", keys), "capital");
  assert.equal(sourceFor("EURUSD", { twelve: "t" }), "twelve");
  assert.equal(sourceFor("XAU", { twelve: "t" }), "twelve");
  assert.equal(sourceFor("GER40", { twelve: "t" }), null);
  assert.equal(sourceFor("EURUSD", {}), null);
});

test("no source gives a message that says which key to add", async () => {
  await assert.rejects(getCandles({ pair: "GER40", tf: "H1", from: 0, to: 3600, keys: { twelve: "t" } }), /Capital\.com/);
  await assert.rejects(getCandles({ pair: "EURUSD", tf: "H1", from: 0, to: 3600, keys: {} }), /Settings → Integrations/);
});

test("Capital.com candles are mid prices on the wall clock", async () => {
  capital();
  const from = wallToSec("2026-03-02T10:00"), to = wallToSec("2026-03-02T14:00");
  const bars = await getCandles({ pair: "XAU", tf: "H1", from, to, keys: { ...keys, capKey: "mid" } });
  const b = bars.find(x => x.time === from);
  assert.ok(b, "the 10:00 wall-clock candle is there");
  // 10:00 in Kyiv in March (winter time) is 08:00 UTC: the candle carries the 08:00 UTC price
  assert.deepEqual([b.open, b.high, b.low, b.close], [108, 112, 104, 108]);
  assert.ok(calls.some(u => u.includes("/prices/GOLD?resolution=HOUR")));
});

test("long ranges are fetched in chunks of at most 1000 candles", async () => {
  capital();
  const from = wallToSec("2026-01-01T00:00"), to = from + 1500 * TF_MIN.H1 * 60;
  await getCandles({ pair: "GER40", tf: "H1", from, to, keys: { ...keys, capKey: "chunks" } });
  assert.ok(calls.filter(u => u.includes("/prices/")).length >= 2);
});

test("no demo account falls back to the live host", async () => {
  capital({ demoAccount: false });
  await getCandles({ pair: "US100", tf: "H1", from: wallToSec("2026-03-02T10:00"), to: wallToSec("2026-03-02T12:00"), keys: { ...keys, capKey: "live" } });
  assert.ok(calls.some(u => u.startsWith("https://api-capital") && u.includes("/prices/")));
});

test("an expired session signs in again and repeats the request", async () => {
  capital({ expireOnce: true });
  const bars = await getCandles({ pair: "US500", tf: "H1", from: wallToSec("2026-03-02T10:00"), to: wallToSec("2026-03-02T12:00"), keys: { ...keys, capKey: "expire" } });
  assert.ok(bars.length > 0);
  assert.equal(calls.filter(u => u.endsWith("/session")).length, 2);
});

const range = { pair: "XAU", tf: "H1", from: wallToSec("2026-03-02T10:00"), to: wallToSec("2026-03-02T12:00") };

test("requests made together share one sign-in", async () => {
  capital();
  const k = { ...keys, capKey: "together" };
  await Promise.all(["H1", "M15", "H4"].map(tf => getCandles({ ...range, tf, keys: k })));
  assert.equal(calls.filter(u => u.endsWith("/session")).length, 1);
});

test("a refused sign-in is repeated after a pause", async () => {
  capital({ refuse: 1 });
  assert.ok((await getCandles({ ...range, keys: { ...keys, capKey: "retry" } })).length > 0);
  assert.equal(calls.filter(u => u.endsWith("/session")).length, 2);
});

test("when Capital.com keeps refusing it is left alone and the message is plain", async () => {
  capital({ refuse: 99 });
  const k = { ...keys, capKey: "busy" };
  await assert.rejects(getCandles({ ...range, keys: k }), /busy right now/);
  const tried = calls.filter(u => u.endsWith("/session")).length;
  await assert.rejects(getCandles({ ...range, keys: k }), /busy right now/);
  assert.equal(calls.filter(u => u.endsWith("/session")).length, tried);
});
