# Quickstart: validate feature 001

## Prerequisites

- Node 20+, Java 21 (for Firebase emulators)
- `npm install` in the repo root (installs `firebase-tools` locally)

## Unit tests

```bash
npm test
```

Expected: all `tests/*.test.js` pass, including the Notion totals check
(Funding Pips: 21 W / 24 L / 6 BE, 12.02 RR, balance $5,601.00).

## Local run

```bash
npm run emu      # Auth + Firestore + Hosting emulators, project demo-journalfx
npm run seed     # in a second terminal: test user + Notion snapshot (77 trades)
```

Open http://localhost:5000, choose "Sign in with Google" → the emulator shows a fake account
picker → pick `trader@test.local`.

## Scenarios

1. **Numbers and month totals** — Journal shows Sep 2026 −0.2%, Aug 5.4%, Apr 8.3% (Notion shows 8.5% because of its own rounding); the first
   trade is #1 on 04/02/2026 and the last is #77.
2. **Add trade** — New trade, Funding Pips, EURUSD, Long, Win, RR 2, date today, paste a
   screenshot → appears as #78 at the top, month total +2%.
3. **Insert in the past** — add a trade dated 2026-02-03 → it becomes #1, the rest shift.
4. **Offline** — DevTools → Network → Offline, add a trade → visible at once; back online →
   persists after reload.
5. **Dashboard** — Funding Pips, All time: win ratio 47%, profit 12.02% / $601, equity curve
   ends at 12.02%.
6. **Account** — Funding Pips balance $5,601.00; add payout $100 → balance $5,501.00.
7. **Import** — Settings → Import from Notion → pick the unzipped export folder → report
   lists counts; run again → counts unchanged, no duplicates.
