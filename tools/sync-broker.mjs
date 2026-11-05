// Matches journal trades to a broker's closed-trade history and copies the real results over.
// Only trades already in the journal are touched; broker trades without a journal entry are listed
// and left alone.
//
//   node tools/sync-broker.mjs --uid <uid> --account <journal account id> --csv <file>
//        [--name "FP 5K · Phase 2 #12067622"] [--status ongoing] [--start 5000] [--from 2026-04-28 --to 2026-11-30]
//        [--take-from <other account id>] [--project journalfx-bchmnk] [--apply]
// --fold-under <usd> adds every unjournaled broker trade smaller than that (re-entries, scratch
// trades) to the nearest journaled position, so the account balance still adds up; the position
// lists what was folded into it under `merged`.
// --add-rest creates journal trades for the unjournaled broker trades that are too big to fold.
// --take-from also considers trades currently filed under another account (e.g. one Notion account
// that really was two challenge phases). A journal trade without a pair can match any symbol.
//
// CSV columns: symbol,side(L|S),open,close(ISO local),openPrice,closePrice,tp,sl,lots,commission,profit
// `profit` is the net dollar result the broker shows; the account's P&L is their sum.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith("--")) args[a.slice(2)] = process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[++i] : true;
}
const PROJECT = args.project || "journalfx-bchmnk", UID = args.uid, ACC = args.account, APPLY = !!args.apply;
if (!UID || !ACC || !args.csv) { console.error("--uid, --account and --csv are required"); process.exit(1); }

const SYMBOL = { XAUUSD: "XAU", NDX100: "US100", SPX500: "US500" };
const broker = readFileSync(args.csv, "utf8").trim().split(/\r?\n/).slice(1).map(l => {
  const [symbol, side, open, close, openPrice, closePrice, tp, sl, lots, commission, profit] = l.split(",");
  const num = v => v === "-" || v === "" ? null : +v;
  return { pair: SYMBOL[symbol] || symbol, dir: side === "L" ? "long" : "short", openAt: open, closeAt: close,
    entry: num(openPrice), exit: num(closePrice), tp: num(tp), sl: num(sl), lots: +lots, pnl: +profit };
});
const from = args.from || broker.map(b => b.openAt.slice(0, 10)).sort()[0];
const to = args.to || broker.map(b => b.closeAt.slice(0, 10)).sort().at(-1);

function token() {
  const req = createRequire(import.meta.url);
  const lib = path.resolve("node_modules/firebase-tools/lib");
  const { requireAuth } = req(path.join(lib, "requireAuth"));
  const apiv2 = req(path.join(lib, "apiv2"));
  return requireAuth({}).then(() => apiv2.getAccessToken());
}
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const DOC = (c, id) => `projects/${PROJECT}/databases/(default)/documents/users/${UID}/${c}/${id}`;
const unwrap = v => "nullValue" in v ? null : "booleanValue" in v ? v.booleanValue : "integerValue" in v ? +v.integerValue : "doubleValue" in v ? v.doubleValue :
  "stringValue" in v ? v.stringValue : "arrayValue" in v ? (v.arrayValue.values || []).map(unwrap) : Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, unwrap(x)]));
const wrap = v => v === null || v === undefined ? { nullValue: null } : typeof v === "boolean" ? { booleanValue: v } :
  typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === "string" ? { stringValue: v } :
  Array.isArray(v) ? { arrayValue: { values: v.map(wrap) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, wrap(x)])) } };

const dayDiff = (a, b) => Math.abs((Date.parse(a.slice(0, 10)) - Date.parse(b.slice(0, 10))) / 864e5);

