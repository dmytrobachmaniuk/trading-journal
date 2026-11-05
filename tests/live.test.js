import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRss, mergeLive, isHot } from "../workers/news/live.js";

const fxstreet = `<?xml version="1.0"?><rss><channel><title>FXStreet</title>
<item><title><![CDATA[Gold extends recovery amid post-election volatility, US jobs data in focus]]></title>
<link>https://www.fxstreet.com/news/gold-extends</link><pubDate>Thu, 05 Nov 2026 11:01:40 GMT</pubDate></item>
<item><title>British Pound: Supported by BoE hike expectations &amp; softer Dollar &#8211; MUFG</title>
<link>https://www.fxstreet.com/news/gbp</link><pubDate>Thu, 05 Nov 2026 11:07:22 GMT</pubDate></item>
<item><title>No date here</title><link>https://x</link></item>
</channel></rss>`;

const truth = `<rss><channel>
<item><title>Image post from November 5, 2026</title><link>https://www.trumpstruth.org/statuses/43488</link>
<description>View image</description><pubDate>Thu, 05 Nov 2026 09:52:38 +0000</pubDate></item>
<item><title>Stock Market just hit another Record High — 91 Days in just a short period…</title>
<link>https://www.trumpstruth.org/statuses/43486</link>
<description><![CDATA[<p>Stock Market just hit another Record High — 91 Days in just a short period of time — Less than two years. Your 401(k)s are booming!</p>]]></description>
<pubDate>Wed, 04 Nov 2026 17:27:54 +0000</pubDate></item>
</channel></rss>`;

test("FXStreet items become dated headlines; entities are decoded and dateless items dropped", () => {
  const items = parseRss(fxstreet, "fxstreet");
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], { t: "2026-11-05T11:01:40.000Z", title: "Gold extends recovery amid post-election volatility, US jobs data in focus", url: "https://www.fxstreet.com/news/gold-extends", src: "fxstreet" });
  assert.equal(items[1].title, "British Pound: Supported by BoE hike expectations & softer Dollar – MUFG");
});

test("Truth Social posts use the full text, and picture-only posts are skipped", () => {
  const items = parseRss(truth, "truth");
  assert.equal(items.length, 1);
  assert.match(items[0].title, /Your 401\(k\)s are booming!$/);
  assert.equal(items[0].t, "2026-11-04T17:27:54.000Z");
});

test("FinancialJuice's name prefix is dropped", () => {
  const xml = `<rss><item><title>FinancialJuice: ECB's Zigman: Rather big chance rates will be raised in December</title><link>https://fj</link><pubDate>Thu, 05 Nov 2026 10:16:00 GMT</pubDate></item></rss>`;
  assert.equal(parseRss(xml, "financialjuice")[0].title, "ECB's Zigman: Rather big chance rates will be raised in December");
});

test("Investing.com style dates without a T are read too", () => {
  const xml = `<rss><item><title>Dollar slips</title><link>https://i</link><pubDate>2026-11-05 10:53:22</pubDate></item></rss>`;
  assert.equal(parseRss(xml, "x").length, 1);
});

test("sources merge newest first, without the same headline twice", () => {
  const a = parseRss(fxstreet, "fxstreet"), b = parseRss(truth, "truth");
  const dup = { ...a[0], src: "financialjuice", t: "2026-11-05T11:02:00.000Z" };
  const m = mergeLive([a, b, [dup]]);
  assert.deepEqual(m.map(x => x.src), ["fxstreet", "financialjuice", "truth"]);
  assert.equal(m.filter(x => x.title.startsWith("Gold extends")).length, 1, "the newer copy of a repeated headline wins");
  assert.equal(mergeLive([a, b], 1).length, 2, "one per source");
  assert.equal(mergeLive([a, b], 1)[1].src, "truth", "a slow source keeps its latest post");
});

test("market movers are marked hot", () => {
  assert.equal(isHot("Trump says tariffs on EU goods start Monday"), true);
  assert.equal(isHot("Fed's Powell: rate cut not on the table"), true);
  assert.equal(isHot("US CPI rises 0.4% m/m"), true);
  assert.equal(isHot("Australian Dollar steadies above 0.7000"), false);
  assert.equal(isHot("Fedex earnings beat"), false, "a word, not a substring");
});
