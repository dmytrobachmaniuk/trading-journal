// News page (spec 010): this week's Forex Factory calendar and live headlines, both from the
// space-news Worker. Read-only; independent of the per-trade news option.
import { h, icon } from "../ui.js";
import { loadNews, loadLive, currenciesFor, liveFor, pairsInHeadline, IMPACT } from "../news.js";
import { saveLists } from "../db.js";
import { utcToWall } from "../candles.js";

const ui = { impact: 3, mine: true, liveMine: true };
let timer = null, liveBox = null, calBox = null, lastCtx = null, lastLive = null;
// the watched pairs: the stars in Settings → Pairs, also the quick picks on a trade
const watched = ctx => ctx.lists.pairs.filter(p => p.watch && !p.hidden).map(p => p.name);

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short" });
const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? "now" : m < 60 ? m + " min" : m < 1440 ? Math.round(m / 60) + " h" : Math.round(m / 1440) + " d"; };
const until = ms => { const m = Math.round(ms / 60000); return m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)} h ${m % 60} min`; };
const SRC = { fxstreet: "FXStreet", financialjuice: "FinancialJuice", truth: "Trump" };

// Sunday..Saturday of this week, as Forex Factory counts it
function week() {
  const d = new Date(); d.setDate(d.getDate() - d.getDay());
  const iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const e = new Date(d); e.setDate(d.getDate() + 6);
  return [iso(d), iso(e)];
}

function drawCalendar(ctx, data) {
  const mine = new Set(watched(ctx).flatMap(currenciesFor));
  const evs = (data.events || []).filter(e => e.impact >= ui.impact && (!ui.mine || mine.has(e.cur)));
  const now = Date.now(), next = evs.find(e => Date.parse(e.t) > now && e.impact >= 3);
  const days = new Map();
  for (const e of evs) { const k = utcToWall(e.t).slice(0, 10); (days.get(k) || days.set(k, []).get(k)).push(e); }
  const controls = h("div", { class: "hstack", style: "gap: 8px; flex-wrap: wrap" },
    h("div", { class: "seg" }, [[3, "High"], [2, "+ Medium"], [1, "All"]].map(([v, l]) =>
      h("button", { type: "button", class: "seg__opt", "aria-pressed": String(ui.impact === v), onclick: () => { ui.impact = v; drawCalendar(ctx, data); } }, l))),
    h("div", { class: "seg" }, [[true, "My pairs"], [false, "All currencies"]].map(([v, l]) =>
      h("button", { type: "button", class: "seg__opt", "aria-pressed": String(ui.mine === v), title: v ? [...mine].join(", ") : "", onclick: () => { ui.mine = v; drawCalendar(ctx, data); } }, l))));
  const body = evs.length ? [...days].map(([day, list]) => h("div", { class: "nday" },
    h("h3", { class: "nday__title" }, DAY.format(new Date(day + "T12:00:00"))),
    h("div", { class: "list news" }, ...list.map(e => {
      const past = Date.parse(e.t) <= now, isNext = e === next;
      return h("div", { class: "news__row" + (past ? " is-past" : "") + (isNext ? " is-during" : "") },
        h("span", { class: "news__time num" }, utcToWall(e.t).slice(11)), h("span", { class: "impact impact--" + e.impact, title: IMPACT[e.impact] + " impact" }),
        h("span", { class: "news__cur" }, e.cur), h("span", { class: "news__title" }, e.title),
        h("span", { class: "news__nums t-small c-3 num" }, [e.f && "f " + e.f, e.p && "p " + e.p].filter(Boolean).join(" · ")),
        isNext ? h("span", { class: "news__tag" }, until(Date.parse(e.t) - now)) : null);
    }))))
    : [h("p", { class: "t-small c-3" }, data.error ? "The calendar is unavailable right now." : "Nothing at this impact for these currencies this week.")];
  calBox.replaceChildren(controls, ...body);
}

function drawLive(ctx, data) {
  if (!data) return liveBox.replaceChildren(h("p", { class: "t-small c-3" }, "Loading…"));
  if (!data.items?.length) return liveBox.replaceChildren(h("p", { class: "t-small c-3" }, "Headlines are unavailable right now."));
  const down = (data.sources || []).filter(s => !s.ok).map(s => s.name), pairs = watched(ctx);
  const items = ui.liveMine ? liveFor(data.items, pairs) : data.items.map(i => ({ ...i, pairs: pairsInHeadline(i.title, pairs) }));
  liveBox.replaceChildren(
    h("div", { class: "seg", style: "margin-bottom: 12px" }, [[true, "My pairs"], [false, "Everything"]].map(([v, l]) =>
      h("button", { type: "button", class: "seg__opt", "aria-pressed": String(ui.liveMine === v), onclick: () => { ui.liveMine = v; drawLive(ctx, data); } }, l))),
    down.length ? h("p", { class: "t-small c-3", style: "margin: 0 0 8px" }, `Not answering: ${down.join(", ")}`) : "",
    items.length ? h("div", { class: "list news" }, ...items.map(i => h("a", { class: "live__row" + (i.hot ? " is-hot" : ""), href: i.url, target: "_blank", rel: "noopener" },
      h("span", { class: "live__meta" }, h("span", { class: "live__src live__src--" + i.src }, SRC[i.src] || i.src), h("span", { class: "num" }, ago(i.t)),
        ...i.pairs.map(p => h("span", { class: "live__pair" }, p))),
      h("span", { class: "live__title" }, i.title))))
      : h("p", { class: "t-small c-3" }, "Nothing about your pairs in the latest headlines."));
}

async function refreshLive(ctx) { lastLive = await loadLive(); if (lastCtx === ctx) drawLive(ctx, lastLive); }

// the watched pairs as a row of toggles; a change is the same star as in Settings → Pairs
function assetRow(ctx) {
  const pairs = ctx.lists.pairs.filter(p => !p.hidden);
  return h("div", { class: "newsassets" }, h("span", { class: "t-label" }, "My pairs"),
    h("div", { class: "chips" }, pairs.map(p => h("button", { type: "button", class: "chip", "aria-pressed": String(!!p.watch),
      title: p.watch ? "Watched: its news shows here and it is a quick pick on trades" : "Watch this pair",
      onclick: () => saveLists({ ...ctx.lists, pairs: ctx.lists.pairs.map(x => x.name === p.name ? { ...x, watch: !x.watch } : x) }) },
      p.watch ? "★ " + p.name : p.name))));
}

export function unmount() { clearInterval(timer); timer = null; }

export function render(ctx) {
  lastCtx = ctx;
  calBox = h("div", { class: "vstack", style: "gap: 16px" }, h("p", { class: "t-small c-3" }, "Loading…"));
  liveBox = h("div");
  const [from, to] = week();
  loadNews(from, to).then(d => lastCtx === ctx && drawCalendar(ctx, d));
  drawLive(ctx, lastLive); refreshLive(ctx);
  clearInterval(timer); timer = setInterval(() => refreshLive(ctx), 60_000);
  return h("div", { class: "newspage" },
    h("div", { class: "pagehead" }, h("h1", { class: "t-title" }, "News")),
    assetRow(ctx),
    h("div", { class: "newsgrid" },
      h("section", { class: "vstack", style: "gap: 12px" }, h("div", { class: "section__head", style: "margin: 0" }, h("h2", { class: "t-sub" }, "This week"), h("span", { class: "t-small c-3" }, "Forex Factory")), calBox),
      h("section", { class: "vstack", style: "gap: 12px" }, h("div", { class: "section__head", style: "margin: 0" }, h("h2", { class: "t-sub" }, "Live"), h("span", { class: "t-small c-3 hstack", style: "gap: 6px" }, h("span", { class: "live__dot" }), "every minute")), liveBox)));
}
