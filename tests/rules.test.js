// firestore.rules against the local emulator (npm run emu); skipped when it is not running.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const AUTH = "http://127.0.0.1:9099", DB = "http://127.0.0.1:8080/v1/projects/demo-journalfx/databases/(default)/documents";
const up = await fetch(AUTH).then(() => true, () => false);
const opts = { skip: up ? false : "emulators are not running (npm run emu)" };

async function user(sub) {
  const idToken = JSON.stringify({ sub, email: `${sub}@test.local`, email_verified: true });
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-key`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ postBody: `id_token=${encodeURIComponent(idToken)}&providerId=google.com`, requestUri: "http://localhost", returnSecureToken: true }) });
  const j = await r.json();
  return { uid: j.localId, token: j.idToken };
}
const req = (path, token, init = {}) => fetch(`${DB}/${path}`, { ...init, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) } });
const doc = { fields: { pair: { stringValue: "XAU" }, rr: { doubleValue: 1.5 } } };
const id = "rules-test-" + Date.now();
let owner, other;

before(async () => { if (!up) return; owner = await user("rules-owner"); other = await user("rules-other"); });
after(async () => { if (up) await req(`users/${owner.uid}/trades/${id}`, "owner", { method: "DELETE" }); });

test("a trader writes and reads their own trades", opts, async () => {
  assert.equal((await req(`users/${owner.uid}/trades/${id}`, owner.token, { method: "PATCH", body: JSON.stringify(doc) })).status, 200);
  const r = await req(`users/${owner.uid}/trades/${id}`, owner.token);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).fields.pair.stringValue, "XAU");
});

test("another signed-in trader can neither read nor write them", opts, async () => {
  assert.equal((await req(`users/${owner.uid}/trades/${id}`, other.token)).status, 403);
  assert.equal((await req(`users/${owner.uid}/trades`, other.token)).status, 403);
  assert.equal((await req(`users/${owner.uid}/trades/x-${id}`, other.token, { method: "PATCH", body: JSON.stringify(doc) })).status, 403);
  assert.equal((await req(`users/${owner.uid}/strategy/index`, other.token)).status, 403);
});

test("nobody signed out gets in", opts, async () => {
  assert.equal((await req(`users/${owner.uid}/trades/${id}`)).status, 403);
  assert.equal((await req(`users/${owner.uid}/config/keys`)).status, 403);
});

test("nothing outside a user's own folder is writable", opts, async () => {
  assert.equal((await req(`shared/${id}`, owner.token, { method: "PATCH", body: JSON.stringify(doc) })).status, 403);
  assert.equal((await req(`users/${other.uid}`, owner.token, { method: "PATCH", body: JSON.stringify(doc) })).status, 403, "nor another trader's user document");
});
