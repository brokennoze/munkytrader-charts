# MunkyCharts

A high-performance, browser-based financial charting, technical analysis, Pine-style scripting, and paper trading application built with **React 19**, **TypeScript**, **HTML5 Canvas**, and **Vite**.

## Features

- **Interactive HTML5 Canvas Charting**:
  - Candlestick, Hollow Candles, Line, Area, Heikin-Ashi, and Baseline chart types.
  - Smooth cursor-anchored mouse wheel zoom, middle-mouse / left-drag panning, `Shift+Drag` quick measure, and Y-axis / X-axis drag & double-click auto-fit.
  - **Volume Profile Visible Range (VPVR)** with Point of Control (POC) & 70% Value Area (VAH/VAL), **Session High/Low**, **Session Shading**, **Candlestick Pattern Recognition**, and **Bar Replay Mode** (`1x`–`10x`).
  - **Chart Settings** dialog (`⚙`) for custom bull/bear colors, gridlines, live price label, and candle-close countdown toggles.
- **Indicators & Pine-Style Scripting Engine**:
  - Multi-instance **SMA**, **EMA**, **Bollinger Bands**, **VWAP**, **RSI (14)**, and **MACD (12, 26, 9)** with per-instance **Inputs** (`Period`, `Source`, `StdDev`, `Offset`) and **Style** (`Color`, `Line Width`, `Line Style`, `Opacity`) in the **Layers** panel.
  - **28+ Built-in Pine Script Indicators & Strategies** (`ta.sma`, `ta.ema`, `ta.rsi`, `ta.bb`, `ta.macd`, `ta.atr`, `ta.vwap`, `hline`, `crossover`, `crossunder`) supporting both `overlay=true` (main chart) and `overlay=false` (stacked lower sub-panes), plus a resizable **Pine Editor & Strategy Tester** drawer.
- **Drawing Tools & Alerts**:
  - Grouped left drawing toolbar with favorites, quick-search (`/`), OHLC magnet (`Alt+W` / `Ctrl`), and **3-tab Drawing Settings** (`Style`, `Coordinates`, `Alerts` for crossing/entering/exiting).
- **Live Watchlist, Screener & Paper Trading**:
  - Live **Coinbase WebSocket** streaming for crypto + **Yahoo Finance** delayed feed for stocks/ETFs/forex (with deterministic fallback) and green/orange/red stream status LEDs.
  - **List**, **Heatmap**, **Correlation Matrix**, **Screener**, and **News & Economic Calendar** views, plus JSON import/export.
  - **Paper Trading** with Market/Limit/Stop orders, TP/SL brackets, Trailing Stops, 50% Partial Close, Breakeven, DOM ladder, Strategy Tester & Optimizer, and CSV trade journal export.

## Getting Started

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start the Vite development server
- `npm run build` — Type-check (`tsc -b`) and build production bundle into `dist/`
- `npm run lint` — Run `oxlint` across `src/`
- `npm test` — Run the **Vitest** test suite (`43` tests across `5` files)

## Deployment (Firebase Hosting)

`firebase.json` is pre-configured for SPA routing and asset caching:

```bash
npm run build
firebase deploy --only hosting
```
