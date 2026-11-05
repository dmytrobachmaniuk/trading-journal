// space-news: a Cloudflare Worker that keeps Forex Factory's calendar for Space (spec 009).
// - every 6 hours (cron) it reads the public weekly feed and merges it into KV, one key per week;
// - GET /news?from=YYYY-MM-DD&to=YYYY-MM-DD returns { since, events } for Space's origins only.
// Forex Factory has no history API, so history starts on the first run.
import { FEED, normalize, weekKey, merge, weeksBetween } from "./ff.js";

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

function cors(req) {
  const o = req.headers.get("origin");
  return ORIGINS.includes(o) ? { "access-control-allow-origin": o, vary: "origin" } : {};
}

export default {
  async scheduled(_, env, ctx) { ctx.waitUntil(collect(env)); },
  async fetch(req, env) {
    const url = new URL(req.url), h = { "content-type": "application/json", "cache-control": "public, max-age=900", ...cors(req) };
    if (req.method === "OPTIONS") return new Response(null, { headers: { ...h, "access-control-allow-methods": "GET" } });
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
