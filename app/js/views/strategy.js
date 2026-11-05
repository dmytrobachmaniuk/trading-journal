// Strategy: the trader's own notes, read-only (spec 007). Imported from Notion by
// tools/import-strategy.mjs; nothing here touches trades.
import { h, icon } from "../ui.js";
import { getStrategy, getStrategyImage } from "../db.js";

let topicId = null;

// **bold** → <strong>; line breaks stay
const inline = s => s.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(p => p.startsWith("**") ? h("strong", null, p.slice(2, -2)) : p);

function image(id) {
  const box = h("figure", { class: "strat__fig is-loading" });
  getStrategyImage(id).then(im => {
    if (!im) return box.remove();
    box.classList.remove("is-loading");
    box.style.aspectRatio = `${im.w} / ${im.h}`;
    box.replaceChildren(h("button", { type: "button", class: "strat__img", "aria-label": "Open the example full size", onclick: () => zoom(im) },
      h("img", { src: im.data, alt: "", decoding: "async" })));
  });
  return box;
}

function zoom(im) {
  const close = () => { layer.remove(); removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape") close(); };
  const layer = h("div", { class: "strat__zoom", role: "dialog", "aria-label": "Example", onclick: close },
    h("img", { src: im.data, alt: "" }), h("button", { type: "button", class: "strat__close", "aria-label": "Close" }, icon("x")));
  addEventListener("keydown", onKey);
  document.body.append(layer);
}

function article(t) {
  const out = [];
  let list = null;
  for (const b of t.blocks) {
    if (b.t === "li" || b.t === "ol") {
      const tag = b.t === "li" ? "ul" : "ol";
      if (!list || list.tagName.toLowerCase() !== tag) out.push(list = h(tag, { class: "strat__list" }));
      list.append(h("li", null, ...inline(b.text)));
      continue;
    }
    list = null;
    if (b.t === "img") out.push(image(b.id));
    else if (b.t === "link") out.push(h("p", { class: "strat__p" }, h("a", { href: b.url, target: "_blank", rel: "noopener" }, b.text)));
    else if (b.t === "h") out.push(h("h3", { class: "strat__h" }, ...inline(b.text)));
    // a short line ending in a colon or one of the section words reads as a sub-heading
    else if (/^(Валідація інструменту|Практична цінність|Теоретично:|Схематично:|Практично:|Наприклад:|ПРИКЛАД \d|ВАЖЛИВО!|MAX RISK|POSITION RISK|FOREX$|METAL)/.test(b.text.replace(/\*\*/g, ""))) out.push(h("h3", { class: "strat__h" }, ...inline(b.text)));
    else out.push(h("p", { class: "strat__p" }, ...inline(b.text)));
  }
  return h("article", { class: "strat__body" }, h("h2", { class: "strat__title" }, t.title), ...out);
}

export function render() {
  const body = h("div", null, h("p", { class: "t-small c-3" }, "Loading…"));
  const nav = h("div", { class: "strat__nav" });
  getStrategy().then(s => {
    if (!s?.groups?.length) return body.replaceChildren(h("div", { class: "empty" },
      h("h2", { class: "t-sub" }, "No strategy yet"), h("p", { class: "c-2" }, "Run tools/import-strategy.mjs to copy it from Notion.")));
    const all = s.groups.flatMap(g => g.topics);
    if (!all.some(t => t.id === topicId)) topicId = all[0].id;
    const draw = () => {
      nav.replaceChildren(...s.groups.map(g => h("div", { class: "strat__group" }, h("span", { class: "t-label" }, g.title),
        h("div", { class: "chips" }, ...g.topics.map(t => h("button", { type: "button", class: "chip", "aria-pressed": String(t.id === topicId),
          onclick: () => { topicId = t.id; draw(); scrollTo(0, 0); } }, t.title))))));
      body.replaceChildren(article(all.find(t => t.id === topicId)));
    };
    draw();
  }).catch(e => body.replaceChildren(h("p", { class: "field__hint field__hint--warn" }, e.message)));
  return h("div", { class: "strat" }, h("div", { class: "pagehead" }, h("h1", { class: "t-title" }, "Strategy")), nav, body);
}
