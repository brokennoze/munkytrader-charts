# Project Structure & Architecture Guide

This document explains how **MunkyCharts V2** is organized, the architectural boundaries between layers, and the reusable patterns to follow when adding features or fixing bugs.

> **Note:** Legacy V1 has been archived to the git tag `archive/v1` and removed from the active source tree. V2 (`src/app/V2App.tsx`) is the sole active application.

## High-Level Architecture

Dependencies flow strictly downward from UI features to pure domain logic:

```mermaid
flowchart TD
    App["src/app/ (Workspace Shell)"] --> Features["src/features/ (Feature Modules)"]
    Features --> UI["src/components/ui/ (Reusable Primitives)"]
    Features --> Store["src/store/ (Zustand Slices)"]
    Features --> Engine["src/engine/ (Chart Adapter)"]
    Features --> Data["src/data/ (Market Data & Sockets)"]
    Store --> Storage["src/storage/ (Repository + Zod Schemas)"]
    Engine --> Domain["src/domain/ (Pure TS, Math, Geometry, Scripting)"]
    Data --> Domain
    Storage --> Domain
    Features --> Auth["src/auth/ (Firebase Auth & Guest Merge)"]
```

## Directory Layout

```text
.
├── .github/workflows/          # CI (ci.yml), dev preview (deploy-dev.yml), prod (deploy.yml)
├── docs/
│   └── PROJECT_STRUCTURE.md    # This document
├── functions/                  # Firebase Cloud Functions v2 (proxy, invite gate, alert cron)
├── scripts/                    # Admin utilities (e.g. invite.mjs)
└── src/
    ├── app/                    # V2 workspace shell, TopBar, StatusBar, ErrorBoundary, shortcuts
    ├── auth/                   # AuthProvider, LoginModal, AccountModal, Firebase client
    ├── components/
    │   ├── ui/                 # Shared Tailwind v4 design-system primitives
    │   └── watchlist/          # Reusable watchlist subcomponents (Screener, News, Dropdown, Cards)
    ├── data/                   # MarketDataClient, HistoryStore, SocketManager, tick merge, backoff
    ├── domain/                 # Pure TypeScript modules (NO React, NO DOM)
    │   ├── alerts/             # Alert rule schema & evaluator
    │   ├── drawings/           # Geometry, hit-testing, snapping, reducer, tool definitions
    │   ├── indicators/         # Built-in indicator registry, math, Zod input schemas
    │   └── scripting/          # TS transpilation, ta.* runtime, presets, SCRIPT_API_DTS, schemas
    ├── engine/                 # ChartAdapter interface & LightweightChartAdapter (LWC v5)
    ├── features/               # V2 feature modules
    │   ├── alerts/             # AlertBanner, AlertsPanel, soundLibrary
    │   ├── chart/              # ChartPane, ChartSettingsDialog, OverlayIndicatorsPrimitive, IndicatorSubPane
    │   ├── drawings/           # DrawingToolbar, DrawingsController, DrawingsPrimitive, ObjectTreePanel, DrawingPropertiesPanel
    │   ├── indicators/         # IndicatorPickerModal, IndicatorLegend, IndicatorPropertiesPanel, ScriptPropertiesPanel
    │   ├── layouts/            # MultiChartGrid, GridSelector, LayoutSelector, layoutHelpers
    │   ├── mobile/             # MobileShell responsive layout
    │   ├── scripting/          # ScriptEditorDrawer, ScriptDrawerToolbar, ScriptOutputPanel, ScriptRunner, executeScript, usePopoutWindow
    │   └── watchlist/          # V2 WatchlistSidebar (dropdown, favorite pills, sections, resize handle)
    ├── hooks/                  # Shared React hooks (useViewport, useLocalStorage, useDraggableDialog)
    ├── services/               # Legacy/auxiliary API helpers
    ├── storage/                # Versioned Zod schemas, migrations, Repository interface, LocalRepo, FirestoreRepo
    ├── store/                  # Zustand stores (ui, layout, drawings, watchlist) + repositoryContext
    ├── index.css               # Tailwind v4 entry + custom hover-reveal scrollbar styling
    └── main.tsx                # Entry point (renders V2App via RootEntry)
```

## Core Patterns

### 1. Pure Domain Layer (`src/domain/`)
- Zero React, DOM, or Firebase imports.
- All validation uses **Zod** schemas (`IndicatorStyleSchema`, `AlertRuleSchema`, `DrawingSchema`, `SavedScriptSchema`, etc.).
- Every domain module ships with colocated unit tests (`*.test.ts`).

### 2. Repository-Backed State (`src/storage/` + `src/store/`)
- UI components read/write through **Zustand** slices in `src/store/`.
- Stores persist via `getActiveRepository()` (`src/store/repositoryContext.ts`), which swaps transparently between:
  - `LocalRepo` (`localStorage`) for guest sessions
  - `FirestoreRepo` (`users/{uid}/...`) for signed-in invite-only accounts
- All persisted shapes live in `src/storage/schemas.ts` with schema versioning (`STORAGE_VERSION`) and migrations (`src/storage/migrations.ts`).

### 3. Reusable UI Primitive Hierarchy (`src/components/ui/`)
Build panels, modals, and forms from shared primitives instead of repeating raw HTML/inline styles:

