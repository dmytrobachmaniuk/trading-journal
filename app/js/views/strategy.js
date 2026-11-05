// Strategy: the trader's own notes (spec 007), edited in place (spec 012). Reading shows the chosen
// topic with the topics listed on the right; "Edit" makes the same page editable: click any text to
// change it, a toolbar sets the kind of the current block, pictures are pasted or uploaded, and the
// topics list gets a menu per group and topic. Every change saves on its own.
import { h, icon, toast } from "../ui.js";
import { getStrategy, getStrategyImage, saveStrategy, saveStrategyImage, deleteStrategyImage, newStrategyImageId } from "../db.js";
import { openMenu } from "../controls.js";
import { compress, imageFrom } from "../images.js";
import * as S from "../strategymodel.js";

let topicId = null, editing = false, index = null, focusAt = null, timer = null, root = null;
const saved = h("span", { class: "t-small c-3" });

// **bold** → <strong>; line breaks stay
const inline = s => (s || "").split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(p => p.startsWith("**") && p.length > 4 ? h("strong", null, p.slice(2, -2)) : p);
// imported Notion pages wrote sub-headings as plain lines; they read as headings
const looksLikeHeading = text => /^(Валідація інструменту|Практична цінність|Теоретично:|Схематично:|Практично:|Наприклад:|ПРИКЛАД \d|ВАЖЛИВО!|MAX RISK|POSITION RISK|FOREX$|METAL)/.test(text.replace(/\*\*/g, ""));

function save() {
  saved.textContent = "Saving…";
  clearTimeout(timer);
  timer = setTimeout(async () => { await saveStrategy({ ...index, updatedAt: new Date().toISOString() }); saved.textContent = "Saved"; }, 600);
}
const change = (next, focus) => { index = next; save(); focusAt = focus ?? null; draw(); };
const blocksOf = () => S.topicOf(index, topicId)?.blocks || [];
const editBlocks = (fn, focus) => change(S.editBlocks(index, topicId, fn), focus);

