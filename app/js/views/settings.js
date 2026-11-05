import { h, icon, pairIcon, toast } from "../ui.js";
import { saveLists, getShot, getKeys, saveKeys, SLOTS } from "../db.js";
import { selectField } from "../controls.js";
import { plan, fillShots } from "../autoshots.js";
import { newsPrefs, newsReady } from "../news.js";

const GROUPS = ["Forex", "Metals", "Indices", "Crypto", "Other"];
let adding = false, addingTf = false;

function pairs(ctx) {
  const lists = ctx.lists, used = new Set(ctx.trades.map(t => t.pair));
  const upd = (name, patch) => saveLists({ ...lists, pairs: lists.pairs.map(p => p.name === name ? { ...p, ...patch } : p) });
  const add = { name: "", group: "Forex" };
  const groupField = () => {
    const wrap = h("span", { style: "display: contents" });
    const draw = () => wrap.replaceChildren(selectField({ value: add.group, small: true, label: "Group", options: GROUPS.map(g => [g, g]), onchange: v => { add.group = v; draw(); } }));
    draw(); return wrap;
  };
  const groups = GROUPS.map(g => [g, lists.pairs.filter(p => (p.group || "Other") === g)]).filter(([, ps]) => ps.length);
  return h("section", { class: "vstack", style: "gap: 10px" },
    h("div", { class: "hstack" }, h("h2", { class: "t-sub" }, "Pairs"), h("span", { class: "spacer" }),
      h("button", { class: "btn btn--quiet btn--sm", onclick: () => { adding = !adding; ctx.refresh(); } }, icon("plus", "i--16"), "Add pair")),
    h("p", { class: "t-small c-3", style: "margin: 0" }, "★ = one-tap chip on the trade screen. Hidden pairs stay on old trades but leave every picker."),
    adding && h("div", { class: "list", style: "padding: 12px; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: 8px" },
      h("span", { class: "input-wrap input-wrap--sm" }, h("input", { class: "input", placeholder: "e.g. GBPUSD", "aria-label": "Pair name", oninput: e => add.name = e.target.value.trim().toUpperCase() })),
      groupField(),
      h("button", { class: "btn btn--secondary", onclick: () => {
        if (!add.name) return;
        if (lists.pairs.some(p => p.name === add.name)) return toast("Already in the list", "err");
        adding = false; saveLists({ ...lists, pairs: [...lists.pairs, { name: add.name, group: add.group, watch: false, hidden: false }] });
      } }, "Add")),
    groups.map(([g, ps]) => h("div", { class: "vstack", style: "gap: 6px; margin-top: 8px" },
      h("span", { class: "t-label" }, g),
      h("div", { class: "list" }, ps.map(p => h("div", { class: "srow", style: "min-height: 48px; padding-right: 4px" },
        h("span", { class: "srow__main" }, h("span", { class: "srow__title pairname " + (p.hidden ? "c-3" : "") }, pairIcon(p.name, 18), p.name)),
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

// keys stay in the owner's own Firestore doc; Gemini's key should be limited to this site's address
function integrations() {
  const box = h("div", { class: "list" }, h("div", { class: "srow" }, h("span", { class: "srow__sub" }, "Loading…")));
  getKeys().then(k => {
    const v = { gemini: k.gemini || "", twelve: k.twelve || "", capKey: k.capKey || "", capEmail: k.capEmail || "", capPass: k.capPass || "" };
    const link = (href, text) => h("a", { href, target: "_blank", rel: "noopener" }, text);
    const field = (key, title, sub, ph, type = "password") => h("div", { class: "srow", style: "flex-wrap: wrap; padding: 12px 8px 12px 16px; gap: 8px 12px; align-items: flex-start" },
      h("span", { class: "srow__main", style: "min-width: 200px" }, h("span", { class: "srow__title" }, title, v[key] ? h("span", { class: "badge badge--ongoing", style: "margin-left: 8px" }, "set") : null), h("span", { class: "srow__sub" }, sub)),
      h("span", { class: "input-wrap input-wrap--sm", style: "flex: 1 1 220px" }, h("input", { class: "input", type, value: v[key], placeholder: ph, autocomplete: "off", spellcheck: false, "aria-label": title, oninput: e => v[key] = e.target.value.trim() })));
    const save = h("button", { class: "btn btn--secondary", onclick: () => { saveKeys({ ...k, ...v }); try { localStorage.removeItem("gemini-model-v2"); localStorage.removeItem("gemini-models-v2"); localStorage.removeItem("gemini-no-free"); } catch {} toast("Integrations saved"); } }, "Save");
    box.replaceChildren(
      field("gemini", "Gemini API key", ["Reads entry, stop and take from a screenshot. Get it at ", link("https://aistudio.google.com/apikey", "aistudio.google.com/apikey"), " → Create API key."], "AIza…"),
      field("capKey", "Capital.com API key", ["Candles for GER40, US100, US500, gold and forex. Free demo account at ", link("https://capital.com", "capital.com"),
        "; turn on two-factor authentication, then Settings → API integrations → Generate new key."], "API key"),
      field("capEmail", "Capital.com email", "The email you sign in to Capital.com with", "you@example.com", "email"),
      field("capPass", "Capital.com API key password", "The custom password you set while generating the key (not your account password)", "API key password"),
      field("twelve", "Twelve Data key", ["Optional: forex candles from ", link("https://twelvedata.com/apikey", "twelvedata.com"), " when Capital.com is not set."], "optional"),
      h("div", { class: "srow", style: "justify-content: flex-end" }, save));
  });
  return h("section", { class: "vstack", style: "gap: 10px" }, h("h2", { class: "t-sub" }, "Integrations"), box);
}

// draws pictures from the candles into every empty screenshot slot of trades that have a position
function fillRow(ctx) {
  const sub = h("span", { class: "srow__sub" });
  const { todo, noPosition } = plan(ctx.trades), n = todo.reduce((a, t) => a + SLOTS.filter(s => !t.shots?.[s]).length, 0);
  sub.textContent = n ? `${n} empty slots in ${todo.length} trades` + (noPosition.length ? ` · ${noPosition.length} more need a position first` : "")
    : noPosition.length ? `${noPosition.length} incomplete trades need a position first` : "Every trade has its three screenshots";
  return h("div", { class: "srow", style: "flex-wrap: wrap; padding-top: 8px; padding-bottom: 8px" },
    h("span", { class: "srow__main" }, h("span", { class: "srow__title" }, "Fill missing screenshots"), sub),
    h("button", { class: "btn btn--secondary", disabled: !n, onclick: async e => {
      const btn = e.currentTarget; btn.setAttribute("aria-busy", "true"); btn.disabled = true;
      try {
        const r = await fillShots(ctx.trades, step => { sub.textContent = "Drawing " + step; });
        sub.textContent = `Drew ${r.drawn} screenshots` + (r.failed.length ? ` · ${r.failed.length} failed: ${r.failed.join("; ")}` : "");
        toast(`Drew ${r.drawn} screenshots`, r.failed.length ? "err" : "");
      } catch (err) { sub.textContent = err.message; toast(err.message, "err"); }
      finally { btn.removeAttribute("aria-busy"); }
    } }, icon("image"), "Draw from chart"));
}

// economic news around trades (spec 009), off until turned on
function news(ctx) {
  const lists = ctx.lists, np = newsPrefs(lists), save = patch => saveLists({ ...lists, news: { ...np, ...patch } });
  return h("section", { class: "vstack", style: "gap: 10px" }, h("h2", { class: "t-sub" }, "News"),
    h("div", { class: "list" },
      h("div", { class: "srow", style: "flex-wrap: wrap; padding-top: 8px; padding-bottom: 8px" },
        h("span", { class: "srow__main" }, h("span", { class: "srow__title" }, "Show Forex Factory news"),
          h("span", { class: "srow__sub" }, "Around each trade, a mark in the journal and a news filter. Collected from Nov 2026 on.")),
        h("div", { class: "seg" }, ["Off", "On"].map((l, i) => h("button", { type: "button", class: "seg__opt", "aria-pressed": String(np.on === !!i), onclick: () => save({ on: !!i }) }, l)))),
      np.on && h("div", { class: "srow", style: "flex-wrap: wrap; padding-top: 8px; padding-bottom: 8px" },
        h("span", { class: "srow__main" }, h("span", { class: "srow__title" }, "Impact"), h("span", { class: "srow__sub" }, "The lowest impact shown on a trade")),
        h("div", { class: "seg" }, [[3, "High"], [2, "+ Medium"], [1, "All"]].map(([v, l]) => h("button", { type: "button", class: "seg__opt", "aria-pressed": String(np.impact === v), onclick: () => save({ impact: v }) }, l))))));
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
      fillRow(ctx),
      h("div", { class: "srow", style: "flex-wrap: wrap; padding-top: 8px; padding-bottom: 8px" },
        h("span", { class: "srow__main" }, h("span", { class: "srow__title" }, "Signed in with Google"), h("span", { class: "srow__sub" }, ctx.user.email)),
        h("button", { class: "btn btn--quiet", onclick: () => ctx.signOut() }, icon("logout"), "Sign out"))));
}

export function render(ctx) {
  return h("div", null,
    h("div", { class: "pagehead" }, h("h1", { class: "t-title" }, "Settings")),
    h("div", { class: "settings-grid" }, pairs(ctx), h("div", { class: "vstack", style: "gap: 32px" }, theme(ctx), tfs(ctx), newsReady && news(ctx), integrations(), data(ctx))));
}
