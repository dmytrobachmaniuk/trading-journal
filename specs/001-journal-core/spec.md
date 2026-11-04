# Feature Specification: Trading Journal Core and Notion Migration

**Feature Branch**: `001-journal-core`

**Created**: 2026-11-04

**Status**: Draft

**Input**: User description: "Move my trading journal out of Notion (it lags) into a fast app.
Keep the journal (automatic trade numbers, dates without times, screenshots as the trade
description), Accounts and Data. Drop trading plans, notes, monthly and quarterly analysis,
copy trading, the 20-trades view, trading style and execution. Add charts. Soft Notion-like
look, not a copy. Keep Entry TF, account payouts and account status."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Log a trade in seconds (Priority: P1)

After closing a position the trader opens the journal on the phone or the computer, taps
"New trade", picks the account, pair, direction, result, RR, risk and Entry TF, sets the open
and close dates, pastes or drops up to three screenshots (exit moment, idea on a higher
timeframe, idea on the entry timeframe) and saves. The trade appears at once in the journal
under its month with the next trade number, and the month's total updates.

**Why this priority**: This is the daily action and the reason for leaving Notion. Without it
nothing else matters.

**Independent Test**: On an empty journal with one account, add three trades with different
dates in non-chronological order and confirm they are numbered #1–#3 by date, grouped by month,
and each shows the right profit in percent and money.

**Acceptance Scenarios**:

1. **Given** an account with starting equity $5,000 and default risk 1%, **When** the trader
   saves a Win with RR 1.1, **Then** the trade shows profit 1.1% and $55 and gets the next
   number.
2. **Given** trades #1–#5 exist, **When** the trader adds a trade dated before #3, **Then** it
   becomes #3 and the later trades shift to #4–#6 with no gaps or duplicates.
3. **Given** the trader is offline, **When** they save a trade, **Then** it appears in the
   journal immediately and syncs when the connection returns.
4. **Given** the trader copies a screenshot from TradingView, **When** they paste it into the
   trade form, **Then** it is attached to the chosen slot without saving a file first.
5. **Given** a saved trade, **When** the trader opens it, **Then** they can edit any field,
   replace or remove screenshots, view each screenshot full size, or delete the trade.

---

### User Story 2 - Bring over the Notion history (Priority: P1) — DROPPED 2026-11-04

> Dropped by the owner: no Notion import in the app. FR-008 and FR-009 are withdrawn; the importer was removed.
> The history was moved once by `tools/migrate-notion.mjs` from Notion's public page data (77 trades, Funding
> Pips 21 W / 24 L / 6 BE, +12.02%); screenshots pending.

The trader runs a one-time import that copies all trades from the Notion journal (77 trades,
February–September 2026), the Funding Pips account with its starting equity, and every trade's
screenshots into the new journal.

**Why this priority**: The statistics only make sense with the full history; the trader will
not switch with an empty journal.

**Independent Test**: Run the import into an empty journal and compare totals with the Notion
Accounts card: Funding Pips balance $5,601.00, wins 21, losses 24, break-evens 6, profit 12.02%.

**Acceptance Scenarios**:

1. **Given** the public Notion journal, **When** the import runs, **Then** every Notion trade
   exists in the app with the same dates, account, pair, direction, result, RR, risk, Entry TF
   and screenshots.
2. **Given** Notion has duplicate or out-of-order numbers (two #55, two #63, #73–#76 dated
   before #67), **When** the import finishes, **Then** trades are renumbered chronologically
   and the import report lists every trade whose number changed.
3. **Given** the import has already run, **When** it runs again, **Then** no trade or
   screenshot is duplicated.
4. **Given** a Notion trade has no pair or no account, **When** it is imported, **Then** it is
   imported with that field empty and listed in the import report for manual fixing.

---

### User Story 3 - See how I trade (Trader's card and charts) (Priority: P2)

The trader opens the dashboard and sees the Trader's card (total trades, win ratio, average
days in position, net profit and average per month, average RR, max drawdown) and charts: the
equity curve by trade, profit by month, results by pair, results by direction, and a calendar
of trading days coloured by result. Everything can be filtered by account and by period
(this week, this month, this quarter, custom range, all time).

