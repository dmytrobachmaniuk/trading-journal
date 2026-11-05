// The strategy as groups → topics → blocks (spec 008, story 3), and the edits the constructor makes.
// Pure: every function returns a new index and leaves the given one as it was.

export const BLOCK_TYPES = [["p", "Text"], ["h", "Heading"], ["li", "Bullet"], ["ol", "Numbered"], ["img", "Picture"], ["link", "Link"]];
const clone = x => JSON.parse(JSON.stringify(x));
const slug = s => s.toLowerCase().replace(/[^a-z0-9а-яіїєґ]+/gi, "-").replace(/^-|-$/g, "") || "topic";

export const empty = () => ({ groups: [] });

// a topic id unique within the index
export function topicId(index, title) {
  const used = new Set(index.groups.flatMap(g => g.topics.map(t => t.id)));
  let id = slug(title), n = 2;
  while (used.has(id)) id = slug(title) + "-" + n++;
  return id;
}

const move = (list, i, by) => { const j = i + by; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; };
const findTopic = (ix, id) => { for (const g of ix.groups) { const i = g.topics.findIndex(t => t.id === id); if (i >= 0) return [g, i]; } return [null, -1]; };

export function addGroup(index, title) { const ix = clone(index); ix.groups.push({ title, topics: [] }); return ix; }
export function renameGroup(index, gi, title) { const ix = clone(index); ix.groups[gi].title = title; return ix; }
export function moveGroup(index, gi, by) { const ix = clone(index); move(ix.groups, gi, by); return ix; }
// removing a group removes its topics; returns the picture ids that went with them
export function removeGroup(index, gi) {
  const ix = clone(index), [g] = ix.groups.splice(gi, 1);
  return { index: ix, images: g ? g.topics.flatMap(pictures) : [] };
}

export function addTopic(index, gi, title) {
  const ix = clone(index), t = { id: topicId(index, title), title, blocks: [] };
  ix.groups[gi].topics.push(t);
  return { index: ix, id: t.id };
}
export function renameTopic(index, id, title) { const ix = clone(index), [g, i] = findTopic(ix, id); if (g) g.topics[i].title = title; return ix; }
export function moveTopic(index, id, by) { const ix = clone(index), [g, i] = findTopic(ix, id); if (g) move(g.topics, i, by); return ix; }
export function removeTopic(index, id) {
  const ix = clone(index), [g, i] = findTopic(ix, id);
  if (!g) return { index: ix, images: [] };
  const [t] = g.topics.splice(i, 1);
  return { index: ix, images: pictures(t) };
}

export const pictures = topic => topic.blocks.filter(b => b.t === "img").map(b => b.id);
export const topicOf = (index, id) => { const [g, i] = findTopic(index, id); return g ? g.topics[i] : null; };

// block edits inside one topic
export function editBlocks(index, id, fn) {
  const ix = clone(index), [g, i] = findTopic(ix, id);
  if (g) g.topics[i].blocks = fn(g.topics[i].blocks);
  return ix;
}
export const addBlock = (blocks, block, at = blocks.length) => [...blocks.slice(0, at), block, ...blocks.slice(at)];
export const setBlock = (blocks, bi, patch) => blocks.map((b, i) => i === bi ? { ...b, ...patch } : b);
export const removeBlock = (blocks, bi) => blocks.filter((_, i) => i !== bi);
export const moveBlock = (blocks, bi, by) => { const out = [...blocks]; move(out, bi, by); return out; };
// a text block changes kind keeping its words; a picture or link cannot turn into text that way
export function retypeBlock(blocks, bi, t) {
  return blocks.map((b, i) => i !== bi ? b : t === "img" ? { t: "img", id: b.id || null } : t === "link" ? { t: "link", text: b.text || "", url: b.url || "" } : { t, text: b.text || "" });
}

// Ctrl+B: wraps the selection in **…**, or unwraps it when it already is bold
export function toggleBold(text, start, end) {
  const sel = text.slice(start, end);
  if (sel.startsWith("**") && sel.endsWith("**") && sel.length >= 4) return { text: text.slice(0, start) + sel.slice(2, -2) + text.slice(end), start, end: end - 4 };
  if (text.slice(start - 2, start) === "**" && text.slice(end, end + 2) === "**") return { text: text.slice(0, start - 2) + sel + text.slice(end + 2), start: start - 2, end: end - 2 };
  return { text: text.slice(0, start) + "**" + sel + "**" + text.slice(end), start: start + 2, end: end + 2 };
}

// what the trader typed into an editable block → stored text: <b>/<strong> become **…**, line breaks stay,
// any other markup the browser or a paste brought in is dropped
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };
export function htmlToText(html) {
  return html
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (m, t, inner) => { const s = inner.replace(/<[^>]+>/g, ""); return s.trim() ? `**${s}**` : s; })
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(div|p)>\s*<(div|p)[^>]*>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m, e) => ENT[e])
    .replace(/\*\*\*\*/g, "").replace(/ /g, " ").replace(/\n+$/, "");
}
