import { test } from "node:test";
import assert from "node:assert/strict";
import { rich, plain, isCover, topicId, toBlocks, findDatabase } from "../tools/notion-blocks.mjs";

test("rich text keeps bold and turns page mentions into titles", () => {
  assert.equal(rich([["POI — ", [["b"]]], ["зона об’єму"]]), "**POI —** зона об’єму");
  assert.equal(rich([["Імбаланси — "], ["‣", [["p", "page-1"]]]], { "page-1": "IMB" }), "Імбаланси — IMB");
  assert.equal(rich([["  ", [["b"]]]]), "  ", "bold spaces stay plain");
  assert.equal(rich([["a", [["b"]]], ["b", [["b"]]]]), "**ab**", "adjacent bold runs merge");
  assert.equal(plain([["x"], ["y"]]), "xy");
});

test("gallery covers are recognised, examples are not", () => {
  assert.equal(isCover("attachment:e674:block.jpg"), true);
  assert.equal(isCover("attachment:e674:block (3).jpg"), true);
  assert.equal(isCover("https://prod-files/abc/block.jpeg"), true);
  assert.equal(isCover("attachment:e674:image.png"), false);
  assert.equal(isCover("attachment:e674:blocks-chart.png"), false);
});

test("topic ids are stable slugs", () => {
  assert.equal(topicId("Top-down analysis"), "top-down-analysis");
  assert.equal(topicId("Volume Setup (VS)"), "volume-setup-vs-");
  assert.equal(topicId("IMB"), "imb");
});

const page = {
  root: { type: "page", content: ["c1", "img0", "sub"] },
  c1: { type: "callout", content: ["t1", "l1", "n1", "h1", "img1", "tg", "bm", "gone"] },
  img0: { type: "image", properties: { source: [["attachment:x:block.jpg"]] } },
  t1: { type: "text", properties: { title: [["Context", [["b"]]], [" — ланцюжок"]] } },
  l1: { type: "bulleted_list", properties: { title: [["IMB / GAP"]] } },
  n1: { type: "numbered_list", properties: { title: [["Ліквідність"]] } },
  h1: { type: "sub_sub_header", properties: { title: [["ASIA — GMT+2"]] } },
  img1: { type: "image", properties: { source: [["attachment:x:image.png"]] } },
  tg: { type: "toggle", properties: { title: [["Max risk per day: 2%"]] } },
  bm: { type: "bookmark", properties: { link: [["https://example.com"]], title: [["Indicator"]] } },
  gone: { type: "text", alive: false, properties: { title: [["deleted"]] } },
  sub: { type: "page", properties: { title: [["Sub page"]] }, content: ["inner"] },
  inner: { type: "text", properties: { title: [["inside a sub page"]] } },
};

test("blocks convert in order; covers, deleted blocks and sub-pages are left out", () => {
  const { blocks, images } = toBlocks(page, "root");
  assert.deepEqual(blocks, [
    { t: "p", text: "**Context** — ланцюжок" },
    { t: "li", text: "IMB / GAP" },
    { t: "ol", text: "Ліквідність" },
    { t: "h", text: "ASIA — GMT+2" },
    { t: "img", id: "img1" },
    { t: "li", text: "Max risk per day: 2%" },
    { t: "link", text: "Indicator", url: "https://example.com" },
  ]);
  assert.deepEqual(images, [{ id: "img1", src: "attachment:x:image.png" }]);
});

test("a database is found only inside the page, not in its parents", () => {
  const blocks = {
    parent: { type: "page", content: ["gallery", "card"] },
    gallery: { type: "collection_view", view_ids: ["v-gallery"], collection_id: "c-gallery", space_id: "s" },
    card: { type: "page", content: ["cover", "linked"] },
    cover: { type: "image" },
    linked: { type: "collection_view", view_ids: ["v-notes"], space_id: "s" },
    plain: { type: "page", content: ["cover"] },
  };
  const views = { "v-notes": { format: { collection_pointer: { id: "c-notes", spaceId: "s2" } } } };
  assert.deepEqual(findDatabase(blocks, views, "card"), { collId: "c-notes", viewId: "v-notes", spaceId: "s2" });
  assert.deepEqual(findDatabase(blocks, views, "parent"), { collId: "c-gallery", viewId: "v-gallery", spaceId: "s" });
  assert.equal(findDatabase(blocks, views, "plain"), null);
});
