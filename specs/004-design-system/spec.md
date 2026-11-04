# Feature Specification: Space Design System

**Feature Branch**: `004-design-system`

**Created**: 2026-11-04

**Status**: Draft

**Input**: Owner's Claude Design canvas "Space"
(https://claude.ai/artifact/RxCDJwWKQj3U6pPMp9qLkN): Foundations, Components, States, Rules,
and Journal / Trade / Dashboard / Accounts / Account / Settings / Sign-in at phone and desktop,
light and dark. Source stylesheet copied to `space.source.css`.

## Rules taken from the design (binding)

1. **Card or plain section.** Summary, filters, KPIs and settings groups sit on the page, separated
   by space. A panel (white, 1 px hairline, no shadow) only holds a set: a trade list, a chart, a
   settings list. A card only for an object opened as a whole: an account. Shadows only for things
   that float: the new-trade button, menus, toasts, sheets, the viewer.
2. **Pills.** Only toggle chips (watchlist pairs, TFs in settings), status badges, the round
   new-trade button. Zero pills in a trade row.
3. **Colour.** Green/red only for money (profit %, $, chosen result, bars, calendar days); every
   coloured number keeps its sign; BE is grey and labelled. Indigo accent = action, selection,
   focus, equity line.
4. **Spacing.** 4 px base; 16 between fields, 24 between groups, 32 between sections, 48 desktop
   bands; desktop content max 1000 px, padding 40.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Journal reads at a glance (Priority: P1)
One-row filter bar of quiet text controls (period, account | pair, direction, result | group);
on phone pair/direction/result collapse behind "Filters". A plain summary: "Net · N trades" in
hero size, $ net, win ratio, W/L/BE, average win, balance. Months as headers with chevron; only
the newest open. Desktop rows are one-line table rows (#, pair, direction, result dot, RR, risk,
TF, dates, shots, profit, $); phone rows are two-line (pair + direction / meta, profit / RR).

### User Story 2 - Trade screen (Priority: P1)
Header: back, autosave status (Saved / Saving… / Saved offline / missing field), previous and
next trade. Outcome first: "Trade #N · PAIR Dir", profit hero, $, R at risk, days. Form column:
pair chips + more, Direction and Result segmented (Result outcome-coloured), RR with the sign
taken from the result and an R affix, risk with %, entry TF segmented, dates, account, delete.
Screenshots column: exit slot wide, two idea slots; empty / selected (paste target) / drag-over /
loading / filled with View, Replace, Remove. Keyboard: arrows move selection, Enter uploads,
Delete removes, Space views; after a paste selection moves to the next empty slot. Full-screen
viewer with thumbnails and prev/next.

### User Story 3 - Dashboard, accounts, settings, sign-in (Priority: P2)
As drawn: KPI column + equity panel; five-stat strip; profit-by-month bars with value labels;
by-pair and Long/Short horizontal bars; results stacked bar; one-month calendar with prev/next.
Accounts: Relevant cards + By-status board, unassigned-trades banner, archive row. Account page:
KPI strip, trades list, payouts list with inline add. Settings: grouped pairs with star / hide,
theme Light / Dark / System, TF chips, data rows (export, sign out). Sign-in: centred, one button.

### Edge Cases
Empty journal, no matches, offline banner, first-paint skeleton, too-few-trades dashboard, toast.

## Requirements *(mandatory)*

- **FR-001**: Tokens, type scale, components and class names follow `space.source.css`.
- **FR-002**: Manrope (one variable web font) with system fallback; tabular figures for numbers.
- **FR-003**: Inline SVG sprite icons, 2 px line, currentColor.
- **FR-004**: State in ARIA attributes (aria-expanded, aria-checked, aria-pressed, aria-selected,
  aria-current).
- **FR-005**: Theme setting Light / Dark / System, stored per device.
- **FR-006**: Keyboard: N opens a new trade outside text fields; slot keys as in US2.

## Success Criteria *(mandatory)*

- **SC-001**: Every screen in the canvas exists in the app with the same structure and tokens.
- **SC-002**: Unit tests still pass; filter re-render stays under 200 ms.

## Out of scope (kept simpler than drawn)

Drag-to-reorder pairs; upload progress bar (compression is local and instant).
