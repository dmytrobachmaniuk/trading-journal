// Copies the trading strategy from its published Notion page into Space (spec 007): the text of
// each topic to users/<uid>/strategy/index, its chart examples to users/<uid>/strategyImages.
// Topics: the "info" gallery (context, top-down analysis, risk, sessions, assets), the instruments
// and the entry setups.
// The stored copy is replaced on every run; Notion stays the source.
//
//   node tools/import-strategy.mjs --uid <uid> [--project journalfx-bchmnk]
//   node tools/import-strategy.mjs --emulator            (the seeded test user on the local emulators)
import { createRequire } from "node:module";
import path from "node:path";
import sharp from "sharp";
import { plain, toBlocks, topicId, findDatabase } from "./notion-blocks.mjs";

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith("--")) args[a.slice(2)] = process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[++i] : true;
}
const EMU = !!args.emulator, PROJECT = EMU ? "demo-journalfx" : args.project || "journalfx-bchmnk";
if (!EMU && !args.uid) { console.error("--uid or --emulator is required"); process.exit(1); }

const WORKSPACE = "32979be6-8bd2-802d-b73f-ca5cd8204bce";
const GROUPS = { Instruments: ["IMB", "POI", "LIQ"], "Entry setups": ["VS", "VC", "RTO"] };
const NOTION = "https://www.notion.so/api/v3";
// a plain browser user agent: Notion's edge rejects Node's default one (owner approved, 2026-11-04)
const UA = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36" };
const post = async (ep, body) => {
  const r = await fetch(`${NOTION}/${ep}`, { method: "POST", headers: { ...UA, "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${ep} ${r.status}`);
  return r.json();
};
const val = v => (v?.value && typeof v.value.value === "object" ? v.value.value : v?.value);
const chunk = id => post("loadPageChunk", { pageId: id, limit: 500, cursor: { stack: [] }, chunkNumber: 0, verticalColumns: false });
const load = async id => Object.fromEntries(Object.entries((await chunk(id)).recordMap.block).map(([k, v]) => [k, val(v)]));
// the pages of the first database on a page (its own or a linked view of another), in the view's order
async function databaseRows(pageId) {
  const rm = (await chunk(pageId)).recordMap, db = findDatabase(
    Object.fromEntries(Object.entries(rm.block).map(([k, v]) => [k, val(v)])),
    Object.fromEntries(Object.entries(rm.collection_view || {}).map(([k, v]) => [k, val(v)])), pageId);
  if (!db) return [];
  const q = await post("queryCollection", { collection: { id: db.collId, spaceId: db.spaceId }, collectionView: { id: db.viewId, spaceId: db.spaceId },
    loader: { type: "reducer", reducers: { collection_group_results: { type: "results", limit: 100 } }, searchQuery: "", userTimeZone: "Europe/Kiev" } });
  return (q.result?.reducerResults?.collection_group_results?.blockIds || []).map(id => [plain(val(q.recordMap.block[id])?.properties?.title), id]).filter(([t]) => t);
}

async function toWebp(src, blockId, spaceId) {
  const url = `https://www.notion.so/image/${encodeURIComponent(src)}?table=block&id=${blockId}&spaceId=${spaceId}&cache=v2`;
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`image ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  for (const [side, q] of [[1600, 82], [1600, 70], [1280, 65], [1024, 60]]) {
    const out = await sharp(buf).resize({ width: side, height: side, fit: "inside", withoutEnlargement: true }).webp({ quality: q }).toBuffer({ resolveWithObject: true });
    if (out.data.length * 4 / 3 < 900 * 1024) return { data: "data:image/webp;base64," + out.data.toString("base64"), w: out.info.width, h: out.info.height };
  }
  throw new Error("image too large");
}

async function topic(id, title, titles) {
  const blocks = await load(id), { blocks: out, images } = toBlocks(blocks, id, titles);
  return { topic: { id: topicId(title), title, blocks: out }, images, spaceId: blocks[id].space_id };
}

function firestore() {
  const DB = `projects/${PROJECT}/databases/(default)/documents`;
  const BASE = EMU ? `http://127.0.0.1:8080/v1/${DB}` : `https://firestore.googleapis.com/v1/${DB}`;
  const value = v => v === null || v === undefined ? { nullValue: null } : typeof v === "boolean" ? { booleanValue: v } :
    typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === "string" ? { stringValue: v } :
    Array.isArray(v) ? { arrayValue: { values: v.map(value) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)])) } };
  return async (uid, token) => {
    const H = { authorization: `Bearer ${token}`, "content-type": "application/json" };
    const commit = async writes => { const r = await fetch(`${BASE}:commit`, { method: "POST", headers: H, body: JSON.stringify({ writes }) }); if (!r.ok) throw new Error("commit " + r.status + " " + (await r.text()).slice(0, 200)); };
    const listIds = async col => { const j = await (await fetch(`${BASE}/users/${uid}/${col}?pageSize=300&mask.fieldPaths=w`, { headers: H })).json(); return (j.documents || []).map(d => d.name); };
    return {
      put: (col, id, data) => commit([{ update: { name: `${DB}/users/${uid}/${col}/${id}`, fields: value(data).mapValue.fields } }]),
      clear: async col => { const names = await listIds(col); if (names.length) await commit(names.map(n => ({ delete: n }))); },
    };
  };
}

