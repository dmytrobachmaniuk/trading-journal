import { fbSelect, openCalendar, openPanel } from "../controls.js";
import { h, icon, pairIcon, fullDate, monthLabel, range, dayMon, daysLabel, pct, rr, rrFixed, money, tone, RESULT, DIR } from "../ui.js";
import { getShot } from "../db.js";
import { filterTrades, periodRange, byMonth, byKey, stats, balance } from "../calc.js";
import { allNews, newsIndex, newsPrefs } from "../news.js";

const PERIODS = [["all", "All time"], ["week", "This week"], ["month", "This month"], ["quarter", "This quarter"], ["custom", "Custom range"]];
const wideMQ = matchMedia("(min-width: 1200px)"); // the 11-column table needs the full 1000 px container
let lastCtx = null;
wideMQ.addEventListener("change", () => { if (lastCtx && !location.hash.startsWith("#/trade")) lastCtx.refresh(); });
export const isWide = () => wideMQ.matches;
// trade id → { covered, during } while news is on and loaded (spec 009)
let newsMarks = null;

// the news marks for this render, or null when the option is off or the data has not arrived
export function journalNews(ctx) {
  const np = newsPrefs(ctx.lists);
  if (!np.on) return null;
  const data = allNews(() => ctx.refresh());
  return data ? newsIndex(ctx.rich, data, np.impact) : null;
}
const newsFlag = t => newsMarks?.get(t.id)?.during ? h("span", { class: "newsflag", title: "High-impact news during the trade", "aria-label": "News during the trade" }) : null;

export function currentFilter(ui) {
  const r = ui.period === "custom" ? { from: ui.from, to: ui.to } : periodRange(ui.period);
  return { ...r, accountId: ui.accountId, pair: ui.pair, dir: ui.dir, result: ui.result };
}

// period + account (+ pair, direction, result when full) — one row of quiet text controls
export function filterBar(ctx, { full = true, style = "margin: 12px -10px 0" } = {}) {
  const ui = ctx.ui, set = (k, v) => { ui[k] = v; ctx.refresh(); };
  const accs = Object.values(ctx.accounts).sort((a, b) => a.name.localeCompare(b.name));
  const pairs = [...new Set([...ctx.lists.pairs.filter(p => !p.hidden).map(p => p.name), ...ctx.trades.map(t => t.pair).filter(Boolean)])];
  const news = newsPrefs(ctx.lists).on;
  const dateFb = (key, k) => {
    const b = h("button", { type: "button", class: "fb" + (ui[k] ? " is-set" : ""), "aria-haspopup": "dialog", "aria-expanded": "false",
      onclick: () => openCalendar(b, { value: ui[k] || null, onpick: v => set(k, v || ""), clearable: true, label: key }) },
      h("span", { class: "fb__key" }, key), ui[k] ? fullDate(ui[k]) : "Any", icon("cal", "i--16"));
    return b;
  };
  return h("div", { class: "filterbar", role: "toolbar", "aria-label": "Filters", style },
    fbSelect({ value: ui.period, options: PERIODS, onchange: v => set("period", v), set: true }),
    ui.period === "custom" && [
      dateFb("From", "from"), dateFb("To", "to")],
    fbSelect({ value: ui.accountId, options: [["", "All accounts"], ...accs.map(a => [a.id, a.name]), ["none", "No account"]], onchange: v => set("accountId", v), set: true }),
    full && [
      fbSelect({ key: "Pair", value: ui.pair, options: [["", "Any"], ...pairs.map(p => [p, p])], onchange: v => set("pair", v) }),
      h("span", { class: "filterbar__sep", "aria-hidden": "true" }),
      filterMenu(ctx, news),
      h("span", { class: "spacer" }),
      fbSelect({ key: "Group", value: ui.group, options: [["month", "Month"], ["account", "Account"]], onchange: v => set("group", v), set: false }),
      h("div", { class: "seg seg--icons", role: "group", "aria-label": "View" }, [["list", "journal", "List"], ["gallery", "image", "Gallery"]].map(([v, ic, l]) =>
        h("button", { type: "button", class: "seg__opt", "aria-pressed": String(ui.view === v), title: l, "aria-label": l, onclick: () => set("view", v) }, icon(ic, "i--16"))))]);
}

