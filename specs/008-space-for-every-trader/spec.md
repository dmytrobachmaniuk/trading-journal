# Feature Specification: Space for Every Invited Trader

**Feature Branch**: `008-space-for-every-trader`

**Created**: 2026-11-05

**Status**: Draft

**Input**: "Апку треба зробити адаптивною, щоб кожен міг юзати її. Тобто юзер френдлі, стратегію
адаптивною, щоб можна писати свою, + також додати функціонал імпортів в якомусь форматі."

## Clarifications

### Session 2026-11-05
- Q: How does a trader write their own strategy? → A: A block editor inside Space (topics in
  groups; text with bold, headings, lists, pictures pasted with Ctrl+V); no markup to learn.
- Q: Which imports come first? → A: Strategy from a published Notion link; trades from a CSV
  (broker / MT5 / spreadsheet); restore from a Space JSON backup.
- Q: Who can use Space? → A: Invited people only: the owner keeps a list of e-mails; anyone else
  who signs in sees a "not invited yet" screen.

## Context

Space today is shaped around one trader: the strategy page is filled by a command-line import
from one Notion workspace, trades came from a one-off Notion migration and a broker sync tool,
and a new user signing in lands on an empty journal with no guidance. Everything per user already
lives under `users/<uid>/` with owner-only rules, so several traders can share the project safely.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Invite a trader (Priority: P1)
The owner opens Settings → People and adds a friend's e-mail. The friend signs in with Google and
gets their own empty Space. Someone not on the list who signs in sees "You're not invited yet"
with the owner's contact and a sign-out button; nothing of theirs is stored.

**Acceptance**: security rules refuse every read and write of a signed-in user whose e-mail is not
on the list (tested against the emulator); removing an e-mail stops that person's access on their
next request, their data stays.

### User Story 2 - First run (Priority: P1)
A new trader is walked through three short steps: the first account (name, starting balance,
risk per trade), the pairs they trade (picked from common ones or typed), and how they want to
start the strategy (empty, from Notion, later). Each step can be skipped; the journal then shows
an empty state with "Log your first trade" and "Import trades".

**Acceptance**: from sign-in to the first saved trade takes under two minutes without reading help.

### User Story 3 - Write and edit my strategy (Priority: P1)
On the Strategy page the trader adds groups and topics, renames, reorders and deletes them, and
writes each topic as blocks: paragraph, heading, bulleted and numbered list, picture (paste,
drop or upload), link. Bold works with Ctrl+B. Changes save on their own like trades. Reading
stays as it is now; editing is a mode switched on with "Edit".

**Acceptance**: the owner's imported strategy can be edited without loss; a new trader can build a
three-topic strategy with pictures on a phone.

### User Story 4 - Import a strategy from Notion (Priority: P2)
In Strategy → Import the trader pastes a link to a published Notion page. Space shows what it found
(groups, topics, number of pictures) and, on confirmation, adds or replaces the strategy. Pages
linked from the root page become topics; a gallery or database on it becomes a group.

**Acceptance**: the owner's workspace imports with the same 16 topics and 72 pictures as the
command-line tool; a private page gives a clear "publish the page first" message.

### User Story 5 - Import trades from a CSV (Priority: P2)
In Journal → Import the trader picks a CSV file. Space guesses the columns (symbol, side, open and
close time, prices, lots, profit) and shows a preview of the first rows with the mapping, which
can be corrected; MT5 and the broker's history export are recognised without changes. Trades that
already exist (same pair and open time) are skipped. The import is added to one chosen account.

**Acceptance**: the Funding Pips export used by `tools/sync-broker.mjs` imports with the same
results and balances; a second import of the same file adds nothing.

### User Story 6 - Restore from a backup (Priority: P3)
Settings → Data → "Restore from backup" takes a file made by "Export JSON" and, after a summary
("79 trades, 2 accounts, 237 screenshots"), either merges it or replaces everything.

**Acceptance**: export → wipe → restore gives the same journal, balances and screenshots.

### Edge Cases
- A CSV in another language, with `;` separators or decimal commas.
- Times in a CSV without a time zone: taken as the broker's wall clock, like the sync tool.
- A Notion page with nested pages deeper than two levels: deeper pages are linked, not imported.
- A strategy picture over 900 KB: compressed like screenshots.
- The free Firestore quota (50k reads a day) with several users: reads stay cached offline-first.

## Requirements *(mandatory)*

- **FR-001**: Access is limited to e-mails on an owner-managed list, enforced by Firestore rules,
  not only by the interface.
- **FR-002**: New users get the first-run steps; existing users never see them.
- **FR-003**: The strategy is stored per user as groups → topics → blocks, pictures as separate
  documents, as today; the reading page keeps working on the current data.
- **FR-004**: Strategy edits autosave and work offline like trades.
- **FR-005**: Notion import runs from the app through a small stateless proxy (Cloudflare Worker,
  free tier) because Notion does not answer browsers directly; the proxy only forwards public
  Notion page requests.
- **FR-006**: CSV import never changes existing trades; it only adds.
- **FR-007**: Backup restore asks for confirmation before replacing anything.
- **FR-008**: Nothing owner-specific (uid, Notion page ids) stays in the app code.

## Success Criteria

- **SC-001**: An invited trader who never saw Space logs the first trade in under two minutes.
- **SC-002**: The owner's data (79 trades, balances, strategy) is unchanged by the rollout.
- **SC-003**: All imports are idempotent: running one twice changes nothing the second time.

## Out of Scope

- Payments, public sign-up, sharing a strategy between users, broker API sync for other users.
