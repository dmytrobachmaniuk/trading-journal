# Feature Specification: Screenshots Drawn from the Chart

**Feature Branch**: `006-generated-screenshots`

**Created**: 2026-11-05

**Status**: In progress

**Input**: "Спробуй доробити шоти там, де їх не вистачає у журналі (відтвори, де тобі зручно / доповни трейди)."

## Context

Of 79 trades, 28 lack at least one of the three screenshots (exit moment, idea on the higher
timeframe, idea on the entry timeframe). 9 of them carry a position from the broker sync; 19
(the Notion history) carry only RR and result, but have an exit screenshot that shows the
position tool.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Fill the empty slots from the chart (Priority: P1)
In Settings → Data the trader runs "Fill missing screenshots". For every trade that has a
position (entry and stop or take) and a pair, each empty slot gets a picture drawn from real
candles in the chart's light TradingView style:
- **Idea · entry TF**: the trade's timeframe, candles up to the open, the position box projected
  to the right over empty space, as it looked at entry.
- **Idea · higher TF**: the same moment one timeframe up (M5→M15, M15→H1, M30/H1→H4, H4→D1).
- **Exit moment**: the trade's timeframe, candles through the close and a little after.
Slots that already hold a screenshot are never touched. A drawn picture is marked as generated
and shows a small "drawn" tag so it is not mistaken for a real screenshot; it can be replaced by
pasting over it as usual.

**Acceptance**: after the run every trade with a position has three screenshots; the run lists
how many were drawn, skipped (no position, no candles) and failed; running it again draws nothing.

### User Story 2 - Complete old trades from their exit screenshot (Priority: P2)
For the Notion trades without a position, entry, stop, take and open/close time are read from the
existing exit screenshot (by Gemini in the app, or once by hand during this migration) and stored
on the trade; then Story 1 fills their slots. RR, result and money stay as they were: the
position only feeds the chart.

## Requirements *(mandatory)*

- **FR-001**: Pictures are drawn in the browser from the same chart code as the trade page
  (fixed 1600×900, light theme, position zones and price labels, the trade's saved drawings).
- **FR-002**: Only empty slots are written; existing screenshots are never overwritten.
- **FR-003**: A generated screenshot stores `generated: true` next to its image data.
- **FR-004**: Candles come from the configured source (Capital.com, Twelve Data); a trade whose
  candles cannot be loaded is skipped and reported, the run goes on.
- **FR-005**: Missing timeframe defaults to M15.

## Success Criteria

- **SC-001**: All 28 incomplete trades end with three screenshots.
- **SC-002**: No existing screenshot changes.
