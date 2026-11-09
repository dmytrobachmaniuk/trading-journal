// space-news: a Cloudflare Worker that keeps Forex Factory's calendar for Space (spec 009).
// - every hour (cron) it reads the public weekly feed and merges it into KV, one key per week;
// - GET /news?from=YYYY-MM-DD&to=YYYY-MM-DD returns { since, events } for Space's origins only;
// - GET /live returns the latest headlines (spec 010), fetched at most once a minute.
// Forex Factory has no history API, so history starts on the first run.
import { FEED, normalize, weekKey, merge, weeksBetween, missingCurrentWeek } from "./ff.js";
import { SOURCES, parseRss, mergeLive } from "./live.js";
import { dueAt, upcoming, validSub, subKey, send, MAX_SUBS, LEAD } from "./push.js";

const ORIGINS = ["https://space-journal.web.app", "http://localhost:5000", "http://127.0.0.1:5000"];

// reads the feed into KV and notes how it went, so a silent cron failure can be seen at GET /status
async function collect(env) {
  try {
    const weeks = await store(env);
    await env.NEWS.put("status", JSON.stringify({ at: new Date().toISOString(), ok: true, weeks }));
    return weeks;
  } catch (e) {
    await env.NEWS.put("status", JSON.stringify({ at: new Date().toISOString(), ok: false, error: String(e.message || e) }));
    return [];
  }
}

async function store(env) {
  const r = await fetch(FEED, { headers: { "user-agent": UA, accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10000) });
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

// every source at once. A source that fails, is slow or rate-limits (FinancialJuice, FXStreet from
// Cloudflare's network now and then) falls back to its last good answer, kept for 12 hours.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
async function live() {
  const cache = caches.default;
  const results = await Promise.all(SOURCES.map(async s => {
    const key = new Request("https://space-news.internal/last/" + s.id);
    try {
      const r = await fetch(s.url, { headers: { "user-agent": UA, accept: "application/rss+xml, application/xml, text/xml" }, cache: "no-store", signal: AbortSignal.timeout(6000) });
      const items = r.ok ? parseRss(await r.text(), s.id) : [];
      if (items.length) {
        await cache.put(key, new Response(JSON.stringify(items), { headers: { "cache-control": "public, max-age=43200" } }));
        return { items, ok: true };
      }
    } catch {}
    const last = await cache.match(key);
    return { items: last ? await last.json() : [], ok: false, stale: !!last };
  }));
  return { at: new Date().toISOString(), sources: SOURCES.map((s, i) => ({ id: s.id, name: s.name, ok: results[i].ok, stale: results[i].stale || false })),
    items: mergeLive(results.map(r => r.items)) };
}

// every minute: pushes each device whose currencies have a red event due in 10 minutes
async function alerts(env, scheduled) {
  const due = dueAt(JSON.parse(await env.NEWS.get("w:" + weekKey(new Date(scheduled + LEAD).toISOString())) || "[]"), scheduled);
  if (!due.length) return;
  const { keys } = await env.NEWS.list({ prefix: "sub:" }), jwk = JSON.parse(env.VAPID_JWK);
  await Promise.all(keys.filter(k => due.some(e => k.metadata?.cur.includes(e.cur))).map(async k => {
    if (await send(jwk, k.metadata.e).catch(() => "error") === "gone") await env.NEWS.delete(k.name);
  }));
}

// subscribe, unsubscribe, and what a device should show when a push wakes it
async function push(req, env, path, headers) {
  const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...headers, "cache-control": "no-store" } });
  if (req.method !== "POST" || !headers["access-control-allow-origin"]) return reply({ error: "forbidden" }, 403);
  const body = await req.json().catch(() => null), key = body?.endpoint ? await subKey(String(body.endpoint)) : null;
  if (!key) return reply({ error: "endpoint is required" }, 400);
  if (path === "/push/unsubscribe") { await env.NEWS.delete(key); return reply({ ok: true }); }
  if (path === "/push/due") {
    const { metadata } = await env.NEWS.getWithMetadata(key), now = Date.now();
    const events = metadata ? upcoming(JSON.parse(await env.NEWS.get("w:" + weekKey(new Date(now).toISOString())) || "[]"), metadata.cur, now) : [];
    return reply({ events });
  }
  if (path !== "/push/subscribe" || !validSub(body)) return reply({ error: "bad subscription" }, 400);
  const known = await env.NEWS.getWithMetadata(key);
  if (!known.metadata && (await env.NEWS.list({ prefix: "sub:", limit: MAX_SUBS })).keys.length >= MAX_SUBS) return reply({ error: "full" }, 429);
  await env.NEWS.put(key, "1", { metadata: { e: body.endpoint, cur: body.cur } });
  const sent = body.test ? await send(JSON.parse(env.VAPID_JWK), body.endpoint).catch(() => "error") : "skipped";
  return reply({ ok: true, sent });
}

function cors(req) {
  const o = req.headers.get("origin");
  return ORIGINS.includes(o) ? { "access-control-allow-origin": o, vary: "origin" } : {};
}

export default {
  async scheduled(ev, env, ctx) { ctx.waitUntil(ev.cron === "* * * * *" ? alerts(env, ev.scheduledTime) : collect(env)); },
  async fetch(req, env) {
    const url = new URL(req.url), h = { "content-type": "application/json", "cache-control": "public, max-age=900", ...cors(req) };
    if (req.method === "OPTIONS") return new Response(null, { headers: { ...h, "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type" } });
    if (url.pathname.startsWith("/push/")) return push(req, env, url.pathname, h);
    if (url.pathname === "/live") {
      // one shared copy per minute at the edge, so the sources are asked rarely
      const cache = caches.default, key = new Request(url.origin + "/live");
      let res = await cache.match(key);
      if (!res) { res = new Response(JSON.stringify(await live()), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } }); await cache.put(key, res.clone()); }
      return new Response(res.body, { headers: { ...h, "cache-control": "no-store" } });
    }
    if (url.pathname === "/status") return new Response(await env.NEWS.get("status") || "{}", { headers: { ...h, "cache-control": "no-store" } });
    if (url.pathname !== "/news") return new Response("not found", { status: 404 });
    const from = url.searchParams.get("from"), to = url.searchParams.get("to");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from || "") || !/^\d{4}-\d{2}-\d{2}$/.test(to || "") || from > to)
      return new Response(JSON.stringify({ error: "from and to are YYYY-MM-DD" }), { status: 400, headers: h });
    const weeks = weeksBetween(from, to);
    let lists = await Promise.all(weeks.map(w => env.NEWS.get("w:" + w)));
    // a new week the cron has not stored yet is fetched now, at most once in 5 minutes
    if (missingCurrentWeek(weeks, lists, new Date().toISOString())) {
      const mark = new Request("https://space-news.internal/collecting");
      if (!(await caches.default.match(mark))) {
        await caches.default.put(mark, new Response("1", { headers: { "cache-control": "public, max-age=300" } }));
        await collect(env);
        lists = await Promise.all(weeks.map(w => env.NEWS.get("w:" + w)));
      }
    }
    const events = lists.flatMap(s => JSON.parse(s || "[]"));
    // an answer still missing the current week must not stay in the browser's cache
    const fresh = missingCurrentWeek(weeks, lists, new Date().toISOString()) ? { ...h, "cache-control": "no-store" } : h;
    return new Response(JSON.stringify({ since: await env.NEWS.get("since"), events }), { headers: fresh });
  },
};

export { collect };