// Direction, Result and News in one panel; a change applies at once and keeps the panel open
function filterMenu(ctx, news) {
  const ui = ctx.ui;
  const groups = [["dir", "Direction", [["", "Any"], ["long", "Long"], ["short", "Short"]]], ["result", "Result", [["", "Any"], ["win", "Win"], ["lose", "Lose"], ["be", "BE"]]],
    news && ["news", "News", [["", "Any"], ["during", "During the trade"], ["none", "None"]]]].filter(Boolean);
  const n = groups.filter(([k]) => ui[k]).length;
  const btn = h("button", { type: "button", class: "fb fb--filters" + (n ? " is-set" : ""), "aria-haspopup": "dialog", "aria-expanded": "false", onclick: () => {
    const panel = h("div", { class: "fpanel" });
    const draw = () => panel.replaceChildren(...groups.map(([k, label, opts]) => h("div", { class: "fpanel__group" }, h("span", { class: "t-label" }, label),
      h("div", { class: "seg seg--block" }, opts.map(([v, l]) => h("button", { type: "button", class: "seg__opt", "aria-pressed": String((ui[k] || "") === v),
        onclick: () => { ui[k] = v; draw(); ctx.redraw(); } }, l))))),
      h("div", { class: "fpanel__foot" }, h("button", { type: "button", class: "btn btn--quiet btn--sm", disabled: !groups.some(([k]) => ui[k]),
        onclick: () => { for (const [k] of groups) ui[k] = ""; draw(); ctx.redraw(); } }, "Reset")));
    draw();
    openPanel(btn, panel, { label: "Filters" });
  } }, icon("filter", "i--16"), "Filters", n ? h("span", { class: "fb__count" }, n) : null);
  return btn;
}

const pairCell = (t, size) => h("span", { class: "trow__pair pairname" }, pairIcon(t.pair, size), t.pair || "—", newsFlag(t));

function rowWide(t) {
  const shots = Object.values(t.shots || {}).filter(Boolean).length;
  return h("a", { class: "trow trow--wide", href: "#/trade/" + t.id },
    h("span", { class: "trow__num" }, t.n),
    pairCell(t, 20),
    h("span", { class: "trow__dir" }, icon(t.dir, "i--16"), DIR[t.dir]),
    h("span", { class: "res" }, h("span", { class: "dot dot--" + (t.result === "lose" ? "loss" : t.result) }), RESULT[t.result]),
    h("span", { class: "c-2" }, t.tf || "—"),
    h("span", { class: "t-small c-3 num" }, range(t.open, t.close) + " · " + (t.days ? t.days + " d" : "same day")),
    h("span", { class: "shots-n" }, shots ? [icon("image", "i--16"), h("span", { class: "t-small num" }, shots)] : null),
    h("span", { class: "num cell-r" }, rrFixed(t.rr)),
    h("span", { class: "num cell-r c-2" }, +t.risk.toFixed(2) + "%"),
    h("span", { class: "trow__profit cell-r " + tone(t.profitPct) }, pct(t.profitPct)),
    h("span", { class: "num cell-r c-2" }, t.accountId ? money(t.profitMoney, true) : "—"));
}

function rowNarrow(t) {
  return h("a", { class: "trow", href: "#/trade/" + t.id },
    h("span", { class: "trow__num" }, t.n),
    h("span", { class: "trow__main" },
      h("span", { class: "trow__line" }, pairCell(t, 20), h("span", { class: "trow__dir" }, icon(t.dir, "i--16"), DIR[t.dir])),
      h("span", { class: "trow__meta" }, [dayMon(t.close || t.open), t.tf, daysLabel(t.days)].filter(Boolean).join(" · "))),
    h("span", { class: "trow__out" },
      h("span", { class: "trow__profit " + tone(t.profitPct) }, pct(t.profitPct)),
      h("span", { class: "trow__rr" }, t.result === "be" && !t.rr ? "BE" : rr(t.rr))));
}

