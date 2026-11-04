// Seeds the local emulators: test Google user trader@test.local + the Notion snapshot.
// Usage: npm run emu (first terminal), then npm run seed.
import { readFileSync } from "node:fs";

const PROJECT = "demo-journalfx", AUTH = "http://127.0.0.1:9099", FS = "http://127.0.0.1:8080";
const DB = `projects/${PROJECT}/databases/(default)/documents`;
const snap = JSON.parse(readFileSync(new URL("../tests/fixtures/notion-snapshot.json", import.meta.url)));

async function call(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { "content-type": "application/json", authorization: "Bearer owner", ...opts.headers } });
  if (!r.ok) throw new Error(`${opts.method || "GET"} ${url} → ${r.status} ${await r.text()}`);
  return r.json();
}

const value = v =>
  v === null || v === undefined ? { nullValue: null } :
  typeof v === "boolean" ? { booleanValue: v } :
  typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) :
  typeof v === "string" ? { stringValue: v } :
  Array.isArray(v) ? { arrayValue: { values: v.map(value) } } :
  { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)])) } };

// a fake chart picture so the screenshot viewer has something to show
function fakeShot(title, hue) {
  let x = 0, y = 300, path = "M0 300";
  for (let i = 0; i < 60; i++) { x += 26; y += Math.sin(i * 0.7 + hue) * 28 + (i % 7 - 3) * 6; path += ` L${x} ${y.toFixed(0)}`; }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><rect width="1600" height="900" fill="#fbfaf8"/><path d="${path}" fill="none" stroke="hsl(${hue * 40},45%,45%)" stroke-width="4" transform="translate(0 150)"/><rect x="1000" y="250" width="420" height="160" fill="#4f7a8a" opacity=".15"/><text x="40" y="70" font-family="sans-serif" font-size="40" fill="#555">${title} · seed screenshot</text></svg>`;
  return { data: "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64"), w: 1600, h: 900 };
}

async function main() {
  try { await fetch(AUTH); } catch { console.error("Emulators are not running. Start them with: npm run emu"); process.exit(1); }

  const idToken = JSON.stringify({ sub: "trader-1", email: "trader@test.local", email_verified: true, name: "Test Trader" });
  const user = await call(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-key`, {
    method: "POST", body: JSON.stringify({ postBody: `id_token=${encodeURIComponent(idToken)}&providerId=google.com`, requestUri: "http://localhost", returnSecureToken: true }),
  });
  const uid = user.localId;

  await fetch(`${FS}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });

  const docs = [];
  const put = (path, data) => docs.push({ update: { name: `${DB}/users/${uid}/${path}`, fields: value(data).mapValue.fields } });
  snap.accounts.forEach(a => put("accounts/fp", { ...a, payouts: [], createdAt: 0 }));
  put("config/lists", {
    pairs: [["EURUSD", "Forex"], ["XAU", "Metals"], ["GER40", "Indices"], ["US100", "Indices"]].map(([name, group]) => ({ name, group, watch: true, hidden: false })),
    tfs: ["M5", "M15", "M30", "H1", "H4", "D1"],
  });
  snap.trades.forEach(([no, open, close, acc, dir, pair, result, rr, risk], i) => {
    const id = `seed${String(i).padStart(3, "0")}`;
    const withShots = no === 71;
    put(`trades/${id}`, { accountId: acc ? "fp" : null, pair, dir, result, rr, risk, tf: withShots ? "H1" : null, open, close,
      shots: withShots ? { exit: true, htf: true, ltf: true } : {}, createdAt: no * 1000 + i, src: "seed" });
    if (withShots) ["exit", "htf", "ltf"].forEach((slot, k) => put(`shots/${id}_${slot}`, { tradeId: id, slot, ...fakeShot(`#71 ${slot}`, k + 1) }));
  });
  await call(`${FS}/v1/${DB}:commit`, { method: "POST", body: JSON.stringify({ writes: docs }) });
  console.log(`Seeded ${snap.trades.length} trades, ${snap.accounts.length} account for trader@test.local (uid ${uid}).`);
}
main().catch(e => { console.error(e.message); process.exit(1); });