function zoom(im) {
  const close = () => { layer.remove(); removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape") close(); };
  const layer = h("div", { class: "strat__zoom", role: "dialog", "aria-label": "Example", onclick: close },
    h("img", { src: im.data, alt: "" }), h("button", { type: "button", class: "strat__close", "aria-label": "Close" }, icon("x")));
  addEventListener("keydown", onKey);
  document.body.append(layer);
}

function picture(id, bi) {
  const box = h("figure", { class: "strat__fig is-loading" });
  getStrategyImage(id).then(im => {
    box.classList.remove("is-loading");
    if (!im) return box.replaceChildren(h("span", { class: "t-small c-3" }, "Picture is missing"));
    box.style.aspectRatio = `${im.w} / ${im.h}`;
    box.replaceChildren(h("button", { type: "button", class: "strat__img", "aria-label": "Open the example full size", onclick: () => zoom(im) }, h("img", { src: im.data, alt: "", decoding: "async" })),
      editing ? blockTools(bi) : null);
  });
  return box;
}

// ---------- reading ----------
function readBlocks(blocks) {
  const out = [];
  let list = null;
  for (const b of blocks) {
    if (b.t === "li" || b.t === "ol") {
      const tag = b.t === "li" ? "ul" : "ol";
      if (!list || list.tagName.toLowerCase() !== tag) out.push(list = h(tag, { class: "strat__list" }));
      list.append(h("li", null, ...inline(b.text)));
      continue;
    }
    list = null;
    if (b.t === "img") out.push(picture(b.id));
    else if (b.t === "link") out.push(h("p", { class: "strat__p" }, h("a", { href: b.url, target: "_blank", rel: "noopener" }, b.text || b.url)));
    else if (b.t === "h" || looksLikeHeading(b.text)) out.push(h("h3", { class: "strat__h" }, ...inline(b.text)));
    else out.push(h("p", { class: "strat__p" }, ...inline(b.text)));
  }
  return out;
}

// ---------- editing ----------
const TYPES = [["p", "Text", null], ["h", "Heading", null], ["li", "• List", null], ["ol", "1. List", null]];
let current = -1; // the block the caret is in
const here = bi => { if (current !== bi) { current = bi; drawToolbar(); } };

function blockTools(bi) {
  const n = blocksOf().length;
  return h("span", { class: "eblock__tools", contentEditable: "false" },
    h("button", { type: "button", class: "iconbtn", title: "Move up", "aria-label": "Move up", disabled: bi === 0, onmousedown: e => e.preventDefault(), onclick: () => editBlocks(b => S.moveBlock(b, bi, -1), bi - 1) }, icon("chev-d", "i--16 i--flip")),
    h("button", { type: "button", class: "iconbtn", title: "Move down", "aria-label": "Move down", disabled: bi === n - 1, onmousedown: e => e.preventDefault(), onclick: () => editBlocks(b => S.moveBlock(b, bi, 1), bi + 1) }, icon("chev-d", "i--16")),
    h("button", { type: "button", class: "iconbtn", title: "Delete", "aria-label": "Delete block", onmousedown: e => e.preventDefault(), onclick: () => {
      const b = blocksOf()[bi]; if (b?.t === "img" && b.id) deleteStrategyImage(b.id);
      editBlocks(bl => S.removeBlock(bl, bi), Math.max(0, bi - 1));
    } }, icon("x", "i--16")));
}

function editBlock(b, bi) {
  if (b.t === "img") return h("div", { class: "eblock eblock--img" }, picture(b.id, bi));
  if (b.t === "link") return h("div", { class: "eblock eblock--link" },
    h("input", { class: "input", value: b.text || "", placeholder: "Link text", oninput: e => { index = S.editBlocks(index, topicId, bl => S.setBlock(bl, bi, { text: e.target.value })); save(); } }),
    h("input", { class: "input", value: b.url || "", placeholder: "https://…", oninput: e => { index = S.editBlocks(index, topicId, bl => S.setBlock(bl, bi, { url: e.target.value.trim() })); save(); } }),
    blockTools(bi));
  const tag = b.t === "h" ? "h3" : "div";
  const el = h(tag, { class: "eblock__text " + (b.t === "h" ? "strat__h" : "strat__p") + (b.t === "li" ? " is-bullet" : b.t === "ol" ? " is-number" : ""),
    contentEditable: "true", "data-bi": bi, "data-ph": b.t === "h" ? "Heading" : "Write here…",
    // the toolbar follows the block the caret is in (focus does not fire in an unfocused window)
    onfocus: () => here(bi), onmouseup: () => here(bi),
    oninput: () => { here(bi); index = S.editBlocks(index, topicId, bl => S.setBlock(bl, bi, { text: S.htmlToText(el.innerHTML) })); save(); },
    onkeydown: e => {
      here(bi);
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        const t = b.t === "li" || b.t === "ol" ? b.t : "p";
        // an empty list item ends the list
        if ((t === "li" || t === "ol") && !el.textContent.trim()) return editBlocks(bl => S.retypeBlock(bl, bi, "p"), bi);
        editBlocks(bl => S.addBlock(bl, { t, text: "" }, bi + 1), bi + 1);
      } else if (e.key === "Backspace" && !el.textContent && blocksOf().length > 1) {
        e.preventDefault(); editBlocks(bl => S.removeBlock(bl, bi), Math.max(0, bi - 1));
      } else if ((e.ctrlKey || e.metaKey) && e.code === "KeyB") { e.preventDefault(); document.execCommand("bold"); el.dispatchEvent(new Event("input")); }
    },
    // pasted text arrives plain; a pasted picture becomes its own block
    onpaste: e => {
      const f = imageFrom(e.clipboardData);
      e.preventDefault();
      if (f) return addPicture(f, bi + 1);
      document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
    } }, ...inline(b.text));
  return h("div", { class: "eblock" }, el, blockTools(bi));
}

