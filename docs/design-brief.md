# Design brief for Claude Design: Space trading journal

Paste everything below the line into Claude Design.

---

I need a complete, well-reasoned **design system and screen designs** for **Space**, a personal trading journal web app (PWA). Please return a design I can hand to a developer as precise instructions: tokens, components with their states, and layouts for every screen at phone (375 px) and desktop (1280 px), in light and dark themes.

## Who uses it and how

- One person: a prop-firm trader (currently a Funding Pips $5,000 challenge) trading 3–4 instruments: EURUSD, XAU (gold), GER40, US100. Risk is usually 1% per trade; results are measured in R (risk multiples) and percent.
- About 5–15 trades a month, ~80 trades so far. They log each trade right after closing it, often on the phone, sometimes on desktop with TradingView open next to it.
- Daily loop: open the app → add a trade (pair, Long/Short, Win/Lose/BE, RR, risk, entry timeframe, open/close dates, up to 3 TradingView screenshots pasted from the clipboard) → glance at this month's result. Weekly: look at the dashboard (equity curve, win ratio, profit by month/pair).
- Speed is the reason this app exists: the trader left Notion because it lagged. The UI must feel instant and calm, never busy.

## Data (what each screen shows)

- **Trade**: auto number (#1…N by date), account, pair, direction (Long/Short), result (Win/Lose/BE), RR (e.g. +1.82, −1, 0), risk % (default 1), entry TF (M5, M15, M30, H1, H4, D1), open date, close date (optional, dates only, no times), 3 screenshot slots: **Exit moment**, **Idea · higher TF**, **Idea · entry TF**. Derived: profit % (= RR × risk), profit $ (from account equity), days in position.
- **Account**: name, status (Not started / Ongoing / Live / Waiting payment / Archive), starting equity, default risk, payouts (date + amount). Derived: balance, W/L/BE, win ratio, profit, max drawdown.
- **Dashboard metrics**: total trades, win ratio (BE excluded), net profit % and $, average per month, average winning RR, max drawdown, average days in position. Charts: equity curve by trade, profit by month, by pair, Long vs Short, results count, calendar of trading days coloured by daily result.
- **Settings**: pair list (watchlist flag, hidden flag, group Forex/Metals/Indices), entry TF list, JSON export, theme, sign out.

## Screens and flows to design

1. **Journal** (home). Filters: period (All / This week / This month / This quarter / Custom range), account, pair, direction, result. Grouping: by month (default) or by account. **Only the newest month is expanded by default**; older months show a compact header with count and total and expand on tap. A summary of the current selection (net %, win ratio, trades, W·L·BE). Each trade row must be scannable in under a second: number, pair, direction, result, profit %, RR, date. Primary action: New trade (always reachable, thumb-friendly on phone).
2. **Trade** (new and edit are the same screen). **There is no Save button: every change autosaves**, with a quiet status ("Saved", "Saved offline · will sync", or what is missing, e.g. "Enter RR to save"). A new trade is created on its first valid state. Fast input matters most: pair from watchlist in one tap, Long/Short and Win/Lose/BE as big toggles, RR numeric with sign handled by result, dates. **Screenshots: the user clicks a slot to select it, then presses Ctrl+V and the image goes into that slot**; each slot also has Upload, and when filled View (full-screen viewer with prev/next), Replace, Remove; drag-and-drop works. Design the selected-slot state so it is obvious where a paste will land. Delete trade is available but out of the way.
3. **Dashboard**: the metrics and charts above, with account and period filters. Clear hierarchy: the 2–3 numbers that matter most first, details after.
4. **Accounts**: list (Relevant = not archived; and a By status board) and an account page (balance, profit, W/L/BE, payouts list with add/remove, its trades, bulk move of trades without an account).
5. **Settings**: lists editor, export, theme.
6. **Sign-in**: one "Sign in with Google" button.
7. Empty, loading, offline and error states for the above.

## What is wrong with the current UI (please fix, do not iterate on it)

- Everything has the same weight: every block is a rounded card with the same shadow, every control is a pill, so the page reads as an even "mush" with no hierarchy and no rhythm.
- Too many pills and badges in one row (direction, result, profit, RR all as coloured chips) — colour stops carrying meaning.
- Filters take two rows and look like the content.
- Month blocks, summary tiles and trade rows look alike; it is hard to tell structure from data.
- The trade screen is a long form; the important outcome (result, profit) and the screenshots compete with the inputs.

## Direction and constraints

- **Original, friendly, rounded, calm** — but grown-up, not childish. It must **not look like Notion** (no document page, no property table, no Notion palette or typography).
- A **real design system**: colour tokens with semantic roles (surface levels, text levels, accent, profit / loss / break-even, warning, focus), a type scale (with tabular numbers for all figures), spacing scale, radius scale (when to use which), elevation levels (when a surface may lift), border vs shadow rules, iconography (simple 2 px line icons), motion (short, subtle, respects reduced motion).
- **Profit / loss colour must stay meaningful**: reserve green/red for money outcomes; do not reuse them for decoration.
- **Density**: comfortable on phone, denser tables/lists allowed on desktop.
- **Accessibility**: WCAG AA contrast in both themes, tap targets ≥ 40 px, visible focus, keyboard support for slot selection and paste.
- **Tech**: plain HTML + CSS custom properties + vanilla JS, no UI framework, no build step; charts are hand-drawn SVG. Fonts: one web font at most (rounded sans, e.g. Nunito, or suggest better), system fallback. The app is a PWA; on phone navigation is a bottom bar.
- **Performance**: no heavy effects (no large blurs on scroll areas, no big images); the journal must render 500 trades smoothly.

## Deliverables I need back

1. **Tokens** as CSS custom properties for light and dark (`:root` and `[data-theme="dark"]`), with names and intended use.
2. **Component specs** with anatomy, sizes and states (default, hover, active, focus, disabled, selected, loading): buttons (primary / secondary / quiet / danger), segmented control, toggle chips, select, number and date inputs, filter bar, trade row, month group header (open / collapsed), summary stat, KPI tile, chart card, screenshot slot (empty / selected / filled / loading / drag-over), autosave status, toast, empty state, account card, bottom bar and side navigation, full-screen image viewer.
3. **Screen layouts** for Journal, Trade (new and filled), Dashboard, Accounts list, Account page, Settings, Sign-in — at 375 px and 1280 px, light and dark — with real-looking data (EURUSD / XAU / GER40 / US100, RR like +1.82, −1, 0, profit like +12.02%, balance $5,601.00).
4. A short **rules page**: when to use a card vs a plain section, when a pill is allowed, how colour encodes outcomes, spacing rhythm between sections.
5. Example **HTML structure** (class names) for the trade row, month group, screenshot slot and filter bar, so the developer can map the design 1:1.
