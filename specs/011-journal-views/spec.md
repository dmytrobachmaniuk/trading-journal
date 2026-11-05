# Feature Specification: Pair Icons, a Tidy Table, One Filter Menu, Gallery View

**Feature Branch**: `011-journal-views`

**Created**: 2026-11-05

**Status**: In progress

**Input**: "Є сенс додати іконки форекс пар, індексів, металів, щоб візуальна асоціація допомагала.
Також в таблиці дивне вирівнювання. Думаю є сенс додати вигляди різні, наприклад галерея.
Пропоную зібрати фільтр direction, result, news в один випадаючий."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Recognise a pair at a glance (Priority: P1)
Every pair carries a small round icon: a forex pair shows its two currencies' flags overlapping
(base over quote), an index its country's flag (GER40 Germany, US100/US500/US30 the US, STX50 the
EU, UK100 the UK, JP225 Japan), a metal a coin (gold, silver). Unknown symbols get a neutral disc
with their first letters. Icons appear in the journal rows, the gallery, the trade page's pair
picker, the dashboard's "By pair" and Settings → Pairs. Flags are drawn in the app, no images.

### User Story 2 - A table that lines up (Priority: P1)
The wide journal table keeps text left and numbers right, grouped: number, pair, direction, result,
timeframe, dates, shots on the left; RR, risk, profit %, $ on the right, each header aligned like
its column.

### User Story 3 - One filter menu (Priority: P1)
Pair stays its own control next to the account. Direction, Result and News move into one
"Filters" menu: a panel with a row of choices per filter (Any first). Changes apply at once; the
button shows how many are set; "Reset" clears them. On a phone the panel is a bottom sheet.

### User Story 4 - Gallery view (Priority: P2)
A List / Gallery switch beside "Group". The gallery shows each trade as a card with its exit
screenshot (or the first one it has; the pair icon when it has none), number, pair, direction,
result, R and profit, grouped like the list. Pictures load only when a card scrolls into view and
are kept for the session. The choice is remembered for the session.

## Requirements *(mandatory)*

- **FR-001**: Icons are inline SVG built from a small table of currency flags; no external assets.
- **FR-002**: Filtering results are the same as before for the same choices.
- **FR-003**: The gallery never loads more than the screenshots of visible cards.
