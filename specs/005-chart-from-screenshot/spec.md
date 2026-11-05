# Feature Specification: Position on a Chart from One Screenshot

**Feature Branch**: `005-chart-from-screenshot`

**Created**: 2026-11-04

**Status**: In progress — chart, drag and Gemini built; candle source for gold and indices open

**Input**: "I drop one screenshot; Gemini reads entry, take and stop and puts them on a
TradingView-style chart inside the app; then I can move the time span where the position was."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Fill a trade from its screenshot (Priority: P1)
The trader pastes a TradingView screenshot into a trade. A "Read screenshot" action sends it to
Gemini, which returns symbol, timeframe, direction, entry, stop, take profit and the approximate
open/close time. The form shows the proposed values highlighted; one click accepts them (pair,
direction, dates, RR computed from entry/stop/take and the result). Nothing is saved without the
click.

### User Story 2 - See the position on a real chart (Priority: P1)
Under the screenshots the trade shows a candlestick chart of the instrument around the trade
(the trade's timeframe, one session either side). The position is drawn as a two-colour box:
entry line, green zone to take profit, red zone to stop, spanning open → close.

### User Story 3 - Correct the time span (Priority: P2)
The trader drags the box horizontally to move it, or drags its left/right edge to change open or
close time; prices can be adjusted by dragging the entry, stop or take line. Changes autosave like
every other field.

### Edge Cases
- Gemini cannot read a value → that field stays empty and is marked "not found".
- No candle data for that date/instrument → the box is drawn on an empty time axis with a note.
- Free-tier limit reached → message, manual entry keeps working.

## Requirements *(mandatory)*
- **FR-001**: Trade stores optional `entry`, `sl`, `tp`, `openTime`, `closeTime` (ISO with time).
- **FR-002**: Recognition returns strict JSON (schema) and never writes without confirmation.
- **FR-003**: Candles are cached (IndexedDB) per instrument/timeframe/day; one fetch per day shown.
- **FR-004**: Chart is loaded lazily on the trade page only.
- **FR-005**: Everything runs at $0.

## Research (2026-11-04, details in research.md)
- Charting: TradingView Lightweight Charts 5.2.1 (open source, ~62 KB gzip, lazy-loaded). The
  position box is a series primitive; dragging is custom code (pointer events +
  timeToCoordinate / coordinateToTime). The free TradingView widget cannot take our data or draw;
  the full Charting Library is not licensed for personal apps.
- Recognition: Gemini API free tier, a Flash / Flash-Lite model with image input, JSON schema
  output, CORS allowed from the browser; key restricted by HTTP referrer. Free limits are shown
  only in AI Studio.
- Candles, free and callable from a browser:
  - EURUSD: Twelve Data (free key) or Massive.
  - XAUUSD: not confirmed on a free plan.
  - GER40, US100: no free CORS source. Dukascopy (exact CFD prices, years of 1-minute history)
    and Yahoo (^GDAXI, ^NDX, GC=F; 5m/15m ~60 days, 1h ~2 years) need a proxy.
  - A Cloudflare Worker proxy is free (100k requests/day) and solves CORS for all four.

## Findings during build (2026-11-05)
- Candles: Capital.com demo API (API key + email + API key password; CORS open, session headers exposed) covers DE40, US100, US500, EU50, GOLD and forex; Twelve Data stays for forex. OANDA was dropped: from Ukraine it only opens MT5 accounts, which have no v20 API.
- Dukascopy's datafeed and Yahoo's chart API both answer 429 to non-browser clients (Dukascopy
  points to its data-export rules). Working around that would be evading bot protection, so neither
  is used. The candle layer takes Twelve Data (owner key) or any proxy URL that returns
  `[{t,o,h,l,c}]`; on localhost a demo series is used.
- Lightweight Charts' `logicalToCoordinate` returns 0 for fractional indexes; the position box
  interpolates between neighbouring bars.
- Broker sync (`tools/sync-broker.mjs`) already fills entry, stop, take, openAt and closeAt for
  the FundingPips trades, so their positions draw without Gemini.

## Open decisions (owner)
1. Gemini key: own AI Studio key restricted to space-journal.web.app, or Firebase AI Logic.
2. Candle source for gold and indices: an official API with a free demo key (OANDA practice or
   Capital.com demo: CFD candles for XAU, DE40, US100) behind a free Cloudflare Worker.

## Constitution impact
Principle II allows free third-party APIs called from the browser. A Cloudflare Worker is a
second free host; adopting it needs a MINOR amendment (1.2.0).
