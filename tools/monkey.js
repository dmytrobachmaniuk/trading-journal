// Monkey test for Space: random clicks, odd input, Escape, Ctrl+Z and page jumps, checking after every
// step for script errors, sideways scrolling and broken text (NaN, undefined, [object Object]).
// Run it in the browser console of the LOCAL app (emulators; it changes data): paste the file, then
//   await monkey({ steps: 300, seed: 1 })
// It never signs out, opens other sites, picks files or downloads.
async function monkey({ steps = 300, seed = 1, pause = 60 } = {}) {
  if (!["localhost", "127.0.0.1"].includes(location.hostname)) throw new Error("monkey runs on the local emulator only");
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
  const ROUTES = ["#/journal", "#/stats", "#/accounts", "#/news", "#/strategy", "#/settings", "#/settings/pairs", "#/settings/integrations", "#/settings/data", "#/trade/new"];
  const TEXT = ["", "0", "-1", "1.5", "1,5", "1e9", "999999999", "-0", "abc", "😀🚀", "   ", "<b>x</b>", "x".repeat(300), "NaN", "0.0000001"];
  const issues = [], trail = [];
  // each step is written down before it runs, so a page that freezes on it still tells which one
  const log = msg => { trail.push(msg); try { localStorage.setItem("monkey-trail", JSON.stringify({ at: location.hash, trail: trail.slice(-15) })); } catch {} };
  const note = (kind, detail) => issues.push({ kind, detail: String(detail).slice(0, 300), at: location.hash, trail: trail.slice(-6) });
  const onErr = e => note("error", e.message || e.reason?.message || e.reason);
  addEventListener("error", onErr); addEventListener("unhandledrejection", onErr);
  const realConfirm = window.confirm, realPrompt = window.prompt, realOpen = window.open;
  window.confirm = () => rnd() < 0.5; window.prompt = () => pick(TEXT.filter(Boolean)); window.open = () => null;
  const skip = el => /sign out|export json|draw from chart|delete account/i.test(el.textContent) || el.closest("[target=_blank]") || el.type === "file" || el.closest("label")?.querySelector("input[type=file]") || el.download;
  const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < steps; i++) {
    const roll = rnd();
    try {
      if (roll < 0.08) { const r = pick(ROUTES); log("go " + r); location.hash = r; await wait(400); }
      else if (roll < 0.12) { log("Escape"); document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); }
      else if (roll < 0.14) { log("Ctrl+Z"); dispatchEvent(new KeyboardEvent("keydown", { key: "z", code: "KeyZ", ctrlKey: true })); }
      else {
        const els = [...document.querySelectorAll("button, a[href^='#'], input:not([type=file]), [contenteditable=true], [role=option], .chip, .seg__opt")].filter(e => visible(e) && !e.disabled && !skip(e));
        const el = pick(els);
        if (!el) continue;
        if (el.matches("input, [contenteditable=true]")) {
          const v = pick(TEXT); log(`type "${v.slice(0, 20)}" into ${el.getAttribute("aria-label") || el.placeholder || el.tagName}`);
          el.focus();
          if (el.isContentEditable) el.textContent = v; else el.value = v;
          el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
          if (rnd() < 0.3) el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
        } else { log("click " + (el.getAttribute("aria-label") || el.textContent.trim().slice(0, 30) || el.className)); el.click(); }
      }
    } catch (e) { note("throw", e.message); }
    await wait(pause);
    if (document.documentElement.scrollWidth > innerWidth + 1) note("overflow", `page is ${document.documentElement.scrollWidth}px wide in ${innerWidth}px`);
    const bad = (document.querySelector("main")?.innerText || "").match(/\bNaN\b|\bundefined\b|\[object Object\]|\bInfinity\b/);
    if (bad) note("text", `"${bad[0]}" on the page`);
  }
  window.confirm = realConfirm; window.prompt = realPrompt; window.open = realOpen;
  removeEventListener("error", onErr); removeEventListener("unhandledrejection", onErr);
  // the same problem on the same page is one finding
  const seen = new Map();
  for (const x of issues) { const k = x.kind + x.detail + x.at.replace(/\/[\w-]{10,}$/, "/:id"); if (!seen.has(k)) seen.set(k, { ...x, count: 0 }); seen.get(k).count++; }
  return [...seen.values()];
}