async function addPicture(file, at) {
  try {
    const id = newStrategyImageId();
    await saveStrategyImage(id, await compress(file));
    editBlocks(b => S.addBlock(b, { t: "img", id }, at), at);
  } catch (e) { toast(e.message, "err"); }
}

const toolbar = h("div", { class: "etoolbar", role: "toolbar", "aria-label": "Formatting" });
function drawToolbar() {
  const b = blocksOf()[current], kind = b && b.t;
  const keep = e => e.preventDefault(); // keep the caret in the text
  toolbar.replaceChildren(
    h("div", { class: "seg" }, TYPES.map(([t, label]) => h("button", { type: "button", class: "seg__opt", "aria-pressed": String(kind === t), disabled: !b || b.t === "img" || b.t === "link",
      onmousedown: keep, onclick: () => editBlocks(bl => S.retypeBlock(bl, current, t), current) }, label))),
    h("button", { type: "button", class: "btn btn--quiet btn--sm", title: "Bold (Ctrl+B)", onmousedown: keep, onclick: () => { document.execCommand("bold"); document.activeElement?.dispatchEvent(new Event("input")); } }, h("strong", null, "B")),
    h("label", { class: "btn btn--quiet btn--sm", title: "Add a picture (or paste one)" }, icon("image", "i--16"), "Picture",
      h("input", { type: "file", accept: "image/*", hidden: true, onchange: e => e.target.files[0] && addPicture(e.target.files[0], current >= 0 ? current + 1 : blocksOf().length) })),
    h("button", { type: "button", class: "btn btn--quiet btn--sm", onmousedown: keep, onclick: () => editBlocks(bl => S.addBlock(bl, { t: "link", text: "", url: "" }, current >= 0 ? current + 1 : bl.length)) }, "Link"),
    h("span", { class: "spacer" }), saved);
}

// ---------- the topics list (with a menu per group and topic while editing) ----------
function menu(anchor, options) { openMenu(anchor, { options: options.map(([v, l]) => [v, l]), value: null, label: "Actions", onpick: v => options.find(o => o[0] === v)[2]() }); }
const ask = (label, value) => { const v = prompt(label, value); return v == null ? null : v.trim() || null; };

function nav() {
  const box = h("nav", { class: "strat__nav", "aria-label": "Topics" });
  index.groups.forEach((g, gi) => box.append(h("div", { class: "strat__group" },
    h("div", { class: "strat__grouphead" }, h("span", { class: "t-label" }, g.title),
      editing ? h("button", { type: "button", class: "iconbtn strat__more", "aria-label": "Group actions", onclick: e => menu(e.currentTarget, [
        ["add", "Add topic", () => { const t = ask("Topic name", "New topic"); if (!t) return; const r = S.addTopic(index, gi, t); topicId = r.id; change(r.index, 0); }],
        ["rename", "Rename", () => { const t = ask("Group name", g.title); if (t) change(S.renameGroup(index, gi, t)); }],
        ["up", "Move up", () => change(S.moveGroup(index, gi, -1))], ["down", "Move down", () => change(S.moveGroup(index, gi, 1))],
        ["delete", "Delete group", () => { if (g.topics.length && !confirm(`Delete "${g.title}" and its ${g.topics.length} topics?`)) return; const r = S.removeGroup(index, gi); r.images.forEach(deleteStrategyImage); change(r.index); }],
      ]) }, icon("more", "i--16")) : null),
    ...g.topics.map(t => h("div", { class: "strat__topicrow" },
      h("button", { type: "button", class: "strat__topic", "aria-current": String(t.id === topicId), onclick: () => { topicId = t.id; current = -1; draw(); scrollTo(0, 0); } }, t.title),
      editing ? h("button", { type: "button", class: "iconbtn strat__more", "aria-label": "Topic actions", onclick: e => menu(e.currentTarget, [
        ["rename", "Rename", () => { const v = ask("Topic name", t.title); if (v) change(S.renameTopic(index, t.id, v)); }],
        ["up", "Move up", () => change(S.moveTopic(index, t.id, -1))], ["down", "Move down", () => change(S.moveTopic(index, t.id, 1))],
        ["delete", "Delete topic", () => { if (t.blocks.length && !confirm(`Delete "${t.title}"?`)) return; const r = S.removeTopic(index, t.id); r.images.forEach(deleteStrategyImage); if (topicId === t.id) topicId = null; change(r.index); }],
      ]) }, icon("more", "i--16")) : null)))));
  if (editing) box.append(h("button", { type: "button", class: "btn btn--quiet btn--sm", onclick: () => { const t = ask("Group name, e.g. Instruments", "New group"); if (t) change(S.addGroup(index, t)); } }, icon("plus", "i--16"), "Group"));
  return box;
}

