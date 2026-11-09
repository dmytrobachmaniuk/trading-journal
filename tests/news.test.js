import { test } from "node:test";
import assert from "node:assert/strict";
import { dueAlerts, alertKey } from "../app/js/news.js";
import { dueAt, upcoming, validSub, vapid } from "../workers/news/push.js";
import { normalize, weekKey, merge, weeksBetween, missingCurrentWeek } from "../workers/news/ff.js";

// trades are on the broker's wall clock; pin the zone the owner trades in
process.env.TZ = "Europe/Kiev";
const { currenciesFor, tradeNews, covered, newsIndex, newsPrefs, pairsInHeadline, liveFor, recent } = await import("../app/js/news.js");

const feed = [
  { title: "Non-Farm Employment Change", country: "USD", date: "2026-11-06T08:30:00-05:00", impact: "High", forecast: "110K", previous: "254K" },
  { title: "German Factory Orders m/m", country: "EUR", date: "2026-11-05T02:00:00-05:00", impact: "Medium", forecast: "0.4%", previous: "-1.2%" },
  { title: "Bank Holiday", country: "JPY", date: "2026-11-03T00:00:00-05:00", impact: "Holiday", forecast: "", previous: "" },
  { title: "broken", country: "USD", impact: "High" },
];

test("the feed becomes compact UTC events and drops broken rows", () => {
  const ev = normalize(feed);
  assert.equal(ev.length, 3);
  assert.deepEqual(ev[0], { t: "2026-11-06T13:30:00.000Z", cur: "USD", title: "Non-Farm Employment Change", impact: 3, f: "110K", p: "254K" });
  assert.equal(ev[2].impact, 0);
});

test("weeks are keyed by Forex Factory's Sunday in New York", () => {
  assert.equal(weekKey("2026-11-06T13:30:00.000Z"), "2026-11-01");
  assert.equal(weekKey("2026-11-01T07:00:00.000Z"), "2026-11-01", "Sunday 02:00 New York opens the week");
  assert.equal(weekKey("2026-11-08T03:00:00.000Z"), "2026-11-01", "Saturday 22:00 New York still belongs to it");
  assert.deepEqual(weeksBetween("2026-10-30", "2026-11-12"), ["2026-10-25", "2026-11-01", "2026-11-08"]);
  assert.deepEqual(weeksBetween("2026-11-04", "2026-11-04"), ["2026-11-01"]);
});

test("a later run replaces an event's forecast instead of duplicating it, and keeps the rest", () => {
  const [nfp, orders] = normalize(feed);
  const merged = merge([nfp, orders], [{ ...nfp, f: "120K" }]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find(e => e.title.startsWith("Non-Farm")).f, "120K");
  assert.deepEqual(merged.map(e => e.cur), ["EUR", "USD"], "sorted by time");
  assert.deepEqual(merge(merged, merged), merged, "running twice changes nothing");
});

test("pairs map to the currencies whose news moves them", () => {
  assert.deepEqual(currenciesFor("EURUSD"), ["EUR", "USD"]);
  assert.deepEqual(currenciesFor("XAU"), ["USD"]);
  assert.deepEqual(currenciesFor("GER40"), ["EUR"]);
  assert.deepEqual(currenciesFor("US100"), ["USD"]);
  assert.deepEqual(currenciesFor("BTC"), []);
});

const events = normalize(feed);
const trade = { pair: "EURUSD", open: "2026-11-06", openAt: "2026-11-06T14:05", closeAt: "2026-11-06T18:30" };

test("NFP at 15:30 Kyiv falls inside a EURUSD trade from 14:05 to 18:30", () => {
  const n = tradeNews(trade, events);
  assert.equal(n.length, 1);
  assert.equal(n[0].wall, "2026-11-06T15:30");
  assert.equal(n[0].during, true);
});

