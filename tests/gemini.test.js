import { test } from "node:test";
import assert from "node:assert/strict";
import { readScreenshot, toPair, opts } from "../app/js/gemini.js";

opts.timeoutMs = 200; opts.pauseMs = 10;

const answer = { candidates: [{ content: { parts: [{ text: JSON.stringify({ symbol: "XAUUSD", timeframe: "m15", direction: "short", entry: 4397.14, stop_loss: 4435, take_profit: 4341.4, open_time: "2026-09-10T13:00", close_time: null }) }] } }] };
const json = (status, body) => ({ ok: status === 200, status, json: async () => body, text: async () => JSON.stringify(body) });

function mockFetch(plan) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push(url);
    if (url.includes("/models?")) return json(200, { models: [
      { name: "models/gemini-9.9-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-9.8-flash", supportedGenerationMethods: ["generateContent"] },
    ] });
    const name = url.match(/models\/([^:]+):/)[1];
    const next = plan[name].shift();
    // "hang": never answers until the caller aborts
    if (next === "hang") return new Promise((_, no) => init.signal?.addEventListener("abort", () => no(Object.assign(new Error("aborted"), { name: "AbortError" }))));
    return json(next, next === 200 ? answer : { error: { code: next, message: next === 400 ? "Request contains an invalid argument." : "" } });
  };
  return calls;
}

test("a busy model is retried once, then the next model answers", async () => {
  const calls = mockFetch({ "gemini-9.9-flash": [503, 503], "gemini-9.8-flash": [200] });
  const v = await readScreenshot("data:image/webp;base64,AAAA", "key");
  assert.equal(v.model, "models/gemini-9.8-flash");
  assert.equal(calls.filter(u => u.includes("9.9-flash:")).length, 2);
  assert.deepEqual([v.pair, v.tf, v.dir, v.entry, v.sl, v.tp], ["XAU", "M15", "short", 4397.14, 4435, 4341.4]);
});

test("all models busy gives a clear message", async () => {
  mockFetch({ "gemini-9.9-flash": [503, 503], "gemini-9.8-flash": [503, 503] });
  await assert.rejects(readScreenshot("data:image/webp;base64,AAAA", "key"), /overloaded/);
});

test("a rejected key stops at once", async () => {
  mockFetch({ "gemini-9.9-flash": [403], "gemini-9.8-flash": [200] });
  await assert.rejects(readScreenshot("data:image/webp;base64,AAAA", "key"), /rejected/);
});

test("broker and TradingView symbols map to journal pairs", () => {
  assert.equal(toPair("OANDA:XAUUSD"), "XAU");
  assert.equal(toPair("DE40"), "GER40");
  assert.equal(toPair("NAS100"), "US100");
  assert.equal(toPair("EUR/USD"), "EURUSD");
});

test("a model that never answers is dropped after the timeout", async () => {
  const steps = [];
  mockFetch({ "gemini-9.9-flash": ["hang"], "gemini-9.8-flash": [200] });
  const v = await readScreenshot("data:image/webp;base64,AAAA", "key", (i, n) => steps.push(`${i}/${n}`));
  assert.equal(v.model, "models/gemini-9.8-flash");
  assert.deepEqual(steps, ["1/2", "2/2"]);
});

test("a 400 that is not about the key moves on to the next model", async () => {
  mockFetch({ "gemini-9.9-flash": [400], "gemini-9.8-flash": [200] });
  const v = await readScreenshot("data:image/webp;base64,AAAA", "key");
  assert.equal(v.model, "models/gemini-9.8-flash");
});

test("the light Flash-Lite model is asked first", async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    if (url.includes("/models?")) return json(200, { models: [
      { name: "models/gemini-9.9-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-9.5-flash-lite", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-9.9-flash-image", supportedGenerationMethods: ["generateContent"] },
    ] });
    return json(200, answer);
  };
  const v = await readScreenshot("data:image/webp;base64,AAAA", "key");
  assert.equal(v.model, "models/gemini-9.5-flash-lite");
  assert.ok(calls[1].includes("9.5-flash-lite:generateContent"));
});

test("stable models come before previews, and a 429 moves on without a retry", async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    if (url.includes("/models?")) return json(200, { models: [
      { name: "models/gemini-9.9-flash-lite-preview", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-9.5-flash-lite", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-9.9-flash", supportedGenerationMethods: ["generateContent"] },
    ] });
    if (url.includes("9.5-flash-lite:")) return json(429, { error: { code: 429, message: "Quota exceeded. limit: 0" } });
    return json(200, answer);
  };
  const v = await readScreenshot("data:image/webp;base64,AAAA", "key");
  const asked = calls.filter(u => u.includes(":generateContent")).map(u => u.match(/models\/([^:]+):/)[1]);
  assert.deepEqual(asked, ["gemini-9.5-flash-lite", "gemini-9.9-flash-lite-preview"]);
  assert.equal(v.model, "models/gemini-9.9-flash-lite-preview");
});

test("every model rate-limited says the quota is used up", async () => {
  mockFetch({ "gemini-9.9-flash": [429], "gemini-9.8-flash": [429] });
  await assert.rejects(readScreenshot("data:image/webp;base64,AAAA", "key"), /quota is used up on all 2 models/);
});
