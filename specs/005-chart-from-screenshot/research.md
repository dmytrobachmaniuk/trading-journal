# Research: 005

Source: background research run on 2026-11-04 (curl checks of CORS headers where marked).

| Source | CORS | Free plan |
|---|---|---|
| Twelve Data | yes (checked) | 8 req/min, 800/day, 5000 bars/request; EUR/USD yes; DAX index needs paid Grow; NDX not listed; XAU/USD "trial symbol", unconfirmed |
| Massive (Polygon) | yes (checked) | forex minute bars ~2 years, end-of-day delayed; gold/index CFDs unconfirmed |
| Finnhub | yes | candles appear paid (2026) |
| Alpha Vantage | — | FX intraday premium |
| Dukascopy bi5 | no (checked) | EURUSD, XAUUSD, DEU.IDX, USA100.IDX, years of history; LZMA files; 429/503 seen |
| Yahoo chart v8 | no (checked) | EURUSD=X, GC=F, ^GDAXI, ^NDX; 1m 30 d, 5m/15m 60 d, 1h ~730 d (unofficial) |
| Cloudflare Workers | — | 100k req/day, 10 ms CPU, 50 subrequests per call |

Lightweight Charts 5.2.1 (2026-08-12), 61.6 KB gzip; plugin examples:
https://tradingview.github.io/lightweight-charts/plugin-examples/

Gemini: https://aistudio.google.com/docs/pricing, https://aistudio.google.com/docs/rate-limits,
https://aistudio.google.com/docs/structured-output. Free tier data may be used by Google to
improve products.
