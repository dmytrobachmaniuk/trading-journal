# Feature Specification: Editing Flow

**Feature Branch**: `003-editing-flow`

**Created**: 2026-11-04

**Status**: Draft

**Input**: User description: "Collapse everything except the latest month by default. Paste images
freely: pick a slot, then Ctrl+V. No Save trade button: every change saves."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Only the current month is open (Priority: P1)

The journal opens with only the newest month expanded; older months show their header and
total and expand on click. Manual open/close choices hold while the app is open.

**Independent Test**: With trades in Nov and Sep, the journal shows Nov's trades and Sep's
header only.

### User Story 2 - Pick a slot, then paste (Priority: P1)

On a trade the trader clicks a screenshot slot (Exit, Idea HTF, Idea LTF); it becomes the
selected slot (highlighted). Ctrl+V puts the clipboard image into that slot, replacing what was
there. A separate "Upload" button in each slot opens the file picker; drag and drop still works.
Clicking a filled image's "View" opens the full-size viewer.

**Acceptance Scenarios**:

1. **Given** the Idea LTF slot is selected, **When** the trader presses Ctrl+V, **Then** the
   image lands in Idea LTF, even if Exit is empty.
2. **Given** no slot was clicked, **When** the trader pastes, **Then** the image goes to the
   first empty slot (Exit if all are empty or full).

### User Story 3 - Every change saves (Priority: P1)

There is no Save button. Each change on a trade (chip, select, date, number, screenshot) is
written within half a second; a small status shows "Saving…", "Saved" or what is missing. A new
trade is created the first time it is valid (open date and RR present) and keeps its number
from then on; leaving a new trade that never became valid creates nothing.

**Acceptance Scenarios**:

1. **Given** an existing trade, **When** the trader switches Win → Lose, **Then** the journal
   reflects it without pressing anything.
2. **Given** a new trade, **When** RR is still empty, **Then** status says "Enter RR to save"
   and nothing is written.

### Edge Cases

- Typing in RR or risk is debounced (400 ms) so each keystroke is not a write.
- An invalid value (close before open, risk out of 0–10) is shown and not saved; the last
  valid state stays in the database.
- Offline: changes queue in the local cache and sync later (unchanged behaviour).

## Requirements *(mandatory)*

- **FR-001**: Only the newest month group is expanded by default (By month view).
- **FR-002**: Clicking a slot selects it; paste targets the selected slot.
- **FR-003**: Each slot has Upload (file picker); filled slots have View, Replace and Remove.
- **FR-004**: The trade page has no Save or Cancel buttons; changes autosave with a status line.
- **FR-005**: New trades are created on the first valid state, never as empty drafts.

## Success Criteria *(mandatory)*

- **SC-001**: Logging a trade needs zero clicks on any save control.
- **SC-002**: Paste into a chosen slot works on the first try in Chrome desktop.
