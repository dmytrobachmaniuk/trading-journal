# Implementation Plan: Space for Every Invited Trader

**Spec**: [spec.md](spec.md) · **Constitution**: `.specify/memory/constitution.md` (plain HTML/CSS/ES
modules, no build step, free tier only, performance first)

## Phases (each ships on its own)

1. **Access by invitation** (Story 1)
   - `config/invites` (top-level, owner-writable) holds allowed e-mails; `firestore.rules` checks
     `request.auth.token.email` against it for every `users/<uid>/**` access.
   - Settings → People (visible to the owner only) to add and remove e-mails.
   - "Not invited yet" screen in `main.js`.
   - Rules tests against the emulator.
2. **First run** (Story 2)
   - `users/<uid>/config/profile.onboarded`; a three-step sheet (account, pairs, strategy start).
   - Empty states in Journal, Dashboard, Strategy.
3. **Strategy editor** (Story 3)
   - Same data shape as now (`strategy/index` groups → topics → blocks, `strategyImages`).
   - Edit mode: contenteditable per block with Enter / Backspace / `-` / `1.` / `#` shortcuts, Ctrl+B,
     paste of pictures through `images.js` compression, drag handles to reorder topics.
   - Autosave with the same debounce as trades.
4. **Imports**
   - Notion (Story 4): Cloudflare Worker `notion-proxy` forwarding `loadPageChunk`,
     `queryCollection`, `syncRecordValuesMain` and `/image/` for public pages only; the parser
     moves from `tools/import-strategy.mjs` into `app/js/notion.js`, shared by the tool.
   - CSV (Story 5): `app/js/csv.js` (separator and decimal detection, column guessing, MT5 and
     broker presets), preview table, dedupe on pair + open time; logic shared with
     `tools/sync-broker.mjs`.
   - Backup (Story 6): read the Export JSON format, summary, merge or replace in batches of 400.

## Testing

- Unit tests (`node --test`): CSV parsing and mapping, Notion block conversion, invite rules logic.
- Emulator: rules for invited / not invited users; restore round trip.
- Manual: a second Google account through invite → first run → strategy → CSV import.

## Open points

- A Cloudflare account is needed for the Notion proxy (free); until then the command-line import
  stays the way to bring a Notion strategy in.
