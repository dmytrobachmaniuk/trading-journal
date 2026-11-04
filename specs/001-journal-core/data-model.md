# Data Model: Trading Journal Core

All documents live under `users/<uid>/`. Field names are short camelCase. Dates are ISO
strings `YYYY-MM-DD` (no times, per the owner). Money in USD, percents as numbers
(`1` = 1%).

## accounts/{accountId}

| Field | Type | Rules |
|---|---|---|
| name | string | required, 1–60 chars |
| status | string | one of `notStarted`, `ongoing`, `live`, `waitingPayment`, `archive` |
| startEquity | number | > 0 |
| risk | number | default risk percent for new trades, 0 < risk ≤ 10 |
| payouts | array of `{date, amount}` | amount > 0; kept inline (few per account) |
| createdAt | number | epoch ms |

Derived (never stored): balance = startEquity + Σ trade.profitMoney − Σ payouts.amount;
W/L/BE counts; profit %.

"Relevant" view = every status except `archive`.

## trades/{tradeId}

| Field | Type | Rules |
|---|---|---|
| accountId | string \| null | null allowed (imported trades without account) |
| pair | string \| null | name from `config/lists.pairs` |
| dir | string | `long` \| `short` |
| result | string | `win` \| `lose` \| `be` |
| rr | number | win > 0, lose ≤ 0, be any small number |
| risk | number | percent, 0 < risk ≤ 10 |
| tf | string \| null | from `config/lists.tfs` |
| open | string | `YYYY-MM-DD`, required |
| close | string \| null | `YYYY-MM-DD` ≥ open; null = same day |
| shots | object | `{exit?: true, htf?: true, ltf?: true}` — which slots have an image |
| createdAt | number | epoch ms, tie-breaker for numbering |
| src | string? | `notion:<pageId>` for imported trades |

Derived (never stored):
- `n` — position after sorting all trades by (`open`, `createdAt`), starting at 1.
- `profitPct` = rr × risk.
- `profitMoney` = profitPct / 100 × account.startEquity (0 when no account).
- `days` = close − open in days (0 when close is null).

Validation: `close < open` rejected; `rr` sign must match `result` for win/lose (warn, not
block, for be).

Imported trade IDs are `n_<notionPageId>` so re-import overwrites.

## shots/{tradeId}_{slot}

| Field | Type | Rules |
|---|---|---|
| tradeId | string | parent trade |
| slot | string | `exit` \| `htf` \| `ltf` |
| data | string | `data:image/webp;base64,…`, ≤ 900 KB |
| w, h | number | pixel size |

Read only when a trade is opened. Deleted together with the trade or when the slot is
cleared.

## config/lists

| Field | Type |
|---|---|
| pairs | array of `{name, group, watch, hidden}` |
| tfs | array of string |

Defaults on first sign-in: pairs EURUSD (Forex, watch), XAU (Metals, watch), GER40 (Indices,
watch), US100 (Indices, watch); tfs `M5, M15, M30, H1, H4, D1`.

## Statistics (pure functions over a filtered trade list)

- winRatio = wins ÷ (wins + losses); BE excluded (Notion: 21 ÷ 45 = 47%).
- avgWinRR = mean rr of wins.
- netPct = Σ profitPct; netMoney = Σ profitMoney.
- avgPerMonth = netPct ÷ number of calendar months from first to last trade in the range.
- avgDays = mean days.
- maxDD = largest drop from a running peak of the cumulative profitPct curve (starting at 0).
- byMonth, byPair, byDir: Σ profitPct and counts per key.
- byDay: Σ profitPct per open date (calendar).
