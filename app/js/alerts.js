// Alerts before red news (spec 013): a push on a phone, a popup in the open app on a computer.
// The choice belongs to the device, so it lives in localStorage.
import { h } from "./ui.js";
import { newsApi, vapidPublic } from "./config.js";
import { currenciesFor, dueAlerts, alertKey, newsReady } from "./news.js";
import { week } from "./views/news.js";
import { utcToWall } from "./candles.js";

const ON = "newsAlerts", SENT = "newsAlertsCur", SHOWN = "newsAlertsShown";
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };

export const alertsOn = () => read(ON) === "on";
export const isPhone = () => matchMedia("(pointer: coarse)").matches;
const pushWorks = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const currencies = ctx => [...new Set(ctx.lists.pairs.filter(p => p.watch && !p.hidden).flatMap(p => currenciesFor(p.name)))].sort();
const post = (path, body) => fetch(newsApi + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(r => r.ok ? r.json() : Promise.reject(new Error("push " + r.status)));
const toKey = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));

// turns alerts on or off for this device; returns a message when it could not be done
export async function setAlerts(on, ctx) {
  if (!isPhone()) { write(ON, on ? "on" : null); return null; }
  if (!on) {
    write(ON, null); write(SENT, null);
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription().catch(() => null);
    if (sub) { post("/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => {}); sub.unsubscribe().catch(() => {}); }
    return null;
  }
  if (!pushWorks()) return "Add Space to your home screen first, then turn this on there.";
  if (await Notification.requestPermission() !== "granted") return "Notifications are blocked for Space in this phone's settings.";
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(vapidPublic) });
    const cur = currencies(ctx);
    await post("/push/subscribe", { endpoint: sub.endpoint, cur, test: true });
    write(ON, "on"); write(SENT, cur.join());
    return null;
  } catch { return "Could not turn alerts on. Try again in a moment."; }
}

// the stars changed: tell the Worker which currencies this phone follows
async function syncStars(ctx) {
  const cur = currencies(ctx);
  if (cur.join() === read(SENT) || !pushWorks()) return;
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (sub) await post("/push/subscribe", { endpoint: sub.endpoint, cur });
  write(SENT, cur.join());
}

// ---------- computer: a popup while the app is open ----------
const HOUR = 3600_000;
let events = [], loadedAt = 0, box = null, title = "";

async function refresh() {
  if (Date.now() - loadedAt < HOUR) return;
  loadedAt = Date.now();
  const [from, to] = week();
  const r = await fetch(`${newsApi}/news?from=${from}&to=${to}`).catch(() => null);
  if (r?.ok) events = (await r.json()).events || []; else loadedAt = 0;
}

function dismiss(card) {
  card.remove();
  if (!box?.children.length && title) { document.title = title; title = ""; }
}

function popup(due) {
  if (!box) { box = h("div", { class: "newsalerts" }); document.body.append(box); }
  const mins = Math.max(1, Math.round((Date.parse(due[0].t) - Date.now()) / 60000));
  const card = h("div", { class: "newsalert", role: "alert" },
    h("div", { class: "newsalert__head" }, h("span", { class: "impact impact--3" }), h("strong", null, `Red news in ${mins} min`), h("span", { class: "num c-3" }, utcToWall(due[0].t).slice(11))),
    ...due.map(e => h("div", { class: "newsalert__row" }, h("span", { class: "news__cur" }, e.cur), h("span", null, e.title))),
    h("div", { class: "newsalert__foot" },
      h("a", { class: "btn btn--secondary", href: "#/news", onclick: () => dismiss(card) }, "Open News"),
      h("button", { type: "button", class: "btn btn--primary", onclick: () => dismiss(card) }, "Got it")));
  box.append(card);
  if (!title) title = document.title;
  document.title = `● ${due[0].cur} news in ${mins} min`;
}

async function tick(ctx) {
  if (!alertsOn() || isPhone() || !ctx.lists) return;
  await refresh();
  const shown = new Set((read(SHOWN) || "").split("\n").filter(Boolean));
  const due = dueAlerts(events, new Set(currencies(ctx)), Date.now(), shown);
  if (!due.length) return;
  write(SHOWN, [...shown, ...due.map(alertKey)].slice(-50).join("\n"));
  // events at different moments are separate alerts
  for (const t of new Set(due.map(e => e.t))) popup(due.filter(e => e.t === t));
}

// called whenever the data arrives
let timer = null;
export function watchAlerts(ctx) {
  if (!newsReady) return;
  if (isPhone()) { if (alertsOn()) syncStars(ctx).catch(() => {}); return; }
  if (!timer) { timer = setInterval(() => tick(ctx), 20_000); tick(ctx); }
}
