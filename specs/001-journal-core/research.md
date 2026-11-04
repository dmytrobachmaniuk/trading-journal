# Research: Trading Journal Core and Notion Migration

## R1. Where screenshots live on a free plan

- **Decision**: Store each screenshot as its own Firestore document
  (`users/<uid>/shots/<tradeId>_<slot>`) holding a WebP data URL, long side ≤ 1600 px,
  quality 0.8 (typically 80–200 KB, hard cap 900 KB to stay under Firestore's 1 MiB document
  limit).
- **Rationale**: Since October 2024 new Cloud Storage for Firebase buckets require the Blaze
  (billing) plan, which Principle II forbids. Firestore on Spark gives 1 GiB storage and 50k
  reads per day: 3 screenshots × ~150 KB × ~200 trades a year ≈ 90 MB a year, so years of
  headroom. Screenshots are fetched only when a trade is opened, so the journal list never
  reads them.
- **Alternatives considered**: Cloud Storage (needs billing), Supabase Storage (second vendor,
  second login), Cloudinary / ImgBB free tiers (third-party hosting of private charts),
  storing images inside the trade document (bloats every list read).

## R2. Front end and data access

- **Decision**: Same stack as the owner's `training` app: Firebase JS SDK 12.6.0 ES modules
  from `www.gstatic.com`, `initializeFirestore` with `persistentLocalCache` +
  `persistentMultipleTabManager`, Google sign-in (popup, redirect in installed PWA mode),
  plain HTML/CSS/JS modules, no build step.
- **Rationale**: Proven by the owner, zero tooling, offline writes for free (FR-007). The whole
  trades collection (hundreds of small documents) is held in memory from one `onSnapshot`
  listener; filtering and statistics run in the browser in microseconds.
- **Alternatives considered**: React/Vite (build step, bigger bundle, against Principle V);
  Supabase (no offline write queue out of the box).

## R3. Fast repeat opens

- **Decision**: Service worker serves the app shell stale-while-revalidate (cache first,
  refresh in background), unlike `training`'s network-first worker. Firestore's IndexedDB
  cache delivers trades before the network answers.
- **Rationale**: Network-first waits on the network on every open; the constitution requires
  under 1 s repeat opens (SC-001).

## R4. Charts

- **Decision**: Hand-written SVG charts in one small module (`charts.js`): line (equity
  curve), bars (by month, by pair, by direction), and a month calendar grid.
- **Rationale**: Five simple charts with at most a few hundred points; a library (Chart.js
  ~70 KB gz, uPlot ~20 KB gz) adds weight for no gain. SVG inherits CSS colour tokens, so light
  and dark themes come for free.
- **Alternatives considered**: uPlot (good, but still unnecessary), Chart.js (too heavy).

## R5. Trade numbering

- **Decision**: Numbers are never stored. On every render trades are sorted by
  (`openDate`, `createdAt`) and numbered 1…N.
- **Rationale**: Principle IV; gap-free and duplicate-free by construction, no multi-document
  renumbering writes, no race between two tabs.

## R6. Notion import path

- **Decision**: In-app import page. The owner exports the Notion "Trading Journal" and
  "Accounts" pages with Notion's built-in *Export → Markdown & CSV, include subpages*, unzips
  it, and picks the folder in the app (`<input webkitdirectory>`). The app parses the CSV and
  per-trade Markdown files, compresses the referenced images and writes everything with stable
  IDs derived from the Notion page ID, so re-running overwrites instead of duplicating.
- **Rationale**: Uses an official, free Notion feature; needs no service-account key, no
  server and no unofficial API; works identically against the emulator and production; the
  parser is a pure function testable in Node.
- **Alternatives considered**: Scraping the public page (fragile, slow), Notion's unofficial
  `api/v3` (undocumented, CORS-blocked in the browser), the official Notion API (needs an
  integration token and does not return file attachments in exports reliably).
- **Risk**: The exact CSV column names and date format must be confirmed against the owner's
  real export; the parser keeps column mapping in one table and the import report shows any
  unmapped column.

## R7. Seed data for local testing

- **Decision**: `tools/seed.mjs` writes the 77 trades read from the public Notion journal on
  2026-11-04 (dates, account, pair, direction, result, RR, risk; no screenshots) into the
  Firestore emulator for a test user, plus the Funding Pips account and default lists.
- **Rationale**: Lets statistics be checked against Notion's numbers (SC-004) before the
  owner runs the real import.

## R8. Local environment

- **Decision**: Firebase emulators (Auth, Firestore, Hosting) with project ID
  `demo-journalfx` (the `demo-` prefix runs fully offline with no real project). Firebase CLI
  via `npx firebase-tools`; Java 21 is installed. The app switches to emulators when served
  from `localhost`.
- **Rationale**: Constitution workflow: verify locally, deploy only on request.
