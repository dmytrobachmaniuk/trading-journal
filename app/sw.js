// Cache first, refresh in the background: repeat opens never wait on the network.
// Data sync is Firestore's job (IndexedDB cache), not this worker's.
const CACHE = "space-v45";
const SHELL = ["/", "/index.html", "/app.css", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/apple-touch-icon.png",
  "/js/main.js", "/js/env.js", "/js/db.js", "/js/config.js", "/js/calc.js", "/js/ui.js", "/js/charts.js", "/js/images.js",
  "/js/views/journal.js", "/js/views/trade.js", "/js/views/stats.js", "/js/views/accounts.js", "/js/views/settings.js", "/js/controls.js", "/js/chart.js", "/js/candles.js", "/js/gemini.js", "/js/autoshots.js", "/js/shotplan.js", "/js/news.js", "/js/views/news.js", "/js/icons.js", "/js/strategymodel.js", "/js/views/strategy.js"];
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
