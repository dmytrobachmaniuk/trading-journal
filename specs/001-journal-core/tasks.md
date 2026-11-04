# Tasks: Trading Journal Core and Notion Migration

**Input**: [plan.md](plan.md), [spec.md](spec.md), [data-model.md](data-model.md),
[contracts/notion-import.md](contracts/notion-import.md)

Format: `[ID] [P?] [Story] Description` — `[P]` = can run in parallel (different files).

## Phase 1: Setup

- [x] T001 Create `package.json` (scripts `test`, `emu`, `seed`; devDependency `firebase-tools`), `.gitignore` (`node_modules`, `.secrets`, `.firebase`, `*.log`)
- [x] T002 [P] Create `firebase.json` (hosting `app/`, emulators auth 9099, firestore 8080, hosting 5000, ui off) and `.firebaserc` (`demo-journalfx`)
- [x] T003 [P] Create `firestore.rules` (owner-only `users/{uid}/**`)

## Phase 2: Foundational (blocks all stories)

- [x] T004 [P] Tests for numbering, profit, days, filters, stats, groupings in `tests/calc.test.js` (include the Notion totals fixture)
- [x] T005 Implement `app/js/calc.js` until T004 passes
- [x] T006 [P] `app/app.css`: tokens (light/dark), typography, layout, cards, table, form, chips, buttons
- [x] T007 [P] `app/js/ui.js`: `h()` element helper, money/percent/date formatters, toast
- [x] T008 `app/js/db.js`: Firebase init, emulator switch on localhost, persistent cache, auth, live listeners (accounts, trades, lists), CRUD helpers, default lists on first sign-in
- [x] T009 `app/index.html`, `app/js/main.js`: sign-in screen, app shell (sidebar on desktop, bottom bar on phone), hash router, theme toggle
- [x] T010 [P] `app/sw.js` (cache-first shell, gstatic cached), `app/manifest.webmanifest`, `app/icon.svg`

## Phase 3: US1 — Log a trade (P1) 🎯 MVP

- [x] T011 [US1] `app/js/views/journal.js`: month groups with count / avg risk / avg RR / sum, by-account grouping, period + account + pair + dir + result filters
- [x] T012 [P] [US1] `app/js/images.js`: paste / drop / pick → WebP ≤ 1600 px ≤ 900 KB
- [x] T013 [US1] `app/js/views/trade.js`: new/edit form (defaults from account, today), 3 screenshot slots, viewer with prev/next, delete; offline-safe writes

## Phase 4: US2 — Notion import (P1)

- [x] T014 [P] [US2] Tests for CSV parsing, date parsing, relation text, image slot mapping, stable IDs in `tests/notion.test.js`
- [x] T015 [US2] Implement `app/js/notion.js` until T014 passes
- [x] T016 [US2] Import UI in `app/js/views/settings.js`: folder picker, progress, report
- [x] T017 [P] [US2] `tools/seed.mjs`: emulator test user + Notion snapshot (77 trades, Funding Pips)

## Phase 5: US3 — Dashboard (P2)

- [x] T018 [P] [US3] `app/js/charts.js`: line, bars, calendar (SVG, theme tokens)
- [x] T019 [US3] `app/js/views/stats.js`: Trader's card + 5 charts, account/period filters

## Phase 6: US4 — Accounts (P2)

- [x] T020 [US4] `app/js/views/accounts.js`: Relevant / By status lists, account page (balance, W/L/BE, trades, payouts add/remove), create/edit, bulk assign unassigned trades

## Phase 7: US5 — Data lists (P3)

- [x] T021 [US5] Lists editor in `app/js/views/settings.js` (pairs with group/watch/hidden, TFs; refuse delete of used pair)

## Phase 8: Polish

- [x] T022 JSON export in settings (FR-017)
- [ ] T023 Run quickstart scenarios against emulators; measure filter recompute on 500 trades
- [x] T024 `README.md`: run, deploy (owner creates Firebase project), import steps

## Dependencies

Setup → Foundational → US1 → (US2, US3, US4 in any order) → US5 → Polish.
T005 depends on T004; T015 on T014; T019 on T018.
