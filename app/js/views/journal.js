import { h, select, monthLabel, range, pct, rr, money, tone, RESULT, DIR } from "../ui.js";
import { filterTrades, periodRange, byMonth, byKey, stats } from "../calc.js";

const PERIODS = [["all", "All"], ["week", "This week"], ["month", "This month"], ["quarter", "This quarter"], ["custom", "Range"]];

export function currentFilter(ui) {
  const r = ui.period === "custom" ? { from: ui.from, to: ui.to } : periodRange(ui.period);
  return { ...r, accountId: ui.accountId, pair: ui.pair, dir: ui.dir, result: ui.result };
}

// period + account (+ trade fields when full) filter bar shared with the dashboard
export function filterBar(ctx, { full = true } = {}) {
  const ui = ctx.ui, set = (k, v) => { ui[k] = v; ctx.refresh(); };
  const accs = Object.values(ctx.accounts).sort((a, b) => a.name.localeCompare(b.name));
  const pairs = ctx.lists.pairs.filter(p => !p.hidden).map(p => p.name);
  return h("div", { class: "toolbar" },
    h("div", { class: "seg" }, PERIODS.map(([k, label]) => h("button", { class: ui.period === k ? "on" : "", onclick: () => set("period", k) }, label))),
    ui.period === "custom" && [
      h("input", { type: "date", value: ui.from, onchange: e => set("from", e.target.value) }),
      h("input", { type: "date", value: ui.to, onchange: e => set("to", e.target.value) })],
    select(ui.accountId, [["", "All accounts"], ...accs.map(a => [a.id, a.name]), ["none", "No account"]], v => set("accountId", v)),
    full && [
      select(ui.pair, [["", "All pairs"], ...pairs.map(p => [p, p])], v => set("pair", v)),
      select(ui.dir, [["", "Long & Short"], ["long", "Long"], ["short", "Short"]], v => set("dir", v)),
      select(ui.result, [["", "All results"], ["win", "Win"], ["lose", "Lose"], ["be", "BE"]], v => set("result", v))]);
}

function tile(t, ctx) {
  const acc = t.accountId && ctx.accounts[t.accountId];
  return h("a", { class: "tile " + t.result, href: "#/trade/" + t.id },
    h("span", { class: "no num" }, t.n),
    h("span", { class: "main" },
      h("span", { class: "title" }, t.pair || "No pair", h("span", { class: "dir " + t.dir }, DIR[t.dir])),
      h("span", { class: "meta num" }, [range(t.open, t.close), acc ? acc.name : null, t.tf].filter(Boolean).join("  ·  "))),
    h("span", { class: "res" }, h("span", { class: "pill " + t.result }, RESULT[t.result])),
    h("span", { class: "pnl num" }, h("b", { class: tone(t.profitPct) }, pct(t.profitPct)), h("small", null, rr(t.rr) + " · " + t.risk + "%")));
}

function groupBlock(ctx, key, title, g) {
  const closed = ctx.ui.closed[key];
  const el = h("section", { class: "month" + (closed ? " closed" : "") },
    h("div", { class: "month-head", onclick: () => { ctx.ui.closed[key] = !ctx.ui.closed[key]; el.classList.toggle("closed"); } },
      h("span", { class: "caret" }, "▼"), h("h2", null, title),
      h("span", { class: "muted num" }, g.count + (g.count === 1 ? " trade" : " trades")),
      h("span", { class: "spacer" }),
      h("span", { class: "pill num " + tone(g.sumPct) }, pct(g.sumPct))),
    h("div", { class: "tiles" }, [...g.trades].sort((a, b) => b.n - a.n).map(t => tile(t, ctx))),
    h("div", { class: "month-foot num" },
      h("span", { class: "pill tag" }, "Avg RR " + g.avgRR.toFixed(2)),
      h("span", { class: "pill tag" }, "Avg risk " + +g.avgRisk.toFixed(2) + "%"),
      h("span", { class: "pill tag" }, `${g.wins}W · ${g.losses}L`),
      g.sumMoney ? h("span", { class: "pill " + tone(g.sumMoney) }, money(g.sumMoney, true)) : null));
  return el;
}

export function render(ctx) {
  const list = filterTrades(ctx.rich, currentFilter(ctx.ui));
  const ui = ctx.ui;
  let body;
  if (!ctx.rich.length) body = h("div", { class: "empty" }, "No trades yet. Add your first one, or import your Notion journal in Settings.");
  else if (!list.length) body = h("div", { class: "empty" }, "No trades match these filters.");
  else if (ui.group === "account") body = byKey(list, t => t.accountId || "").map(g =>
    groupBlock(ctx, "a:" + g.key, ctx.accounts[g.key]?.name || "No account", g));
  else body = byMonth(list).map(g => groupBlock(ctx, g.key, monthLabel(g.key), g));
  const st = stats(list);
  return h("div", null,
    h("div", { class: "page-head" },
      h("div", null, h("h1", null, "Journal"), h("div", { class: "sub" }, `${list.length} of ${ctx.rich.length} trades`)),
      h("div", { class: "seg" },
        h("button", { class: ui.group === "month" ? "on" : "", onclick: () => { ui.group = "month"; ctx.refresh(); } }, "By month"),
        h("button", { class: ui.group === "account" ? "on" : "", onclick: () => { ui.group = "account"; ctx.refresh(); } }, "By account"))),
    filterBar(ctx),
    list.length ? h("div", { class: "hero-strip num" },
      h("div", { class: "stat" }, h("span", null, "Net"), h("b", { class: tone(st.netPct) }, pct(st.netPct))),
      h("div", { class: "stat" }, h("span", null, "Win ratio"), h("b", null, Math.round(st.winRatio * 100) + "%")),
      h("div", { class: "stat" }, h("span", null, "Trades"), h("b", null, st.count)),
      h("div", { class: "stat" }, h("span", null, "W · L · BE"), h("b", null, `${st.wins} · ${st.losses} · ${st.be}`))) : null,
    body,
    h("a", { class: "btn primary fab", href: "#/trade/new", "aria-label": "New trade" }, h("span", { class: "plus" }, "+"), h("span", { class: "label" }, "New trade")));
}
