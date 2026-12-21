# MunkyCharts V2

A modular financial charting, technical analysis, and TypeScript indicator scripting web application built with **React 19**, **TypeScript**, **Vite 8**, **Tailwind CSS v4**, **TradingView Lightweight Charts v5**, **Monaco Editor**, **Zustand**, **Zod**, and **Firebase**.

> For a detailed breakdown of the directory layout, architectural layers, and reusable patterns, see [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md).

## Features

- **Multi-chart workspace**: `1×1`–`3×3` grid selector (`GridSelector`), named **Layout Templates** with favorites, right-click context actions (`Apply all indicators / interval / instrument / style to all charts`, left/right style copy), and per-pane appearance settings (cog at bottom-right axis intersection).
- **Watchlists, Screener & News**: Resizable right aside with adaptive header, multiple watchlists via dropdown, colored/emoji favorite pills (right-click 16-color + emoji picker), collapsible TradingView-style `###` sections, click-to-inspect symbol detail card, and bottom icon switcher. Auto-seeds a 30-pair **Crypto** watchlist on first run.
- **Indicators & Outliner**: Pure indicator selector with **Built-in / Favorites / Scripts** tabs and right-click favorites. Added indicators appear alongside drawings in the **Layers outliner** (`ObjectTreePanel`), where selecting an instance opens a per-chart inspector (`IndicatorPropertiesPanel` / `ScriptPropertiesPanel`).
- **TypeScript Script Editor**: Sandboxed Monaco editor with full `SCRIPT_API_DTS` autocomplete, commented starter templates (**Simple EMA**, **EMA Ribbon**, Crossover, RSI, Bollinger), **Pop out / Dock** separate window via React portal, and **Apply to Chart** (persists in pane indicators, auto-discovers `input.*()` settings in the outliner, and live-updates with ticks and timeframe changes).
- **Drawing tools**: Lines, shapes, hit-testing, magnet snapping, undo/redo, lock/hide, and floating properties inspector.
- **Alerts & Auth**: Live alert evaluation with toast banner and sounds, guest mode (`localStorage`), and invite-only Firebase accounts (`FirestoreRepo` + guest-to-account migration).
- **Mobile shell**: Responsive mobile layout automatically selected on small viewports.

## Quick Start

```bash
npm install
cp .env.example .env.local   # Optional: leave blank to run in guest mode
npm run dev
```

- **Local URL**: http://localhost:5173/
- **Archived V1**: preserved in git tag `archive/v1` (`git show archive/v1:src/App.tsx`).
- **Firebase Emulator Suite**: run Auth, Firestore, and Functions locally with `firebase emulators:start` (build functions first via `npm --prefix functions run build`).

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start local Vite dev server |
| `npm run lint` | Run `oxlint` (target: 0 warnings, 0 errors) |
| `npm test` | Run client Vitest unit tests (`src/`) |
| `npm run build` | Type-check (`tsc -b`) and build production bundle into `dist/` |
| `npm run preview` | Preview the built `dist/` bundle locally |
| `npm run storybook` | Launch Storybook component workbench on port 6006 |
| `npm run build-storybook` | Build static Storybook site into `storybook-static/` |
| `npm --prefix functions test` | Run Cloud Functions unit tests |
| `npm --prefix functions run build` | Compile Cloud Functions (`functions/lib/`) |

## Branching & CI/CD

Three GitHub Actions workflows (Node 24) automate checks and Firebase deployments:

| Workflow | Trigger | Purpose |
| --- | --- | --- |
| `.github/workflows/ci.yml` | PRs & pushes to `main` / `dev` | Runs lint, tests, and build |
| `.github/workflows/deploy-dev.yml` | Pushes to `dev` | Deploys Firebase Hosting `dev` preview channel (30-day expiry, `DEV` badge) |
| `.github/workflows/deploy.yml` | Pushes to `main` | Deploys production Firebase Hosting, Firestore rules, and Cloud Functions |

## Invite-Only Setup & Secrets

MunkyCharts V2 supports open guest mode (`localStorage`) plus **invite-only accounts** enforced server-side via **Firebase Authentication with Identity Platform** and `firestore.rules`:

1. Upgrade Firebase Auth to **Identity Platform** and deploy `beforeUserCreated`:
   ```bash
   firebase deploy --only functions,firestore:rules
   ```
2. Invite users or revoke access with the Admin SDK script:
   ```bash
   node scripts/invite.mjs friend@example.com --role member
   node scripts/invite.mjs owner@example.com --role owner
   node scripts/invite.mjs friend@example.com --revoke
   ```
3. Store third-party vendor API keys in **Google Cloud Secret Manager** (never in `.env` or client bundles):
   ```bash
   firebase functions:secrets:set VENDOR_API_KEY
   ```

## Attribution & Disclaimer

- Charting engine powered by [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/) (Apache-2.0 License). Copyright © TradingView, Inc.
- **Not financial advice**: MunkyCharts is provided for informational and educational purposes only. Market data may be delayed or incomplete, and nothing in this application constitutes financial, investment, or trading advice.
