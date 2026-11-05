# Feature Specification: Economic News in the Journal

**Feature Branch**: `009-news-in-journal`

**Created**: 2026-11-05

**Status**: Built; the Worker waits for the owner's Cloudflare account

**Input**: "Подумай як додати форекс факторі новини як опцію журналу."

## Findings (2026-11-05)

- Forex Factory publishes one public JSON feed, `nfs.faireconomy.media/ff_calendar_thisweek.json`:
  the current week only (no last / next week, both 404), fields `title, country, date (with
  offset, New York time), impact (High / Medium / Low / Holiday), forecast, previous` — no actual
  values. It sends no CORS header, so a browser cannot read it directly, and it asks to be polled
  rarely (cache 60 s; a few calls a day are plenty).
- There is no free official history. Past weeks are only available by scraping forexfactory.com
  (Cloudflare, terms of use) or from paid third-party scrapers (about $10 per 1,000 events).

## Approach

- **Collect going forward**: a scheduled GitHub Action (free) fetches the weekly feed every 6 hours
  and merges it into Firestore `news/<week>` (one document per week, shared read-only for signed-in
  invited users, written only by the Action's service account). History builds up from the day
  this ships.
- **Optional backfill**: past weeks since 2026-02 can be filled once from a paid source or left
  empty; trades before the collection start then show "no news data".
- Times are converted to the browser's wall clock, the same clock trades use.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See the news around a trade (Priority: P1)
On the trade page a "News" strip lists the events for the pair's currencies (EURUSD → EUR, USD;
XAU, US100, US500 → USD; GER40, STX50 → EUR; GBPUSD → GBP, USD) from a few hours before the open
to the close: time, currency, impact colour (red / orange / yellow like Forex Factory), title,
forecast and previous. An event inside the position's time is marked "during the trade".

### User Story 2 - News as a journal option (Priority: P1)
Settings → Journal: "Show news" on/off and the lowest impact shown (High only by default). With it
on, journal rows carry a small red-folder mark when a high-impact event fell inside the trade, and
the journal filters gain "News: during trade / none".

### User Story 3 - Do news trades pay? (Priority: P2)
The Dashboard compares trades with a high-impact event inside them against the rest: count, win
rate, average R.

### User Story 4 - The week ahead (Priority: P3)
The journal shows today's and tomorrow's high-impact events for the watched pairs above the list.

## Requirements *(mandatory)*

- **FR-001**: News is optional and off by default for new users; turning it off hides every news
  element.
- **FR-002**: The app never calls Forex Factory from the browser; it reads the Worker only.
- **FR-003**: The collector deduplicates by title + country + time, so repeated runs change nothing.
- **FR-004**: A trade's news is computed from its open/close wall-clock times (`openAt`/`closeAt`,
  or the trade's day when they are missing).

## Decisions (2026-11-05)

- No backfill: news is collected from the week of 2026-11-01 on.
- Forex Factory has no API; the collector is a Cloudflare Worker (`workers/news`, free plan): a cron
  every 6 hours stores each week in Workers KV and `GET /news?from&to` serves Space's origins. This
  replaces the GitHub Action / Firestore idea above; the same Worker can later proxy Notion (008).
- Space shows the news option only once `newsApi` in `app/js/config.js` points at the Worker.
