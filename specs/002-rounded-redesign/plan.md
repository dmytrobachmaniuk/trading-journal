# Implementation Plan: Rounded Redesign

**Branch**: `002-rounded-redesign` | **Date**: 2026-11-04 | **Spec**: [spec.md](spec.md)

## Summary

Replace the Notion-like stylesheet with an original rounded design system and adjust the markup
of the shell, journal, trade page, dashboard and accounts to match. Remove the Notion importer.
No data or logic changes; `calc.js` is untouched.

## Technical Context

**Language/Version**: unchanged (ES modules, no build) · **New dependency**: Nunito variable
font from Google Fonts (~35 KB woff2, latin subset) · **Storage**: unchanged ·
**Testing**: `node --test` + visual check in the browser · **Performance**: unchanged targets.

## Design system

- Tokens: `--bg` lavender-tinted (light `#f3f2f8`, dark `#14131b`), `--card` white / `#1e1c28`,
  `--ink` `#25223a` / `#ecebf5`, `--accent` violet `#6b5cf0` / `#9d92ff`, `--pos` mint
  `#1fa57a`, `--neg` coral `#ef6a5b`, `--be` sand `#b39a6b`, each with a `-soft` tint.
- Radii: `--r-xl 28px` (blocks), `--r-lg 22px` (cards), `--r-md 16px` (tiles, inputs areas),
  pill `999px` (buttons, chips, filters).
- Elevation: two soft shadows (`--sh-1` rest, `--sh-2` hover/floating); no borders between
  surfaces, only on inputs in focus.
- Type: `ui-rounded, "Nunito", system-ui`; numbers tabular.

## Constitution Check

| Principle | Status |
|---|---|
| I. Speed | PASS — CSS only plus one font file (< 50 KB), cached by the service worker |
| II. Free tier | PASS — unchanged |
| III. Owner-only | PASS — unchanged |
| IV. Derive | PASS — unchanged |
| V. Plain platform | PASS — removes the importer (less code) |

## Project Structure

Touched: `app/app.css` (rewrite), `app/index.html` (font), `app/sw.js` (font hosts, file list),
`app/js/main.js` (floating nav), `app/js/views/{journal,trade,stats,accounts,settings}.js`,
`app/js/charts.js`. Removed: `app/js/notion.js`, `tests/notion.test.js`,
`specs/001-journal-core/contracts/notion-import.md`.
