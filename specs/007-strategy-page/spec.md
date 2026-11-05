# Feature Specification: Strategy Page

**Feature Branch**: `007-strategy-page`

**Created**: 2026-11-05

**Status**: In progress

**Input**: "Окрема сторінка в журналі (торгова стратегія) просто як пам'ятка лежить; інтегрувати з неї поки не треба."

## Context

The trader keeps the strategy in Notion: three context instruments (IMB, POI, LIQ) and three
entry setups (VS, VC, RTO), each a page of definitions, validation and invalidation rules and
chart examples. An earlier look tagged trades by setup; the trader rejected it — setups are
background knowledge, not labels. The page is a reference only.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Read the strategy inside Space (Priority: P1)
A "Strategy" item in the navigation opens a reading page. Topics are grouped as Instruments
(IMB, POI, LIQ) and Entry setups (VS, VC, RTO); one topic shows at a time, picked from a row of
pills. Text keeps its bold terms, lists and the chart examples; an example opens full size on
click. It reads well on a phone and works offline after the first open.

**Acceptance**: every Notion topic appears with all its text and images; nothing on the trade,
journal or dashboard changes.

## Requirements *(mandatory)*

- **FR-001**: The content is imported once from the published Notion page by
  `tools/import-strategy.mjs` and stored under `users/<uid>/strategy` (text) and
  `users/<uid>/strategyImages` (pictures, WebP under 900 KB), owner-only like all user data.
  Nothing of the strategy goes into the hosted files or the repository.
- **FR-002**: Re-running the import replaces the stored copy (Notion stays the source).
- **FR-003**: No setup fields, tags or statistics are added to trades.

## Success Criteria

- **SC-001**: All 6 topics and their images are readable in Space on desktop and phone.
