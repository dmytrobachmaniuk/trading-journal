import { h, icon, pairIcon, money, pct, tone, rrFixed, dayMon, fullDate, toast, isoToday, STATUS, BADGE, DIR } from "../ui.js";
import { stats, balance } from "../calc.js";
import { newId, saveAccount, deleteAccount, saveTrade, newCertificateId, saveCertificate, deleteCertificate, getCertificate } from "../db.js";
import { compress, imageFrom } from "../images.js";
import { dropdown, selectField, dateField } from "../controls.js";

let mode = "relevant", archiveOpen = false;

function summary(a, ctx) {
  const own = ctx.rich.filter(t => t.accountId === a.id);
  const st = stats(own);
  return { own, st, paid: a.payouts.reduce((s, p) => s + p.amount, 0), bal: balance(a, ctx.rich) };
}
const badge = a => h("span", { class: "badge " + BADGE[a.status] }, STATUS[a.status]);

function card(a, ctx, compact) {
  const { st, bal } = summary(a, ctx);
  if (compact) return h("a", { class: "acct", href: "#/accounts/" + a.id, style: "padding: 12px; gap: 8px" },
    h("span", { class: "acct__name", style: "font-size: 14px" }, a.name),
    h("span", { class: "vstack", style: "gap: 0" }, h("span", { class: "num", style: "font-size: 18px; font-weight: 750" }, money(bal)),
      h("span", { class: "t-small num " + (st.count ? tone(st.netPct) : "c-3"), style: "font-weight: 700" }, st.count ? pct(st.netPct) : "No trades")));
  return h("a", { class: "acct", href: "#/accounts/" + a.id },
    h("span", { class: "acct__top" }, h("span", { class: "acct__name" }, a.name), badge(a)),
    h("span", { class: "vstack", style: "gap: 0" }, h("span", { class: "acct__balance" }, money(bal)),
      h("span", { class: "t-small num " + (st.count ? tone(st.netPct) : "c-3"), style: "font-weight: 700" }, st.count ? `${money(st.netMoney, true)} · ${pct(st.netPct)}` : "No trades yet")),
    h("span", { class: "acct__meta" }, st.count ? `${st.count} trades · ${Math.round(st.winRatio * 100)}% win · DD ${pct(-st.maxDD)}` : `Default risk ${a.risk}%`));
}

function form(ctx, a) {
  const d = a ? { ...a } : { id: newId("accounts"), name: "", status: "ongoing", startEquity: 5000, risk: 1, payouts: [], createdAt: Date.now() };
  const err = h("span", { class: "field__hint field__hint--warn" });
  const statusField = () => {
    const wrap = h("div", { class: "field" }, h("span", { class: "field__label" }, "Status"));
    const draw = () => wrap.replaceChildren(wrap.firstChild, selectField({ value: d.status, label: "Status", options: Object.entries(STATUS), onchange: v => { d.status = v; draw(); } }));
    draw(); return wrap;
  };
  const inp = (label, k, attrs, affix) => h("label", { class: "field" }, h("span", { class: "field__label" }, label),
    h("span", { class: "input-wrap" }, affix === "$" && h("span", { class: "input-wrap__affix" }, "$"),
      h("input", { class: "input" + (attrs.inputMode ? " input--num" : ""), value: d[k], ...attrs, oninput: e => d[k] = attrs.inputMode ? +e.target.value.replace(",", ".") : e.target.value.trim() }),
      affix === "%" && h("span", { class: "input-wrap__affix" }, "%")));
  return h("div", { class: "panel", style: "margin-top: 24px" },
    h("div", { class: "panel__head" }, h("h2", { class: "panel__title" }, a ? "Edit account" : "New account")),
    h("div", { class: "panel__body vstack", style: "gap: 16px" },
      h("div", { style: "display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px" },
        inp("Name", "name", { placeholder: "Funding Pips 5K" }),
        statusField(),
        inp("Starting equity", "startEquity", { inputMode: "decimal" }, "$"),
        inp("Default risk", "risk", { inputMode: "decimal" }, "%")),
      h("div", { class: "hstack" },
        h("button", { class: "btn btn--primary", onclick: () => {
          if (!d.name) return err.textContent = "Name is required";
          if (!(d.startEquity > 0)) return err.textContent = "Starting equity must be above 0";
          if (!(d.risk > 0 && d.risk <= 10)) return err.textContent = "Risk must be 0–10%";
          saveAccount(d); toast(a ? "Account saved" : "Account added"); ctx.go("#/accounts/" + d.id); if (a) ctx.refresh();
        } }, a ? "Save" : "Add account"),
        h("a", { class: "btn btn--quiet", href: a ? "#/accounts/" + a.id : "#/accounts", onclick: () => a && setTimeout(ctx.refresh) }, "Cancel"), err)));
}