test("news shortly before the open is listed but not during; earlier news and other currencies are not", () => {
  const n = tradeNews({ ...trade, openAt: "2026-11-06T16:00" }, events);
  assert.equal(n.length, 1);
  assert.equal(n[0].during, false, "15:30 is before a 16:00 open");
  assert.equal(tradeNews({ ...trade, openAt: "2026-11-06T19:00", closeAt: "2026-11-06T21:00" }, events).length, 0, "more than 3 hours before");
  assert.equal(tradeNews({ ...trade, pair: "GER40" }, events).length, 0, "GER40 follows EUR, not USD");
});

test("the impact threshold and a trade without times", () => {
  const ger = { pair: "GER40", open: "2026-11-05" };
  assert.equal(tradeNews(ger, events).length, 0, "medium news is hidden at the default High threshold");
  const n = tradeNews(ger, events, { minImpact: 2 });
  assert.equal(n.length, 1);
  assert.equal(n[0].during, true, "without times the whole day is the position");
});

test("trades before collection started have no news data", () => {
  assert.equal(covered({ open: "2026-10-30" }, "2026-11-01"), false);
  assert.equal(covered({ open: "2026-11-02" }, "2026-11-01"), true);
  assert.equal(covered({ open: "2026-11-02" }, null), false);
});

test("the journal index marks trades with high-impact news inside them", () => {
  const data = { since: "2026-11-01", events };
  const idx = newsIndex([
    { id: "nfp", ...trade },
    { id: "after", ...trade, openAt: "2026-11-06T16:00", closeAt: "2026-11-06T18:00" },
    { id: "old", pair: "EURUSD", open: "2026-10-20" },
  ], data);
  assert.deepEqual(idx.get("nfp"), { covered: true, during: true });
  assert.deepEqual(idx.get("after"), { covered: true, during: false });
  assert.deepEqual(idx.get("old"), { covered: false, during: false });
});

test("news is off until turned on, High only by default", () => {
  assert.deepEqual(newsPrefs({}, true), { on: false, impact: 3 });
  assert.deepEqual(newsPrefs({ news: { on: true } }, true), { on: true, impact: 3 });
  assert.deepEqual(newsPrefs({ news: { on: true, impact: 2 } }, true), { on: true, impact: 2 });
  assert.equal(newsPrefs({ news: { on: true } }, false).on, false, "without a deployed Worker news stays off");
});

const mine = ["EURUSD", "XAU", "GER40"];
const about = t => pairsInHeadline(t, mine);

test("a headline belongs to the pairs whose instrument or currencies it names", () => {
  assert.deepEqual(about("Gold extends recovery amid post-election volatility"), ["XAU"]);
  assert.deepEqual(about("DAX hits a record high"), ["GER40"]);
  assert.deepEqual(about("Fed's Powell: no hurry to cut"), ["EURUSD", "XAU"], "dollar news moves gold too");
  assert.deepEqual(about("ECB's Zigman: Rather big chance rates will be raised in December"), ["EURUSD", "GER40"], "the ECB moves the DAX");
  assert.deepEqual(about("EUR/USD climbs to 1.17"), ["EURUSD", "XAU"], "an exchange rate is not index news");
});

test("other dollars, the EU as a body and unwatched currencies do not count", () => {
  assert.deepEqual(about("Australian Dollar steadies above 0.7000"), []);
  assert.deepEqual(about("EU Commission disburses €4.36b to Ukraine"), []);
  assert.deepEqual(about("British Pound: Supported by BoE hike expectations"), []);
  assert.deepEqual(about("Eurostar timetable changes"), [], "whole words only");
});

test("the live feed keeps headlines about the chosen pairs and Trump's market-moving posts", () => {
  const items = [
    { title: "Gold slips as yields rise", src: "fxstreet", hot: false },
    { title: "Oman and Iran discuss Hormuz", src: "financialjuice", hot: false },
    { title: "Tariffs on Europe start Monday!", src: "truth", hot: true },
    { title: "Happy birthday to a great American", src: "truth", hot: false },
  ];
  const out = liveFor(items, mine);
  assert.deepEqual(out.map(i => i.title), ["Gold slips as yields rise", "Tariffs on Europe start Monday!"]);
  assert.deepEqual(out[0].pairs, ["XAU"]);
});