async function main() {
  const T = await token();
  const get = async url => { const r = await fetch(url, { headers: { authorization: `Bearer ${T}` } }); if (!r.ok) throw new Error(await r.text()); return r.json(); };
  const trades = ((await get(`${BASE}/users/${UID}/trades?pageSize=1000`)).documents || [])
    .map(d => ({ id: d.name.split("/").pop(), ...unwrap({ mapValue: { fields: d.fields } }) }));
  const accDoc = await get(`${BASE}/users/${UID}/accounts/${ACC}`).catch(() => null);
  const startEquity = +(args.start || (accDoc && unwrap({ mapValue: { fields: accDoc.fields } }).startEquity) || 5000);

  // journal trades that can belong to this broker account: in its date range, this account or none
  const pool = trades.filter(t => t.open >= from && t.open <= to && (!t.accountId || t.accountId === ACC || t.accountId === args["take-from"]));
  // score every (journal, broker) pair; lower is better
  const pairs = [];
  for (const t of pool) for (const [bi, b] of broker.entries()) {
    if ((t.pair && t.pair !== b.pair) || t.dir !== b.dir) continue;
    const dOpen = dayDiff(t.open, b.openAt), dClose = t.close ? dayDiff(t.close, b.closeAt) : dayDiff(t.open, b.closeAt);
    const d = Math.min(dOpen, dClose);
    if (d > 1) continue;
    const rrReal = b.pnl / (startEquity * (t.risk || 1) / 100);
    const signOk = t.result === "be" ? Math.abs(rrReal) < 0.5 : Math.sign(t.rr || 0) === Math.sign(rrReal) || Math.abs(rrReal) < 0.1;
    pairs.push({ t, bi, b, score: d * 10 + (signOk ? 0 : 5) + (t.pair ? 0 : 2) + Math.min(3, Math.abs((t.rr || 0) - rrReal)), d, signOk, rrReal });
  }
  pairs.sort((a, b) => a.score - b.score);
  const usedT = new Set(), usedB = new Set(), matches = [];
  for (const p of pairs) if (!usedT.has(p.t.id) && !usedB.has(p.bi)) { usedT.add(p.t.id); usedB.add(p.bi); matches.push(p); }
  // journal trades still alone (typically a mistyped date): same direction and outcome within 45 days
  const late = [];
  for (const t of pool.filter(t => !usedT.has(t.id))) for (const [bi, b] of broker.entries()) {
    if (usedB.has(bi) || t.dir !== b.dir) continue;
    const d = dayDiff(t.open, b.openAt), rrReal = b.pnl / (startEquity * (t.risk || 1) / 100);
    if (d > 45 || Math.sign(t.rr || 0) !== Math.sign(rrReal) || Math.abs((t.rr || 0) - rrReal) > 0.5) continue;
    late.push({ t, bi, b, score: d / 10 + (t.pair === b.pair ? 0 : 2) + Math.abs((t.rr || 0) - rrReal), d, signOk: true, rrReal, late: true });
  }
  late.sort((a, b) => a.score - b.score);
  for (const p of late) if (!usedT.has(p.t.id) && !usedB.has(p.bi)) { usedT.add(p.t.id); usedB.add(p.bi); matches.push(p); }

  const fmt = x => (x > 0 ? "+" : "") + x.toFixed(2);
  console.log(`Account ${ACC} (${args.name || "unchanged name"}), start $${startEquity}, broker ${from} … ${to}: ${broker.length} trades, P&L ${fmt(broker.reduce((s, b) => s + b.pnl, 0))}`);
  console.log(`Journal candidates ${pool.length}, matched ${matches.length}\n`);
  console.log("journal                         | broker                                   | rr journal → real | $");
  for (const m of matches.sort((a, b) => a.t.open < b.t.open ? -1 : 1)) {
    const result = Math.abs(m.rrReal) < 0.1 ? "be" : m.rrReal > 0 ? "win" : "lose";
    m.patch = { accountId: ACC, pair: m.b.pair, pnl: m.b.pnl, rr: +m.rrReal.toFixed(2), result: m.t.result === "be" && Math.abs(m.rrReal) < 0.5 ? "be" : result,
      entry: m.b.entry, sl: m.b.sl, tp: m.b.tp, exit: m.b.exit, lots: m.b.lots, openAt: m.b.openAt, closeAt: m.b.closeAt,
      open: m.b.openAt.slice(0, 10), close: m.b.closeAt.slice(0, 10) === m.b.openAt.slice(0, 10) ? null : m.b.closeAt.slice(0, 10) };
    console.log(`${m.t.open} ${(m.t.pair || "?" + m.b.pair).padEnd(6)} ${m.t.dir.padEnd(5)} ${(m.t.result || "").padEnd(4)} | ${m.b.openAt} → ${m.b.closeAt.slice(5)} ${m.b.pair.padEnd(6)} | ${fmt(m.t.rr || 0).padStart(6)} → ${fmt(m.rrReal).padStart(6)}${m.patch.result !== m.t.result ? " (" + m.t.result + "→" + m.patch.result + ")" : ""}${m.signOk ? "" : " SIGN?"}${m.late ? ` (date ${m.t.open}${m.t.pair !== m.b.pair ? ", pair " + m.t.pair : ""} corrected)` : ""} | ${fmt(m.b.pnl)}`);
  }
  const unJ = pool.filter(t => !usedT.has(t.id));
  let unB = broker.filter((_, i) => !usedB.has(i));
  const FOLD = +args["fold-under"] || 0;
  if (FOLD && matches.length) {
    const at = s => Date.parse(s);
    const days = new Map();
    for (const b of unB) days.set(b.openAt.slice(0, 10), [...(days.get(b.openAt.slice(0, 10)) || []), b]);
    const folded = new Set();
    for (const [, group] of days) {
      if (Math.abs(group.reduce((s2, b) => s2 + b.pnl, 0)) >= FOLD) continue;
      const b0 = group[0];
      const host = [...matches].sort((x, y) =>
        (Math.abs(at(x.b.openAt) - at(b0.openAt)) + (x.b.pair === b0.pair ? 0 : 864e5)) - (Math.abs(at(y.b.openAt) - at(b0.openAt)) + (y.b.pair === b0.pair ? 0 : 864e5)))[0];
      for (const b of group) {
        host.patch.merged = [...(host.patch.merged || []), { pair: b.pair, dir: b.dir, openAt: b.openAt, pnl: b.pnl }];
        host.patch.pnl = +(host.patch.pnl + b.pnl).toFixed(2);
        folded.add(b);
      }
    }
    for (const m of matches) if (m.patch.merged) {
      const rrNow = m.patch.pnl / (startEquity * (m.t.risk || 1) / 100);
      m.patch.rr = +rrNow.toFixed(2);
      m.patch.result = Math.abs(rrNow) < 0.1 || (m.t.result === "be" && Math.abs(rrNow) < 0.5) ? "be" : rrNow > 0 ? "win" : "lose";
      console.log(`  folded into ${m.b.openAt} ${m.b.pair}: ${m.patch.merged.map(x => `${x.pair} ${fmt(x.pnl)}`).join(", ")} → ${fmt(m.patch.pnl)}$ (${fmt(m.patch.rr)}R ${m.patch.result})`);
    }
    unB = unB.filter(b => !folded.has(b));
  } else matches.forEach(m => { m.patch.merged = null; });
  console.log(`\nJournal trades without a broker match (left as they are): ${unJ.length}`);
  unJ.forEach(t => console.log(`  ${t.open} ${t.pair} ${t.dir} ${t.result} ${fmt(t.rr || 0)}R`));
  console.log(`Broker trades not in the journal (not added): ${unB.length}, ${fmt(unB.reduce((s, b) => s + b.pnl, 0))}$`);
  unB.forEach(b => console.log(`  ${b.openAt} ${b.pair} ${b.dir} ${fmt(b.pnl)}`));
  // --add-rest: what is too big to fold becomes its own journal trade
  const added = args["add-rest"] ? unB.map(b => {
    const rr = +(b.pnl / (startEquity / 100)).toFixed(2);
    return { id: "b_" + b.openAt.replace(/\W/g, "") + "_" + b.pair, data: { accountId: ACC, pair: b.pair, dir: b.dir, result: Math.abs(rr) < 0.1 ? "be" : rr > 0 ? "win" : "lose",
      rr, risk: 1, tf: null, open: b.openAt.slice(0, 10), close: b.closeAt.slice(0, 10) === b.openAt.slice(0, 10) ? null : b.closeAt.slice(0, 10), shots: {},
      pnl: b.pnl, entry: b.entry, sl: b.sl, tp: b.tp, exit: b.exit, lots: b.lots, openAt: b.openAt, closeAt: b.closeAt, createdAt: Date.parse(b.openAt), src: "broker" } };
  }) : [];
  if (added.length) console.log(`Added as new journal trades: ${added.map(a => `${a.data.open} ${a.data.pair} ${fmt(a.data.pnl)}`).join(", ")}`);
  const synced = matches.reduce((s, m) => s + m.patch.pnl, 0) + added.reduce((s, a) => s + a.data.pnl, 0);
  console.log(`\nJournal P&L for this account after sync: ${fmt(synced)}$ of broker ${fmt(broker.reduce((s, b) => s + b.pnl, 0))}$`);
  if (!APPLY) { console.log("\nDry run. Add --apply to write."); return; }

  const writes = matches.map(m => ({ update: { name: DOC("trades", m.t.id), fields: wrap(m.patch).mapValue.fields }, updateMask: { fieldPaths: Object.keys(m.patch) } }));
  for (const a of added) writes.push({ update: { name: DOC("trades", a.id), fields: wrap(a.data).mapValue.fields } });
  const accPatch = { ...(args.name ? { name: args.name } : {}), ...(args.status ? { status: args.status } : {}), startEquity };
  writes.push({ update: { name: DOC("accounts", ACC), fields: wrap({ ...accPatch, risk: 1, payouts: [], createdAt: 0 }).mapValue.fields },
    updateMask: { fieldPaths: accDoc ? Object.keys(accPatch) : ["name", "status", "startEquity", "risk", "payouts", "createdAt"] } });
  const r = await fetch(`${BASE}:commit`, { method: "POST", headers: { authorization: `Bearer ${T}`, "content-type": "application/json" }, body: JSON.stringify({ writes }) });
  if (!r.ok) throw new Error(await r.text());
  console.log(`\nWritten: ${matches.length} trades updated, ${added.length} added, account ${ACC}.`);
}
main().catch(e => { console.error(e.message || e); process.exit(1); });
