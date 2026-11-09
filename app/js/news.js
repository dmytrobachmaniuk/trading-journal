// Economic news around trades (spec 009): Forex Factory events collected by the space-news Worker.
// The pure part (currencies, the window of a trade) is tested; the loader caches what it fetched.
import { utcToWall } from "./candles.js";
import { newsApi } from "./config.js";

// the option exists only once the Worker is deployed
export const newsReady = !!newsApi;

export const IMPACT = { 3: "High", 2: "Medium", 1: "Low", 0: "Holiday" };
const INDEX_CUR = { XAU: ["USD"], XAG: ["USD"], US100: ["USD"], US500: ["USD"], US30: ["USD"], GER40: ["EUR"], STX50: ["EUR"], UK100: ["GBP"], JP225: ["JPY"] };

// the currencies whose news moves a pair
export const currenciesFor = pair => INDEX_CUR[pair] || (/^[A-Z]{6}$/.test(pair || "") ? [pair.slice(0, 3), pair.slice(3)] : []);

// headline words per currency and per instrument (spec 010): a live headline belongs to a pair when it
// names the instrument or one of the currencies that move it, so dollar news shows for gold too
const CUR_WORDS = {
  USD: "usd|(?<!(australian|canadian|zealand|aussie|kiwi|singapore|hong kong|taiwan) )dollar|greenback|dxy|fed|fomc|powell|treasur(y|ies)|wall street|us (cpi|ppi|pce|gdp|jobs|jobless|nfp|payrolls|inflation|yields?|retail sales|economy)|non-?farm|payrolls|jolts|ism",
  EUR: "eur|euro|eurozone|euro area|ecb|lagarde",
  GBP: "gbp|pound|sterling|cable|boe|bailey|uk|britain|british",
  JPY: "jpy|yen|boj|ueda|japan(ese)?",
  CHF: "chf|franc|snb|swiss",
  CAD: "cad|loonie|boc|macklem|canada|canadian",
  AUD: "aud|aussie|rba|australia(n)?",
  NZD: "nzd|kiwi|rbnz|new zealand",
};
const PAIR_WORDS = {
  XAU: "gold|xau|bullion|precious metals?", XAG: "silver|xag", GER40: "dax|ger40|de40|german(y)?|bund",
  US100: "nasdaq|us100|nq|tech stocks", US500: "s&p( 500)?|spx|us500|stocks", US30: "dow|us30", STX50: "stoxx|stx50|eu50", UK100: "ftse|uk100",
};
// an index follows its central bank and economy, not its currency's exchange rate
const CB_WORDS = { USD: "fed|fomc|powell|us (cpi|gdp|jobs|nfp|payrolls|inflation)|non-?farm|payrolls", EUR: "ecb|lagarde|eurozone|euro area", GBP: "boe|bailey", JPY: "boj|ueda" };
const INDEX = new Set(["GER40", "US100", "US500", "US30", "STX50", "UK100", "JP225"]);
const wordsRe = {};
const pairRe = pair => wordsRe[pair] ||= new RegExp(`\\b(${[PAIR_WORDS[pair], ...currenciesFor(pair).map(c => (INDEX.has(pair) ? CB_WORDS : CUR_WORDS)[c])].filter(Boolean).join("|")}|${(pair || "").replace(/^(...)(...)$/, "$1/?$2")})\\b`, "i");

// the pairs among `pairs` a headline is about
export const pairsInHeadline = (title, pairs) => pairs.filter(p => pairRe(p).test(title));

// only what is still news: headlines from the last `hours`
export const recent = (items, hours = 12, now = Date.now()) => items.filter(i => now - Date.parse(i.t) <= hours * 3600_000);

// the live feed for chosen pairs: headlines about them, plus market-moving posts from Trump
export function liveFor(items, pairs) {
  return items.map(i => ({ ...i, pairs: pairsInHeadline(i.title, pairs) })).filter(i => i.pairs.length || (i.src === "truth" && i.hot));
}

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

// alerts before red news (spec 013): red events of `currencies` starting within `lead`, not shown yet
export const alertKey = e => `${e.t}|${e.cur}|${e.title}`;
export const dueAlerts = (events, currencies, now, shown, lead = 10 * 60_000) => events.filter(e => {
  const d = Date.parse(e.t) - now;
  return e.impact === 3 && currencies.has(e.cur) && d > 0 && d <= lead && !shown.has(alertKey(e));
});

// ---------- loader: one request per range, kept for the session ----------
const cache = new Map();
export function loadNews(from, to) {
  if (!newsApi) return Promise.resolve({ since: null, events: [] });
  const key = from + "|" + to;
  if (!cache.has(key)) cache.set(key, fetch(`${newsApi}/news?from=${from}&to=${to}`).then(r => r.ok ? r.json() : Promise.reject(new Error("news " + r.status)))
    .catch(e => { cache.delete(key); return { since: null, events: [], error: e.message }; }));
  return cache.get(key);
}

// the latest headlines for the News page (spec 010); null when they cannot be had
export const loadLive = () => newsApi ? fetch(`${newsApi}/live`).then(r => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null);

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