**Why this priority**: The trader uses the Notion card and equity chart today and asked for
more charts; it is valuable but the journal works without it.

**Independent Test**: With the imported history, the card for Funding Pips shows the same win
ratio (47%) and profit (12.02% / $601) as Notion, and changing the period filter updates every
number and chart within a blink.

**Acceptance Scenarios**:

1. **Given** imported history, **When** the trader opens the dashboard, **Then** the equity
   curve shows cumulative profit by trade number matching the Notion chart's last value 12.02%.
2. **Given** the period filter "This month", **When** the trader switches account, **Then**
   card values and charts recalculate for that account and month only.
3. **Given** a month with no trades, **When** shown in the profit-by-month chart, **Then** it
   appears as zero, not missing.

---

### User Story 4 - Manage accounts and payouts (Priority: P2)

The trader keeps a list of prop-firm and live accounts, each with a name, status (Not started,
Ongoing, Live, Waiting payment, Archive), starting equity and default risk. Each account page
shows balance, profit, win/loss/break-even counts, its trades, and its payouts; the trader can
record a payout with a date and amount.

**Why this priority**: Accounts drive the money figures; payouts and status are used but
change rarely.

**Independent Test**: Create an account, add trades and one payout, and confirm balance =
starting equity + trade profit − payouts, and the sum of payouts is shown.

**Acceptance Scenarios**:

1. **Given** an account with $5,000 and trades totalling 12.02 RR at 1% risk, **When** the
   account page opens, **Then** balance shows $5,601.00.
2. **Given** an account moved to Archive, **When** the trader opens the default accounts
   view, **Then** it is hidden from the "Relevant" list but its trades still count in
   all-time statistics.

---

### User Story 5 - Keep my lists short (Data) (Priority: P3)

The trader edits the short lists the form offers: pairs (with a watchlist of the three to
four instruments actually traded shown first: EURUSD, XAU, GER40, US100) and entry timeframes.

**Why this priority**: The defaults cover today's trading; editing them is rare.

**Independent Test**: Add a pair, mark it as watchlist, and see it offered first in the trade
form.

**Acceptance Scenarios**:

1. **Given** a pair is used by existing trades, **When** the trader tries to delete it,
   **Then** the app refuses and offers to hide it from the form instead.

---

### Edge Cases

- A trade whose close date is before its open date is rejected with a clear message.
- A trade with only an open date is treated as closed the same day (duration 0 days).
- Two trades on the same date are numbered by the time they were created.
- Break-even trades may carry a small non-zero RR (for example 0.27 or −0.35); profit uses
  that RR, and the trade counts as break-even, not win or loss.
- A screenshot larger than the allowed size is compressed before saving; a non-image file is
  refused.
