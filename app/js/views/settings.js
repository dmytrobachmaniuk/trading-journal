import { h, icon, toast } from "../ui.js";
import { saveLists, getShot, SLOTS } from "../db.js";

const GROUPS = ["Forex", "Metals", "Indices", "Crypto", "Other"];
let adding = false, addingTf = false;

function pairs(ctx) {
  const lists = ctx.lists, used = new Set(ctx.trades.map(t => t.pair));
  const upd = (name, patch) => saveLists({ ...lists, pairs: lists.pairs.map(p => p.name === name ? { ...p, ...patch } : p) });
  const add = { name: "", group: "Forex" };
  const groups = GROUPS.map(g => [g, lists.pairs.filter(p => (p.group || "Other") === g)]).filter(([, ps]) => ps.length);
  return h("section", { class: "vstack", style: "gap: 10px" },
    h("div", { class: "hstack" }, h("h2", { class: "t-sub" }, "Pairs"), h("span", { class: "spacer" }),
      h("button", { class: "btn btn--quiet btn--sm", onclick: () => { adding = !adding; ctx.refresh(); } }, icon("plus", "i--16"), "Add pair")),
    h("p", { class: "t-small c-3", style: "margin: 0" }, "★ = one-tap chip on the trade screen. Hidden pairs stay on old trades but leave every picker."),
    adding && h("div", { class: "list", style: "padding: 12px; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: 8px" },
      h("span", { class: "input-wrap input-wrap--sm" }, h("input", { class: "input", placeholder: "e.g. GBPUSD", "aria-label": "Pair name", oninput: e => add.name = e.target.value.trim().toUpperCase() })),
      h("span", { class: "input-wrap input-wrap--sm" }, h("select", { class: "input", "aria-label": "Group", onchange: e => add.group = e.target.value }, GROUPS.map(g => h("option", { value: g }, g))), icon("chev-d", "i--16")),
      h("button", { class: "btn btn--secondary", onclick: () => {
        if (!add.name) return;
        if (lists.pairs.some(p => p.name === add.name)) return toast("Already in the list", "err");
        adding = false; saveLists({ ...lists, pairs: [...lists.pairs, { name: add.name, group: add.group, watch: false, hidden: false }] });
      } }, "Add")),
    groups.map(([g, ps]) => h("div", { class: "vstack", style: "gap: 6px; margin-top: 8px" },
      h("span", { class: "t-label" }, g),
      h("div", { class: "list" }, ps.map(p => h("div", { class: "srow", style: "min-height: 48px; padding-right: 4px" },
        h("span", { class: "srow__main" }, h("span", { class: "srow__title " + (p.hidden ? "c-3" : "") }, p.name)),
        h("button", { class: "iconbtn iconbtn--filled", "aria-pressed": String(!!p.watch), "aria-label": `Watchlist ${p.name}`, onclick: () => upd(p.name, { watch: !p.watch }) }, icon("star")),
        h("button", { class: "iconbtn", "aria-pressed": String(!!p.hidden), "aria-label": `Hide ${p.name}`, onclick: () => upd(p.name, { hidden: !p.hidden }) }, icon("eye-off")),
        h("button", { class: "iconbtn", "aria-label": `Delete ${p.name}`, onclick: () => {
          if (used.has(p.name)) return toast(`${p.name} is used by trades — hide it instead`, "err");
          saveLists({ ...lists, pairs: lists.pairs.filter(x => x.name !== p.name) });
        } }, icon("trash"))))))));
}

function theme(ctx) {
  const cur = document.documentElement.dataset.theme || "system";
  const opt = (k, label, ic) => h("button", { class: "seg__opt", role: "radio", "aria-checked": String(cur === k), onclick: () => ctx.setTheme(k) }, ic && icon(ic, "i--16"), label);
  return h("section", { class: "vstack", style: "gap: 10px" }, h("h2", { class: "t-sub" }, "Theme"),
    h("div", { class: "seg", role: "radiogroup", "aria-label": "Theme", style: "width: min(320px, 100%)" }, opt("light", "Light", "sun"), opt("dark", "Dark", "moon"), opt("system", "System")));
}

function tfs(ctx) {
  const lists = ctx.lists, used = new Set(ctx.trades.map(t => t.tf));
  let name = "";
  return h("section", { class: "vstack", style: "gap: 10px" }, h("h2", { class: "t-sub" }, "Entry timeframes"),
    h("div", { class: "chips" },
      lists.tfs.map(tf => h("span", { class: "chip chip--static" }, tf,
        h("button", { class: "iconbtn", "aria-label": "Remove " + tf, onclick: () => {
          if (used.has(tf)) return toast(`${tf} is used by trades`, "err");
          saveLists({ ...lists, tfs: lists.tfs.filter(x => x !== tf) });
        } }, icon("x", "i--16")))),
      addingTf
        ? h("span", { class: "input-wrap input-wrap--sm", style: "width: 140px; border-radius: 999px" },
            h("input", { class: "input", placeholder: "e.g. M1", "aria-label": "New timeframe", oninput: e => name = e.target.value.trim().toUpperCase(),
              onkeydown: e => { if (e.key === "Enter" && name && !lists.tfs.includes(name)) { addingTf = false; saveLists({ ...lists, tfs: [...lists.tfs, name] }); } if (e.key === "Escape") { addingTf = false; ctx.refresh(); } } }))
        : h("button", { class: "chip chip--more", onclick: () => { addingTf = true; ctx.refresh(); setTimeout(() => document.querySelector('[aria-label="New timeframe"]')?.focus()); } }, icon("plus", "i--16"), "Add")));
}

function data(ctx) {
  return h("section", { class: "vstack", style: "gap: 10px" }, h("h2", { class: "t-sub" }, "Data"),
    h("div", { class: "list" },
      h("div", { class: "srow", style: "flex-wrap: wrap; padding-top: 8px; padding-bottom: 8px" },
        h("span", { class: "srow__main" }, h("span", { class: "srow__title" }, "Export everything"), h("span", { class: "srow__sub" }, "One JSON file · trades, accounts, payouts, settings")),
        h("button", { class: "btn btn--secondary", onclick: async e => {
          const btn = e.currentTarget; btn.setAttribute("aria-busy", "true");
          const out = { exportedAt: new Date().toISOString(), accounts: Object.values(ctx.accounts), trades: ctx.trades, lists: ctx.lists, shots: [] };
          for (const t of ctx.trades) for (const s of SLOTS) if (t.shots?.[s]) { const x = await getShot(t.id, s); if (x) out.shots.push(x); }
          const url = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: "application/json" }));
          h("a", { href: url, download: `space-${out.exportedAt.slice(0, 10)}.json` }).click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          btn.removeAttribute("aria-busy");
        } }, icon("download"), "Export JSON")),
      h("div", { class: "srow", style: "flex-wrap: wrap; padding-top: 8px; padding-bottom: 8px" },
        h("span", { class: "srow__main" }, h("span", { class: "srow__title" }, "Signed in with Google"), h("span", { class: "srow__sub" }, ctx.user.email)),
        h("button", { class: "btn btn--quiet", onclick: () => ctx.signOut() }, icon("logout"), "Sign out"))));
}

export function render(ctx) {
  return h("div", null,
    h("div", { class: "pagehead" }, h("h1", { class: "t-title" }, "Settings")),
    h("div", { class: "settings-grid" }, pairs(ctx), h("div", { class: "vstack", style: "gap: 32px" }, theme(ctx), tfs(ctx), data(ctx))));
}
