import { h, icon, pairIcon, pct, rr, money, tone, monthLabel, monthShort, daysLabel, RESULT, DIR } from "../ui.js";
import { filterTrades, stats, byMonth, byKey, byDay, equity as curve, balance } from "../calc.js";
import { equity, monthBars, calendarMonth } from "../charts.js";
import { filterBar, currentFilter, journalNews } from "./journal.js";

let calKey = null; // month shown in the calendar panel

const stat = (v, k, cls = "") => h("div", { class: "stat" }, h("span", { class: "stat__v " + cls }, v), h("span", { class: "stat__k" }, k));
const panel = (title, aside, body, bodyStyle = "padding: 16px 20px 20px") =>
  h("div", { class: "panel" }, h("div", { class: "panel__head" }, h("h2", { class: "panel__title" }, title), aside), h("div", { style: bodyStyle }, body));

function hbars(groups, label) {
  const max = Math.max(...groups.map(g => Math.abs(g.sumPct)), 0.01);
  return h("div", { class: "panel__body vstack", style: "gap: 12px" }, groups.map(g => {
    const wr = g.wins + g.losses ? Math.round(g.wins / (g.wins + g.losses) * 100) + "% win" : "no W/L";
    return h("div", { class: "vstack", style: "gap: 4px" },
      h("div", { class: "hstack" }, h("span", { style: "font-size: 14px; font-weight: 750" }, label(g.key)),
        h("span", { class: "t-small c-3 num" }, `${g.count} · ${wr}`), h("span", { class: "spacer" }),
        h("span", { class: "num " + tone(g.sumPct), style: "font-weight: 750" }, pct(g.sumPct))),
      h("span", { class: "hbar__track" }, h("span", { class: "hbar__fill", style: `width: ${Math.abs(g.sumPct) / max * 100}%; background: var(--${g.sumPct >= 0 ? "profit" : "loss"})` })));
  }));
}

// largest peak-to-trough fall with the trades and months it spans
function drawdown(list) {
  let peak = 0, peakN = null, cum = 0, best = { dd: 0 };
  for (const t of [...list].sort((a, b) => a.n - b.n)) {
    cum += t.profitPct;
    if (cum > peak) { peak = cum; peakN = t; }
    if (peak - cum > best.dd) best = { dd: peak - cum, from: peakN, to: t };
  }
  return best;
}

