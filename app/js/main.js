import { watchAuth, subscribe, signIn, signOut, LOCAL } from "./db.js";
import { enrich } from "./calc.js";
import { h, toast, icon } from "./ui.js";
import * as journal from "./views/journal.js";
import * as trade from "./views/trade.js";
import * as statsView from "./views/stats.js";
import * as accounts from "./views/accounts.js";
import * as settings from "./views/settings.js";

const root = document.getElementById("root");
// app context handed to every view
const ctx = {
  user: null, accounts: {}, trades: [], lists: null, rich: [],
  ui: { period: "all", from: "", to: "", accountId: "", pair: "", dir: "", result: "", group: "month", closed: {} },
  go: hash => { location.hash = hash; },
  refresh: () => render(),
};

const ROUTES = [
  [/^#\/trade\/new$/, () => trade, () => ({ id: null })],
  [/^#\/trade\/(.+)$/, () => trade, m => ({ id: m[1] })],
  [/^#\/stats$/, () => statsView, () => ({})],
  [/^#\/accounts\/(.+)$/, () => accounts, m => ({ id: m[1] })],
  [/^#\/accounts$/, () => accounts, () => ({})],
  [/^#\/settings$/, () => settings, () => ({})],
  [/.*/, () => journal, () => ({})],
];
const section = hash => hash.startsWith("#/stats") ? "stats" : hash.startsWith("#/accounts") ? "accounts" : hash.startsWith("#/settings") ? "settings" : "journal";

let shell, main, current;
function buildShell() {
  const nav = (name, label, hash) => h("a", { class: "nav", href: hash, "data-sec": name }, icon(name), h("span", null, label));
  main = h("main");
  shell = h("div", { class: "shell" },
    h("aside", { class: "side" },
      h("div", { class: "brand" }, h("span", { class: "blob" }), "journalfx"),
      nav("journal", "Journal", "#/journal"), nav("stats", "Dashboard", "#/stats"),
      nav("accounts", "Accounts", "#/accounts"), nav("settings", "Settings", "#/settings"),
      h("div", { class: "side-foot" },
        h("button", { class: "nav", onclick: toggleTheme }, icon("theme"), h("span", null, "Theme")),
        h("button", { class: "nav", onclick: () => signOut() }, icon("out"), h("span", null, "Sign out")))),
    main);
  root.replaceChildren(shell);
}

function toggleTheme() {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const cur = document.documentElement.dataset.theme || (dark ? "dark" : "light");
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch {}
  render();
}

function render(fromData = false) {
  if (!ctx.user || !ctx.lists) return;
  if (!shell) buildShell();
  const hash = location.hash || "#/journal";
  for (const a of shell.querySelectorAll(".nav[data-sec]")) a.classList.toggle("on", a.dataset.sec === section(hash));
  const [re, view, params] = ROUTES.find(([re]) => re.test(hash));
  const v = view(), p = params(hash.match(re));
  // forms keep their in-progress edits when data arrives from the server
  if (fromData && current?.view === v && (v.keepOnData === true || v.keepOnData?.())) return;
  current = { view: v, hash };
  main.replaceChildren(v.render(ctx, p));
  if (!fromData) scrollTo(0, 0);
}

function showLogin(msg) {
  shell = null;
  root.replaceChildren(h("div", { class: "login" }, h("div", { class: "card" },
    h("span", { class: "blob" }), h("h1", null, "journalfx"),
    h("p", { class: "muted", style: "margin:0 0 12px" }, "Every trade, one calm place."),
    h("button", { class: "btn primary", onclick: () => signIn().catch(e => showLogin("Sign-in failed (" + e.code + ")")) }, "Sign in with Google"),
    msg && h("p", { class: "err" }, msg),
    LOCAL && h("p", { class: "muted", style: "font-size:12px;margin-top:16px" }, "Local emulator mode"))));
}

let unsub = null;
watchAuth(user => {
  unsub?.(); unsub = null; ctx.user = user;
  if (!user) return showLogin();
  unsub = subscribe(s => {
    ctx.accounts = s.accounts; ctx.trades = s.trades; ctx.lists = s.lists;
    ctx.rich = enrich(s.trades, s.accounts);
    render(true);
  });
});
addEventListener("hashchange", () => render());
addEventListener("db-error", e => toast("Not saved: " + (e.detail?.code || "error"), "err"));
if ("serviceWorker" in navigator && (!LOCAL || location.search.includes("sw=1"))) navigator.serviceWorker.register("/sw.js");
