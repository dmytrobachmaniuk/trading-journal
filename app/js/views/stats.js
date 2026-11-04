import { h, pct, money, tone, monthLabel, icon, RESULT } from "../ui.js";
import { filterTrades, stats, byMonth, byKey, byDay, equity } from "../calc.js";
import { line, bars, calendar } from "../charts.js";
import { filterBar, currentFilter } from "./journal.js";

const kpi = (ic, label, value, sub, cls = "") => h("div", { class: "card kpi" },
  h("span", { class: "bubble " + cls }, icon(ic)),
  h("div", { class: "label" }, label), h("div", { class: "value num " + cls }, value), h("div", { class: "sub num" }, sub || " "));
const card = (title, body, wide) => h("div", { class: "card" + (wide ? " wide" : "") }, h("h2", null, title), body);
const winsOf = g => g.wins + g.losses ? Math.round(g.wins / (g.wins + g.losses) * 100) + "% win" : "no W/L";

export function render(ctx) {
  const f = currentFilter(ctx.ui);
  const list = filterTrades(ctx.rich, { from: f.from, to: f.to, accountId: f.accountId });
  const st = stats(list);
  const months = byMonth(list, { fill: true });
  const money$ = list.some(t => t.accountId);

  return h("div", null,
    h("div", { class: "page-head" }, h("div", null, h("h1", null, "Dashboard"), h("div", { class: "sub" }, "Trader's card"))),
    filterBar(ctx, { full: false }),
    !list.length ? h("div", { class: "empty" }, "No trades in this selection.") : [
      h("div", { class: "grid kpis" },
        kpi("hash", "Total trades", st.count, `${st.wins} W · ${st.losses} L · ${st.be} BE`),
        kpi("target", "Win ratio", Math.round(st.winRatio * 100) + "%", "BE excluded"),
        kpi("trend", "Net profit", pct(st.netPct), money$ ? money(st.netMoney, true) : null, tone(st.netPct)),
        kpi("calendar", "Avg per month", pct(st.avgPerMonth), `${st.months} month${st.months === 1 ? "" : "s"}` + (money$ ? " · " + money(st.avgMoneyPerMonth, true) : ""), tone(st.avgPerMonth)),
        kpi("ratio", "Average RR", st.avgWinRR.toFixed(2) + "R", "of winning trades"),
        kpi("down", "Max drawdown", st.maxDD ? "−" + +st.maxDD.toFixed(2) + "%" : "0%", "peak to trough", st.maxDD ? "neg" : ""),
        kpi("clock", "Avg time in position", +st.avgDays.toFixed(1) + " d", "open → close")),
      h("div", { class: "grid charts" },
        card("Equity curve", line(equity(list).map(p => ({ ...p, xLabel: "#" + p.x })), {
          fmt: v => v + "%", label: p => `Trade #${p.x} · ${p.t.pair || "—"} · ${RESULT[p.t.result]} ${p.t.rr}R\nTotal ${pct(p.y)}` }), true),
        card("Profit by month", bars(months.map(g => ({ label: monthLabel(g.key).slice(0, 3), value: +g.sumPct.toFixed(2), g })), {
          title: it => `${monthLabel(it.g.key)}: ${pct(it.value)} · ${it.g.count} trades` })),
        card("By pair", bars(byKey(list, t => t.pair || "—").map(g => ({ label: g.key, value: +g.sumPct.toFixed(2), g })), {
          title: it => `${it.label}: ${pct(it.value)} · ${it.g.count} trades · ${winsOf(it.g)}` })),
        card("Long vs Short", bars(byKey(list, t => t.dir).map(g => ({ label: g.key === "long" ? "Long" : "Short", value: +g.sumPct.toFixed(2), g })), {
          title: it => `${it.label}: ${pct(it.value)} · ${it.g.count} trades · ${winsOf(it.g)}` })),
        card("Results", bars([["win", "Win"], ["lose", "Lose"], ["be", "BE"]].map(([k, label]) => ({ label, value: k === "win" ? st.wins : k === "lose" ? -st.losses : st.be, cls: k === "be" ? "bar-flat" : null })), {
          fmt: v => String(Math.abs(v)), title: it => `${it.label}: ${Math.abs(it.value)}` })),
        card("Trading days", calendar(byDay(list), months.map(g => g.key).reverse()), true))]);
}