function page(ctx, a) {
  const { own, st, paid, bal } = summary(a, ctx);
  const loose = ctx.trades.filter(t => !t.accountId);
  const pay = { date: isoToday(), amount: 0 };
  const editSlot = h("div");
  const payDate = () => {
    const wrap = h("span", { style: "display: contents" });
    const draw = () => wrap.replaceChildren(dateField({ value: pay.date, small: true, label: "Payout date", onchange: v => { pay.date = v; draw(); } }));
    draw(); return wrap;
  };
  const addBtn = h("button", { class: "btn btn--secondary", disabled: true, onclick: () => {
    if (!(pay.amount > 0) || !pay.date) return;
    saveAccount({ ...a, payouts: [...a.payouts, { date: pay.date, amount: pay.amount }] }); toast("Payout added");
  } }, "Add");
  return h("div", null,
    h("div", { class: "pagehead", style: "margin-left: -10px" }, h("a", { class: "btn btn--quiet", href: "#/accounts", style: "padding: 0 10px 0 6px" }, icon("chev-l"), "Accounts"),
      h("span", { class: "spacer" }), h("button", { class: "btn btn--quiet", onclick: () => editSlot.replaceChildren(editSlot.childElementCount ? "" : form(ctx, a)) }, "Edit")),
    h("div", { class: "hstack", style: "gap: 12px; margin-top: 8px; flex-wrap: wrap" }, h("h1", { class: "t-title", style: "font-size: 28px; line-height: 34px" }, a.name),
      dropdown({ cls: "badge " + BADGE[a.status], value: a.status, label: "Status", options: Object.entries(STATUS), onpick: v => saveAccount({ ...a, status: v }),
        render: () => [STATUS[a.status], icon("chev-d", "i--16")] })),
    editSlot,
    h("section", { class: "acct-strip" },
      h("div", { class: "kpi" }, h("span", { class: "kpi__label" }, "Balance"), h("span", { class: "kpi__value" }, money(bal)),
        h("span", { class: "t-small num " + tone(st.netPct), style: "font-weight: 700" }, `${money(st.netMoney, true)} · ${pct(st.netPct)}`)),
      h("div", { class: "stat" }, h("span", { class: "stat__v" }, money(paid)), h("span", { class: "stat__k" }, `Paid out · ${a.payouts.length}`)),
      h("div", { class: "stat" }, h("span", { class: "stat__v" }, Math.round(st.winRatio * 100) + "%"), h("span", { class: "stat__k" }, "Win ratio")),
      h("div", { class: "stat" }, h("span", { class: "stat__v wlb" }, h("span", null, h("span", { class: "wlb__k" }, "W"), st.wins), h("span", null, h("span", { class: "wlb__k" }, "L"), st.losses), h("span", null, h("span", { class: "wlb__k" }, "BE"), st.be)),
        h("span", { class: "stat__k" }, `${st.count} trades`)),
      h("div", { class: "stat" }, h("span", { class: "stat__v" }, st.maxDD ? pct(-st.maxDD) : "0.00%"), h("span", { class: "stat__k" }, "Max drawdown")),
      h("div", { class: "stat" }, h("span", { class: "stat__v" }, money(a.startEquity).replace(".00", "")), h("span", { class: "stat__k" }, `Start · risk ${a.risk}%`))),
    loose.length ? h("div", { class: "banner", style: "margin-top: 24px" }, h("span", null, `${loose.length} trade${loose.length === 1 ? " has" : "s have"} no account yet`), h("span", { class: "spacer" }),
      h("button", { class: "btn btn--quiet btn--sm", onclick: () => {
        if (!confirm(`Move ${loose.length} trades without an account to ${a.name}?`)) return;
        loose.forEach(t => saveTrade({ ...t, accountId: a.id })); toast(`${loose.length} trades moved to ${a.name}`);
      } }, h("span", { class: "ellipsis" }, "Assign to " + a.name), icon("arrow-r", "i--16"))) : null,
    h("div", { class: "acct-grid2" },
      h("section", null,
        h("div", { class: "section__head" }, h("h2", { class: "t-sub" }, "Trades"),
          h("a", { class: "btn btn--quiet btn--sm", href: "#/journal", onclick: () => Object.assign(ctx.ui, { accountId: a.id, period: "all" }) }, "Open in Journal", icon("arrow-r", "i--16"))),
        own.length ? h("div", { class: "list" }, [...own].reverse().slice(0, 30).map(t => h("a", { class: "trow trow--acct", href: "#/trade/" + t.id },
          h("span", { class: "trow__num" }, t.n), h("span", { class: "trow__pair pairname", style: "font-size: 15px" }, pairIcon(t.pair, 18), t.pair || "—"),
          h("span", { class: "trow__dir hide-sm" }, icon(t.dir, "i--16"), DIR[t.dir]),
          h("span", { class: "t-small c-3 num" }, dayMon(t.open) + (t.tf ? " · " + t.tf : "")),
          h("span", { class: "num cell-r c-2 hide-sm" }, rrFixed(t.rr)),
          h("span", { class: "trow__profit cell-r " + tone(t.profitPct), style: "font-size: 15px" }, pct(t.profitPct)))))
          : h("div", { class: "empty" }, h("p", { class: "empty__text" }, "No trades on this account yet."))),
      h("section", null,
        h("div", { class: "section__head" }, h("h2", { class: "t-sub" }, "Payouts"), h("span", { class: "t-small c-3 num", style: "font-weight: 700" }, money(paid))),
        h("div", { class: "list" },
          [...a.payouts].sort((x, y) => x.date < y.date ? 1 : -1).map(p => h("div", { class: "srow", style: "padding-right: 4px" },
            h("span", { class: "srow__main" }, h("span", { class: "srow__title num" }, money(p.amount)), h("span", { class: "srow__sub num" }, fullDate(p.date))),
            h("button", { class: "iconbtn", "aria-label": "Remove payout " + fullDate(p.date), onclick: () => {
              if (confirm("Remove this payout?")) saveAccount({ ...a, payouts: a.payouts.filter(x => x !== p) });
            } }, icon("x")))),
          h("div", { style: "padding: 12px; " + (a.payouts.length ? "border-top: 1px solid var(--line); " : "") + "display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: 8px" },
            payDate(),
            h("span", { class: "input-wrap input-wrap--sm" }, h("span", { class: "input-wrap__affix" }, "$"),
              h("input", { class: "input input--num", inputMode: "decimal", placeholder: "Amount", "aria-label": "Payout amount", oninput: e => { pay.amount = +e.target.value.replace(",", "."); addBtn.disabled = !(pay.amount > 0); } })),
            addBtn)),
        certificates(a))),
    h("div", { style: "margin-top: 40px; padding-top: 16px; border-top: 1px solid var(--line)" },
      h("button", { class: "btn btn--danger", style: "margin-left: -12px", onclick: () => {
        if (own.length) return toast("Move or delete its trades first", "err");
        if (confirm("Delete this account?")) { deleteAccount(a.id); ctx.go("#/accounts"); }
      } }, icon("trash"), "Delete account")));
}

