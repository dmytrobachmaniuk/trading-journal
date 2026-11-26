import { h, icon, pairIcon, toast } from "../ui.js";
import { saveLists, getShot, getKeys, saveKeys, SLOTS } from "../db.js";
import { selectField } from "../controls.js";
import { plan, fillShots } from "../autoshots.js";
import { newsPrefs, newsReady } from "../news.js";
import { alertsOn, setAlerts, isPhone } from "../alerts.js";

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
    h("div", { class: "seg", role: "radiogroup", "aria-label": "Theme", style: "align-self: flex-start" }, opt("light", "Light", "sun"), opt("dark", "Dark", "moon"), opt("system", "System")));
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

// keys stay in the owner's own Firestore doc; Gemini's key should be limited to this site's address.
// One card per service, each with its state and its own Save.
function integrations() {
  const box = h("div", { class: "vstack", style: "gap: 16px" }, h("p", { class: "t-small c-3" }, "Loading…"));
  getKeys().then(k => {
    const link = (href, text) => h("a", { href, target: "_blank", rel: "noopener" }, text);
    // like repository secrets: a saved key is never shown again, only replaced (Update) or removed
    const card = (title, about, fields, done) => {
      const el = h("section", { class: "icard" });
      const draw = (editing = false) => {
        const ok = done(k), v = {};
        const head = h("div", { class: "icard__head" }, h("h3", { class: "icard__title" }, title),
          h("span", { class: "badge " + (ok ? "badge--live" : "badge--notstarted") }, ok ? "Connected" : "Not set"));
        const intro = h("p", { class: "t-small c-2", style: "margin: 0" }, ...[about].flat());
        if (!editing) {
          const saved = fields.filter(f => k[f.key]).map(f => f.type === "email" ? k[f.key] : f.label + " saved").join(" · ");
          el.replaceChildren(head, intro, saved ? h("p", { class: "t-small c-3", style: "margin: 0" }, saved) : null,
            h("div", { class: "icard__foot" },
              h("button", { class: "btn btn--secondary btn--sm", onclick: () => draw(true) }, ok ? "Update" : "Connect"),
              fields.some(f => k[f.key]) ? h("button", { class: "btn btn--quiet btn--sm", style: "color: var(--danger)", onclick: () => {
                if (!confirm(`Remove the ${title} keys? Features that use them stop until you connect again.`)) return;
                fields.forEach(f => delete k[f.key]); saveKeys({ ...k }); toast(title + " removed"); draw();
              } }, "Remove") : null));
          return;
        }
        const inputs = fields.map(f => h("label", { class: "field" }, h("span", { class: "field__label" }, f.label),
          h("span", { class: "input-wrap input-wrap--sm" }, h("input", { class: "input", type: f.type || "password", value: "",
            placeholder: k[f.key] ? "Leave empty to keep the saved one" : f.ph || "", autocomplete: "off", spellcheck: false, oninput: e => v[f.key] = e.target.value.trim() }))));
        el.replaceChildren(head, intro, ...inputs, h("div", { class: "icard__foot" },
          h("button", { class: "btn btn--primary btn--sm", onclick: () => {
            const next = { ...k, ...Object.fromEntries(Object.entries(v).filter(([, x]) => x)) };
            if (!fields.every(f => next[f.key] || f.ph === "optional")) return toast("Fill in every field", "err");
            Object.assign(k, next); saveKeys({ ...k });
            if (fields.some(f => f.key === "gemini")) try { localStorage.removeItem("gemini-model-v2"); localStorage.removeItem("gemini-models-v2"); localStorage.removeItem("gemini-no-free"); } catch {}
            toast(title + " saved"); draw();
          } }, "Save"),
          h("button", { class: "btn btn--quiet btn--sm", onclick: () => draw() }, "Cancel")));
        inputs[0].querySelector("input").focus();
      };
      draw(); return el;
    };
    box.replaceChildren(
      card("Gemini", ["Reads entry, stop and take from a screenshot. Free key at ", link("https://aistudio.google.com/apikey", "aistudio.google.com/apikey"), "."],
        [{ key: "gemini", label: "API key", ph: "AIza…" }], k => !!k.gemini),
      card("Capital.com", ["Candles for the chart and drawn screenshots: GER40, US100, US500, gold, forex. Free demo account at ", link("https://capital.com", "capital.com"),
        "; turn on two-factor authentication, then Settings → API integrations → Generate new key."],
        [{ key: "capKey", label: "API key" }, { key: "capEmail", label: "Email you sign in with", type: "email", ph: "you@example.com" }, { key: "capPass", label: "API key password (set when generating the key)" }],
        k => !!(k.capKey && k.capEmail && k.capPass)),
      card("Twelve Data", ["Optional forex candles when Capital.com is not set. Key at ", link("https://twelvedata.com/apikey", "twelvedata.com"), "."],
        [{ key: "twelve", label: "API key", ph: "optional" }], k => !!k.twelve),
      h("section", { class: "icard" }, h("div", { class: "icard__head" }, h("h3", { class: "icard__title" }, "Forex Factory news"),
        h("span", { class: "badge " + (newsReady ? "badge--live" : "badge--notstarted") }, newsReady ? "Connected" : "Not set")),
        h("p", { class: "t-small c-2", style: "margin: 0" }, "The calendar and live headlines come from Space's own news service; nothing to set up. Turn news on trades on or off in General.")));
  });
  return box;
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
          h("span", { class: "srow__sub" }, "High-impact (red) events around each trade, a mark in the journal and a news filter. Collected from Nov 2026 on.")),
        h("div", { class: "seg" }, ["Off", "On"].map((l, i) => h("button", { type: "button", class: "seg__opt", "aria-pressed": String(np.on === !!i), onclick: () => save({ on: !!i }) }, l)))),
      h("div", { class: "srow", style: "flex-wrap: wrap; padding-top: 8px; padding-bottom: 8px" },
        h("span", { class: "srow__main" }, h("span", { class: "srow__title" }, "Alert 10 min before red news"),
          h("span", { class: "srow__sub" }, (isPhone() ? "A notification on this phone" : "A popup while Space is open on this computer") + ", for your starred pairs.")),
        h("div", { class: "seg" }, ["Off", "On"].map((l, i) => h("button", { type: "button", class: "seg__opt", "aria-pressed": String(alertsOn() === !!i), onclick: async () => {
          const problem = await setAlerts(!!i, ctx);
          if (problem) toast(problem, "err");
          ctx.refresh();
        } }, l)))),
      ));
}

