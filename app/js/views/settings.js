import { h, select, toast } from "../ui.js";
import { saveLists, getShot, SLOTS } from "../db.js";

const GROUPS = ["Forex", "Metals", "Indices", "Crypto", "Other"];

function pairsEditor(ctx) {
  const lists = ctx.lists;
  const used = new Set(ctx.trades.map(t => t.pair));
  const upd = pairs => saveLists({ ...lists, pairs });
  let name = "", group = "Forex";
  return h("div", { class: "card" }, h("h2", null, "Pairs"),
    h("p", { class: "muted", style: "margin-top:0" }, "Watchlist pairs are one tap in the trade form. Hidden pairs stay on old trades but leave the form."),
    h("div", { class: "list-edit" }, lists.pairs.map((p, i) => h("div", { class: "item" },
      h("b", { class: "grow" }, p.name, " ", h("span", { class: "pill tag" }, p.group)),
      h("label", null, h("input", { type: "checkbox", checked: p.watch, onchange: e => upd(lists.pairs.map((x, j) => j === i ? { ...x, watch: e.target.checked } : x)) }), " watch"),
      h("label", null, h("input", { type: "checkbox", checked: p.hidden, onchange: e => upd(lists.pairs.map((x, j) => j === i ? { ...x, hidden: e.target.checked } : x)) }), " hidden"),
      h("button", { class: "btn ghost", onclick: () => {
        if (used.has(p.name)) return toast(`${p.name} is used by trades — hide it instead`, "err");
        upd(lists.pairs.filter((_, j) => j !== i));
      } }, "Delete")))),
    h("div", { class: "inline-form" },
      h("input", { placeholder: "e.g. GBPUSD", style: "width:140px", oninput: e => name = e.target.value.trim().toUpperCase() }),
      select(group, GROUPS.map(g => [g, g]), v => group = v),
      h("button", { class: "btn", onclick: () => {
        if (!name) return;
        if (lists.pairs.some(p => p.name === name)) return toast("Already in the list", "err");
        upd([...lists.pairs, { name, group, watch: false, hidden: false }]);
      } }, "Add pair")));
}

function tfEditor(ctx) {
  const lists = ctx.lists, used = new Set(ctx.trades.map(t => t.tf));
  let name = "";
  return h("div", { class: "card" }, h("h2", null, "Entry timeframes"),
    h("div", { class: "chips" }, lists.tfs.map(tf => h("span", { class: "chip" }, tf, " ",
      h("a", { href: "javascript:void 0", class: "muted", onclick: () => {
        if (used.has(tf)) return toast(`${tf} is used by trades`, "err");
        saveLists({ ...lists, tfs: lists.tfs.filter(x => x !== tf) });
      } }, "×")))),
    h("div", { class: "inline-form" },
      h("input", { placeholder: "e.g. M1", style: "width:100px", oninput: e => name = e.target.value.trim().toUpperCase() }),
      h("button", { class: "btn", onclick: () => { if (name && !lists.tfs.includes(name)) saveLists({ ...lists, tfs: [...lists.tfs, name] }); } }, "Add")));
}

function exporter(ctx) {
  let withShots = false;
  return h("div", { class: "card" }, h("h2", null, "Export"),
    h("p", { class: "muted", style: "margin-top:0" }, "All accounts, trades and lists in one JSON file."),
    h("label", null, h("input", { type: "checkbox", onchange: e => withShots = e.target.checked }), " include screenshots (large)"), " ",
    h("button", { class: "btn", onclick: async e => {
      e.target.disabled = true;
      const data = { exportedAt: new Date().toISOString(), accounts: Object.values(ctx.accounts), trades: ctx.trades, lists: ctx.lists };
      if (withShots) {
        data.shots = [];
        for (const t of ctx.trades) for (const s of SLOTS) if (t.shots?.[s]) { const x = await getShot(t.id, s); if (x) data.shots.push(x); }
      }
      const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
      h("a", { href: url, download: `journalfx-${data.exportedAt.slice(0, 10)}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      e.target.disabled = false;
    } }, "Download JSON"));
}

export function render(ctx) {
  return h("div", null,
    h("div", { class: "page-head" }, h("div", null, h("h1", null, "Settings"), h("div", { class: "muted" }, ctx.user.email))),
    h("div", { class: "grid" }, pairsEditor(ctx), tfEditor(ctx), exporter(ctx)));
}