// the account's certificates beside its payouts: upload or paste a picture, open it full size, remove it
function certificates(a) {
  const ids = a.certs || [];
  const add = async file => {
    try { const id = newCertificateId(); await saveCertificate(id, { ...(await compress(file)), accountId: a.id, addedAt: new Date().toISOString() }); saveAccount({ ...a, certs: [...ids, id] }); toast("Certificate added"); }
    catch (e) { toast(e.message, "err"); }
  };
  const thumb = id => {
    const box = h("button", { type: "button", class: "cert is-loading", "aria-label": "Open certificate" });
    getCertificate(id).then(c => {
      box.classList.remove("is-loading");
      if (!c) return box.replaceChildren(h("span", { class: "t-small c-3" }, "Missing"));
      box.onclick = () => zoom(c.data);
      box.replaceChildren(h("img", { src: c.data, alt: "Certificate", decoding: "async" }),
        h("span", { class: "cert__x", role: "button", "aria-label": "Remove certificate", onclick: e => {
          e.stopPropagation();
          if (!confirm("Remove this certificate?")) return;
          deleteCertificate(id); saveAccount({ ...a, certs: ids.filter(x => x !== id) });
        } }, icon("x", "i--16")));
    });
    return box;
  };
  return h("section", { class: "certs", tabIndex: 0, "aria-label": "Certificates, paste a picture here", onpaste: e => { const f = imageFrom(e.clipboardData); if (f) { e.preventDefault(); add(f); } } },
    h("div", { class: "section__head" }, h("h2", { class: "t-sub" }, "Certificates"),
      h("label", { class: "btn btn--quiet btn--sm" }, icon("upload", "i--16"), "Add",
        h("input", { type: "file", accept: "image/*", hidden: true, onchange: e => e.target.files[0] && add(e.target.files[0]) }))),
    ids.length ? h("div", { class: "certs__grid" }, ids.map(thumb))
      : h("p", { class: "t-small c-3", style: "margin: 0" }, "Passed a phase or got paid? Add the certificate: upload it or click here and paste with Ctrl+V."));
}

