# Equity Sim

[![CI](https://github.com/rylub/equity-sim/actions/workflows/ci.yml/badge.svg)](https://github.com/rylub/equity-sim/actions/workflows/ci.yml)

**What's your startup equity actually worth?** Model a company from founding through SAFEs and priced rounds, watch ownership dilute, then pick a sale price and see exactly who gets paid what.

**[Live demo →](LIVE_URL)**

Most people with startup equity know their *percentage* but not what it pays. Liquidation preferences, participation and seniority can mean founders who own 48% of the company take home 18% of a sale. This tool makes that visible.

![Exit waterfall: founders owning 48% take home 18.4% of a $40M sale under 2x participating preferences](docs/screenshots/exit.png)

| Cap table by round | Dilution across rounds |
|---|---|
| ![Cap table](docs/screenshots/cap-table.png) | ![Dilution chart](docs/screenshots/dilution.png) |

## Features

- **Cap table by stage:** founders, option pool, post-money SAFEs (cap and/or discount) and priced rounds, with price per share, pre/post-money and the change in ownership at every round
- **SAFE conversion that matches the YC post-money SAFE:** checked share-for-share against YC's published worked example (see Quality)
- **Option pool shuffle:** pool top-ups are modeled in the pre-money, so you can see who actually pays for them
- **Dilution chart:** ownership of every holder across every stage
- **Exit waterfall:** 1x–3x liquidation preferences, participating vs non-participating, pari passu vs stacked seniority. Each non-participating investor decides whether converting to common pays more
- **Payout curve:** every holder's payout across exits from $1M to $10B, which shows where preferences stop mattering
- **Learn mode:** plain-English definitions on hover for every term
- **Shareable scenarios:** the whole setup, including the sale price, is saved in the URL
- **Light and dark themes, phone-friendly layout, full keyboard navigation**

## Quality

The math lives in a pure, framework-free engine (`src/engine/`), tested separately from the UI. CI runs everything on every push.

**67 unit tests (Vitest)**
- **Known answers from a published source:** YC's *Post-Money Safe User Guide*, Appendix II, Example 1. The app reproduces YC's SAFE conversion share counts exactly (588,235 and 1,176,470 shares), the $1.1144 Series A price, the 10% post-closing pool and the founders' 51.54%. Writing this test exposed a real modeling bug (below).
- **Property-based invariants over 200 seeded random scenarios × 40 exit values:**
  - payouts always sum exactly to the exit value
  - no holder ever receives a negative amount
  - common holders never get *less* when the company sells for *more*
  - ownership sums to 100% at every stage
  - no investor would do better by switching between taking its preference and converting
- **Hand-calculated cases** for each concept: pool shuffle, cap vs discount conversion, conversion thresholds, participation, stacked vs pari passu
- **Validation tests** for impossible inputs, and **round-trip tests** for share links (including non-ASCII names and corrupted links)

**21 end-to-end tests (Playwright, against the production build)**
- User flows: editing rounds, invalid input and recovery, exit payouts at known values, share links reproduced in a fresh browser
- Layout regressions: page scrolling, full-width layout, no sideways scrolling on a phone
- Keyboard navigation and theme persistence
- **Automated accessibility checks (axe-core)** on every view in light and dark mode

**Bugs found and pinned with regression tests**

| Bug | How it was found |
|---|---|
| SAFE holders weren't diluted by the Series A option pool increase, so they got ~17% too many shares | Known-answer test against YC's published example |
| Unconverted SAFEs were paid ahead of every preferred round; the YC SAFE puts them on par with preferred | Reviewing the waterfall against the SAFE's terms |
| Axis labels lost zeros (`$100M` rendered as `$1M`) | Visual QA of the charts |
| White text on blue failed contrast in dark mode (3.4:1, needs 4.5:1) | axe-core in the e2e suite |
| A nested scroll panel trapped the page so lower rounds were unreachable | User report, now an e2e test |
| One property test had a bound so loose it could never fail | Test review; replaced with a strict bound |

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests
npm run test:e2e     # browser tests (first run: npx playwright install chromium)
npm run test:all     # typecheck + unit + e2e
npm run screenshots  # regenerate the README images
```

## Tech

React 18, TypeScript (strict), Vite, Recharts. Vitest, Playwright, axe-core. GitHub Actions CI. No backend.

## Simplifying assumptions

The option pool is treated as fully granted at exit, with strike prices ignored. SAFEs are post-money SAFEs (cap and/or discount) and convert into the preferred terms of the round they convert in. Each investor decides on its own whether to convert. There is no debt, fees, pro rata rights, participation caps or anti-dilution.

*Educational tool, not legal or investment advice.*
