<!--
Sync Impact Report
- Version change: 1.1.0 → 1.1.1 (history moved once by tools/migrate-notion.mjs)
- Previous: 1.0.0 → 1.1.0
- Modified: Platform Constraints → visual style is now an original rounded style, no Notion look
- Modified: Principle V → Notion import is no longer planned (owner decision 2026-11-04)
- Previous: template → 1.0.0
- Added principles: I. Speed Is the Feature, II. Free Tier Only, III. Owner-Only Data,
  IV. Derive, Don't Store, V. Plain Platform
- Added sections: Platform Constraints, Development Workflow, Governance
- Removed sections: none
- Deferred TODOs: none
-->

# Space Constitution

## Core Principles

### I. Speed Is the Feature
The journal replaces a Notion workspace that became too slow to use. Every change is judged
against that.
- Repeat open of the app on a mid-range phone MUST show the journal in under 1 second
  (served from local cache, network refresh in the background).
- Rendering the journal list of 500 trades MUST take under 100 ms on a desktop browser.
- Adding a trade MUST be possible in under 30 seconds and MUST NOT wait on the network.
- Screenshots MUST be stored compressed (WebP, long side ≤ 1600 px) and loaded lazily;
  list views MUST NOT download full-size screenshots.
- A dependency that adds more than 50 KB (gzipped) to the first load needs a written
  justification in the feature plan.

### II. Free Tier Only
The app MUST run at zero monthly cost without a payment card on file.
- Allowed hosting and data: Firebase Spark plan (Hosting, Authentication, Firestore).
- Services that require a billing account (Cloud Storage for new buckets, Cloud Functions,
  paid TradingView plans for webhooks) are out of bounds unless the owner explicitly
  amends this principle.
- Third-party APIs (for example Gemini, market data) MUST be used within their free tier,
  called from the browser with a key the owner supplies, and the app MUST stay usable when
  such an API is unavailable.

### III. Owner-Only Data
- Sign-in is Google only. All data lives under `users/<uid>/…` and security rules MUST allow
  read and write only to the owner.
- Secrets (service-account keys, API keys) MUST NOT be committed; they live in `.secrets/`
  (git-ignored) or in the owner's own browser storage.
- The owner MUST be able to export all trades and accounts to a JSON file at any time.

### IV. Derive, Don't Store
- Trade numbers, profit in percent and money, duration, account balance, win rate, average
  RR, drawdown and every chart MUST be computed from the stored trade facts, never typed in
  or stored as independent values.
- Trade numbers are assigned automatically in chronological order per journal and MUST stay
  gap-free and duplicate-free when trades are added, edited or deleted.
- Calculation code MUST be pure functions with unit tests.

### V. Plain Platform
- The front end is plain HTML, CSS and JavaScript ES modules with no build step and no UI
  framework, following the owner's `training` app. Small, single-purpose libraries loaded
  from a pinned CDN URL are allowed under Principle I.
- One feature at a time, smallest version first (YAGNI). Notion features the owner does not
  use (trading plans, notes, monthly and quarterly analysis, copy trading, 20-trades view,
  trading style, execution) MUST NOT be rebuilt. There is no in-app Notion import; the history
  was moved once by `tools/migrate-notion.mjs` (2026-11-04).

## Platform Constraints

- Visual style: original, friendly and rounded. Large corner radii (cards ≥ 20 px, controls
  pill-shaped), soft shadows instead of hairline borders, a rounded typeface, a calm
  lavender-and-ink palette with mint for profit and coral for loss, light and dark themes.
  The app MUST NOT imitate Notion (no document-page layout, no property tables, no Notion
  palette or typography).
- The app is an installable PWA with offline reading and offline trade entry; Firestore
  offline persistence handles sync.
- Data access from the owner's computer goes through `tools/fb.py` (Firebase Admin SDK),
  mirroring the `training` project.

## Development Workflow

- Every feature goes through Spec Kit: specify → (clarify) → plan → tasks → implement.
- Pure logic (numbering, statistics, migration parsing) is test-first with `node --test`.
- Local verification runs against the Firebase emulators; deploy happens only on the owner's
  explicit request.
- Commits, pushes and deploys happen only when the owner asks for them.

## Governance

This constitution overrides other practices in this repository. Amendments are made by editing
this file with a Sync Impact Report, bumping the version (MAJOR for removed or redefined
principles, MINOR for new principles or sections, PATCH for wording), and require the owner's
approval. Every feature plan MUST include a Constitution Check against Principles I–V and
justify any exception in its Complexity Tracking table.

**Version**: 1.1.1 | **Ratified**: 2026-11-04 | **Last Amended**: 2026-11-04
