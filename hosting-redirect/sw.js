// Retires the service worker people still have from journalfx-bchmnk.web.app: it served Space from its cache
// and would never see the move. It clears that cache, removes itself and sends open tabs to space-journal.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: "window" })) c.navigate("https://space-journal.web.app/" + new URL(c.url).hash);
})()));