export function render(ctx) {
  const f = currentFilter(ctx.ui);
  const list = filterTrades(ctx.rich, { from: f.from, to: f.to, accountId: f.accountId });
  const head = h("div", { class: "pagehead" }, h("h1", { class: "t-title" }, "Dashboard"), h("span", { class: "spacer" }), filterBar(ctx, { full: false, style: "" }));
  if (list.length < 3) return h("div", null, head, h("div", { class: "empty", style: "padding-top: 48px" },
    h("span", { class: "empty__icon" }, icon("dash", "i--24")), h("h2", { class: "empty__title" }, "Charts start at 3 trades"),
    h("p", { class: "empty__text" }, `You have ${list.length} in this selection.`)));

  const st = stats(list);
  const accList = Object.values(ctx.accounts);
  const acc = f.accountId && f.accountId !== "none" ? ctx.accounts[f.accountId] : accList.length === 1 ? accList[0] : null;
  const dd = drawdown(list);
  const months = byMonth(list, { fill: true });
  const days = byDay(list);
  const keys = months.map(m => m.key);
  if (!keys.includes(calKey)) calKey = keys.at(-1);
  const calIdx = keys.indexOf(calKey);
  const res = [["win", st.wins], ["lose", st.losses], ["be", st.be]];
  const calBody = h("div");
  const calTitle = h("h2", { class: "panel__title" });
  const drawCal = () => { calTitle.textContent = monthLabel(calKey) + (calKey.slice(0, 4) === String(new Date().getFullYear()) ? " " + calKey.slice(0, 4) : ""); calBody.replaceChildren(calendarMonth(days, calKey)); prevB.disabled = keys.indexOf(calKey) <= 0; nextB.disabled = keys.indexOf(calKey) >= keys.length - 1; };
  const move = k => { calKey = keys[keys.indexOf(calKey) + k]; drawCal(); };
  const prevB = h("button", { class: "btn btn--quiet btn--icon", "aria-label": "Previous month", onclick: () => move(-1) }, icon("chev-l"));
  const nextB = h("button", { class: "btn btn--quiet btn--icon", "aria-label": "Next month", onclick: () => move(1) }, icon("chev-r"));
  drawCal();

  return h("div", null, head,
    h("section", { class: "dash-hero" },
      h("div", { class: "vstack kpis-col", style: "gap: 28px; padding-top: 8px" },
        h("div", { class: "kpi" }, h("span", { class: "kpi__label" }, "Net profit"), h("span", { class: "kpi__value " + tone(st.netPct) }, pct(st.netPct)),
          h("span", { class: "kpi__sub" }, [st.netMoney ? money(st.netMoney, true) : null, acc ? "balance " + money(balance(acc, ctx.rich)) : `${st.count} trades`].filter(Boolean).join(" · "))),
        h("div", { class: "kpi kpi--md" }, h("span", { class: "kpi__label" }, "Win ratio"), h("span", { class: "kpi__value" }, Math.round(st.winRatio * 100) + "%"),
          h("span", { class: "kpi__sub" }, `${st.wins} of ${st.wins + st.losses} · BE excluded`)),
        h("div", { class: "kpi kpi--md" }, h("span", { class: "kpi__label" }, "Max drawdown"), h("span", { class: "kpi__value" }, dd.dd ? pct(-dd.dd) : "0.00%"),
          h("span", { class: "kpi__sub" }, dd.dd ? `#${dd.from ? dd.from.n : 1} → #${dd.to.n} · ${monthShort(dd.from ? dd.from.open : dd.to.open)}–${monthShort(dd.to.open)}` : "none yet"))),
      panel("Equity by trade", h("span", { class: "t-small c-3 num" }, `#${list[0].n} → #${list.at(-1).n}`),
        equity(curve(list).map(p => ({ y: p.y, title: `#${p.t.n} ${p.t.pair || ""} ${DIR[p.t.dir]} · ${RESULT[p.t.result]} ${rr(p.t.rr)}\nTotal ${pct(p.y)}` }))))),
    h("section", { class: "dash-strip" },
      stat(st.count, "Trades"),
      stat(pct(st.avgPerMonth), "Avg per month", tone(st.avgPerMonth)),
      stat(st.avgWinRR.toFixed(2) + " R", "Avg winning RR"),
      stat(daysLabel(+st.avgDays.toFixed(1)).replace(/^0 days$/, "same day"), "Avg in position"),
      stat((st.count / st.months).toFixed(1), "Trades per month")),
    h("section", { class: "dash-row2" },
      panel("Profit by month", h("span", { class: "t-small c-3" }, "%"),
        monthBars(months.map(g => ({ value: g.sumPct, label: monthShort(g.key), short: (g.sumPct > 0 ? "+" : g.sumPct < 0 ? "−" : "") + Math.abs(g.sumPct).toFixed(1), cls: tone(g.sumPct), title: `${monthLabel(g.key)}: ${pct(g.sumPct)} · ${g.count} trades` })))),
      h("div", { class: "panel" }, h("div", { class: "panel__head" }, h("h2", { class: "panel__title" }, "By pair")), hbars(byKey(list, t => t.pair || "—"), k => h("span", { class: "pairname" }, pairIcon(k, 18), k)))),
    h("section", { class: "dash-row3" },
      h("div", { class: "panel" }, h("div", { class: "panel__head" }, h("h2", { class: "panel__title" }, "Long vs Short")), hbars(byKey(list, t => t.dir), k => DIR[k])),
      h("div", { class: "panel" }, h("div", { class: "panel__head" }, h("h2", { class: "panel__title" }, "Results"), h("span", { class: "t-small c-3 num" }, st.count)),
        h("div", { class: "panel__body vstack", style: "gap: 12px" },
          h("div", { class: "results-bar" }, res.map(([k, n]) => n ? h("span", { style: `width: ${n / st.count * 100}%; background: var(--${k === "win" ? "profit" : k === "lose" ? "loss" : "be"})` }) : null)),
          h("div", { style: "display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px" },
            res.map(([k, n]) => h("div", { class: "stat" }, h("span", { class: "stat__v" }, n), h("span", { class: "stat__k hstack", style: "gap: 6px" }, h("span", { class: "dot dot--" + (k === "lose" ? "loss" : k) }), RESULT[k])))))),
      h("div", { class: "panel" }, h("div", { class: "panel__head", style: "padding-right: 8px" }, calTitle, h("span", { class: "hstack", style: "gap: 0" }, prevB, nextB)),
        h("div", { style: "padding: 8px 20px 20px" }, calBody))),
    newsPanel(ctx, list));
}

// trades with high-impact news inside them against the rest, on days that have news data (spec 009)
function newsPanel(ctx, list) {
  const marks = journalNews(ctx);
  if (!marks) return null;
  const known = list.filter(t => marks.get(t.id)?.covered);
  return h("section", { class: "dash-row3", style: "grid-template-columns: minmax(0, 1fr)" },
    h("div", { class: "panel" }, h("div", { class: "panel__head" }, h("h2", { class: "panel__title" }, "News during the trade"),
      h("span", { class: "t-small c-3" }, known.length ? `${known.length} trade${known.length === 1 ? "" : "s"} with news data` : "collected from Nov 2026 on")),
      known.length ? hbars(byKey(known, t => marks.get(t.id).during ? "during" : "none"), k => k === "during" ? "With news" : "Without news")
        : h("p", { class: "t-small c-3", style: "padding: 0 20px 20px; margin: 0" }, "No trades in this selection fall on days with news data yet.")));
}
