// space-news: a Cloudflare Worker that keeps Forex Factory's calendar for Space (spec 009).
// - every 6 hours (cron) it reads the public weekly feed and merges it into KV, one key per week;
// - GET /news?from=YYYY-MM-DD&to=YYYY-MM-DD returns { since, events } for Space's origins only;
// - GET /live returns the latest headlines (spec 010), fetched at most once a minute.
// Forex Factory has no history API, so history starts on the first run.
import { FEED, normalize, weekKey, merge, weeksBetween } from "./ff.js";
import { SOURCES, parseRss, mergeLive } from "./live.js";

const ORIGINS = ["https://space-journal.web.app", "https://journalfx-bchmnk.web.app", "http://localhost:5000", "http://127.0.0.1:5000"];

async function collect(env) {
  const r = await fetch(FEED, { headers: { "user-agent": "space-journal news collector (personal trading journal)" } });
  if (!r.ok) throw new Error("feed " + r.status);
  const byWeek = {};
  for (const e of normalize(await r.json())) (byWeek[weekKey(e.t)] ||= []).push(e);
  for (const [week, events] of Object.entries(byWeek)) {
    const old = JSON.parse(await env.NEWS.get("w:" + week) || "[]");
    await env.NEWS.put("w:" + week, JSON.stringify(merge(old, events)));
  }
  const weeks = Object.keys(byWeek).sort();
  if (weeks.length && !(await env.NEWS.get("since"))) await env.NEWS.put("since", weeks[0]);
  return weeks;
}

// every source at once; one that fails or is slow is skipped
async function live() {
  const lists = await Promise.all(SOURCES.map(async s => {
    try {
      const r = await fetch(s.url, { headers: { "user-agent": "Mozilla/5.0 (compatible; space-journal news page)" }, cache: "no-store", signal: AbortSignal.timeout(6000) });
      return r.ok ? parseRss(await r.text(), s.id) : [];
    } catch { return []; }
  }));
  return { at: new Date().toISOString(), sources: SOURCES.map((s, i) => ({ id: s.id, name: s.name, ok: lists[i].length > 0 })), items: mergeLive(lists) };
}

function cors(req) {
  const o = req.headers.get("origin");
  return ORIGINS.includes(o) ? { "access-control-allow-origin": o, vary: "origin" } : {};
}

export default {
  async scheduled(_, env, ctx) { ctx.waitUntil(collect(env)); },
  async fetch(req, env) {
    const url = new URL(req.url), h = { "content-type": "application/json", "cache-control": "public, max-age=900", ...cors(req) };
    if (req.method === "OPTIONS") return new Response(null, { headers: { ...h, "access-control-allow-methods": "GET" } });
    if (url.pathname === "/live") {
      // one shared copy per minute at the edge, so the sources are asked rarely
      const cache = caches.default, key = new Request(url.origin + "/live");
      let res = await cache.match(key);
      if (!res) { res = new Response(JSON.stringify(await live()), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } }); await cache.put(key, res.clone()); }
      return new Response(res.body, { headers: { ...h, "cache-control": "no-store" } });
    }
    if (url.pathname !== "/news") return new Response("not found", { status: 404 });
    const from = url.searchParams.get("from"), to = url.searchParams.get("to");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from || "") || !/^\d{4}-\d{2}-\d{2}$/.test(to || "") || from > to)
      return new Response(JSON.stringify({ error: "from and to are YYYY-MM-DD" }), { status: 400, headers: h });
    const weeks = weeksBetween(from, to);
    const lists = await Promise.all(weeks.map(w => env.NEWS.get("w:" + w)));
    const events = lists.flatMap(s => JSON.parse(s || "[]"));
    return new Response(JSON.stringify({ since: await env.NEWS.get("since"), events }), { headers: h });
  },
};

export { collect };
