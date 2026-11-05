// Pure trade maths. No DOM, no Firebase: imported by the app and by node tests.

const DAY = 86400000;
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };

export const byOrder = (a, b) => a.open < b.open ? -1 : a.open > b.open ? 1 : (a.createdAt || 0) - (b.createdAt || 0);

// trade id → number, 1..N by open date then creation time
export function numberTrades(trades) {
  const m = new Map();
  [...trades].sort(byOrder).forEach((t, i) => m.set(t.id, i + 1));
  return m;
}

export const days = (open, close) => close ? Math.round((parse(close) - parse(open)) / DAY) : 0;

// adds n, profitPct, profitMoney, days; returns a new array ordered by number
export function enrich(trades, accounts) {
  return [...trades].sort(byOrder).map((t, i) => {
    const acc = t.accountId ? accounts[t.accountId] : null;
    // a broker-synced trade carries its real dollar result; otherwise profit follows RR × risk
    if (t.pnl != null && acc) return { ...t, n: i + 1, profitPct: +(t.pnl / acc.startEquity * 100).toFixed(6), profitMoney: t.pnl, days: days(t.open, t.close) };
    const profitPct = +((t.rr || 0) * (t.risk || 0)).toFixed(6);
    return { ...t, n: i + 1, profitPct, profitMoney: acc ? Math.round(profitPct * acc.startEquity) / 100 : 0, days: days(t.open, t.close) };
  });
}

export function filterTrades(list, f = {}) {
  return list.filter(t =>
    (!f.from || t.open >= f.from) && (!f.to || t.open <= f.to) &&
    (!f.accountId || (f.accountId === "none" ? !t.accountId : t.accountId === f.accountId)) &&
    (!f.pair || t.pair === f.pair) && (!f.dir || t.dir === f.dir) && (!f.result || t.result === f.result));
}

export function periodRange(kind, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth();
  if (kind === "week") {
    const start = new Date(y, m, now.getDate() - ((now.getDay() + 6) % 7));
    return { from: iso(start), to: iso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)) };
  }
  if (kind === "month") return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)) };
  if (kind === "quarter") { const q = m - m % 3; return { from: iso(new Date(y, q, 1)), to: iso(new Date(y, q + 3, 0)) }; }
  if (kind === "year") return { from: `${y}-01-01`, to: `${y}-12-31` };
  return {};
}

// calendar months touched from a to b inclusive
export const monthsBetween = (a, b) => {
  const [ya, ma] = a.split("-").map(Number), [yb, mb] = b.split("-").map(Number);
  return (yb - ya) * 12 + mb - ma + 1;
};

export function equity(list) {
  let y = 0;
  return [...list].sort(byOrder).map(t => ({ x: t.n, y: (y += t.profitPct), t }));
}

export function stats(list) {
  const s = { count: list.length, wins: 0, losses: 0, be: 0, netPct: 0, netMoney: 0, winRR: 0, days: 0 };
  for (const t of list) {
    if (t.result === "win") { s.wins++; s.winRR += t.rr; } else if (t.result === "lose") s.losses++; else s.be++;
    s.netPct += t.profitPct; s.netMoney += t.profitMoney; s.days += t.days;
  }
  s.winRatio = s.wins + s.losses ? s.wins / (s.wins + s.losses) : 0;
  s.avgWinRR = s.wins ? s.winRR / s.wins : 0;
  s.avgDays = s.count ? s.days / s.count : 0;
  const sorted = [...list].sort(byOrder);
  s.months = sorted.length ? monthsBetween(sorted[0].open, sorted.at(-1).open) : 0;
  s.avgPerMonth = s.months ? s.netPct / s.months : 0;
  s.avgMoneyPerMonth = s.months ? s.netMoney / s.months : 0;
  let peak = 0, cum = 0, dd = 0;
  for (const t of sorted) { cum += t.profitPct; peak = Math.max(peak, cum); dd = Math.max(dd, peak - cum); }
  s.maxDD = +dd.toFixed(10);
  return s;
}

function group(list, keyOf) {
  const m = new Map();
  for (const t of list) {
    const k = keyOf(t);
    const g = m.get(k) || { key: k, trades: [], count: 0, sumPct: 0, sumMoney: 0, sumRR: 0, sumRisk: 0, wins: 0, losses: 0 };
    g.trades.push(t); g.count++; g.sumPct += t.profitPct || 0; g.sumMoney += t.profitMoney || 0;
    g.sumRR += t.rr || 0; g.sumRisk += t.risk || 0;
    if (t.result === "win") g.wins++; else if (t.result === "lose") g.losses++;
    m.set(k, g);
  }
  for (const g of m.values()) { g.avgRR = g.sumRR / g.count; g.avgRisk = g.sumRisk / g.count; }
  return m;
}

const blank = key => ({ key, trades: [], count: 0, sumPct: 0, sumMoney: 0, sumRR: 0, sumRisk: 0, wins: 0, losses: 0, avgRR: 0, avgRisk: 0 });

// newest month first; with fill: oldest first, every month present
export function byMonth(list, { fill = false } = {}) {
  const m = group(list, t => t.open.slice(0, 7));
  if (!fill) return [...m.values()].sort((a, b) => a.key < b.key ? 1 : -1);
  const keys = [...m.keys()].sort();
  if (!keys.length) return [];
  const out = [];
  for (let [y, mo] = keys[0].split("-").map(Number); ; mo++) {
    if (mo > 12) { mo = 1; y++; }
    const k = `${y}-${String(mo).padStart(2, "0")}`;
    out.push(m.get(k) || blank(k));
    if (k === keys.at(-1)) break;
  }
  return out;
}

export const byKey = (list, keyOf) => [...group(list, keyOf).values()].sort((a, b) => b.count - a.count);

export function byDay(list) {
  const m = new Map();
  for (const t of list) m.set(t.open, (m.get(t.open) || 0) + t.profitPct);
  return m;
}

export function balance(account, list) {
  const own = list.filter(t => t.accountId === account.id);
  return account.startEquity + own.reduce((s, t) => s + t.profitMoney, 0) - (account.payouts || []).reduce((s, p) => s + p.amount, 0);
}

export { iso as isoDate };