function zoom(src) {
  const close = () => { layer.remove(); removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape") close(); };
  const layer = h("div", { class: "strat__zoom", role: "dialog", "aria-label": "Certificate", onclick: close }, h("img", { src, alt: "" }),
    h("button", { type: "button", class: "strat__close", "aria-label": "Close" }, icon("x")));
  addEventListener("keydown", onKey); document.body.append(layer);
}

export function render(ctx, { id }) {
  if (id === "new") return h("div", null, h("div", { class: "pagehead", style: "margin-left: -10px" }, h("a", { class: "btn btn--quiet", href: "#/accounts", style: "padding: 0 10px 0 6px" }, icon("chev-l"), "Accounts")), form(ctx, null));
  if (id) { const a = ctx.accounts[id]; return a ? page(ctx, a) : h("div", { class: "empty" }, h("h2", { class: "empty__title" }, "Account not found")); }
  const all = Object.values(ctx.accounts).sort((a, b) => a.name.localeCompare(b.name));
  const loose = ctx.trades.filter(t => !t.accountId).length;
  const set = m => { mode = m; ctx.refresh(); };
  const archived = all.filter(a => a.status === "archive");
  let body;
  if (!all.length) body = h("div", { class: "empty", style: "padding-top: 48px" }, h("span", { class: "empty__icon" }, icon("wallet", "i--24")),
    h("h2", { class: "empty__title" }, "No accounts yet"), h("p", { class: "empty__text" }, "Add your prop-firm or live account to see balance and payouts."),
    h("a", { class: "btn btn--primary", href: "#/accounts/new" }, icon("plus"), "Add account"));
  else if (mode === "status") body = h("div", { class: "acct-board" }, Object.entries(STATUS).map(([k, label]) => {
    const items = all.filter(a => a.status === k);
    return h("div", { class: "acct-board__col" }, h("div", { class: "hstack", style: "padding: 0 4px" }, h("span", { style: "font-size: 13px; font-weight: 800" }, label), h("span", { class: "t-small c-3 num" }, items.length)),
      items.map(a => card(a, ctx, true)));
  }));
  else body = [
    loose ? h("div", { class: "banner", style: "margin-top: 24px" }, h("span", null, `${loose} trade${loose === 1 ? " has" : "s have"} no account yet`), h("span", { class: "spacer" }),
      all.filter(a => a.status !== "archive")[0] ? h("a", { class: "btn btn--quiet btn--sm", href: "#/accounts/" + all.filter(a => a.status !== "archive")[0].id }, "Assign", icon("arrow-r", "i--16")) : null) : null,
    h("div", { class: "acct-grid" }, all.filter(a => a.status !== "archive").map(a => card(a, ctx))),
    archived.length ? h("section", { class: "month", style: "margin-top: 24px; border-top: 1px solid var(--line)" },
      h("button", { class: "month__head", "aria-expanded": String(archiveOpen), onclick: () => { archiveOpen = !archiveOpen; ctx.refresh(); } },
        icon("chev-r", "i--16 month__chev"), h("span", { class: "month__name" }, "Archive"), h("span", { class: "month__count" }, `${archived.length} account${archived.length === 1 ? "" : "s"} · ${archived.map(a => a.name).join(", ")}`)),
      archiveOpen ? h("div", { class: "acct-grid", style: "margin-top: 8px" }, archived.map(a => card(a, ctx))) : null) : null];
  return h("div", null,
    h("div", { class: "pagehead", style: "flex-wrap: wrap" }, h("h1", { class: "t-title" }, "Accounts"), h("span", { class: "spacer" }),
      h("div", { class: "seg", role: "radiogroup", "aria-label": "View" },
        h("button", { class: "seg__opt", role: "radio", "aria-checked": String(mode === "relevant"), onclick: () => set("relevant") }, "Relevant"),
        h("button", { class: "seg__opt", role: "radio", "aria-checked": String(mode === "status"), onclick: () => set("status") }, "By status")),
      h("a", { class: "btn btn--secondary", href: "#/accounts/new" }, icon("plus"), "Add account")),
    body);
}
