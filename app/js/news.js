// Economic news around trades (spec 009): Forex Factory events collected by the space-news Worker.
// The pure part (currencies, the window of a trade) is tested; the loader caches what it fetched.
import { utcToWall } from "./candles.js";
import { newsApi as prodApi } from "./config.js";
import { LOCAL } from "./env.js";

// locally the Worker runs under `wrangler dev`
const newsApi = LOCAL ? "http://127.0.0.1:8787" : prodApi;
// the option exists only once the Worker is deployed
export const newsReady = !!newsApi;

export const IMPACT = { 3: "High", 2: "Medium", 1: "Low", 0: "Holiday" };
const INDEX_CUR = { XAU: ["USD"], XAG: ["USD"], US100: ["USD"], US500: ["USD"], US30: ["USD"], GER40: ["EUR"], STX50: ["EUR"], UK100: ["GBP"], JP225: ["JPY"] };

// the currencies whose news moves a pair
export const currenciesFor = pair => INDEX_CUR[pair] || (/^[A-Z]{6}$/.test(pair || "") ? [pair.slice(0, 3), pair.slice(3)] : []);

// a trade's events: from `before` hours ahead of the open to the close, at `minImpact` or above;
// each with its wall-clock time and whether it fell inside the position. Without times the trade's
// day counts as the position.
export function tradeNews(trade, events, { minImpact = 3, before = 3 } = {}) {
  const cur = currenciesFor(trade.pair);
  if (!cur.length || !trade.open) return [];
  const open = trade.openAt || trade.open + "T00:00", close = trade.closeAt || (trade.close || trade.open) + "T23:59";
  const from = shift(open, trade.openAt ? -before : 0);
  return events.filter(e => e.impact >= minImpact && cur.includes(e.cur))
    .map(e => ({ ...e, wall: utcToWall(e.t) }))
    .filter(e => e.wall >= from && e.wall <= close)
    .map(e => ({ ...e, during: e.wall >= open && e.wall <= close }));
}
const shift = (wall, hours) => new Date(Date.parse(wall + ":00Z") + hours * 3600_000).toISOString().slice(0, 16);

// whether there is news data for a trade's day at all (collection started on `since`)
export const covered = (trade, since) => !!since && trade.open >= since;

// per trade id: { covered, during } — whether there is data for its day and whether news at
// `minImpact` or above fell inside the position
export function newsIndex(trades, data, minImpact = 3) {
  const m = new Map();
  for (const t of trades) {
    const ok = covered(t, data?.since);
    m.set(t.id, { covered: ok, during: ok && tradeNews(t, data.events, { minImpact, before: 0 }).some(e => e.during) });
  }
  return m;
}

// the journal's news option: off unless the trader turned it on in Settings
export const newsPrefs = (lists, ready = newsReady) => ({ on: ready && !!lists?.news?.on, impact: lists?.news?.impact ?? 3 });

// ---------- loader: one request per range, kept for the session ----------
const cache = new Map();
export function loadNews(from, to) {
  if (!newsApi) return Promise.resolve({ since: null, events: [] });
  const key = from + "|" + to;
  if (!cache.has(key)) cache.set(key, fetch(`${newsApi}/news?from=${from}&to=${to}`).then(r => r.ok ? r.json() : Promise.reject(new Error("news " + r.status)))
    .catch(e => { cache.delete(key); return { since: null, events: [], error: e.message }; }));
  return cache.get(key);
}

// everything from about 14 months back to next week, loaded once; `onReady` runs when it arrives
let all = null, allP = null;
export function allNews(onReady) {
  if (all) return all;
  if (!allP) {
    const d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    allP = loadNews(d(-410), d(7)).then(v => { all = v; onReady?.(); });
  }
  return null;
}
