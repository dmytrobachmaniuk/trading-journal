// Candles for the position chart. Two owner-key sources, both callable from the browser (CORS):
// - Capital.com demo API (API key + account email + API key password): forex, gold, DE40 (GER40),
//   US100, US500, EU50. Used first when it is set.
// - Twelve Data free plan: forex pairs (and gold if the plan allows); no indices.
// Times are the broker's wall clock (the browser's time zone), stored as if UTC so the chart
// axis reads exactly like the broker and the TradingView screenshots.
// On localhost without keys a deterministic demo series stands in, so the chart can be tested.
import { LOCAL } from "./env.js";

export const TF_MIN = { M1: 1, M5: 5, M15: 15, M30: 30, H1: 60, H4: 240, D1: 1440, W1: 10080 };
const TD_INTERVAL = { M1: "1min", M5: "5min", M15: "15min", M30: "30min", H1: "1h", H4: "4h", D1: "1day", W1: "1week" };
const twelveSymbol = pair => pair === "XAU" ? "XAU/USD" : /^[A-Z]{6}$/.test(pair || "") ? pair.slice(0, 3) + "/" + pair.slice(3) : null;

// demo first; an owner without a demo account falls back to the live API (read-only use: prices)
const CAPITAL_HOSTS = ["https://demo-api-capital.backend-capital.com/api/v1", "https://api-capital.backend-capital.com/api/v1"];
const CAP_RES = { M1: "MINUTE", M5: "MINUTE_5", M15: "MINUTE_15", M30: "MINUTE_30", H1: "HOUR", H4: "HOUR_4", D1: "DAY", W1: "WEEK" };
const CAP_EPIC = { XAU: "GOLD", XAG: "SILVER", GER40: "DE40", US100: "US100", US500: "US500", US30: "US30", STX50: "EU50", UK100: "UK100" };
export const capitalEpic = pair => CAP_EPIC[pair] || (/^[A-Z]{6}$/.test(pair || "") ? pair : null);
const hasCapital = keys => !!(keys?.capKey && keys?.capEmail && keys?.capPass);

export const wallToSec = s => Math.floor(Date.parse(s.length === 10 ? s + "T00:00:00Z" : s.length === 16 ? s + ":00Z" : s.replace(" ", "T") + "Z") / 1000);
export const secToWall = t => new Date(t * 1000).toISOString().slice(0, 16);
// a real UTC instant → the browser's wall clock as "YYYY-MM-DDTHH:MM"
const wallFmt = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const utcToWall = iso => wallFmt.format(new Date(iso)).replace(" ", "T");

// ---------- tiny IndexedDB cache ----------
let dbp;
const idb = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open("space-candles", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("c");
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function cacheGet(k) { try { const db = await idb(); return await new Promise(ok => { const q = db.transaction("c").objectStore("c").get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); }); } catch { return null; } }
async function cachePut(k, v) { try { const db = await idb(); db.transaction("c", "readwrite").objectStore("c").put(v, k); } catch {} }

function demo(pair, tf, from, to, near) {
  const step = TF_MIN[tf] * 60, out = [];
  let seed = [...pair].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) % 997, p = near || 100;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let t = Math.floor(from / step) * step; t <= to; t += step) {
    const o = p, c = o + (rnd() - 0.5) * p * 0.004, h = Math.max(o, c) + rnd() * p * 0.0015, l = Math.min(o, c) - rnd() * p * 0.0015;
    out.push({ time: t, open: o, high: h, low: l, close: c }); p = c;
  }
  return out;
}

// which source would serve this pair with the keys the owner has
export function sourceFor(pair, keys) {
  if (hasCapital(keys) && capitalEpic(pair)) return "capital";
  if (keys?.twelve && twelveSymbol(pair)) return "twelve";
  return LOCAL ? "demo" : null;
}

// candles covering [from, to] (seconds, wall-clock-as-UTC)
export async function getCandles({ pair, tf, from, to, keys, near }) {
  const src = sourceFor(pair, keys);
  if (!src) throw new Error(twelveSymbol(pair) && !keys?.twelve
    ? "Add Capital.com or a Twelve Data key in Settings → Integrations to see candles"
    : `${pair} candles need Capital.com in Settings → Integrations; Twelve Data's free plan has no indices`);
  if (src === "demo") return demo(pair, tf, from, to, near);
  const key = `${src}|${pair}|${tf}|${secToWall(from)}|${secToWall(to)}`;
  const hit = await cacheGet(key);
  if (hit) return hit;
  const rows = src === "capital" ? await fromCapital(capitalEpic(pair), tf, from, to, keys) : await fromTwelve(twelveSymbol(pair), tf, from, to, keys.twelve);
  // only cache ranges that are fully in the past
  if (rows.length && to < Date.now() / 1000 - 86400) cachePut(key, rows);
  return rows;
}

