// Forex Factory's weekly calendar feed → compact events kept per week (spec 009). Pure, shared by the
// Worker and the tests.

export const FEED = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";
const IMPACT = { High: 3, Medium: 2, Low: 1, Holiday: 0 };

// { title, country, date: "2026-11-02T22:30:00-05:00", impact, forecast, previous } → compact event
export function normalize(raw) {
  return raw.filter(e => e?.date && e.country && e.title && e.impact in IMPACT).map(e => ({
    t: new Date(e.date).toISOString(), cur: e.country, title: e.title, impact: IMPACT[e.impact],
    f: e.forecast || "", p: e.previous || "",
  }));
}

// Forex Factory weeks run Sunday to Saturday in New York; key a week by that Sunday's date
export function weekKey(iso) {
  const d = new Date(Date.parse(iso) - 5 * 3600_000);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}

// newer data wins for the same event (forecasts change during the week); the result is sorted by time
export function merge(old, fresh) {
  const key = e => `${e.t}|${e.cur}|${e.title}`, m = new Map(old.map(e => [key(e), e]));
  for (const e of fresh) m.set(key(e), e);
  return [...m.values()].sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : b.impact - a.impact);
}

// week keys covering [from, to] (ISO dates or instants)
export function weeksBetween(from, to) {
  const out = [];
  for (let k = weekKey(from + (from.length === 10 ? "T12:00:00Z" : "")), end = weekKey(to + (to.length === 10 ? "T12:00:00Z" : "")); k <= end;) {
    out.push(k);
    const d = new Date(k + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 7); k = d.toISOString().slice(0, 10);
    if (out.length > 60) break;
  }
  return out;
}

// the current week was asked for and nothing is stored for it
export function missingCurrentWeek(weeks, stored, nowIso) {
  const i = weeks.indexOf(weekKey(nowIso));
  return i >= 0 && !stored[i];
}
