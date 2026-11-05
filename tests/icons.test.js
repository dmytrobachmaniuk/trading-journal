import { test } from "node:test";
import assert from "node:assert/strict";
import { pairIconHtml, iconKind, FLAGS } from "../app/js/icons.js";

test("each kind of symbol gets its kind of icon", () => {
  assert.equal(iconKind("EURUSD"), "forex");
  assert.equal(iconKind("gbpjpy"), "forex", "case does not matter");
  assert.equal(iconKind("XAU"), "metal");
  assert.equal(iconKind("XAG"), "metal");
  assert.equal(iconKind("GER40"), "index");
  assert.equal(iconKind("US100"), "index");
  assert.equal(iconKind("STX50"), "index");
  assert.equal(iconKind("BTCUSD"), "other", "no flag for BTC");
  assert.equal(iconKind(""), "other");
});

test("a forex pair shows the base flag over the quote flag", () => {
  const html = pairIconHtml("EURUSD");
  assert.ok(html.includes("picon__base") && html.includes("picon__quote"));
  assert.ok(html.indexOf(FLAGS.EUR) < html.indexOf(FLAGS.USD), "base first");
});

test("indices show their country, metals a coin, the rest their letters", () => {
  assert.ok(pairIconHtml("GER40").includes(FLAGS.DE));
  assert.ok(pairIconHtml("US500").includes(FLAGS.USD));
  assert.ok(pairIconHtml("STX50").includes(FLAGS.EUR));
  assert.match(pairIconHtml("XAU"), />XAU</, "the coin carries the whole symbol");
  assert.match(pairIconHtml("BTC"), />BT</);
  assert.match(pairIconHtml(null), />\?</);
});

test("every flag is plain SVG markup, nothing loaded from outside", () => {
  for (const [code, body] of Object.entries(FLAGS)) {
    assert.ok(body.length > 20, code);
    assert.doesNotMatch(body, /href|url\(|<script/i, code);
  }
});