const THEAD = () => h("div", { class: "thead", "aria-hidden": "true" }, h("span", null, "#"), h("span", null, "Pair"), h("span", null, "Direction"), h("span", null, "Result"),
  h("span", null, "TF"), h("span", null, "Dates"), h("span", null, "Shots"),
  h("span", { class: "cell-r" }, "RR"), h("span", { class: "cell-r" }, "Risk"), h("span", { class: "cell-r" }, "Profit"), h("span", { class: "cell-r" }, "$"));

// ---------- gallery (spec 011): a card per trade with its screenshot, loaded when it scrolls into view ----------
const thumbs = new Map(); // trade id → data URL, or null when it has no screenshot
const seen = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); e.target.load?.(); }
}, { rootMargin: "300px" });

function card(t) {
  const media = h("span", { class: "gcard__media" });
  const show = src => media.replaceChildren(src ? h("img", { src, alt: "", decoding: "async" }) : h("span", { class: "gcard__none" }, pairIcon(t.pair, 44)));
  const slot = ["exit", "ltf", "htf"].find(s => t.shots?.[s]);
  if (!slot) show(null);
  else if (thumbs.has(t.id)) show(thumbs.get(t.id));
  else { media.classList.add("is-loading"); media.load = () => getShot(t.id, slot).then(s => { thumbs.set(t.id, s?.data || null); media.classList.remove("is-loading"); show(s?.data); }); seen.observe(media); }
  return h("a", { class: "gcard", href: "#/trade/" + t.id }, media,
    h("span", { class: "gcard__body" },
      h("span", { class: "gcard__top" }, pairCell(t, 20), h("span", { class: "trow__profit " + tone(t.profitPct) }, pct(t.profitPct))),
      h("span", { class: "gcard__meta" }, h("span", { class: "c-3 num" }, "#" + t.n), h("span", { class: "trow__dir" }, icon(t.dir, "i--16"), DIR[t.dir]),
        h("span", { class: "res" }, h("span", { class: "dot dot--" + (t.result === "lose" ? "loss" : t.result) }), RESULT[t.result]),
        h("span", { class: "spacer" }), h("span", { class: "c-3 num" }, dayMon(t.close || t.open)))));
}

// a group the user never toggled follows its default (only the newest month starts open);
// a closed group renders only its header until opened
function group(ctx, key, title, g, openByDefault, wide, gallery) {
  const ui = ctx.ui;
  const open = key in ui.closed ? !ui.closed[key] : openByDefault;
  const listId = "g-" + key.replace(/[^\w-]/g, "");
  const list = h("div", { class: gallery ? "gallery" : "list", id: listId, hidden: !open });
  const sorted = () => [...g.trades].sort((a, b) => b.n - a.n);
  const fill = () => gallery ? list.replaceChildren(...sorted().map(card)) : list.replaceChildren(wide ? THEAD() : "", ...sorted().map(wide ? rowWide : rowNarrow));
  if (open) fill();
  const sec = h("section", { class: "month" + (open ? " month--open" : "") },
    h("button", { class: "month__head", "aria-expanded": String(open), "aria-controls": listId, onclick: e => {
      const opening = list.hidden;
      ui.closed[key] = !opening;
      if (opening && !list.childElementCount) fill();
      list.hidden = !opening; sec.classList.toggle("month--open", opening); e.currentTarget.setAttribute("aria-expanded", String(opening));
    } },
      icon("chev-r", "i--16 month__chev"),
      h("span", { class: "month__name" }, title),
      h("span", { class: "month__count" }, g.count + (g.count === 1 ? " trade" : " trades")),
      wide && h("span", { class: "month__wlb" }, `W ${g.wins} · L ${g.losses} · BE ${g.count - g.wins - g.losses}`),
      h("span", { class: "month__total " + tone(g.sumPct) }, pct(g.sumPct))),
    list);
  return sec;
}

