# Notes for feature 002: autofill and per-day chart (not yet specified)

Collected 2026-11-04 so that `/speckit-specify` for 002 starts from facts.

## What is possible for free

| Idea | Free? | Verdict |
|---|---|---|
| Pine Script calls Gemini / our app directly | — | Impossible: Pine Script has no HTTP access. |
| TradingView alert → webhook → journal | No | Webhooks need a paid TradingView plan (Essential or higher, plus 2FA) and a server endpoint. Violates Principle II. |
| Gemini reads the pasted TradingView screenshot and fills the form | Yes | Recommended. Free Gemini Flash tier, key stored in the owner's browser. The position tool on the chart shows symbol, timeframe, entry/stop/target (→ RR, direction) and the date axis. Owner confirms before saving. |
| Import broker trade history (CSV/HTML export) and match/create trades | Yes | Recommended second step. FundingPips runs on MT5, cTrader, Match-Trader and TradeLocker; each can export closed positions. Gives exact dates, pair, direction, result. Needs to know which platform the owner uses. |
| Live link to the broker account | Partly | cTrader Open API is free but needs OAuth app registration; Match-Trader has no public trader API. Not worth it before the CSV import. |
| Per-day chart with the position drawn | Partly | TradingView's open-source Lightweight Charts can draw candles and the position, but a free CORS-friendly intraday data source for GER40 / XAU / EURUSD is the open problem. Revisit after autofill. |

## Sources

- FundingPips platforms: financemagnates.com (trade copier, July 2026), fxnewsgroup.com (platform migration)
- TradingView webhooks need paid plans: crosstrade.io "Which TradingView plan do you need for webhook alerts"
- Gemini free tier: limits are shown per model in AI Studio; third-party reports of cuts in Dec 2025, so verify before relying on numbers