test("the live feed keeps only the last 12 hours", () => {
  const now = Date.parse("2026-11-05T12:00:00Z");
  const items = ["2026-11-05T11:59:00Z", "2026-11-05T00:00:00Z", "2026-11-04T23:59:00Z"].map(t => ({ t, title: t }));
  assert.deepEqual(recent(items, 12, now).map(i => i.t), ["2026-11-05T11:59:00Z", "2026-11-05T00:00:00Z"]);
  assert.equal(recent(items, 1, now).length, 1);
});

test("a new week with nothing stored is collected on request; past weeks are not", () => {
  const now = "2026-11-09T07:00:00.000Z", weeks = ["2026-11-01", "2026-11-08"];
  assert.equal(missingCurrentWeek(weeks, ["[]", null], now), true);
  assert.equal(missingCurrentWeek(weeks, ["[]", "[]"], now), false);
  assert.equal(missingCurrentWeek(["2026-11-01"], [null], now), false, "a past week cannot be fetched any more");
});

test("a red event is due in exactly one minutely run, ten minutes ahead", () => {
  const ev = { t: "2026-11-10T13:30:00.000Z", impact: 3, cur: "USD", title: "CPI" }, at = m => Date.parse(`2026-11-10T13:${m}:00.000Z`);
  assert.deepEqual([18, 19, 20, 21, 22].filter(m => dueAt([ev], at(m)).length), [20]);
  assert.equal(dueAt([{ ...ev, impact: 2 }], at(20)).length, 0);
});

test("a device is shown only its own currencies", () => {
  const ev = { t: "2026-11-10T13:30:00.000Z", impact: 3, cur: "USD", title: "CPI" }, now = Date.parse("2026-11-10T13:20:05.000Z");
  assert.equal(upcoming([ev], ["USD"], now).length, 1);
  assert.equal(upcoming([ev], ["EUR"], now).length, 0);
});

test("only real push services and currency codes are accepted", () => {
  assert.equal(validSub({ endpoint: "https://fcm.googleapis.com/fcm/send/x", cur: ["USD"] }), true);
  assert.equal(validSub({ endpoint: "https://web.push.apple.com/x", cur: [] }), true);
  assert.equal(validSub({ endpoint: "https://evil.example/x", cur: ["USD"] }), false);
  assert.equal(validSub({ endpoint: "http://fcm.googleapis.com/x", cur: ["USD"] }), false);
  assert.equal(validSub({ endpoint: "https://fcm.googleapis.com/x", cur: ["usd<"] }), false);
});

test("the VAPID header is signed for the push service's origin", async () => {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const { key_ops, ext, ...jwk } = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const [, jwt] = (await vapid(jwk, "https://fcm.googleapis.com/fcm/send/x")).match(/^vapid t=([^,]+),k=/);
  const [head, body, sig] = jwt.split(".");
  assert.equal(JSON.parse(Buffer.from(body, "base64url")).aud, "https://fcm.googleapis.com");
  assert.equal(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, Buffer.from(sig, "base64url"), Buffer.from(head + "." + body)), true);
});

test("the popup picks starred red events inside ten minutes, once", () => {
  const ev = { t: "2026-11-10T13:30:00.000Z", impact: 3, cur: "USD", title: "CPI" }, now = Date.parse("2026-11-10T13:25:00.000Z"), usd = new Set(["USD"]);
  assert.equal(dueAlerts([ev], usd, now, new Set()).length, 1);
  assert.equal(dueAlerts([ev], usd, now, new Set([alertKey(ev)])).length, 0);
  assert.equal(dueAlerts([ev], new Set(["EUR"]), now, new Set()).length, 0);
  assert.equal(dueAlerts([ev], usd, Date.parse("2026-11-10T13:10:00.000Z"), new Set()).length, 0);
});