export function render(ctx) {
  lastCtx = ctx;
  const ui = ctx.ui, wide = wideMQ.matches;
  newsMarks = journalNews(ctx);
  let list = filterTrades(ctx.rich, currentFilter(ui));
  // news filter: only trades on days with news data count either way
  if (newsMarks && ui.news) list = list.filter(t => { const m = newsMarks.get(t.id); return m?.covered && m.during === (ui.news === "during"); });
  const st = stats(list);
  const accList = Object.values(ctx.accounts);
  const acc = ui.accountId && ui.accountId !== "none" ? ctx.accounts[ui.accountId] : accList.length === 1 ? accList[0] : null;
  let body;
  if (!ctx.rich.length) body = h("div", { class: "empty", style: "padding-top: 72px" },
    h("span", { class: "empty__icon" }, icon("journal", "i--24")), h("h2", { class: "empty__title" }, "Your first trade goes here"),
    h("p", { class: "empty__text" }, "Log it right after you close it. Pair, result, RR — the rest can wait."),
    h("a", { class: "btn btn--primary btn--lg", href: "#/trade/new" }, icon("plus"), "New trade"));
  else if (!list.length) body = h("div", { class: "empty", style: "padding-top: 32px" },
    h("h2", { class: "empty__title" }, "No trades match"), h("p", { class: "empty__text" }, "Change or reset the filters."),
    h("button", { class: "btn btn--secondary", onclick: () => { Object.assign(ui, { period: "all", accountId: "", pair: "", dir: "", result: "", news: "" }); ctx.refresh(); } }, "Reset filters"));
  else body = [
    h("section", { class: "summary" },
      h("div", { class: "summary__main" }, h("span", { class: "t-label" }, `Net · ${st.count} trade${st.count === 1 ? "" : "s"}`),
        h("div", { class: "hstack", style: "gap: 14px; align-items: baseline; flex-wrap: wrap" },
          h("span", { class: "t-hero " + tone(st.netPct) }, pct(st.netPct)),
          st.netMoney ? h("span", { class: "t-sub c-2 num" }, money(st.netMoney, true)) : null)),
      h("div", { class: "summary__stats" },
        h("div", { class: "stat" }, h("span", { class: "stat__v" }, Math.round(st.winRatio * 100) + "%"), h("span", { class: "stat__k" }, "Win ratio")),
        h("div", { class: "stat" }, h("span", { class: "stat__v wlb" },
          h("span", null, h("span", { class: "wlb__k" }, "W"), st.wins), h("span", null, h("span", { class: "wlb__k" }, "L"), st.losses), h("span", null, h("span", { class: "wlb__k" }, "BE"), st.be)),
          h("span", { class: "stat__k" }, "Results")),
        wide && h("div", { class: "stat" }, h("span", { class: "stat__v" }, st.avgWinRR.toFixed(2) + " R"), h("span", { class: "stat__k" }, "Avg win")),
        acc && wide && h("div", { class: "stat" }, h("span", { class: "stat__v" }, money(balance(acc, ctx.rich))), h("span", { class: "stat__k" }, "Balance")))),
    h("div", { class: "months" }, ui.group === "account"
      ? byKey(list, t => t.accountId || "").map(g => group(ctx, "a:" + g.key, ctx.accounts[g.key]?.name || "No account", g, true, wide, ui.view === "gallery"))
      : byMonth(list).map((g, i) => group(ctx, g.key, monthLabel(g.key), g, i === 0, wide, ui.view === "gallery")))];
  return h("div", null,
    h("div", { class: "pagehead" }, h("h1", { class: "t-title" }, "Journal"), h("span", { class: "spacer" }),
      // phones have no side navigation: news and the strategy notes open from here
      h("a", { class: "btn btn--quiet btn--sm only-phone", href: "#/news" }, icon("news", "i--16"), "News"),
      h("a", { class: "btn btn--quiet btn--sm only-phone", href: "#/strategy" }, icon("book", "i--16"), "Strategy")),
    filterBar(ctx), body);
}
