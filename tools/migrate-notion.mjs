// One-time move of the public Notion journal (journalfx) into a Space account.
// Reads Notion's public page API, converts screenshots to WebP and writes Firestore over REST
// with the Firebase CLI login (project owner, so security rules do not apply).
//
//   node tools/migrate-notion.mjs --uid <uid> [--project journalfx-bchmnk] [--dry-run]
//
// Re-running overwrites the same document ids (n_<notion page id>), never duplicates.
import { createRequire } from "node:module";
import path from "node:path";
import { readFileSync } from "node:fs";
import sharp from "sharp";

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith("--")) args[a.slice(2)] = process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[++i] : true;
}
const UID = args.uid, PROJECT = args.project || "journalfx-bchmnk", DRY = !!args["dry-run"], FROM = args.from;
// --shots-only: add screenshots to trades already moved, touching only their `shots` field
const SHOTS_ONLY = !!args["shots-only"];
if (!UID && !DRY) { console.error("--uid is required"); process.exit(1); }

const JOURNAL_PAGE = "2ee79be6-8bd2-8105-88d9-ddf62043361c";
const NOTION = "https://www.notion.so/api/v3";
// a plain browser user agent: Notion's edge rejects Node's default one (owner approved, 2026-11-04)
const UA = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36" };
const post = async (ep, body) => {
  const r = await fetch(`${NOTION}/${ep}`, { method: "POST", headers: { ...UA, "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${ep} ${r.status} ${await r.text()}`);
  return r.json();
};
const val = v => (v?.value && typeof v.value.value === "object" ? v.value.value : v?.value);
const text = p => (p || []).map(s => s[0]).join("").trim();
const refs = p => (p || []).flatMap(s => (s[1] || []).filter(a => a[0] === "p").map(a => a[1]));

async function records(table, ids, spaceId) {
  const out = {};
  for (let i = 0; i < ids.length; i += 100) {
    const r = await post("syncRecordValuesMain", { requests: ids.slice(i, i + 100).map(id => ({ pointer: { table, id, spaceId }, version: -1 })) });
    for (const [k, v] of Object.entries(r.recordMap?.[table] || {})) out[k] = val(v);
  }
  return out;
}

async function pageImages(id, spaceId) {
  const r = await post("loadPageChunk", { pageId: id, limit: 200, cursor: { stack: [] }, chunkNumber: 0, verticalColumns: false });
  const blocks = Object.fromEntries(Object.entries(r.recordMap.block).map(([k, v]) => [k, val(v)]));
  const imgs = [];
  const walk = bid => {
    const b = blocks[bid]; if (!b) return;
    if (b.type === "image") { const src = text(b.properties?.source) || b.format?.display_source; if (src) imgs.push({ id: bid, src }); }
    (b.content || []).forEach(walk);
  };
  (blocks[id]?.content || []).forEach(walk);
  return imgs.map(i => `https://www.notion.so/image/${encodeURIComponent(i.src)}?table=block&id=${i.id}&spaceId=${spaceId}&cache=v2`);
}

async function toWebp(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`image ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  for (const [side, q] of [[1600, 82], [1600, 70], [1280, 65], [1024, 60]]) {
    const out = await sharp(buf).resize({ width: side, height: side, fit: "inside", withoutEnlargement: true }).webp({ quality: q }).toBuffer({ resolveWithObject: true });
    if (out.data.length * 4 / 3 < 900 * 1024) return { data: "data:image/webp;base64," + out.data.toString("base64"), w: out.info.width, h: out.info.height };
  }
  throw new Error("image too large");
}

function token() {
  const req = createRequire(import.meta.url);
  const lib = path.resolve("node_modules/firebase-tools/lib");
  const { requireAuth } = req(path.join(lib, "requireAuth"));
  const apiv2 = req(path.join(lib, "apiv2"));
  return requireAuth({}).then(() => apiv2.getAccessToken());
}

const fsValue = v =>
  v === null || v === undefined ? { nullValue: null } :
  typeof v === "boolean" ? { booleanValue: v } :
  typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) :
  typeof v === "string" ? { stringValue: v } :
  Array.isArray(v) ? { arrayValue: { values: v.map(fsValue) } } :
  { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fsValue(x)])) } };

// --from <dir>: journal.json (loadPageChunk), q.json (queryCollection), names.json (relation titles)
const cached = name => JSON.parse(readFileSync(path.join(FROM, name), "utf8"));

async function main() {
  const page = FROM ? cached("journal.json") : await post("loadPageChunk", { pageId: JOURNAL_PAGE, limit: 100, cursor: { stack: [] }, chunkNumber: 0, verticalColumns: false });
  const [collId, collRec] = Object.entries(page.recordMap.collection)[0];
  const coll = val(collRec);
  const spaceId = coll.space_id || val(Object.values(page.recordMap.block)[0]).space_id;
  const viewId = Object.keys(page.recordMap.collection_view)[0];
  const names = Object.fromEntries(Object.entries(coll.schema).map(([k, p]) => [k, p.name]));

  const q = FROM ? cached("q.json") : await post("queryCollection", {
    collection: { id: collId, spaceId }, collectionView: { id: viewId, spaceId },
    loader: { type: "reducer", reducers: { collection_group_results: { type: "results", limit: 1000 } }, searchQuery: "", userTimeZone: "Europe/Kiev" },
  });
  const rows = Object.values(q.recordMap.block).map(val).filter(b => b.parent_id === collId && b.alive !== false)
    .map(b => ({ id: b.id, created: b.created_time, p: Object.fromEntries(Object.entries(b.properties || {}).map(([k, v]) => [names[k] || k, v])) }));

  const relIds = [...new Set(rows.flatMap(r => ["Account", "Pair", "Direction", "Entry TF"].flatMap(n => refs(r.p[n]))))];
  const rel = FROM ? Object.fromEntries(Object.entries(cached("names.json")).map(([k, v]) => [k, { properties: { title: [[v]] } }])) : await records("block", relIds, spaceId);
  const title = id => text(rel[id]?.properties?.title);

  // accounts: read their own collection schema for Starting Equity / Status
  const accIds = [...new Set(rows.flatMap(r => refs(r.p.Account)))];
  const accColls = FROM ? {} : await records("collection", [...new Set(accIds.map(id => rel[id]?.parent_id).filter(Boolean))], spaceId);
  const STATUS = { "not started": "notStarted", ongoing: "ongoing", live: "live", "waiting payment": "waitingPayment", archive: "archive" };
  const accounts = accIds.map(id => {
    const b = rel[id], sch = accColls[b.parent_id]?.schema || {};
    const prop = n => { const k = Object.keys(sch).find(k => sch[k].name === n); return k ? text(b.properties?.[k]) : ""; };
    return { id: "n_" + id.replace(/-/g, ""), name: title(id), status: STATUS[prop("Status").toLowerCase()] || "ongoing",
      startEquity: parseFloat(prop("Starting Equity").replace(/[$,]/g, "")) || 5000, risk: 1, payouts: [], createdAt: 0, src: "notion:" + id };
  });

  const RESULT = { win: "win", lose: "lose", loss: "lose", be: "be" };
  const trades = rows.map(r => {
    const d = (r.p["Start - End Date"] || []).flatMap(s => (s[1] || []).filter(a => a[0] === "d").map(a => a[1]))[0] || {};
    const risk = parseFloat(text(r.p.Risk)) || 0.01;
    const tf = title(refs(r.p["Entry TF"])[0]);
    const acc = refs(r.p.Account)[0];
    return {
      notionId: r.id, title: text(r.p.Trades), id: "n_" + r.id.replace(/-/g, ""),
      accountId: acc ? "n_" + acc.replace(/-/g, "") : null,
      pair: title(refs(r.p.Pair)[0]) || null,
      dir: title(refs(r.p.Direction)[0]).toLowerCase() || null,
      result: RESULT[text(r.p.Result).toLowerCase()] || null,
      rr: parseFloat(text(r.p["RR/PnL"]).replace(",", ".")) || 0,
      risk: +(risk <= 1 ? risk * 100 : risk).toFixed(4),
      tf: tf ? tf.toUpperCase() : null,
      open: d.start_date || null, close: d.end_date && d.end_date !== d.start_date ? d.end_date : null,
      createdAt: r.created || 0, subTrades: refs(r.p["Sub Trades"]).length,
    };
  });

  // summary against the Notion account card
  const fp = trades.filter(t => t.accountId);
  const count = k => fp.filter(t => t.result === k).length;
  const sumRR = fp.reduce((s, t) => s + t.rr * t.risk, 0);
  console.log(`rows ${rows.length}, accounts ${accounts.map(a => `${a.name} $${a.startEquity} ${a.status}`).join("; ")}`);
  console.log(`with account ${fp.length}: W ${count("win")} L ${count("lose")} BE ${count("be")}, profit ${sumRR.toFixed(2)}%`);
  const bad = trades.filter(t => !t.open || !t.dir || !t.result);
  if (bad.length) console.log("incomplete:", bad.map(t => `${t.title} open=${t.open} dir=${t.dir} result=${t.result}`).join(" | "));
  console.log("no pair:", trades.filter(t => !t.pair).map(t => t.title).join(", ") || "none");
  console.log("no TF:", trades.filter(t => !t.tf).length, "· sub-trades on:", trades.filter(t => t.subTrades).map(t => t.title).join(", ") || "none");
  console.log("pairs:", [...new Set(trades.map(t => t.pair))].join(", "), "· TFs:", [...new Set(trades.map(t => t.tf))].join(", "));
  if (DRY) return;

  const TOKEN = await token();
  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
  const docPath = (c, id) => `projects/${PROJECT}/databases/(default)/documents/users/${UID}/${c}/${id}`;
  const commit = async writes => {
    const r = await fetch(`${base}:commit`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ writes }) });
    if (!r.ok) throw new Error(`commit ${r.status} ${await r.text()}`);
  };
  const upd = (c, id, data) => ({ update: { name: docPath(c, id), fields: fsValue(data).mapValue.fields } });

  let shots = 0, failed = [];
  const tradeDocs = [];
  for (const [i, t] of trades.entries()) {
    let urls = [];
    if (!FROM || SHOTS_ONLY) try { urls = (await pageImages(t.notionId, spaceId)).slice(0, 3); } catch (e) { failed.push(`${t.title}: ${e.message.slice(0, 120)}`); }
    const flags = {};
    for (const [k, url] of urls.entries()) {
      const slot = ["exit", "htf", "ltf"][k];
      try { await commit([upd("shots", `${t.id}_${slot}`, { tradeId: t.id, slot, ...(await toWebp(url)) })]); flags[slot] = true; shots++; }
      catch (e) { failed.push(`${t.title} ${slot}: ${e.message}`); }
    }
    const { notionId, title, subTrades, ...data } = t;
    if (SHOTS_ONLY) { tradeDocs.push({ ...upd("trades", t.id, { shots: flags }), updateMask: { fieldPaths: ["shots"] } }); process.stdout.write(`${i + 1}/${trades.length} trades, ${shots} screenshots`); continue; }
    // cached mode has no screenshots: leave shots untouched so a later run can add them
    tradeDocs.push(FROM ? { ...upd("trades", t.id, { ...data, src: "notion:" + notionId }), updateMask: { fieldPaths: Object.keys(data).concat("src") } }
      : upd("trades", t.id, { ...data, shots: flags, src: "notion:" + notionId }));
    process.stdout.write(`\r${i + 1}/${trades.length} trades, ${shots} screenshots`);
  }
  const lists = { pairs: [], tfs: ["M5", "M15", "M30", "H1", "H4", "D1"] };
  const GROUP = p => /XAU|XAG/.test(p) ? "Metals" : /\d/.test(p) ? "Indices" : "Forex";
  const WATCH = ["EURUSD", "XAU", "GER40", "US100"];
  for (const p of [...WATCH, ...new Set(trades.map(t => t.pair).filter(Boolean))]) if (!lists.pairs.some(x => x.name === p)) lists.pairs.push({ name: p, group: GROUP(p), watch: WATCH.includes(p), hidden: false });
  for (const tf of trades.map(t => t.tf).filter(Boolean)) if (!lists.tfs.includes(tf)) lists.tfs.push(tf);
  if (SHOTS_ONLY) await commit(tradeDocs);
  else await commit([...accounts.map(a => { const { id, ...d } = a; return upd("accounts", id, d); }), ...tradeDocs, upd("config", "lists", lists)]);
  console.log(`\nwritten: ${accounts.length} accounts, ${tradeDocs.length} trades, ${shots} screenshots`);
  if (failed.length) console.log("failed screenshots:\n" + failed.join("\n"));
}
main().catch(e => { console.error(e); process.exit(1); });