- Deleting a trade renumbers later trades and removes its screenshots.
- Signing in with a different Google account shows an empty journal, never the owner's data.
- A risk other than the account default (Notion trade #06 used 1.36%) is stored per trade.

## Requirements *(mandatory)*

### Functional Requirements

**Journal**

- **FR-001**: Users MUST be able to create, view, edit and delete trades with: account, pair,
  direction (Long/Short), result (Win/Lose/BE), RR, risk percent (defaults to the account's
  risk), Entry TF, open date, optional close date, and up to three screenshots in named slots
  (Exit, Idea HTF, Idea LTF).
- **FR-002**: System MUST number trades automatically by open date (then creation order),
  starting at #1, with no gaps or duplicates after any add, edit or delete.
- **FR-003**: System MUST compute for each trade: profit percent = RR × risk; profit money =
  profit percent × account starting equity; duration in days.
- **FR-004**: The journal list MUST group trades by month (newest first) and show per month the
  trade count, average risk, average RR and total profit percent, like the Notion "By Month"
  view.
- **FR-005**: The journal MUST offer views grouped by month and by account, and filters by
  period (this week, this month, this quarter, custom range), account, pair, direction and
  result.
- **FR-006**: Users MUST be able to attach screenshots by paste from the clipboard, drag and
  drop, or file picker, and view them full size with next/previous navigation.
- **FR-007**: Trade entry and editing MUST work offline and sync automatically later.

**Migration**

- **FR-008**: System MUST provide a one-time, re-runnable import from the public Notion journal
  that brings in all trades, the Funding Pips account and all trade screenshots.
- **FR-009**: The import MUST produce a report listing renumbered trades and trades with
  missing fields.

**Statistics and charts**

- **FR-010**: The dashboard MUST show the Trader's card: total trades; win ratio = wins ÷
  (wins + losses); average days in position; net profit in percent and money; average profit
  per month; average RR of winning trades; maximum drawdown (largest peak-to-trough fall of the
  cumulative profit curve).
- **FR-011**: The dashboard MUST show charts: equity curve by trade, profit by month, results
  by pair, results by direction (Long/Short), and a calendar of trading days coloured by daily
  result.
- **FR-012**: Card and charts MUST respond to the account and period filters.

**Accounts and data**

- **FR-013**: Users MUST be able to manage accounts with name, status (Not started, Ongoing,
  Live, Waiting payment, Archive), starting equity, default risk and payouts (date, amount).
- **FR-014**: Account balance MUST equal starting equity + sum of trade profit money − sum of
  payouts; the account page MUST show balance, payouts total, W/L/BE counts, profit and its
  trades.
- **FR-015**: Users MUST be able to manage the pair list (name, group such as Forex / Metals /
  Indices, watchlist flag, hidden flag) and the Entry TF list.

**Access and safety**

- **FR-016**: Access MUST require Google sign-in; each user sees only their own data.
- **FR-017**: Users MUST be able to export all their data (accounts, trades, lists; screenshots
  optional) to a single file.

### Out of Scope

Trading plans, notes, monthly and quarterly analysis, copy trading, the "20 trades" view,
trading style, execution tags, entry and exit times. Autofill from TradingView or the broker,
Gemini analysis and the per-day price chart are researched separately as feature 002.

### Key Entities

- **Account**: a trading account (prop-firm challenge or live). Name, status, starting
  equity, default risk, payouts. Has many trades.
- **Trade**: one closed position. Account, pair, direction, result, RR, risk, Entry TF, open
  date, close date, up to three screenshots. Number, profit and duration are derived.
- **Screenshot**: an image attached to a trade slot, stored compressed with a small preview.
- **Payout**: money withdrawn from an account on a date.
- **Pair**: an instrument the trader can pick, with group, watchlist and hidden flags.
- **Entry timeframe**: an item in the Entry TF list (for example M5, M15, H1, H4).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Reopening the app shows the journal in under 1 second on the trader's phone.
- **SC-002**: With 500 trades, changing a filter updates the list, card and charts in under
  200 ms.
- **SC-003**: Logging a typical trade with three pasted screenshots takes under 60 seconds.
- **SC-004**: After import, Funding Pips totals match Notion exactly: balance $5,601.00,
  21 wins, 24 losses, 6 break-evens, win ratio 47%, profit 12.02% ($601; Notion rounds it to "12.2%").
- **SC-005**: 100% of Notion trades and their screenshots are present after import.
- **SC-006**: Running cost stays $0 per month.

## Assumptions

- Interface labels stay in English, matching the Notion journal and common trading terms.
- Money is in US dollars; profit money uses the account's starting equity (fixed-risk model),
  which reproduces Notion's $5,601.00 balance.
- Notion's "Average RR" (1.74) is the average RR of winning trades.
- Notion's max drawdown (−1%) is replaced by a true peak-to-trough drawdown; the number will
  differ and that is intended.
- Trades #01–#26 have no account in Notion; they are imported without an account and the
  trader assigns them afterwards (bulk "move to account" action), unless they say which account
  they belong to.
- Hosting, sign-in and storage reuse the approach of the trader's `training` app (free tier).
