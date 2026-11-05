// Firebase: auth, live data, writes. Everything lives under users/<uid>/.
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  getAuth, connectAuthEmulator, GoogleAuthProvider, signInWithPopup, signInWithRedirect,
  getRedirectResult, onAuthStateChanged, signInWithCredential, signOut as fbSignOut,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  initializeFirestore, connectFirestoreEmulator, persistentLocalCache, persistentMultipleTabManager,
  doc, collection, onSnapshot, setDoc, deleteDoc, getDoc, writeBatch,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { firebaseConfig } from "./config.js";
import { LOCAL } from "./env.js";
import { SLOTS } from "./shotplan.js";

export { LOCAL };

// installed to the home screen the app cannot carry a sign-in back from another domain (the phone keeps
// its storage apart), so there it signs in through its own Hosting domain's /__/auth/handler
const STANDALONE = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const OWN_AUTH = ["space-journal.web.app", "journalfx-bchmnk.web.app"].includes(location.hostname);
const app = initializeApp(LOCAL ? { apiKey: "demo-key", authDomain: "demo-journalfx.firebaseapp.com", projectId: "demo-journalfx" }
  : STANDALONE && OWN_AUTH ? { ...firebaseConfig, authDomain: location.hostname } : firebaseConfig);
const auth = getAuth(app);
let fs;
// the emulator is wiped by `npm run seed`, which a persistent browser cache never hears about,
// so locally the cache lives in memory unless ?persist=1 (offline testing)
const persist = !LOCAL || location.search.includes("persist=1");
try { fs = initializeFirestore(app, persist ? { ignoreUndefinedProperties: true, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) } : { ignoreUndefinedProperties: true }); }
catch { fs = initializeFirestore(app, { ignoreUndefinedProperties: true }); }
if (LOCAL) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(fs, "127.0.0.1", 8080);
}

let uid = null;
const col = name => collection(fs, "users", uid, name);
const ref = (name, id) => doc(fs, "users", uid, name, id);

export const DEFAULT_LISTS = {
  pairs: [
    { name: "EURUSD", group: "Forex", watch: true, hidden: false },
    { name: "XAU", group: "Metals", watch: true, hidden: false },
    { name: "GER40", group: "Indices", watch: true, hidden: false },
    { name: "US100", group: "Indices", watch: true, hidden: false },
  ],
  tfs: ["M5", "M15", "M30", "H1", "H4", "D1"],
};

export function watchAuth(cb) {
  // a failed redirect sign-in would otherwise just land back on the sign-in screen without a word
  getRedirectResult(auth).catch(e => dispatchEvent(new CustomEvent("auth-error", { detail: e })));
  return onAuthStateChanged(auth, u => { uid = u ? u.uid : null; cb(u); });
}

export async function signIn() {
  // emulator: sign in as the seeded test user (same Google "sub" as tools/seed.mjs)
  if (LOCAL) return signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: "trader-1", email: "trader@test.local", email_verified: true, name: "Test Trader" })));
  const pr = new GoogleAuthProvider();
  if (STANDALONE) return signInWithRedirect(auth, pr);
  try { await signInWithPopup(auth, pr); }
  catch (e) { if (e.code === "auth/popup-blocked") await signInWithRedirect(auth, pr); else if (!/popup-closed|cancelled-popup/.test(e.code)) throw e; }
}
export const signOut = () => { keysCache = null; return fbSignOut(auth); };

// live state: accounts map, trades array, lists; cb fires on every change
export function subscribe(cb) {
  const state = { accounts: {}, trades: [], lists: null, ready: { a: false, t: false, l: false } };
  const fire = () => state.ready.a && state.ready.t && state.ready.l && cb(state);
  const subs = [
    onSnapshot(col("accounts"), s => { state.accounts = Object.fromEntries(s.docs.map(d => [d.id, { id: d.id, payouts: [], ...d.data() }])); state.ready.a = true; fire(); }),
    onSnapshot(col("trades"), s => { state.trades = s.docs.map(d => ({ id: d.id, shots: {}, ...d.data() })); state.ready.t = true; fire(); }),
    onSnapshot(ref("config", "lists"), s => {
      if (!s.exists() && !s.metadata.fromCache) setDoc(ref("config", "lists"), DEFAULT_LISTS);
      state.lists = s.exists() ? s.data() : DEFAULT_LISTS; state.ready.l = true; fire();
    }),
  ];
  return () => subs.forEach(u => u());
}

// writes resolve when the server confirms; callers don't wait (offline-first)
const quiet = p => p.catch(e => { console.error(e); dispatchEvent(new CustomEvent("db-error", { detail: e })); });

export const newId = name => doc(col(name)).id;
export const saveTrade = t => { const { id, n, profitPct, profitMoney, days, ...data } = t; return quiet(setDoc(ref("trades", id), data)); };
export const saveAccount = a => { const { id, ...data } = a; return quiet(setDoc(ref("accounts", id), data)); };
export const deleteAccount = id => quiet(deleteDoc(ref("accounts", id)));
export const saveLists = l => quiet(setDoc(ref("config", "lists"), l));

export { SLOTS };
export async function deleteTrade(t) {
  const b = writeBatch(fs);
  b.delete(ref("trades", t.id));
  for (const s of SLOTS) if (t.shots?.[s]) b.delete(ref("shots", `${t.id}_${s}`));
  return quiet(b.commit());
}
export const saveShot = (tradeId, slot, img) => quiet(setDoc(ref("shots", `${tradeId}_${slot}`), { tradeId, slot, ...img }));
export const deleteShot = (tradeId, slot) => quiet(deleteDoc(ref("shots", `${tradeId}_${slot}`)));
export async function getShot(tradeId, slot) {
  const s = await getDoc(ref("shots", `${tradeId}_${slot}`));
  return s.exists() ? s.data() : null;
}

// the trader's strategy notes (spec 007): one index document, pictures one per document
export async function getStrategy() { const s = await getDoc(ref("strategy", "index")); return s.exists() ? s.data() : null; }
export async function getStrategyImage(id) { const s = await getDoc(ref("strategyImages", id)); return s.exists() ? s.data() : null; }
export const saveStrategy = index => quiet(setDoc(ref("strategy", "index"), index));
export const saveStrategyImage = (id, img) => quiet(setDoc(ref("strategyImages", id), img));
export const deleteStrategyImage = id => quiet(deleteDoc(ref("strategyImages", id)));
export const newStrategyImageId = () => newId("strategyImages");

// an account's certificates (passed challenge, payout): one picture per document, ids kept on the account
export const newCertificateId = () => newId("certificates");
export const saveCertificate = (id, img) => quiet(setDoc(ref("certificates", id), img));
export const deleteCertificate = id => quiet(deleteDoc(ref("certificates", id)));
export async function getCertificate(id) { const s = await getDoc(ref("certificates", id)); return s.exists() ? s.data() : null; }

// owner's integration keys (Gemini, Twelve Data, candle proxy); owner-only like all user data
let keysCache = null;
export async function getKeys() {
  if (keysCache) return keysCache;
  try { const s = await getDoc(ref("config", "keys")); keysCache = s.exists() ? s.data() : {}; } catch { keysCache = {}; }
  return keysCache;
}
export const saveKeys = k => { keysCache = k; return quiet(setDoc(ref("config", "keys"), k)); };