async function signIn() {
  if (EMU) {
    const idToken = JSON.stringify({ sub: "trader-1", email: "trader@test.local", email_verified: true, name: "Test Trader" });
    const r = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-key", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ postBody: `id_token=${encodeURIComponent(idToken)}&providerId=google.com`, requestUri: "http://localhost", returnSecureToken: true }) });
    return { uid: (await r.json()).localId, token: "owner" };
  }
  const req = createRequire(import.meta.url), lib = path.resolve("node_modules/firebase-tools/lib");
  await req(path.join(lib, "requireAuth")).requireAuth({});
  return { uid: args.uid, token: await req(path.join(lib, "apiv2")).getAccessToken() };
}

async function main() {
  const ws = await load(WORKSPACE);
  const titles = Object.fromEntries(Object.entries(ws).map(([k, b]) => [k, plain(b?.properties?.title)]));
  const byTitle = Object.fromEntries(Object.entries(titles).filter(([k]) => ws[k]?.type === "page").map(([k, t]) => [t, k]));
  // the "info" gallery on the workspace page, in its card order; a card that only holds a database
  // of its own (notes) becomes a group of that database's pages
  const info = [], extra = {};
  for (const [t, id] of await databaseRows(WORKSPACE)) {
    const rows = await databaseRows(id);
    if (rows.length) { extra[t[0].toUpperCase() + t.slice(1)] = rows.map(([rt]) => rt); for (const [rt, rid] of rows) { byTitle[rt] = rid; titles[rid] = rt; } }
    else { info.push([t, id]); byTitle[t] = id; titles[id] = t; }
  }
  const { uid, token } = await signIn(), db = await firestore()(uid, token);
  await db.clear("strategyImages");
  const groups = [];
  let nImg = 0;
  for (const [group, names] of Object.entries({ Info: info.map(([t]) => t), ...GROUPS, ...extra })) {
    const topics = [];
    for (const name of names) {
      if (!byTitle[name]) throw new Error(`no "${name}" page on the strategy workspace`);
      const { topic: t, images, spaceId } = await topic(byTitle[name], name[0].toUpperCase() + name.slice(1), titles);
      for (const im of images) { await db.put("strategyImages", im.id, await toWebp(im.src, im.id, spaceId)); nImg++; }
      topics.push(t);
      console.log(`${name}: ${t.blocks.length} blocks, ${images.length} images`);
    }
    groups.push({ title: group, topics });
  }
  await db.put("strategy", "index", { groups, source: `https://app.notion.com/p/workspace-${WORKSPACE.replace(/-/g, "")}`, importedAt: new Date().toISOString() });
  console.log(`Stored ${groups.flatMap(g => g.topics).length} topics and ${nImg} images for ${EMU ? "the emulator user" : uid}.`);
}
main().catch(e => { console.error(e.message); process.exit(1); });
