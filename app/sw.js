// Cache first, refresh in the background: repeat opens never wait on the network.
// Data sync is Firestore's job (IndexedDB cache), not this worker's.
const CACHE = "space-v53";
const SHELL = ["/", "/index.html", "/app.css", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/apple-touch-icon.png",
  "/js/main.js", "/js/env.js", "/js/db.js", "/js/config.js", "/js/calc.js", "/js/ui.js", "/js/charts.js", "/js/images.js",
  "/js/views/journal.js", "/js/views/trade.js", "/js/views/stats.js", "/js/views/accounts.js", "/js/views/settings.js", "/js/controls.js", "/js/chart.js", "/js/candles.js", "/js/gemini.js", "/js/autoshots.js", "/js/shotplan.js", "/js/levels.js", "/js/news.js", "/js/alerts.js", "/js/views/news.js", "/js/icons.js", "/js/strategymodel.js", "/js/views/strategy.js"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); });
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.pathname.startsWith("/__/")) return;
  const ok = u.origin === location.origin || (u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/")) || u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com" || (u.hostname === "cdn.jsdelivr.net" && u.pathname.startsWith("/npm/lightweight-charts@"));
  if (!ok) return;
  const key = e.request.mode === "navigate" ? "/index.html" : e.request;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(key);
    const net = fetch(e.request).then(r => { if (r.ok) c.put(key, r.clone()); return r; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});

// alerts before red news (spec 013): the push carries nothing, so ask what is due. A push must always
// show something; an empty answer is the test sent when alerts are turned on.
const NEWS_API = "https://space-news.space-journal.workers.dev";
async function showAlert() {
  const sub = await self.registration.pushManager.getSubscription();
  let events = null;
  try { events = (await (await fetch(NEWS_API + "/push/due", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub?.endpoint }) })).json()).events; } catch {}
  const title = events?.length ? "Red news in 10 min" : events ? "Space" : "Red news soon";
  const body = events?.length ? events.map(e => `${e.cur} · ${e.title}`).join("\n") : events ? "News alerts are on for this phone." : "Open News to see what is coming.";
  return self.registration.showNotification(title, { body, icon: "/icon-192.png", tag: events?.[0]?.t || "news", data: { url: "/#/news" } });
}
self.addEventListener("push", e => e.waitUntil(showAlert()));
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    const c = cs[0];
    if (!c) return self.clients.openWindow(e.notification.data.url);
    c.navigate?.(e.notification.data.url);
    return c.focus();
  }));
});
