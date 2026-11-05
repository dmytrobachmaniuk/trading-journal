// Notion page records → Space strategy blocks (spec 007). Pure, so the conversion is unit-tested;
// tools/import-strategy.mjs does the fetching.

export const plain = p => (p || []).map(s => s[0]).join("");

// Notion rich text → text with **bold**; page mentions become the mentioned page's title
export function rich(p, titles = {}) {
  return (p || []).map(([s, marks = []]) => {
    const mention = marks.find(m => m[0] === "p");
    if (mention) return titles[mention[1]] || "";
    return marks.some(m => m[0] === "b") && s.trim() ? `**${s.trim()}**${s.endsWith(" ") ? " " : ""}` : s;
  }).join("").replace(/\*\*\*\*/g, "");
}

// the gallery card cover ("block.jpg") is a topic's hand-written title, not an example
export const isCover = src => /(^|[/:])block[^/:]*\.jpe?g$/i.test(decodeURIComponent(src));

export const topicId = title => title.toLowerCase().replace(/[^a-z0-9]+/g, "-");

// the blocks under page `id` (a map of id → block value) as { blocks, images }; sub-pages are not entered
export function toBlocks(blocks, id, titles = {}) {
  const out = [], images = [];
  const walk = bid => {
    const b = blocks[bid]; if (!b || b.alive === false) return;
    const text = rich(b.properties?.title, titles).trim();
    if (b.type === "image") {
      const src = plain(b.properties?.source) || b.format?.display_source;
      if (src && !isCover(src)) { out.push({ t: "img", id: bid }); images.push({ id: bid, src }); }
    }
    else if (b.type === "bookmark") { const url = plain(b.properties?.link); if (url) out.push({ t: "link", text: plain(b.properties?.title) || url, url }); }
    else if ((b.type === "bulleted_list" || b.type === "toggle") && text) out.push({ t: "li", text });
    else if (b.type === "numbered_list" && text) out.push({ t: "ol", text });
    else if (/header/.test(b.type) && text) out.push({ t: "h", text });
    else if (b.type === "text" && text) out.push({ t: "p", text });
    if (b.type !== "page" && b.type !== "collection_view_page") (b.content || []).forEach(walk);
  };
  (blocks[id]?.content || []).forEach(walk);
  return { blocks: out, images };
}

// the first database inside page `pageId` (its own or a linked view): { collId, viewId, spaceId } or null.
// A page chunk also carries the page's parents, so only blocks reached from the page count.
export function findDatabase(blocks, views, pageId) {
  const inside = [], walk = id => { const b = blocks[id]; if (!b) return; inside.push(b); if (id === pageId || b.type !== "page") (b.content || []).forEach(walk); };
  walk(pageId);
  const cv = inside.find(b => b.type === "collection_view");
  if (!cv) return null;
  const viewId = cv.view_ids[0], ptr = views?.[viewId]?.format?.collection_pointer;
  return { collId: cv.collection_id || ptr?.id, viewId, spaceId: ptr?.spaceId || cv.space_id };
}
