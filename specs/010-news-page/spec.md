# Feature Specification: News Page — Calendar and Live Headlines

**Feature Branch**: `010-news-page`

**Created**: 2026-11-05

**Status**: In progress

**Input**: "Додати просто окремим вікном новини плановані + бажано лайв (умовно Трамп щось сказав і
була реакція як на новини)."

## Findings (2026-11-05)

Free live sources, checked from the server side:
- FXStreet news RSS (`fxstreet.com/rss/news`): 30 latest FX headlines, minutes old.
- Trump's Truth Social posts mirrored as RSS (`trumpstruth.org/feed`): 100 latest posts.
- FinancialJuice RSS (`financialjuice.com/feed.ashx?xy=rss`): market squawk headlines, the fastest,
  but it rate-limits quickly (Cloudflare 1015); used as a best-effort extra.
- ForexLive / investingLive feeds answer 403 to non-browsers; not used.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The week's calendar (Priority: P1)
A "News" page in the navigation lists this week's scheduled events from Forex Factory, grouped
by day, times on the trader's clock, impact colours. By default only High impact and the currencies
of the watched pairs; both can be widened. Past events are dimmed, the next high-impact one is
highlighted with "in 2 h 15 min".

### User Story 2 - Live headlines (Priority: P1)
Beside the calendar (below it on a phone) a live feed shows the latest headlines from FXStreet,
FinancialJuice and Trump's Truth Social posts, newest first, each with its source, time ago and a
link. Headlines that mention market movers (Trump, Fed, Powell, tariffs, ECB, BoE, Lagarde, rate,
CPI, NFP…) stand out. The feed refreshes every minute while the page is open; a source that fails
is skipped silently.

**Acceptance**: a Truth Social post appears on the page within about two minutes of being posted.

### User Story 3 - My pairs (Priority: P1)
Clarified 2026-11-05: "новини що стосуються лайканих пар… як вибрати в списку активів". A row of
the trader's pairs at the top of the page toggles which are watched — the same star as in
Settings → Pairs and the quick picks on a trade. The calendar keeps the watched pairs' currencies;
the live feed ("My pairs", default) keeps headlines that name a watched instrument or a currency that
moves it (dollar news for gold; the ECB, not the euro's rate, for the DAX) plus Trump's
market-moving posts, and tags each headline with its pairs. "Everything" shows all headlines.

## Requirements *(mandatory)*

- **FR-001**: Headlines come through the space-news Worker (`GET /live`), which fetches the sources
  at most once a minute (edge cache) and serves Space's origins only.
- **FR-002**: The page is read-only and independent of the News option in Settings (that option is
  about news around trades).
- **FR-003**: Nothing is stored per user.

## Out of Scope

- Push notifications, sound alerts, translating headlines.
