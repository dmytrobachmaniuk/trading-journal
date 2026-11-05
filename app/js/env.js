// Where the app runs. Kept apart from db.js so pure modules (candles) load in Node tests too.
export const LOCAL = typeof location !== "undefined" && ["localhost", "127.0.0.1"].includes(location.hostname);