// ---------- the page ----------
function draw() {
  const all = index.groups.flatMap(g => g.topics);
  if (!all.some(t => t.id === topicId)) topicId = all[0]?.id || null;
  const t = S.topicOf(index, topicId), group = index.groups.find(g => g.topics.some(x => x.id === topicId));
  const head = h("div", { class: "strat__head" },
    h("div", { class: "vstack", style: "gap: 4px; min-width: 0; flex: 1" },
      t ? h("span", { class: "t-label" }, "Strategy" + (group ? " · " + group.title : "")) : null,
      t ? (editing ? h("h1", { class: "strat__title", contentEditable: "true", onblur: e => { const v = e.target.textContent.trim(); if (v && v !== t.title) change(S.renameTopic(index, t.id, v)); },
        onkeydown: e => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } } }, t.title) : h("h1", { class: "strat__title" }, t.title))
        : h("h1", { class: "strat__title" }, "Strategy")),
    h("button", { type: "button", class: editing ? "btn btn--primary btn--sm" : "btn btn--secondary btn--sm", onclick: () => { editing = !editing; current = -1; draw(); } },
      editing ? [icon("check", "i--16"), "Done"] : [icon("settings", "i--16"), "Edit"]));
  let body;
  if (!index.groups.length) body = h("div", { class: "empty", style: "padding-top: 24px" },
    h("p", { class: "c-2" }, "Your strategy lives here: groups such as Instruments or Entry setups, each with topics of text and chart examples."),
    editing ? null : h("button", { type: "button", class: "btn btn--primary", onclick: () => { editing = true; draw(); } }, icon("plus", "i--16"), "Start writing"));
  else if (!t) body = h("p", { class: "c-3" }, "Add a topic from a group's menu on the right.");
  else if (!editing) body = h("article", { class: "strat__body" }, ...readBlocks(t.blocks));
  else {
    drawToolbar();
    body = h("div", { class: "strat__body is-editing" }, toolbar,
      ...t.blocks.map(editBlock),
      h("button", { type: "button", class: "eblock__add", onclick: () => editBlocks(bl => S.addBlock(bl, { t: "p", text: "" }), t.blocks.length) }, icon("plus", "i--16"), "Add a line"),
      h("p", { class: "t-small c-3" }, "Enter starts a new line · Ctrl+B bold · paste a picture anywhere · changes save on their own"));
  }
  root.replaceChildren(head, h("div", { class: "strat__layout" + (editing ? " is-editing" : "") }, body, h("aside", { class: "strat__side" }, nav())));
  if (editing && focusAt != null) {
    const el = root.querySelector(`[data-bi="${focusAt}"]`);
    if (el) { el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    focusAt = null;
  }
}

// while editing, data arriving from elsewhere must not redraw the page under the caret
export const keepOnData = () => editing;

export function render(ctx, { edit } = {}) {
  if (edit) editing = true;
  root = h("div", { class: "strat" }, h("p", { class: "t-small c-3" }, "Loading…"));
  getStrategy().then(s => { index = s?.groups ? { ...s } : S.empty(); saved.textContent = ""; draw(); })
    .catch(e => root.replaceChildren(h("p", { class: "field__hint field__hint--warn" }, e.message)));
  return root;
}
