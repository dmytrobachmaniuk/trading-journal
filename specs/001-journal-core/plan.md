# Implementation Plan: Trading Journal Core and Notion Migration

**Branch**: `001-journal-core` | **Date**: 2026-11-04 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-journal-core/spec.md`

## Summary

A single-page PWA on Firebase's free plan (Hosting, Google sign-in, Firestore with offline
cache), built like the owner's `training` app: plain HTML, CSS and ES modules, no build step.
All trades load once into memory; numbering, profit, balance, statistics and charts are pure
functions computed on render. Screenshots are WebP data URLs in their own Firestore documents
and load only when a trade is opened. History comes in through an in-app import of Notion's
own Markdown & CSV export.

## Technical Context

**Language/Version**: JavaScript ES2022 modules (browser), Node 20+ for tests and tools

**Primary Dependencies**: Firebase JS SDK 12.6.0 (app, auth, firestore) from `www.gstatic.com`;
no other runtime libraries

**Storage**: Cloud Firestore (Spark plan) with `persistentLocalCache`; see
[data-model.md](data-model.md)

**Testing**: `node --test` for pure modules (`calc.js`, `notion.js`); manual flow against
Firebase emulators

**Target Platform**: Evergreen browsers, Android/iOS installed PWA, desktop Chrome

**Project Type**: Static web app (PWA) + Firebase

**Performance Goals**: repeat open < 1 s; filter/recompute on 500 trades < 200 ms; first-load
app code (excluding Firebase SDK) < 60 KB gzipped

**Constraints**: $0/month, no billing account, offline entry, owner-only data

**Scale/Scope**: one user, ~100–300 trades a year, ~5 screens (Journal, Trade, Dashboard,
Accounts, Settings/Data/Import)

## Constitution Check

| Principle | Status | How |
|---|---|---|
| I. Speed | PASS* | In-memory trades, cache-first shell, lazy screenshots, SVG charts. *Firebase SDK exceeds 50 KB — justified below. |
| II. Free tier | PASS | Spark plan only; screenshots in Firestore (R1); no Functions, no Storage. |
| III. Owner-only | PASS | Google sign-in; rules `users/{uid}/**` owner only; JSON export. |
| IV. Derive | PASS | Number, profit, balance, stats never stored (R5); pure tested `calc.js`. |
| V. Plain platform | PASS | No build, no framework; dropped Notion features not rebuilt. |

Re-check after design: unchanged, PASS.

## Project Structure

### Documentation (this feature)

```text
specs/001-journal-core/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/notion-import.md
└── tasks.md
```

### Source Code (repository root)

```text
app/                    # Firebase Hosting public dir
├── index.html          # shell, styles link, module entry
├── app.css             # tokens (light/dark), layout, components
├── manifest.webmanifest
├── sw.js               # cache-first shell
├── icon.svg
└── js/
    ├── main.js         # boot, auth, routing (#/journal, #/trade/:id, #/stats, #/accounts…)
    ├── db.js           # Firebase init, emulator switch, listeners, writes
    ├── calc.js         # PURE: numbering, profit, filters, stats, groupings
    ├── charts.js       # SVG line/bar/calendar
    ├── images.js       # paste/drop → WebP data URL
    ├── notion.js       # PURE: parse Notion export CSV/Markdown
    ├── ui.js           # tiny DOM helpers (h(), formatters)
    └── views/
        ├── journal.js
        ├── trade.js
        ├── stats.js
        ├── accounts.js
        └── settings.js # lists, import, export
tests/
├── calc.test.js
└── notion.test.js
tools/
└── seed.mjs            # seed emulator with Notion snapshot (R7)
firebase.json
firestore.rules
.firebaserc             # demo-journalfx until the owner creates a real project
package.json            # scripts: test, emu, seed
```

**Structure Decision**: Single static app mirroring `training/app`, split into small ES
modules (the 95 KB single `index.html` of `training` is hard to edit). Pure logic in
`calc.js` and `notion.js` so Node can test it without a browser.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Firebase SDK ~150 KB gz on first load (> 50 KB rule) | Auth, offline cache and sync are the core of the app | Hand-rolled REST client loses offline writes and the IndexedDB cache; the SDK is cached by the service worker after the first visit, so repeat opens stay < 1 s |
