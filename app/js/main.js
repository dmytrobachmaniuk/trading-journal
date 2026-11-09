import { watchAuth, subscribe, signIn, signOut, LOCAL } from "./db.js";
import { enrich } from "./calc.js";
import { h, toast, icon } from "./ui.js";
import * as journal from "./views/journal.js";
import * as trade from "./views/trade.js";
import * as statsView from "./views/stats.js";
import * as accounts from "./views/accounts.js";
import * as settings from "./views/settings.js";
import * as strategy from "./views/strategy.js";
import * as newsView from "./views/news.js";
import { watchAlerts } from "./alerts.js";

const root = document.getElementById("root");
// app context handed to every view
const ctx = {
  user: null, accounts: {}, trades: [], lists: null, rich: [],
  ui: { period: "quarter", from: "", to: "", accountId: "", pair: "", dir: "", result: "", news: "", group: "month", view: "list", closed: {} },
  go: hash => { location.hash = hash; },
  refresh: () => render(),
  // re-render in place, keeping the scroll position (filters changed inside an open panel)
  redraw: () => render(true),
  signOut: () => signOut(),
  setTheme,
};

const ROUTES = [
  [/^#\/trade\/new$/, () => trade, () => ({ id: null })],
  [/^#\/trade\/(.+)$/, () => trade, m => ({ id: m[1] })],
  [/^#\/stats$/, () => statsView, () => ({})],
  [/^#\/accounts\/(.+)$/, () => accounts, m => ({ id: m[1] })],
  [/^#\/accounts$/, () => accounts, () => ({})],
  [/^#\/settings$/, () => settings, () => ({})],
  [/^#\/settings\/(\w+)$/, () => settings, m => ({ tab: m[1] })],
  [/^#\/strategy$/, () => strategy, () => ({})],
  [/^#\/strategy\/edit$/, () => strategy, () => ({ edit: true })],
  [/^#\/news$/, () => newsView, () => ({})],
  [/.*/, () => journal, () => ({})],
];
const section = hash => hash.startsWith("#/stats") ? "stats" : hash.startsWith("#/accounts") ? "accounts" : hash.startsWith("#/settings") ? "settings" : hash.startsWith("#/strategy") ? "strategy" : hash.startsWith("#/news") ? "news" : hash.startsWith("#/trade") ? "trade" : "journal";

// Light / Dark / System; System leaves the attribute off and follows the OS
function setTheme(t) {
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
  try { t === "system" ? localStorage.removeItem("theme") : localStorage.setItem("theme", t); } catch {}
  render();
}

let shell, main, current, banner;
function buildShell() {
  const sn = (sec, label, hash, ic) => h("a", { class: "sn", href: hash, "data-sec": sec }, icon(ic), label);
  const bb = (sec, label, hash, ic) => h("a", { class: "bb", href: hash, "data-sec": sec }, icon(ic), label);
  main = h("main", { class: "shell__main" });
  banner = h("div", { class: "banner banner--warn", hidden: navigator.onLine, style: "margin-bottom: 16px" }, icon("cloud-off", "i--16"), h("span", null, "Offline · changes are kept and will sync"));
  shell = h("div", { class: "shell" },
    h("nav", { class: "sidenav", "aria-label": "Main" },
      h("a", { class: "sidenav__brand", href: "#/journal", title: "Journal" }, h("span", { class: "sidenav__logo", "aria-hidden": "true" }, icon("orbit")), "Space"),
      h("a", { class: "btn btn--primary btn--block", href: "#/trade/new", style: "margin-bottom: 12px" }, icon("plus"), "New trade", h("span", { class: "kbd" }, "N")),
      sn("journal", "Journal", "#/journal", "journal"), sn("stats", "Dashboard", "#/stats", "dash"),
      sn("accounts", "Accounts", "#/accounts", "wallet"), sn("news", "News", "#/news", "news"), sn("strategy", "Strategy", "#/strategy", "book"), sn("settings", "Settings", "#/settings", "settings")),
    h("div", { style: "flex: 1; min-width: 0" }, main),
    h("nav", { class: "bottombar", "aria-label": "Main" },
      bb("journal", "Journal", "#/journal", "journal"), bb("stats", "Dashboard", "#/stats", "dash"),
      h("a", { class: "bb__new", href: "#/trade/new", "aria-label": "New trade" }, icon("plus")),
      bb("accounts", "Accounts", "#/accounts", "wallet"), bb("settings", "Settings", "#/settings", "settings")));
  root.replaceChildren(shell);
}

function render(fromData = false) {
  if (!ctx.user || !ctx.lists) return;
  if (!shell) buildShell();
  const hash = location.hash || "#/journal";
  const sec = section(hash);
  for (const a of shell.querySelectorAll("[data-sec]")) {
    if (a.dataset.sec === sec) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  const [re, view, params] = ROUTES.find(([re]) => re.test(hash));
  const v = view(), p = params(hash.match(re));
  // forms keep their in-progress edits when data arrives from the server
  if (fromData && current?.view === v && current.hash === hash && (v.keepOnData === true || v.keepOnData?.())) return;
  if (current?.view !== v) current?.view.unmount?.();
  current = { view: v, hash };
  main.replaceChildren(h("div", { class: "container" }, banner, v.render(ctx, p)));
  if (!fromData) scrollTo(0, 0);
}

function showSignIn(msg) {
  shell = null;
  root.replaceChildren(h("div", { class: "signin" }, h("div", { class: "signin__box" },
    h("span", { class: "signin__mark" }, icon("orbit")),
    h("h1", { style: "margin: 8px 0 0; font-size: 36px; line-height: 40px; font-weight: 800; letter-spacing: -0.02em" }, "Space"),
    h("p", { style: "margin: 0 0 16px; font-size: 17px; line-height: 25px; color: var(--text-2)" }, "Your trading journal. Log a trade in seconds, see the month at a glance."),
    h("button", { class: "btn btn--secondary btn--lg btn--block", style: "gap: 12px", onclick: () => signIn().catch(e => showSignIn("Sign-in failed (" + e.code + ")")) },
      h("span", { class: "signin__g", "aria-hidden": "true" }, "G"), "Sign in with Google"),
    msg ? h("p", { class: "field__hint field__hint--warn", style: "margin: 0" }, msg) : h("p", { class: "t-small c-3", style: "margin: 0" }, "Works offline after the first sign-in."),
    LOCAL && h("p", { class: "t-small c-3", style: "margin: 0" }, "Local emulator mode"))));
}

let unsub = null;
watchAuth(user => {
  unsub?.(); unsub = null; ctx.user = user;
  if (!user) return showSignIn();
  unsub = subscribe(s => {
    ctx.accounts = s.accounts; ctx.trades = s.trades; ctx.lists = s.lists;
    ctx.rich = enrich(s.trades, s.accounts);
    render(true);
    watchAlerts(ctx);
  });
});
addEventListener("hashchange", () => render());
addEventListener("auth-error", e => { if (!ctx.user) showSignIn("Sign-in failed (" + (e.detail?.code || "error") + ")"); });
addEventListener("db-error", e => toast("Not saved: " + (e.detail?.code || "error"), "err"));
for (const ev of ["online", "offline"]) addEventListener(ev, () => { if (banner) banner.hidden = navigator.onLine; });
// N opens a new trade, unless typing; matched by the physical key so a Ukrainian layout works too
addEventListener("keydown", e => {
  if (e.code !== "KeyN" || e.ctrlKey || e.metaKey || e.altKey || !ctx.user) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName) || document.querySelector(".viewer--overlay")) return;
  e.preventDefault(); ctx.go("#/trade/new");
});
if ("serviceWorker" in navigator && (!LOCAL || location.search.includes("sw=1"))) {
  // the worker serves the cached app first; once a new version takes over, reload into it right away
  const hadWorker = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadWorker) location.reload(); });
  navigator.serviceWorker.register("/sw.js");
}