function data(ctx) {
  return h("div", { class: "list" },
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
        h("button", { class: "btn btn--quiet", onclick: () => ctx.signOut() }, icon("logout"), "Sign out")));
}

// the strategy is written right on its page; this section only points there
function strategySettings() {
  return h("section", { class: "icard" },
    h("div", { class: "icard__head" }, h("h3", { class: "icard__title" }, "Your strategy")),
    h("p", { class: "t-small c-2", style: "margin: 0" }, "Write and change it on the Strategy page: press Edit, click any text to change it, add topics from the list on the right, paste chart pictures with Ctrl+V. Everything saves on its own."),
    h("div", { class: "icard__foot" }, h("a", { class: "btn btn--primary btn--sm", href: "#/strategy/edit" }, icon("settings", "i--16"), "Edit strategy")));
}

// sections, each at its own address (#/settings/pairs …); General is the default
const TABS = [
  ["general", "General", "settings", ctx => h("div", { class: "vstack", style: "gap: 32px" }, theme(ctx), tfs(ctx), newsReady && news(ctx))],
  ["pairs", "Pairs", "star", ctx => pairs(ctx)],
  ["strategy", "Strategy", "book", () => strategySettings()],
  ["integrations", "Integrations", "cloud-off", () => integrations()],
  ["data", "Data & account", "download", ctx => data(ctx)],
];

export function render(ctx, { tab } = {}) {
  const cur = TABS.find(t => t[0] === tab) || TABS[0];
  return h("div", null,
    h("div", { class: "pagehead" }, h("h1", { class: "t-title" }, "Settings")),
    h("div", { class: "settings-layout" },
      h("nav", { class: "settings-nav", "aria-label": "Settings sections" }, TABS.map(([id, label, ic]) =>
        h("a", { class: "settings-nav__item", href: "#/settings/" + id, "aria-current": id === cur[0] ? "page" : null }, icon(ic, "i--16"), label))),
      h("div", { class: "settings-body" }, cur[3](ctx))));
}


