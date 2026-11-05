// Pair icons (spec 011): a forex pair is its two currencies' flags overlapping, an index its
// country's flag, a metal a coin. Simplified flags drawn on a 20×20 square; the wrapper clips it round.

const UJ = `<rect width="20" height="20" fill="#012169"/><path d="M0 0L20 20M20 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0L20 20M20 0L0 20" stroke="#C8102E" stroke-width="1.6"/><path d="M10 0V20M0 10H20" stroke="#fff" stroke-width="6"/><path d="M10 0V20M0 10H20" stroke="#C8102E" stroke-width="3.4"/>`;
const ring = (n, r, cx, cy, fill, size) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return `<circle cx="${(cx + r * Math.sin(a)).toFixed(2)}" cy="${(cy - r * Math.cos(a)).toFixed(2)}" r="${size}" fill="${fill}"/>`; }).join("");
const stripes = (colors, vertical) => colors.map((c, i) => vertical
  ? `<rect x="${20 / colors.length * i}" width="${20 / colors.length + 0.1}" height="20" fill="${c}"/>`
  : `<rect y="${20 / colors.length * i}" width="20" height="${20 / colors.length + 0.1}" fill="${c}"/>`).join("");

export const FLAGS = {
  EUR: `<rect width="20" height="20" fill="#003399"/>${ring(12, 5.6, 10, 10, "#FFCC00", 0.95)}`,
  USD: `${Array.from({ length: 7 }, (_, i) => `<rect y="${i * 20 / 7}" width="20" height="${20 / 7 + 0.1}" fill="${i % 2 ? "#fff" : "#B22234"}"/>`).join("")}<rect width="10" height="${20 / 7 * 4}" fill="#3C3B6E"/>${[[2.5, 2.5], [5, 4.5], [7.5, 2.5], [2.5, 6.5], [7.5, 6.5], [5, 8.5], [2.5, 10]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.75" fill="#fff"/>`).join("")}`,
  GBP: UJ,
  JPY: `<rect width="20" height="20" fill="#fff"/><circle cx="10" cy="10" r="5" fill="#BC002D"/>`,
  CHF: `<rect width="20" height="20" fill="#DA291C"/><path d="M8.2 4.5h3.6v3.7h3.7v3.6h-3.7v3.7H8.2v-3.7H4.5V8.2h3.7z" fill="#fff"/>`,
  CAD: `${stripes(["#D80621", "#fff", "#fff", "#D80621"], true)}<path d="M10 5l1 2 1.6-.6-.5 2.6 1.6-1-.3 1.6 1.4.4-2.6 2 .4 1.2L10 12.4l-2.6.8.4-1.2-2.6-2 1.4-.4-.3-1.6 1.6 1-.5-2.6 1.6.6z" fill="#D80621"/><rect x="9.6" y="12" width="0.8" height="3" fill="#D80621"/>`,
  AUD: `<rect width="20" height="20" fill="#012169"/><g transform="scale(.5)">${UJ}</g><circle cx="5" cy="15" r="1.6" fill="#fff"/>${[[15, 4.5], [12.5, 9], [17, 9.5], [15, 15.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#fff"/>`).join("")}`,
  NZD: `<rect width="20" height="20" fill="#012169"/><g transform="scale(.5)">${UJ}</g>${[[15, 4.5], [12.5, 9], [17, 9.5], [15, 15.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.1" fill="#fff"/><circle cx="${x}" cy="${y}" r="0.7" fill="#C8102E"/>`).join("")}`,
  CNY: `<rect width="20" height="20" fill="#EE1C25"/><circle cx="6" cy="6" r="2.4" fill="#FFFF00"/>${[[10, 3], [12, 5], [12, 8], [10, 10]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.8" fill="#FFFF00"/>`).join("")}`,
  DE: stripes(["#000", "#DD0000", "#FFCE00"]),
};
const INDEX = { GER40: "DE", DE40: "DE", US100: "USD", US500: "USD", US30: "USD", STX50: "EUR", EU50: "EUR", UK100: "GBP", JP225: "JPY" };
const METAL = { XAU: ["#F6D365", "#C9971C"], XAG: ["#E9EDF2", "#9AA3AD"], XPT: ["#E3E6EA", "#7F8893"] };

const svg = body => `<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">${body}</svg>`;
const disc = (body, cls = "") => `<span class="picon__disc ${cls}">${svg(body)}</span>`;

// the icon's markup for a journal symbol, or a neutral disc with its first letters
export function pairIconHtml(pair) {
  const p = (pair || "").toUpperCase();
  if (METAL[p]) {
    const [hi, lo] = METAL[p];
    return disc(`<defs><linearGradient id="m${p}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset="1" stop-color="${lo}"/></linearGradient></defs><rect width="20" height="20" fill="url(#m${p})"/><text x="10" y="12.4" text-anchor="middle" font-size="6.2" font-weight="800" letter-spacing="-.2" font-family="system-ui,sans-serif" fill="rgba(0,0,0,.62)">${p}</text>`);
  }
  if (INDEX[p]) return disc(FLAGS[INDEX[p]]);
  const [a, b] = /^[A-Z]{6}$/.test(p) ? [p.slice(0, 3), p.slice(3)] : [];
  if (FLAGS[a] && FLAGS[b]) return `<span class="picon__pair">${disc(FLAGS[a], "picon__base")}${disc(FLAGS[b], "picon__quote")}</span>`;
  return disc(`<rect width="20" height="20" fill="#8A91A2"/><text x="10" y="13.4" text-anchor="middle" font-size="7" font-weight="800" font-family="system-ui,sans-serif" fill="#fff">${p.slice(0, 2) || "?"}</text>`);
}

// what kind of icon a symbol gets (for tests and labels)
export const iconKind = pair => { const p = (pair || "").toUpperCase(); return METAL[p] ? "metal" : INDEX[p] ? "index" : /^[A-Z]{6}$/.test(p) && FLAGS[p.slice(0, 3)] && FLAGS[p.slice(3)] ? "forex" : "other"; };
