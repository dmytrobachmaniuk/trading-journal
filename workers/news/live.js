// Live headlines for Space's News page (spec 010): RSS items from a few free sources, merged
// newest first. Pure, shared by the Worker and the tests.

export const SOURCES = [
  { id: "fxstreet", name: "FXStreet", url: "https://www.fxstreet.com/rss/news" },
  { id: "financialjuice", name: "FinancialJuice", url: "https://www.financialjuice.com/feed.ashx?xy=rss" },
  { id: "truth", name: "Trump · Truth Social", url: "https://trumpstruth.org/feed" },
];

// words that usually move markets; a headline that has one is shown as "hot"
const HOT = /\b(trump|fed|fomc|powell|tariffs?|ecb|lagarde|boe|bailey|boj|ueda|rate (hike|cut)|cuts? rates?|hikes? rates?|cpi|inflation|nfp|non-?farm|payrolls|gdp|recession|sanctions?|war|ceasefire|opec)\b/i;
export const isHot = title => HOT.test(title);

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m)
  .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i")); return m ? decode(m[1]) : ""; };

// RSS 2.0 items → { t (ISO), title, url, src }; image-only posts and items without a date are dropped
export function parseRss(xml, src) {
  const out = [];
  for (const [, item] of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    let title = tag(item, "title");
    const when = Date.parse(tag(item, "pubDate").replace(/^(\d{4}-\d{2}-\d{2}) /, "$1T"));
    if (!title || isNaN(when)) continue;
    // Truth Social mirror: the title is cut short or says "Image post …"; the description has the text
    if (src === "truth") { const d = tag(item, "description"); if (/^(image|video) post from/i.test(title)) continue; if (d.length > title.length) title = d; }
    title = title.replace(/^FinancialJuice:\s*/i, "");
    out.push({ t: new Date(when).toISOString(), title: title.length > 280 ? title.slice(0, 277) + "…" : title, url: tag(item, "link"), src });
  }
  return out;
}

// all sources, newest first, without repeats of the same title; each source keeps its own `perSource`
// latest, so a slow one (a post every few hours) is not pushed out by a fast squawk
export function mergeLive(lists, perSource = 40) {
  const seen = new Set();
  return lists.flatMap(l => [...l].sort((a, b) => a.t < b.t ? 1 : -1).slice(0, perSource)).sort((a, b) => a.t < b.t ? 1 : -1)
    .filter(e => { const k = e.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .map(e => ({ ...e, hot: isHot(e.title) }));
}
