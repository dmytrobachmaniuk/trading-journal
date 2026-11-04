import { h, select, money, pct, tone, range, rr, dateLabel, toast, isoToday, icon, STATUS, RESULT } from "../ui.js";
import { stats, balance } from "../calc.js";
import { newId, saveAccount, deleteAccount, saveTrade } from "../db.js";

let mode = "relevant";

function summary(a, ctx) {
  const own = ctx.rich.filter(t => t.accountId === a.id);
  const st = stats(own);
  const paid = a.payouts.reduce((s, p) => s + p.amount, 0);
  return { own, st, paid, bal: balance(a, ctx.rich) };
}

function accCard(a, ctx) {
  const { st, bal, paid } = summary(a, ctx);
  return h("a", { class: "card acc-card", href: "#/accounts/" + a.id },
    h("div", { class: "top" }, h("h2", null, a.name), h("span", { class: "pill status-" + a.status }, STATUS[a.status])),
    h("div", { class: "bal num" }, money(bal)),
    h("div", { class: "meter", title: "Win ratio" }, h("i", { style: `width:${Math.round(st.winRatio * 100)}%` })),
    h("div", { class: "muted", style: "font-size:13px;font-weight:600" }, Math.round(st.winRatio * 100) + "% win ratio"),
    h("dl", { class: "num" },
      h("dt", null, "Trades"), h("dd", null, `${st.count} · ${st.wins}W ${st.losses}L ${st.be}BE`),
      h("dt", null, "Profit"), h("dd", { class: tone(st.netPct) }, `${pct(st.netPct)} / ${money(st.netMoney, true)}`),
      h("dt", null, "Avg RR"), h("dd", null, st.avgWinRR.toFixed(2) + "R"),
      h("dt", null, "Max drawdown"), h("dd", null, st.maxDD ? "−" + +st.maxDD.toFixed(2) + "%" : "0%"),
      paid ? [h("dt", null, "Payouts"), h("dd", null, money(paid))] : null));
}

function form(ctx, a) {
  const d = a ? { ...a } : { id: newId("accounts"), name: "", status: "ongoing", startEquity: 5000, risk: 1, payouts: [], createdAt: Date.now() };
  const err = h("span", { class: "err" });
  return h("div", { class: "card" }, h("h2", null, a ? "Edit account" : "New account"),
    h("div", { class: "inline-form" },
      h("input", { placeholder: "Name", value: d.name, oninput: e => d.name = e.target.value.trim() }),
      select(d.status, Object.entries(STATUS), v => d.status = v),
      h("label", { class: "muted" }, "Start $ ", h("input", { type: "number", min: "1", step: "any", value: d.startEquity, style: "width:110px", oninput: e => d.startEquity = +e.target.value })),
      h("label", { class: "muted" }, "Risk % ", h("input", { type: "number", min: "0.01", max: "10", step: "0.01", value: d.risk, style: "width:80px", oninput: e => d.risk = +e.target.value })),
      h("button", { class: "btn primary", onclick: () => {
        if (!d.name) return err.textContent = "Name is required.";
        if (!(d.startEquity > 0)) return err.textContent = "Starting equity must be above 0.";
        if (!(d.risk > 0 && d.risk <= 10)) return err.textContent = "Risk must be between 0 and 10%.";
        saveAccount(d); toast("Account saved"); ctx.go("#/accounts/" + d.id);
      } }, "Save"), err));
}

