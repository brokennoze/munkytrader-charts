# MunkyCharts V2

A modular financial charting, technical analysis, and TypeScript scripting web application built with **React 19**, **TypeScript**, **Vite**, **TradingView Lightweight Charts v5**, **Monaco Editor**, and **Firebase**.

## Architecture

```text
src/
  domain/     Pure TypeScript models, Zod schemas, timeframes, drawings geometry/hit-test, indicators, alerts (no React)
  engine/     ChartAdapter over Lightweight Charts v5, series management, drawing primitives, coordinate helpers
  data/       MarketDataClient (/api proxy), HistoryStore with scroll-back pagination, SocketManager, race-safe loaders
  features/   Feature UI modules (chart, drawings, indicators, scripting, watchlist, layouts, alerts, mobile)
  storage/    Versioned persistence + migrations behind Repository (LocalRepo for guests, FirestoreRepo for accounts)
  store/      Zustand state slices (UI, layout, drawings, indicators, alerts, watchlist)
  auth/       Firebase AuthProvider, invite-only sign-in modal, account management, guest-to-account merge
functions/    Firebase Cloud Functions v2 (market data proxy `/api/**`, Identity Platform `beforeUserCreated`, scheduled `evaluateAlerts`)
```

## Local Development

```bash
npm install
cp .env.example .env.local   # Optional: leave blank to run in guest mode
npm run dev
```

- **Legacy fallback**: append `?legacy=1` to the URL to load the V1 canvas application for side-by-side comparison.
- **Firebase Emulator Suite**: run Auth, Firestore, and Functions locally with `firebase emulators:start` (build functions first via `npm --prefix functions run build`).
- **Quality checks**:
  - `npm test` — Run client Vitest unit tests
  - `npm run lint` — Run `oxlint` (zero warnings)
  - `npm run build` — Type-check (`tsc -b`) and build the production bundle into `dist/`
  - `npm --prefix functions test` / `npm --prefix functions run build` — Test and build Cloud Functions

## Invite-Only Setup & Secrets

MunkyCharts V2 uses open guest mode (`localStorage`) plus **invite-only accounts** enforced server-side via **Firebase Authentication with Identity Platform** and Firestore Security Rules (`firestore.rules`):

1. Upgrade Firebase Auth to **Identity Platform** and deploy `beforeUserCreated` (`firebase deploy --only functions,firestore:rules`).
2. Invite users (or revoke access) using the Admin SDK script:
   ```bash
   node scripts/invite.mjs friend@example.com --role member
   node scripts/invite.mjs owner@example.com --role owner
   node scripts/invite.mjs friend@example.com --revoke
   ```
3. Store third-party market data vendor credentials in **Google Cloud Secret Manager** (never in `.env` or client bundles):
   ```bash
   firebase functions:secrets:set VENDOR_API_KEY
   ```

## Attribution & Disclaimer

- Charting engine powered by [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/) (Apache-2.0 License). Copyright © TradingView, Inc.
- **Not financial advice**: MunkyCharts is provided for informational and educational purposes only. Market data may be delayed or incomplete, and nothing in this application constitutes financial, investment, or trading advice.
