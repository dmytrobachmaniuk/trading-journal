# Feature Specification: Rounded Redesign

**Feature Branch**: `002-rounded-redesign`

**Created**: 2026-11-04

**Status**: Draft

**Input**: User description: "Don't do the Notion import. Make the design not like Notion —
different, unique, pleasant, rounded."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The journal feels like its own app (Priority: P1)

The trader opens the journal and sees an original, friendly interface: soft rounded cards
floating on a calm tinted background, pill-shaped buttons and filters, a rounded typeface,
and colour that tells the story at a glance (mint for profit, coral for loss). Nothing looks
like a Notion page.

**Why this priority**: The owner asked for it directly; it is the whole feature.

**Independent Test**: Open Journal, a trade, Dashboard and Accounts in light and dark theme on
desktop and phone width; every surface uses the new style and no screen has a
document-with-property-table layout.

**Acceptance Scenarios**:

1. **Given** the journal, **When** it opens, **Then** each trade is a rounded tile showing
   number, pair, direction, result and profit, and each month is a rounded group with its total.
2. **Given** a trade page, **When** it opens, **Then** it shows a hero header with the result
   and profit, rounded segmented choices for direction, result and Entry TF, and rounded
   screenshot slots — not a list of property rows.
3. **Given** the dashboard, **When** it opens, **Then** KPI tiles have a coloured icon bubble,
   the equity curve is a smooth line with a soft gradient, and bars have rounded tops.
4. **Given** a phone, **When** the app is used, **Then** navigation is a floating rounded bar
   above the bottom edge and every tap target is at least 40 px tall.

### User Story 2 - No Notion import (Priority: P1)

The Notion importer is removed from the app; Settings keeps lists and export only.

**Independent Test**: Settings shows no import section; the app has no Notion parsing code.

### Edge Cases

- Long pair names and 4-digit trade numbers still fit in a tile at 320 px width.
- Dark theme keeps text contrast at WCAG AA (4.5:1) on cards.
- Users with reduced motion get no hover lifts or transitions.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The visual system MUST use corner radii of at least 20 px on cards, fully rounded
  (pill) buttons, inputs, chips and filters.
- **FR-002**: Surfaces MUST be separated by soft shadows and tinted backgrounds rather than
  hairline borders.
- **FR-003**: The palette MUST be original: lavender-tinted neutrals with an ink/violet accent,
  mint for profit, coral for loss, a neutral sand tone for break-even; light and dark variants.
- **FR-004**: Typography MUST use a rounded typeface with a system fallback.
- **FR-005**: Journal trades MUST be shown as rounded tiles grouped in rounded month blocks.
- **FR-006**: The trade page MUST use a hero header and grouped rounded panels instead of a
  property list.
- **FR-007**: Navigation MUST be a floating rounded rail (desktop) and a floating rounded tab bar
  (phone).
- **FR-008**: Charts MUST use rounded bars and a smoothed equity line with a gradient fill.
- **FR-009**: The Notion importer MUST be removed.
- **FR-010**: Performance targets of the constitution (Principle I) MUST still hold.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: No screen contains Notion's typography, palette or property-table layout.
- **SC-002**: Changing a filter still re-renders in under 200 ms; added font weight ≤ 50 KB.
- **SC-003**: All existing unit tests still pass.

## Assumptions

- Interface language stays English.
- The rounded typeface is Nunito from Google Fonts (variable, `display=swap`), cached by the
  service worker; on Apple devices `ui-rounded` is used first.