| Category | Primitives |
| --- | --- |
| Actions & Menus | `Button`, `ToolbarButton`, `ContextMenu`, `SegmentedControl`, `FavoritePill` |
| Forms | `FormField`, `Label`, `Input`, `Select`, `Checkbox`, `Textarea` |
| Layout & Surfaces | `Panel`, `PanelHeader`, `SectionHeading`, `Dialog`, `ScrollArea`, `ResizeHandle` (+ `useResizablePane`) |
| Feedback & Display | `StatusBadge`, `StatusDot`, `Sparkline`, `Kbd`, `ShortcutRow` |

**Styling rule (`*.tailwind.ts` pattern):** Separate design/variant definitions from component logic. Place Tailwind class strings and variant maps in a colocated `<Component>.tailwind.ts` file (e.g., `Button.tailwind.ts`, `Panel.tailwind.ts`, `Dialog.tailwind.ts`) and compose them in `<Component>.tsx` using `cn()` from `src/components/ui/cn.ts`. Prefer Tailwind CSS v4 utility classes over inline `style={{ ... }}` objects; reserve inline `style` strictly for dynamic runtime values (e.g., user-selected swatch hex colors, dynamic pixel heights, or popup coordinates).

### 4. Built-in & Scripted Indicators Pipeline
Both built-in and custom scripted indicators live inside each pane's `indicators: IndicatorConfig[]` array (`src/storage/schemas.ts`):

1. **Adding a built-in indicator:** `IndicatorPickerModal` is a pure selector (no inline customization form). Clicking an indicator immediately adds it to the active pane with default inputs/styles.
2. **Adding a scripted indicator:** Clicking **Apply to Chart** in `ScriptEditorDrawer` validates and runs the script, then saves a `CUSTOM_SCRIPT_TYPE` (`'custom-script'`) `IndicatorConfig` entry containing `scriptCode`, `scriptName`, and discovered `inputs`.
3. **Live rendering:** `ChartPane` computes both built-in indicators (`computeIndicator`) and enabled script indicators (`runScriptSync`) inside a reactive `useMemo` keyed on `[indicators, scriptIndicators, candles, normalizedSymbol, timeframe]`. Overlay series feed straight into `OverlayIndicatorsPrimitive`, so charts recalculate automatically on live ticks and timeframe/symbol switches.
4. **Editing per chart:** Both built-in and scripted indicators appear in the **Layers outliner** (`ObjectTreePanel`). Selecting an entry opens its floating inspector:
   - Built-in → `IndicatorPropertiesPanel`
   - Custom script → `ScriptPropertiesPanel` (dynamically discovers `input.number`, `input.boolean`, `input.string` from the script)
   - Drawings → `DrawingPropertiesPanel`
5. **Cross-chart reuse:** Because indicators and scripts are stored in `pane.indicators`, **Apply all indicators to all charts** and saved **Layout Templates** carry them along automatically.

### 5. Pop-Out Windows via React Portals (`usePopoutWindow`)
`src/features/scripting/usePopoutWindow.ts` detaches UI into a separate browser popup window using `window.open` + `createPortal`:
- Clones active `<style>` and `<link rel="stylesheet">` tags from the opener document into the popup.
- Keeps the component mounted in the main React tree so live candles, unsaved drafts, and state stay synchronized with zero serialization overhead.
- Automatically docks back if the user closes the popup window (`beforeunload` / `pagehide`).

### 6. Sandboxed Scripting
- Transpilation uses `sucrase` (`src/domain/scripting/transpile.ts`) and rejects `import` statements and oversized scripts.
- Execution (`src/features/scripting/executeScript.ts`) shadows dangerous globals (`fetch`, `window`, `document`, etc.) and enforces plot/shape/alert/log caps.
- `SCRIPT_API_DTS` powers full TypeScript IntelliSense inside Monaco.
- Starter templates live in `src/domain/scripting/presets.ts`, starting with the heavily commented **Simple EMA (Starter)** and **EMA Ribbon (Multi-Line)** examples.

### 7. Layout Templates vs. Chart Count
- **GridSelector** controls only the grid dimensions (`1×1`, `1×2`, `2×1`, `2×2`, etc.).
- **LayoutSelector** manages named **Layout Templates** (panes, symbols, timeframes, chart styles, indicators, and scripts). Loading a template never binds auto-save to it — overwriting an existing template always requires clicking its explicit **Save** button or **Save as new template…**.

## Watchlists & Favorites
- Favorite watchlists and layout templates share the reusable `FavoritePill` component (right-click for 16 color swatches, 12 emojis, text mode, or removal).
- Watchlists support TradingView-style collapsible accordion sections delimited by `###Section Name` entries inside the `symbols` array, managed via right-click `ContextMenu`.
- `hydrateWatchlists()` auto-seeds the 30-pair **Crypto** watchlist once via `CRYPTO_SEED_WATCHLIST_ID`.

## Quality & Conventions

- **Lint:** `npm run lint` (`oxlint`) must pass with **0 warnings and 0 errors**. Keep React hooks clean (avoid `setState` inside `useEffect` and impure calls like `Date.now()` inside `useMemo`), and keep non-component exports in separate helper files to satisfy `react(only-export-components)`.
- **Tests:** `npm test` runs root Vitest (`src/**/*.test.ts`, excluding `functions/**`). Cloud Functions tests run separately via `npm --prefix functions test`.
- **Build:** `npm run build` runs `tsc -b && vite build`. Vendor chunks are split in `vite.config.ts` (`vendor-firebase`, `vendor-charts`, `vendor-sucrase`, `vendor-react`, `vendor-zod`, `vendor-lucide`).
- **Windows git note:** Commits/pushes and `npm install` work cleanly outside restricted sandboxes; CI runs on Node 24.
