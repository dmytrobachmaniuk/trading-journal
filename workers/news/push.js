// Web Push for alerts before red news (spec 013). No payload: the service worker asks what is due.
// The pure parts are shared with the tests.

export const LEAD = 10 * 60_000;
export const MAX_SUBS = 40;
const PUSH_HOSTS = /^(fcm\.googleapis\.com|.+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|.+\.notify\.windows\.com)$/;

// red events in the minute that ends `LEAD` after the run's scheduled time: each is due in exactly one run
export const dueAt = (events, scheduled) => events.filter(e => {
  const d = Date.parse(e.t) - scheduled;
  return e.impact === 3 && d > LEAD - 60_000 && d <= LEAD;
});

// what a device should show right now: red events of its currencies, starting within the lead time
export const upcoming = (events, cur, now) => events.filter(e => {
  const d = Date.parse(e.t) - now;
  return e.impact === 3 && cur.includes(e.cur) && d > -60_000 && d <= LEAD + 60_000;
});

export function validSub(body) {
  let host;
  try { const u = new URL(body?.endpoint); if (u.protocol !== "https:") return false; host = u.hostname; } catch { return false; }
  return PUSH_HOSTS.test(host) && Array.isArray(body.cur) && body.cur.length <= 12 && body.cur.every(c => /^[A-Z]{3}$/.test(c));
}

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const text = s => new TextEncoder().encode(s);

export const subKey = async endpoint => "sub:" + [...new Uint8Array(await crypto.subtle.digest("SHA-256", text(endpoint)))].map(b => b.toString(16).padStart(2, "0")).join("");

// the application server key the browser subscribes with: 0x04, x, y
export const publicKey = jwk => b64url([4, ...Uint8Array.from(atob(jwk.x.replace(/-/g, "+").replace(/_/g, "/").padEnd(44, "=")), c => c.charCodeAt(0)), ...Uint8Array.from(atob(jwk.y.replace(/-/g, "+").replace(/_/g, "/").padEnd(44, "=")), c => c.charCodeAt(0))]);

// the VAPID header for a push service
export async function vapid(jwk, endpoint, now = Date.now()) {
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = o => b64url(text(JSON.stringify(o)));
  const body = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: "https://space-journal.web.app" });
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, text(body));
  return `vapid t=${body}.${b64url(sig)},k=${publicKey(jwk)}`;
}

// "gone" when the push service no longer knows the device
export async function send(jwk, endpoint) {
  const r = await fetch(endpoint, { method: "POST", headers: { authorization: await vapid(jwk, endpoint), ttl: "600", urgency: "high", "content-length": "0" } });
  return r.status === 404 || r.status === 410 ? "gone" : r.ok ? "ok" : "error " + r.status;
}
