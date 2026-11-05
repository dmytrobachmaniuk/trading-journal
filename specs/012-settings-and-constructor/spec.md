# Feature Specification: Settings by Section, Strategy Constructor, Fixes

**Feature Branch**: `012-settings-and-constructor`

**Created**: 2026-11-05

**Status**: Built

**Input**: "Зайвий скрол. Зникли лайв новини. Розтягнути на всю ширину. В іконці XAU не вистачає X.
Перегрупуй по UX налаштування, може додатковими екранами інтеграції. Також налаштування стратегії в
настройки добавити (конструктор). Я би переніс вправо фільтри."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Settings by section (Priority: P1)
Settings has its own navigation (a column on desktop, a strip on a phone) with sections at their
own addresses: General (theme, entry timeframes, news on trades), Pairs, Strategy, Integrations,
Data & account. Integrations are one card per service (Gemini, Capital.com, Twelve Data, Forex
Factory news), each saying Connected or Not set and saving on its own.

### User Story 2 - Strategy constructor (Priority: P1)
Settings → Strategy (also "Edit" on the Strategy page) edits the strategy: groups and topics on
the left (add, rename in place, reorder, delete), the chosen topic's blocks on the right — Text,
Heading, Bullet, Numbered, Picture, Link — each retyped, reordered or deleted; Ctrl+B wraps the
selection in bold; a picture is uploaded or pasted with Ctrl+V. Every change saves on its own. The
imported Notion strategy is edited in place; a new trader starts from empty.

### User Story 3 - Fixes (Priority: P1)
- Accounts → By status no longer scrolls sideways: its columns fit and wrap.
- Live headlines never vanish because a source is briefly down or rate-limited: the Worker keeps
  each source's last good answer for 12 hours and serves it until the source answers again.
- The Filters panel's choices fill its width.
- The gold and silver coins read "XAU" / "XAG".
- On a wide screen the Strategy page lists its topics in a right-hand column that stays in view.