function page(ctx, a) {
  const { own, st, paid, bal } = summary(a, ctx);
  const loose = ctx.trades.filter(t => !t.accountId);
  const pay = { date: isoToday(), amount: "" };
  let editing = false;
  const editSlot = h("div");
  return h("div", null,
    h("a", { class: "btn ghost back", href: "#/accounts" }, icon("back", 18), "Accounts"),
    h("div", { class: "page-head" },
      h("div", null, h("h1", null, a.name), h("span", { class: "pill status-" + a.status }, STATUS[a.status])),
      h("div", { style: "display:flex;gap:8px" },
        h("button", { class: "btn", onclick: () => { editing = !editing; editSlot.replaceChildren(editing ? form(ctx, a) : ""); } }, "Edit"),
        h("a", { class: "btn soft", href: "#/journal", onclick: () => { Object.assign(ctx.ui, { accountId: a.id, period: "all" }); } }, "Open in journal"))),
    editSlot,
    h("div", { class: "grid kpis" },
      h("div", { class: "card kpi" }, h("span", { class: "bubble" }, icon("accounts")), h("div", { class: "label" }, "Balance"), h("div", { class: "value num" }, money(bal)), h("div", { class: "sub" }, "start " + money(a.startEquity))),
      h("div", { class: "card kpi" }, h("span", { class: "bubble" }, icon("trend")), h("div", { class: "label" }, "Profit"), h("div", { class: "value num " + tone(st.netPct) }, pct(st.netPct)), h("div", { class: "sub num" }, money(st.netMoney, true))),
      h("div", { class: "card kpi" }, h("span", { class: "bubble" }, icon("hash")), h("div", { class: "label" }, "Trades"), h("div", { class: "value num" }, st.count), h("div", { class: "sub" }, `${st.wins} W · ${st.losses} L · ${st.be} BE`)),
      h("div", { class: "card kpi" }, h("span", { class: "bubble" }, icon("calendar")), h("div", { class: "label" }, "Payouts"), h("div", { class: "value num" }, money(paid)), h("div", { class: "sub" }, a.payouts.length + " total"))),
    loose.length ? h("div", { class: "card", style: "margin-bottom:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap" },
      h("span", null, `${loose.length} trades have no account.`),
      h("button", { class: "btn", onclick: () => {
        if (!confirm(`Move ${loose.length} trades without an account to ${a.name}?`)) return;
        loose.forEach(t => saveTrade({ ...t, accountId: a.id })); toast(`${loose.length} trades moved`);
      } }, "Move them to " + a.name)) : null,
    h("div", { class: "card section" }, h("h2", null, "Payouts"),
      a.payouts.length ? h("div", { class: "list num" },
        [...a.payouts].sort((x, y) => x.date < y.date ? 1 : -1).map(p => h("div", { class: "li" }, h("span", null, dateLabel(p.date)), h("b", null, money(p.amount)),
          h("button", { class: "btn ghost", onclick: () => {
            if (confirm("Remove this payout?")) saveAccount({ ...a, payouts: a.payouts.filter(x => x !== p) });
          } }, "Remove")))) : h("p", { class: "muted" }, "No payouts yet."),
      h("div", { class: "inline-form" },
        h("input", { type: "date", value: pay.date, onchange: e => pay.date = e.target.value }),
        h("input", { type: "number", min: "0", step: "any", placeholder: "Amount $", style: "width:130px", oninput: e => pay.amount = +e.target.value }),
        h("button", { class: "btn", onclick: () => {
          if (!(pay.amount > 0) || !pay.date) return toast("Enter a date and an amount", "err");
          saveAccount({ ...a, payouts: [...a.payouts, { date: pay.date, amount: pay.amount }] }); toast("Payout added");
        } }, "Add payout"))),
    h("div", { class: "card section" }, h("h2", null, "Trades"),
      own.length ? h("div", { class: "list num" },
        [...own].reverse().slice(0, 50).map(t => h("a", { class: "li click", href: "#/trade/" + t.id },
          h("span", null, h("b", null, `#${t.n}  ${t.pair || "—"}`), h("span", { class: "muted" }, "  ·  " + range(t.open, t.close))),
          h("span", { class: "pill " + t.result }, RESULT[t.result]),
          h("b", { class: tone(t.profitMoney), style: "min-width:90px;text-align:right" }, money(t.profitMoney, true))))) : h("p", { class: "muted" }, "No trades on this account.")),
    h("div", { class: "section" }, h("button", { class: "btn danger", onclick: () => {
      if (own.length) return toast("Move or delete its trades first", "err");
      if (confirm("Delete this account?")) { deleteAccount(a.id); ctx.go("#/accounts"); }
    } }, "Delete account")));
}

export function render(ctx, { id }) {
  if (id === "new") return h("div", null, h("a", { class: "btn ghost back", href: "#/accounts" }, icon("back", 18), "Accounts"), form(ctx, null));
  if (id) { const a = ctx.accounts[id]; return a ? page(ctx, a) : h("div", { class: "empty" }, "Account not found."); }
  const all = Object.values(ctx.accounts).sort((a, b) => a.name.localeCompare(b.name));
  const set = m => { mode = m; ctx.refresh(); };
  let body;
  if (!all.length) body = h("div", { class: "empty" }, "No accounts yet.");
  else if (mode === "status") body = h("div", { class: "board" }, Object.entries(STATUS).map(([k, label]) => {
    const list = all.filter(a => a.status === k);
    return h("div", { class: "board-col" }, h("h3", null, label, h("span", { class: "muted" }, list.length)), h("div", { class: "grid" }, list.map(a => accCard(a, ctx))));
  }));
  else body = h("div", { class: "acc-list" }, all.filter(a => a.status !== "archive").map(a => accCard(a, ctx)));
  return h("div", null,
    h("div", { class: "page-head" }, h("h1", null, "Accounts"),
      h("div", { style: "display:flex;gap:8px;flex-wrap:wrap" },
        h("div", { class: "seg" },
          h("button", { class: mode === "relevant" ? "on" : "", onclick: () => set("relevant") }, "Relevant"),
          h("button", { class: mode === "status" ? "on" : "", onclick: () => set("status") }, "By status")),
        h("a", { class: "btn primary", href: "#/accounts/new" }, "+ New account"))),
    body);
}
