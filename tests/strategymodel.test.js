import { test } from "node:test";
import assert from "node:assert/strict";
import * as S from "../app/js/strategymodel.js";

const base = () => {
  let ix = S.addGroup(S.empty(), "Instruments");
  ({ index: ix } = S.addTopic(ix, 0, "IMB"));
  ({ index: ix } = S.addTopic(ix, 0, "POI"));
  ix = S.editBlocks(ix, "imb", b => S.addBlock(S.addBlock(b, { t: "p", text: "Imbalance" }), { t: "img", id: "pic1" }));
  return ix;
};

test("groups and topics are added, renamed and reordered; the input stays untouched", () => {
  const ix = base(), before = JSON.stringify(ix);
  assert.deepEqual(ix.groups[0].topics.map(t => t.id), ["imb", "poi"]);
  const moved = S.moveTopic(ix, "poi", -1);
  assert.deepEqual(moved.groups[0].topics.map(t => t.id), ["poi", "imb"]);
  assert.equal(S.renameTopic(ix, "imb", "Imbalance").groups[0].topics[0].title, "Imbalance");
  assert.equal(S.renameGroup(ix, 0, "Tools").groups[0].title, "Tools");
  assert.equal(JSON.stringify(ix), before, "pure");
  assert.deepEqual(S.moveTopic(ix, "imb", -1).groups[0].topics.map(t => t.id), ["imb", "poi"], "the first cannot move up");
});

test("topic ids stay unique and readable, also in Ukrainian", () => {
  let ix = base(), id;
  ({ index: ix, id } = S.addTopic(ix, 0, "IMB"));
  assert.equal(id, "imb-2");
  ({ id } = S.addTopic(ix, 0, "Ризик-менеджмент"));
  assert.equal(id, "ризик-менеджмент");
  ({ id } = S.addTopic(ix, 0, "!!!"));
  assert.equal(id, "topic");
});

test("removing a topic or a group hands back its pictures to delete", () => {
  const ix = base();
  const t = S.removeTopic(ix, "imb");
  assert.deepEqual(t.images, ["pic1"]);
  assert.deepEqual(t.index.groups[0].topics.map(x => x.id), ["poi"]);
  const g = S.removeGroup(ix, 0);
  assert.deepEqual(g.images, ["pic1"]);
  assert.equal(g.index.groups.length, 0);
});

test("blocks are added, edited, moved, retyped and removed", () => {
  let b = [{ t: "p", text: "one" }, { t: "p", text: "two" }];
  b = S.addBlock(b, { t: "h", text: "Title" }, 0);
  assert.deepEqual(b.map(x => x.text), ["Title", "one", "two"]);
  b = S.setBlock(b, 1, { text: "first" });
  b = S.moveBlock(b, 2, -1);
  assert.deepEqual(b.map(x => x.text), ["Title", "two", "first"]);
  b = S.retypeBlock(b, 1, "li");
  assert.deepEqual(b[1], { t: "li", text: "two" });
  assert.deepEqual(S.retypeBlock(b, 1, "link")[1], { t: "link", text: "two", url: "" });
  assert.deepEqual(S.retypeBlock(b, 1, "img")[1], { t: "img", id: null });
  assert.equal(S.removeBlock(b, 0).length, 2);
});

test("Ctrl+B wraps a selection in ** and unwraps it again", () => {
  const w = S.toggleBold("POI — zone", 0, 3);
  assert.deepEqual(w, { text: "**POI** — zone", start: 2, end: 5 });
  assert.deepEqual(S.toggleBold(w.text, w.start, w.end), { text: "POI — zone", start: 0, end: 3 });
  assert.deepEqual(S.toggleBold("**POI** — zone", 0, 7), { text: "POI — zone", start: 0, end: 3 });
});

test("an edited block's HTML is stored as text with **bold**", () => {
  assert.equal(S.htmlToText("<strong>POI</strong> — zone"), "**POI** — zone");
  assert.equal(S.htmlToText("<b>RB</b> &amp; <b>SNR</b>"), "**RB** & **SNR**");
  assert.equal(S.htmlToText("line one<br>line two"), "line one\nline two");
  assert.equal(S.htmlToText("<div>a</div><div>b</div>"), "a\nb");
  assert.equal(S.htmlToText('<span style="color:red">pasted</span>&nbsp;text<br>'), "pasted text");
  assert.equal(S.htmlToText("<b> </b>x"), " x", "empty bold is not kept");
  assert.equal(S.htmlToText("<b>a</b><b>b</b>"), "**ab**");
});
