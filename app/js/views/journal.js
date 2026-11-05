import { fbSelect, openCalendar } from "../controls.js";
import { h, icon, fullDate, monthLabel, range, dayMon, daysLabel, pct, rr, rrFixed, money, tone, RESULT, DIR } from "../ui.js";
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
  const nMore = [ui.pair, ui.dir, ui.result, news && ui.news].filter(Boolean).length;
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
      h("span", { class: "filterbar__sep", "aria-hidden": "true" }),
      h("button", { class: "fb fb--filters", "aria-expanded": String(ui.moreFilters), onclick: () => set("moreFilters", !ui.moreFilters) },
        icon("filter", "i--16"), "Filters", nMore ? h("span", { class: "fb__count" }, nMore) : null),
      h("div", { class: "filters-more" + (ui.moreFilters ? " is-open" : "") },
        fbSelect({ key: "Pair", value: ui.pair, options: [["", "Any"], ...pairs.map(p => [p, p])], onchange: v => set("pair", v) }),
        fbSelect({ key: "Direction", value: ui.dir, options: [["", "Any"], ["long", "Long"], ["short", "Short"]], onchange: v => set("dir", v) }),
        fbSelect({ key: "Result", value: ui.result, options: [["", "Any"], ["win", "Win"], ["lose", "Lose"], ["be", "BE"]], onchange: v => set("result", v) }),
        news && fbSelect({ key: "News", value: ui.news || "", options: [["", "Any"], ["during", "During the trade"], ["none", "None"]], onchange: v => set("news", v) })),
      h("span", { class: "spacer" }),
      fbSelect({ key: "Group", value: ui.group, options: [["month", "Month"], ["account", "Account"]], onchange: v => set("group", v), set: false })]);
}

function rowWide(t) {
  const shots = Object.values(t.shots || {}).filter(Boolean).length;
  return h("a", { class: "trow trow--wide", href: "#/trade/" + t.id },
    h("span", { class: "trow__num" }, t.n),
    h("span", { class: "trow__pair" }, t.pair || "—", newsFlag(t)),
    h("span", { class: "trow__dir" }, icon(t.dir, "i--16"), DIR[t.dir]),
    h("span", { class: "res" }, h("span", { class: "dot dot--" + (t.result === "lose" ? "loss" : t.result) }), RESULT[t.result]),
    h("span", { class: "num cell-r" }, rrFixed(t.rr)),
    h("span", { class: "num cell-r c-2" }, +t.risk.toFixed(2) + "%"),
    h("span", { class: "c-2" }, t.tf || "—"),
    h("span", { class: "t-small c-3 num" }, range(t.open, t.close) + " · " + (t.days ? t.days + " d" : "same day")),
    h("span", { class: "shots-n" }, shots ? [icon("image", "i--16"), h("span", { class: "t-small num" }, shots)] : null),
    h("span", { class: "trow__profit cell-r " + tone(t.profitPct) }, pct(t.profitPct)),
    h("span", { class: "num cell-r c-2" }, t.accountId ? money(t.profitMoney, true) : "—"));
}

function rowNarrow(t) {
  return h("a", { class: "trow", href: "#/trade/" + t.id },
    h("span", { class: "trow__num" }, t.n),
    h("span", { class: "trow__main" },
      h("span", { class: "trow__line" }, h("span", { class: "trow__pair" }, t.pair || "—", newsFlag(t)), h("span", { class: "trow__dir" }, icon(t.dir, "i--16"), DIR[t.dir])),
      h("span", { class: "trow__meta" }, [dayMon(t.close || t.open), t.tf, daysLabel(t.days)].filter(Boolean).join(" · "))),
    h("span", { class: "trow__out" },
      h("span", { class: "trow__profit " + tone(t.profitPct) }, pct(t.profitPct)),
      h("span", { class: "trow__rr" }, t.result === "be" && !t.rr ? "BE" : rr(t.rr))));
}

const THEAD = () => h("div", { class: "thead", "aria-hidden": "true" }, h("span", null, "#"), h("span", null, "Pair"), h("span", null, "Direction"), h("span", null, "Result"),
  h("span", { class: "cell-r" }, "RR"), h("span", { class: "cell-r" }, "Risk"), h("span", null, "TF"), h("span", null, "Dates"), h("span", null, "Shots"),
  h("span", { class: "cell-r" }, "Profit"), h("span", { class: "cell-r" }, "$"));

// a group the user never toggled follows its default (only the newest month starts open);
// a closed group renders only its header until opened
function group(ctx, key, title, g, openByDefault, wide) {
  const ui = ctx.ui;
  const open = key in ui.closed ? !ui.closed[key] : openByDefault;
  const listId = "g-" + key.replace(/[^\w-]/g, "");
  const list = h("div", { class: "list", id: listId, hidden: !open });
  const fill = () => list.replaceChildren(wide ? THEAD() : "", ...[...g.trades].sort((a, b) => b.n - a.n).map(wide ? rowWide : rowNarrow));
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
      ? byKey(list, t => t.accountId || "").map(g => group(ctx, "a:" + g.key, ctx.accounts[g.key]?.name || "No account", g, true, wide))
      : byMonth(list).map((g, i) => group(ctx, g.key, monthLabel(g.key), g, i === 0, wide)))];
  return h("div", null,
    h("div", { class: "pagehead" }, h("h1", { class: "t-title" }, "Journal"), h("span", { class: "spacer" }),
      // phones have no side navigation: news and the strategy notes open from here
      h("a", { class: "btn btn--quiet btn--sm only-phone", href: "#/news" }, icon("news", "i--16"), "News"),
      h("a", { class: "btn btn--quiet btn--sm only-phone", href: "#/strategy" }, icon("book", "i--16"), "Strategy")),
    filterBar(ctx), body);
}