// ---------- Capital.com: a session (CST + X-SECURITY-TOKEN) lives 10 minutes after the last call ----------
// Capital.com allows about one sign-in a second: requests made together share one sign-in, a refused one
// is repeated after a pause, and after that the service is left alone for a while
let capSession = null; // { cst, token, at, who, base }
let capLogin = null, capBusy = null; // { who, p }, { who, until }
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
const TOO_MANY = /too.?many/i, RETRY = [1100, 2500], BUSY_MS = 30_000;
const BUSY = "Capital.com is busy right now. Try again in a minute";

function capitalSession(keys, fresh) {
  const who = keys.capKey + "|" + keys.capEmail;
  if (capLogin?.who === who) return capLogin.p;
  if (!fresh && capSession && capSession.who === who && Date.now() - capSession.at < 8 * 60_000) return Promise.resolve(capSession);
  if (capBusy?.who === who && Date.now() < capBusy.until) return Promise.reject(new Error(BUSY));
  const p = capitalSignIn(keys, who).finally(() => { capLogin = null; });
  capLogin = { who, p };
  return p;
}

async function capitalSignIn(keys, who) {
  let code;
  for (const base of CAPITAL_HOSTS) {
    let r;
    for (let i = 0; ; i++) {
      r = await fetch(`${base}/session`, {
        method: "POST", headers: { "X-CAP-API-KEY": keys.capKey, "content-type": "application/json" },
        body: JSON.stringify({ identifier: keys.capEmail, password: keys.capPass, encryptedPassword: false }),
      });
      if (r.ok) break;
      code = String((await r.json().catch(() => ({}))).errorCode || r.status);
      if (!(r.status === 429 || TOO_MANY.test(code))) break;
      if (i === RETRY.length) { capBusy = { who, until: Date.now() + BUSY_MS }; throw new Error(BUSY); }
      await sleep(RETRY[i]);
    }
    if (r.ok) {
      capSession = { cst: r.headers.get("CST"), token: r.headers.get("X-SECURITY-TOKEN"), at: Date.now(), who, base };
      return capSession;
    }
    // no account in this environment (e.g. no demo account yet): try the next one
    if (!/null\.accountId|account.not.found/i.test(code)) break;
  }
  throw new Error(/api.key/.test(code) ? "Capital.com rejected the API key — check it in Settings → Integrations"
    : /credentials|password|identifier/.test(code) ? "Capital.com rejected the email or the API key password — check them in Settings → Integrations"
    : /null\.accountId/.test(code) ? "Capital.com has no account for this login yet — open a demo account in Capital.com → Settings → My accounts"
    : "Capital.com sign-in failed: " + code);
}

async function fromCapital(epic, tf, from, to, keys) {
  // Capital.com takes UTC; the wall clock is within ±14 h of it, so ask wider and trim after converting
  const iso = s => new Date(s * 1000).toISOString().slice(0, 19);
  const step = TF_MIN[tf] * 60, out = [];
  let a = from - 14 * 3600;
  const end = Math.min(to + 14 * 3600, Math.floor(Date.now() / 1000) - 60);
  // at most 1000 candles per call
  while (a < end) {
    const b = Math.min(end, a + 990 * step);
    let s = await capitalSession(keys);
    const get = () => fetch(`${s.base}/prices/${encodeURIComponent(epic)}?resolution=${CAP_RES[tf]}&max=1000&from=${iso(a)}&to=${iso(b)}`,
      { headers: { CST: s.cst, "X-SECURITY-TOKEN": s.token } });
    let r = await get();
    if (r.status === 401) { s = await capitalSession(keys, true); r = await get(); }
    if (r.status === 429) { await sleep(RETRY[0]); r = await get(); }
    if (r.status === 429) throw new Error(BUSY);
    if (r.status === 404) throw new Error(`Capital.com has no ${epic}`);
    if (!r.ok) {
      const code = (await r.json().catch(() => ({}))).errorCode || r.status;
      if (/no.?prices|prices.not.found/i.test(code)) { a = b; continue; }
      throw new Error("Capital.com: " + code);
    }
    capSession.at = Date.now();
    const mid = p => (+p.bid + +p.ask) / 2;
    for (const p of (await r.json()).prices || [])
      out.push({ time: wallToSec(utcToWall(p.snapshotTimeUTC + "Z")), open: mid(p.openPrice), high: mid(p.highPrice), low: mid(p.lowPrice), close: mid(p.closePrice) });
    a = b;
  }
  const seen = new Set();
  return out.filter(c => c.time >= from && c.time <= to && !seen.has(c.time) && seen.add(c.time)).sort((x, y) => x.time - y.time);
}

async function fromTwelve(symbol, tf, from, to, key) {
  const u = new URL("https://api.twelvedata.com/time_series");
  Object.entries({ symbol, interval: TD_INTERVAL[tf], start_date: secToWall(from).replace("T", " "), end_date: secToWall(to).replace("T", " "),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, order: "ASC", outputsize: 5000, apikey: key }).forEach(([k, v]) => u.searchParams.set(k, v));
  const j = await (await fetch(u)).json();
  if (j.status === "error") throw new Error("Twelve Data: " + j.message);
  return (j.values || []).map(v => ({ time: wallToSec(v.datetime), open: +v.open, high: +v.high, low: +v.low, close: +v.close }));
}
