// Reads a TradingView screenshot with Gemini (free tier, owner's key) into position fields.
const API = "https://generativelanguage.googleapis.com/v1beta";

const PROMPT = `This is a TradingView chart screenshot that shows one trading position drawn with the
long/short position tool (a target zone and a stop zone on either side of the entry).
Read it and return:
- symbol: as written in the chart (e.g. XAUUSD, EURUSD, GER40, NAS100), or null
- timeframe: one of M1, M5, M15, M30, H1, H4, D1, read from the chart header or the spacing of the time axis, or null
- direction: "long" if the target zone is above the entry, "short" if below
- entry: the line between the two zones (often a dashed line), read from its label or the right price axis
- upper_price, lower_price: the top edge of the upper zone and the bottom edge of the lower zone.
  The coloured price labels on the right axis at the zone edges are the most reliable source; ignore the
  last-price label of the current candle.
- upper_color, lower_color: the tint of each zone, one word: green, teal, red, pink, orange, blue, grey, purple, other
- take_profit, stop_loss: your best guess of which edge is the target ("Target" label) and which the stop ("Stop" label)
- open_time, close_time: where the position box starts and ends on the time axis, as "YYYY-MM-DDTHH:MM";
  take the year and month from the screenshot header date when the axis shows only days
Use null for anything you cannot read. Do not guess prices that are not visible.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    symbol: { type: "STRING", nullable: true }, timeframe: { type: "STRING", nullable: true },
    direction: { type: "STRING", enum: ["long", "short"], nullable: true },
    entry: { type: "NUMBER", nullable: true }, stop_loss: { type: "NUMBER", nullable: true }, take_profit: { type: "NUMBER", nullable: true },
    upper_price: { type: "NUMBER", nullable: true }, lower_price: { type: "NUMBER", nullable: true },
    upper_color: { type: "STRING", nullable: true }, lower_color: { type: "STRING", nullable: true },
    open_time: { type: "STRING", nullable: true }, close_time: { type: "STRING", nullable: true },
  },
  required: ["symbol", "timeframe", "direction", "entry", "stop_loss", "take_profit", "upper_price", "lower_price", "upper_color", "lower_color", "open_time", "close_time"],
};

const PAIR = { XAUUSD: "XAU", GOLD: "XAU", NAS100: "US100", NDX100: "US100", US100: "US100", USTEC: "US100", NQ: "US100",
  GER40: "GER40", DE40: "GER40", DAX: "GER40", GER30: "GER40", DE30: "GER40", SPX500: "US500", US500: "US500", SPX: "US500", STOXX50: "STX50", EU50: "STX50" };
export const toPair = s => { if (!s) return null; const k = s.toUpperCase().replace(/^[A-Z]+:/, "").replace(/[^A-Z0-9]/g, ""); return PAIR[k] || k; };

// Flash models this key can use: the light Flash-Lite ones first (fastest, least busy), stable before
// preview (previews often have no free quota), newest first; models found to have no free quota are
// left out; the one that last answered goes first
async function models(key) {
  let list;
  try { list = JSON.parse(localStorage.getItem("gemini-models-v2") || "null"); } catch {}
  if (!list) {
    const r = await call(`${API}/models?pageSize=200`, { headers: { "x-goog-api-key": key } });
    if (r.status === 504) throw new Error("Gemini did not answer, try again in a minute");
    if (!r.ok) throw new Error([400, 401, 403].includes(r.status) ? "Gemini key was rejected" : "Gemini: " + r.status);
    const ok = ((await r.json()).models || []).filter(m => /flash/.test(m.name) && !/image|tts|audio|live|embed|thinking/.test(m.name) && (m.supportedGenerationMethods || []).includes("generateContent"));
    const ver = n => +(n.match(/(\d+(?:\.\d+)?)/) || [0, 0])[1];
    ok.sort((a, b) => /lite/.test(b.name) - /lite/.test(a.name) || /preview|exp/.test(a.name) - /preview|exp/.test(b.name) || ver(b.name) - ver(a.name));
    if (!ok.length) throw new Error("No Gemini Flash model is available for this key");
    list = ok.map(m => m.name);
    try { localStorage.setItem("gemini-models-v2", JSON.stringify(list)); } catch {}
  }
  let last, unpaid = [];
  try { last = localStorage.getItem("gemini-model-v2"); unpaid = JSON.parse(localStorage.getItem("gemini-no-free") || "[]"); } catch {}
  list = list.filter(n => !unpaid.includes(n));
  return last && list.includes(last) ? [last, ...list.filter(n => n !== last)] : list;
}

const wait = ms => new Promise(r => setTimeout(r, ms));

export const opts = { timeoutMs: 30_000, pauseMs: 1500, maxModels: 6 };

// a request that does not answer in time is aborted and counts as busy
async function call(url, init) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), opts.timeoutMs);
  try { return await fetch(url, { ...init, signal: ac.signal }); }
  catch (e) { if (e.name === "AbortError") return { ok: false, status: 504, text: async () => "timeout" }; throw e; }
  finally { clearTimeout(t); }
}

// busy (503/500) models get one more try after a pause; rate-limited (429) and silent (timeout) ones are
// skipped at once, so a spent quota is not spent again; onStep(i, n) reports which model is being asked
export async function readScreenshot(dataUrl, key, onStep) {
  const [head, b64] = dataUrl.split(",");
  const mime = head.match(/data:([^;]+)/)[1];
  const body = JSON.stringify({
    contents: [{ parts: [{ inline_data: { mime_type: mime, data: b64 } }, { text: PROMPT }] }],
    generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
  });
  let lastStatus = 0, limited = 0;
  const list = (await models(key)).slice(0, opts.maxModels);
  if (!list.length) throw new Error("None of this key's Gemini models has a free quota");
  for (const [i, name] of list.entries()) {
    onStep?.(i + 1, list.length);
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await call(`${API}/${name}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body });
      if (r.ok) {
        try { localStorage.setItem("gemini-model-v2", name); } catch {}
        const j = await r.json();
        const v = JSON.parse(j.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "{}");
        return { pair: toPair(v.symbol), symbol: v.symbol, tf: v.timeframe?.toUpperCase() || null, dir: v.direction || null,
          entry: v.entry ?? null, sl: v.stop_loss ?? null, tp: v.take_profit ?? null, openAt: v.open_time || null, closeAt: v.close_time || null, model: name,
          upper: v.upper_price ?? null, lower: v.lower_price ?? null, upperColor: v.upper_color?.toLowerCase() || null, lowerColor: v.lower_color?.toLowerCase() || null };
      }
      lastStatus = r.status;
      if (r.status === 401 || r.status === 403) throw new Error("Gemini key was rejected");
      if (r.status === 400) {
        const t = await r.text();
        if (/API_KEY_INVALID|API key not valid/i.test(t)) throw new Error("Gemini key was rejected");
        break; // this model refused the request: try the next one
      }
      if (r.status === 404) { try { localStorage.removeItem("gemini-models-v2"); } catch {} break; }
      if (![429, 500, 503, 504].includes(r.status)) throw new Error("Gemini: " + r.status + " " + (await r.text()).slice(0, 120));
      if (r.status === 504) break; // no answer in time: do not wait on it again
      if (r.status === 429) {
        limited++;
        // "limit: 0" = this model is not on the free tier for this key: never ask it again
        if (/limit:\s*0/.test(await r.text())) {
          try { localStorage.setItem("gemini-no-free", JSON.stringify([...JSON.parse(localStorage.getItem("gemini-no-free") || "[]"), name])); } catch {}
        }
        break;
      }
      if (attempt === 0) await wait(opts.pauseMs);
    }
  }
  throw new Error(limited === list.length ? `Gemini's free quota is used up on all ${list.length} models for now — try again later` :
    lastStatus === 429 ? "Gemini free limit reached, try again in a minute" : "Gemini is overloaded right now, try again in a minute");
}
