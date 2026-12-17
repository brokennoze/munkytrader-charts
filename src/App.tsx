import { useCallback, useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Undo2, Redo2, Activity, Code2, LayoutGrid, Layers, Bell, Search, Play, Eye, EyeOff, Lock, Unlock, Trash2 } from 'lucide-react';
import { marketApi } from './services/marketApi';
import type { PriceAlert, Timeframe, WatchlistItem } from './types/market';
import type { DrawingObject, DrawingToolType } from './stubs/drawings';
import { DEFAULT_INDICATORS, computeSMA, type IndicatorConfig } from './stubs/indicators';
import {
  evaluateScriptStub,
  SAMPLE_SCRIPT_STUB,
  type ScriptEvaluationResult,
  type ScriptTrigger,
} from './stubs/scripting';
import { ChartPane, type ChartPaneConfig, type ScriptPlotData } from './components/ChartPane';
import type { ChartType } from './components/CandlestickChart';
import { WatchlistSidebar } from './components/WatchlistSidebar';
import { DrawingToolbar } from './components/DrawingToolbar';
import './App.css';

const TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '1H', '4H', '1D'];
const DEFAULT_VISIBLE_COUNT = 60;
const MAX_CHARTS = 9;
const DRAWINGS_STORAGE_KEY = 'chartview_drawings_v1';
const ALERTS_STORAGE_KEY = 'chartview_alerts_v1';
const SCRIPTS_STORAGE_KEY = 'chartview_scripts_v1';
const SCRIPT_DRAWER_HEIGHT_KEY = 'chartview_script_drawer_height_v1';
const LAYOUTS_STORAGE_KEY = 'chartview_layouts_v1';

type IndicatorItem = IndicatorConfig & { lineWidth?: number };
interface SavedLayout {
  id: string;
  name: string;
  panes: ChartPaneConfig[];
  chartType: ChartType;
  indicators: IndicatorItem[];
  savedAt: string;
  isPreset?: boolean;
}

const BUILTIN_LAYOUT_PRESETS: SavedLayout[] = [
  {
    id: 'preset-single-clean',
    name: 'Single Clean',
    panes: [{ id: 'pane-1', symbol: 'BTCUSD', timeframe: '1H', visibleCount: DEFAULT_VISIBLE_COUNT }],
    chartType: 'candlestick',
    indicators: DEFAULT_INDICATORS.map((ind) => ({ ...ind, enabled: false, lineWidth: 1.5 })),
    savedAt: 'Preset',
    isPreset: true,
  },
  {
    id: 'preset-2x2-multi',
    name: '2x2 Multi-Market',
    panes: [
      { id: 'pane-1', symbol: 'BTCUSD', timeframe: '1H', visibleCount: DEFAULT_VISIBLE_COUNT },
      { id: 'pane-2', symbol: 'ETHUSD', timeframe: '1H', visibleCount: DEFAULT_VISIBLE_COUNT },
      { id: 'pane-3', symbol: 'AAPL', timeframe: '1D', visibleCount: DEFAULT_VISIBLE_COUNT },
      { id: 'pane-4', symbol: 'NVDA', timeframe: '1D', visibleCount: DEFAULT_VISIBLE_COUNT },
    ],
    chartType: 'candlestick',
    indicators: DEFAULT_INDICATORS.map((ind) => ({ ...ind, lineWidth: 1.5 })),
    savedAt: 'Preset',
    isPreset: true,
  },
  {
    id: 'preset-scalper',
    name: 'Scalper 1m/5m/15m',
    panes: [
      { id: 'pane-1', symbol: 'BTCUSD', timeframe: '1m', visibleCount: DEFAULT_VISIBLE_COUNT },
      { id: 'pane-2', symbol: 'BTCUSD', timeframe: '5m', visibleCount: DEFAULT_VISIBLE_COUNT },
      { id: 'pane-3', symbol: 'BTCUSD', timeframe: '15m', visibleCount: DEFAULT_VISIBLE_COUNT },
    ],
    chartType: 'candlestick',
    indicators: DEFAULT_INDICATORS.map((ind) => ({ ...ind, lineWidth: 1.5 })),
    savedAt: 'Preset',
    isPreset: true,
  },
];

function loadSavedLayouts(): SavedLayout[] {
  try {
    const raw = localStorage.getItem(LAYOUTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedLayout[]) : [];
  } catch {
    return [];
  }
}
type LayerDrawing = DrawingObject & {
  opacity?: number;
  locked?: boolean;
  hidden?: boolean;
  alertOnTouch?: boolean;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
};

function loadSavedScripts(): ScriptTrigger[] {
  try {
    const raw = localStorage.getItem(SCRIPTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ScriptTrigger[]) : [];
  } catch {
    return [];
  }
}

function loadScriptDrawerHeight(): number {
  try {
    const raw = localStorage.getItem(SCRIPT_DRAWER_HEIGHT_KEY);
    const parsed = raw ? Number(raw) : 180;
    return Number.isFinite(parsed) ? Math.min(500, Math.max(140, parsed)) : 180;
  } catch {
    return 180;
  }
}

function loadSavedAlerts(): PriceAlert[] {
  try {
    const raw = localStorage.getItem(ALERTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PriceAlert[]) : [];
  } catch {
    return [];
  }
}

function loadSavedDrawings(): Record<string, DrawingObject[]> {
  try {
    const raw = localStorage.getItem(DRAWINGS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, DrawingObject[]>) : {};
  } catch {
    return {};
  }
}
const FALLBACK_SYMBOLS = ['BTCUSD', 'ETHUSD', 'AAPL', 'NVDA', 'TSLA', 'MSFT', 'SOLUSD', 'SPY', 'EURUSD'];

function createPane(index: number, watchlist: WatchlistItem[]): ChartPaneConfig {
  const symbol =
    watchlist[index % watchlist.length]?.symbol ??
    FALLBACK_SYMBOLS[index % FALLBACK_SYMBOLS.length];
  const timeframe = TIMEFRAMES[(index + 3) % TIMEFRAMES.length];
  return {
    id: `pane-${index + 1}`,
    symbol,
    timeframe,
    visibleCount: DEFAULT_VISIBLE_COUNT,
  };
}

function getGridClass(count: number): string {
  if (count <= 1) return 'grid-1';
  if (count === 2) return 'grid-2';
  if (count === 3) return 'grid-3';
  if (count === 4) return 'grid-4';
  if (count <= 6) return 'grid-6';
  return 'grid-9';
}

export function App() {
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [panes, setPanes] = useState<ChartPaneConfig[]>([
    { id: 'pane-1', symbol: 'BTCUSD', timeframe: '1H', visibleCount: DEFAULT_VISIBLE_COUNT },
  ]);
  const [activePaneId, setActivePaneId] = useState('pane-1');
  const [activeTool, setActiveTool] = useState<DrawingToolType>('cursor');
  const [chartType, setChartType] = useState<ChartType>('candlestick');
  const [drawingLock, setDrawingLock] = useState(false);
  const [drawingsBySymbol, setDrawingsBySymbol] = useState<Record<string, DrawingObject[]>>(
    loadSavedDrawings
  );
  const [pastDrawingsBySymbol, setPastDrawingsBySymbol] = useState<
    Record<string, DrawingObject[][]>
  >({});
  const [futureDrawingsBySymbol, setFutureDrawingsBySymbol] = useState<
    Record<string, DrawingObject[][]>
  >({});
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [settingsDrawingId, setSettingsDrawingId] = useState<string | null>(null);
  const [showLayers, setShowLayers] = useState(false);
  const [showSymbolSearch, setShowSymbolSearch] = useState(false);
  const [symbolQuery, setSymbolQuery] = useState('');
  const [apiSearchResults, setApiSearchResults] = useState<WatchlistItem[]>([]);
  const [isSearchingSymbols, setIsSearchingSymbols] = useState(false);
  const [indicators, setIndicators] = useState<IndicatorItem[]>(
    DEFAULT_INDICATORS.map((ind) => ({ ...ind, lineWidth: 1.5 }))
  );
  const [expandedIndicatorId, setExpandedIndicatorId] = useState<string | null>(null);
  const [showIndicators, setShowIndicators] = useState(false);
  const [showLayouts, setShowLayouts] = useState(false);
  const [savedLayouts, setSavedLayouts] = useState<SavedLayout[]>(loadSavedLayouts);
  const [layoutNameInput, setLayoutNameInput] = useState('');

  const persistLayouts = useCallback((next: SavedLayout[]) => {
    setSavedLayouts(next);
    try {
      localStorage.setItem(LAYOUTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSaveLayout = useCallback(() => {
    const name = layoutNameInput.trim() || `Layout ${savedLayouts.length + 1}`;
    const newLayout: SavedLayout = {
      id: `layout-${Date.now()}`,
      name,
      panes: panes.map((p) => ({ ...p })),
      chartType,
      indicators: indicators.map((ind) => ({ ...ind })),
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    persistLayouts([newLayout, ...savedLayouts]);
    setLayoutNameInput('');
  }, [layoutNameInput, savedLayouts, panes, chartType, indicators, persistLayouts]);

  const handleLoadLayout = useCallback((layout: SavedLayout) => {
    const nextPanes = layout.panes.map((p) => ({ ...p }));
    setPanes(nextPanes);
    setActivePaneId(nextPanes[0]?.id ?? 'pane-1');
    setChartType(layout.chartType);
    setIndicators(layout.indicators.map((ind) => ({ ...ind })));
    setShowLayouts(false);
  }, []);

  const handleDeleteLayout = useCallback(
    (id: string) => {
      persistLayouts(savedLayouts.filter((l) => l.id !== id));
    },
    [savedLayouts, persistLayouts]
  );
  const [showAlerts, setShowAlerts] = useState(false);
  const [alerts, setAlerts] = useState<PriceAlert[]>(loadSavedAlerts);
  const [alertCondition, setAlertCondition] = useState<'above' | 'below'>('above');
  const [alertPriceInput, setAlertPriceInput] = useState('');
  const [alertToast, setAlertToast] = useState<string | null>(null);
  const drawingAlertCooldownRef = useRef<Record<string, number>>({});
  const [showScriptPanel, setShowScriptPanel] = useState(false);
  const [savedScripts, setSavedScripts] = useState<ScriptTrigger[]>(loadSavedScripts);
  const [selectedScriptId, setSelectedScriptId] = useState<string>(SAMPLE_SCRIPT_STUB.id);
  const [scriptText, setScriptText] = useState(SAMPLE_SCRIPT_STUB.source);
  const [scriptResult, setScriptResult] = useState<ScriptEvaluationResult | null>(null);
  const [scriptPlot, setScriptPlot] = useState<ScriptPlotData | null>(null);
  const [scriptDrawerHeight, setScriptDrawerHeight] = useState<number>(loadScriptDrawerHeight);
  const [contextMenu, setContextMenu] = useState<{
    drawingId: string | null;
    symbol: string;
    x: number;
    y: number;
  } | null>(null);

  const pushUndoSnapshot = useCallback((symbol: string, snapshot: DrawingObject[]) => {
    setPastDrawingsBySymbol((prev) => ({
      ...prev,
      [symbol]: [...(prev[symbol] ?? []), snapshot].slice(-50),
    }));
    setFutureDrawingsBySymbol((prev) => ({
      ...prev,
      [symbol]: [],
    }));
  }, []);

  const handleUndo = useCallback(() => {
    const pane = panes.find((p) => p.id === activePaneId) ?? panes[0];
    const symbol = pane.symbol;
    const past = pastDrawingsBySymbol[symbol] ?? [];
    if (past.length === 0) return;

    const previous = past[past.length - 1];
    const current = drawingsBySymbol[symbol] ?? [];
    setPastDrawingsBySymbol((prev) => ({
      ...prev,
      [symbol]: past.slice(0, -1),
    }));
    setFutureDrawingsBySymbol((prev) => ({
      ...prev,
      [symbol]: [...(prev[symbol] ?? []), current].slice(-50),
    }));
    setDrawingsBySymbol((prev) => ({
      ...prev,
      [symbol]: previous,
    }));
    if (selectedDrawingId && !previous.some((d) => d.id === selectedDrawingId)) {
      setSelectedDrawingId(null);
    }
    if (settingsDrawingId && !previous.some((d) => d.id === settingsDrawingId)) {
      setSettingsDrawingId(null);
    }
  }, [
    panes,
    activePaneId,
    pastDrawingsBySymbol,
    drawingsBySymbol,
    selectedDrawingId,
    settingsDrawingId,
  ]);

  const handleRedo = useCallback(() => {
    const pane = panes.find((p) => p.id === activePaneId) ?? panes[0];
    const symbol = pane.symbol;
    const future = futureDrawingsBySymbol[symbol] ?? [];
    if (future.length === 0) return;

    const next = future[future.length - 1];
    const current = drawingsBySymbol[symbol] ?? [];
    setFutureDrawingsBySymbol((prev) => ({
      ...prev,
      [symbol]: future.slice(0, -1),
    }));
    setPastDrawingsBySymbol((prev) => ({
      ...prev,
      [symbol]: [...(prev[symbol] ?? []), current].slice(-50),
    }));
    setDrawingsBySymbol((prev) => ({
      ...prev,
      [symbol]: next,
    }));
    if (selectedDrawingId && !next.some((d) => d.id === selectedDrawingId)) {
      setSelectedDrawingId(null);
    }
    if (settingsDrawingId && !next.some((d) => d.id === settingsDrawingId)) {
      setSettingsDrawingId(null);
    }
  }, [
    panes,
    activePaneId,
    futureDrawingsBySymbol,
    drawingsBySymbol,
    selectedDrawingId,
    settingsDrawingId,
  ]);

  const handleDeleteDrawing = useCallback(
    (symbol: string, id: string) => {
      const current = drawingsBySymbol[symbol] ?? [];
      if (current.some((d) => d.id === id)) {
        pushUndoSnapshot(symbol, current);
      }
      setDrawingsBySymbol((prev) => ({
        ...prev,
        [symbol]: (prev[symbol] ?? []).filter((d) => d.id !== id),
      }));
      if (selectedDrawingId === id) {
        setSelectedDrawingId(null);
      }
      if (settingsDrawingId === id) {
        setSettingsDrawingId(null);
      }
    },
    [drawingsBySymbol, pushUndoSnapshot, selectedDrawingId, settingsDrawingId]
  );

  const handleLivePrice = (symbol: string, price: number) => {
    const newTriggeredAlerts: PriceAlert[] = [];

    const symbolDrawings = (drawingsBySymbol[symbol] ?? []) as LayerDrawing[];
    const now = Date.now();
    const tolerance = Math.max(1e-6, price * 0.0015);

    for (const d of symbolDrawings) {
      if (!d.alertOnTouch || d.hidden || d.points.length === 0) continue;
      const lastFired = drawingAlertCooldownRef.current[d.id] ?? 0;
      if (now - lastFired < 15000) continue;

      const prices = d.points.map((p) => p.price);
      const minP = Math.min(...prices);
      const maxP = Math.max(...prices);
      const touched =
        d.points.some((p) => Math.abs(price - p.price) <= tolerance) ||
        (d.points.length >= 2 &&
          (Math.abs(price - minP) <= tolerance || Math.abs(price - maxP) <= tolerance));

      if (touched) {
        drawingAlertCooldownRef.current[d.id] = now;
        const label = d.label?.trim() ? d.label.trim() : d.type;
        setAlertToast(`Drawing Alert: ${symbol} touched ${label} at ${price.toFixed(2)}`);
        setTimeout(() => setAlertToast(null), 5000);
        newTriggeredAlerts.push({
          id: `drawing-alert-${d.id}-${now}`,
          symbol,
          condition: price >= minP ? 'above' : 'below',
          price: Number(price.toFixed(2)),
          triggered: true,
        });
      }
    }

    setAlerts((prev) => {
      let changed = newTriggeredAlerts.length > 0;
      const next = prev.map((a) => {
        if (a.triggered || a.symbol !== symbol) return a;
        const hit =
          (a.condition === 'above' && price >= a.price) ||
          (a.condition === 'below' && price <= a.price);
        if (hit) {
          changed = true;
          setAlertToast(`Alert: ${symbol} crossed ${a.condition} ${a.price}`);
          setTimeout(() => setAlertToast(null), 5000);
          return { ...a, triggered: true };
        }
        return a;
      });
      if (!changed) return prev;
      return newTriggeredAlerts.length > 0 ? [...newTriggeredAlerts, ...next] : next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if (isMod && e.key.toLowerCase() === 'y' && !e.shiftKey) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDrawingId) {
        const pane = panes.find((p) => p.id === activePaneId) ?? panes[0];
        handleDeleteDrawing(pane.symbol, selectedDrawingId);
      } else if (e.key === 'Escape') {
        setActiveTool('cursor');
        setContextMenu(null);
        setShowIndicators(false);
        setShowLayouts(false);
        setShowLayers(false);
        setShowAlerts(false);
        setShowSymbolSearch(false);
        setSettingsDrawingId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDrawingId, panes, activePaneId, handleDeleteDrawing, handleUndo, handleRedo]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [contextMenu]);

  useEffect(() => {
    try {
      localStorage.setItem(DRAWINGS_STORAGE_KEY, JSON.stringify(drawingsBySymbol));
    } catch {
      // Ignore storage quota errors
    }
  }, [drawingsBySymbol]);

  const handleAddDrawing = (symbol: string, drawing: DrawingObject) => {
    pushUndoSnapshot(symbol, drawingsBySymbol[symbol] ?? []);
    setDrawingsBySymbol((prev) => ({
      ...prev,
      [symbol]: [...(prev[symbol] ?? []), drawing],
    }));
    setSelectedDrawingId(drawing.id);
    if (!drawingLock) {
      setActiveTool('cursor');
    }
  };

  const handleUpdateDrawing = (symbol: string, updated: DrawingObject) => {
    pushUndoSnapshot(symbol, drawingsBySymbol[symbol] ?? []);
    setDrawingsBySymbol((prev) => ({
      ...prev,
      [symbol]: (prev[symbol] ?? []).map((d) => (d.id === updated.id ? updated : d)),
    }));
  };

  const handleClearDrawings = () => {
    const current = drawingsBySymbol[activePane.symbol] ?? [];
    if (current.length > 0) {
      pushUndoSnapshot(activePane.symbol, current);
    }
    setDrawingsBySymbol((prev) => {
      const next = { ...prev };
      delete next[activePane.symbol];
      return next;
    });
    setSelectedDrawingId(null);
    setSettingsDrawingId(null);
  };

  useEffect(() => {
    try {
      localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(alerts));
    } catch {
      // Ignore storage quota errors
    }
  }, [alerts]);

  useEffect(() => {
    marketApi.getWatchlist().then(setWatchlist);
  }, []);

  useEffect(() => {
    const trimmed = symbolQuery.trim();
    if (!showSymbolSearch || trimmed.length < 1) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsSearchingSymbols(true);
      marketApi
        .searchSymbols(trimmed)
        .then((results) => {
          if (!cancelled) {
            setApiSearchResults(results);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setApiSearchResults([]);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsSearchingSymbols(false);
          }
        });
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [showSymbolSearch, symbolQuery]);

  const activePane = panes.find((p) => p.id === activePaneId) ?? panes[0];
  const activeDrawings = drawingsBySymbol[activePane.symbol] ?? [];
  const settingsDrawing = activeDrawings.find((d) => d.id === settingsDrawingId) ?? null;

  const updatePane = (id: string, patch: Partial<ChartPaneConfig>) => {
    setPanes((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleChartCountChange = (nextCount: number) => {
    const clamped = Math.min(Math.max(1, nextCount), MAX_CHARTS);
    setPanes((prev) => {
      if (clamped === prev.length) return prev;
      if (clamped < prev.length) {
        const sliced = prev.slice(0, clamped);
        if (!sliced.some((p) => p.id === activePaneId)) {
          setActivePaneId(sliced[0].id);
        }
        return sliced;
      }
      const next = [...prev];
      for (let i = prev.length; i < clamped; i++) {
        next.push(createPane(i, watchlist));
      }
      return next;
    });
  };

  const handleZoomIn = () =>
    updatePane(activePane.id, { visibleCount: Math.max(15, activePane.visibleCount - 10) });
  const handleZoomOut = () =>
    updatePane(activePane.id, { visibleCount: Math.min(200, activePane.visibleCount + 10) });
  const handleResetZoom = () =>
    updatePane(activePane.id, { visibleCount: DEFAULT_VISIBLE_COUNT });

  const toggleIndicator = (id: string) => {
    setIndicators((prev) =>
      prev.map((ind) => (ind.id === id ? { ...ind, enabled: !ind.enabled } : ind))
    );
  };

  const updateIndicator = (id: string, patch: Partial<IndicatorItem>) => {
    setIndicators((prev) => prev.map((ind) => (ind.id === id ? { ...ind, ...patch } : ind)));
  };

  const allScripts: ScriptTrigger[] = [SAMPLE_SCRIPT_STUB, ...savedScripts];

  const handleSelectScript = (id: string) => {
    setSelectedScriptId(id);
    const found = allScripts.find((s) => s.id === id);
    if (found) {
      setScriptText(found.source);
    }
  };

  const persistScripts = (next: ScriptTrigger[]) => {
    setSavedScripts(next);
    try {
      localStorage.setItem(SCRIPTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleSaveScript = () => {
    if (selectedScriptId === SAMPLE_SCRIPT_STUB.id) {
      handleSaveAsScript();
      return;
    }
    const next = savedScripts.map((s) =>
      s.id === selectedScriptId ? { ...s, source: scriptText } : s
    );
    persistScripts(next);
  };

  const handleSaveAsScript = () => {
    const current = allScripts.find((s) => s.id === selectedScriptId);
    const defaultName = current ? `${current.name} (Copy)` : 'Custom Script';
    const name = window.prompt('Save script as:', defaultName)?.trim();
    if (!name) return;
    const newScript: ScriptTrigger = {
      id: `script-${Date.now()}`,
      name,
      source: scriptText,
      enabled: true,
    };
    const next = [...savedScripts, newScript];
    persistScripts(next);
    setSelectedScriptId(newScript.id);
  };

  const handleDeleteScript = () => {
    if (selectedScriptId === SAMPLE_SCRIPT_STUB.id) return;
    const next = savedScripts.filter((s) => s.id !== selectedScriptId);
    persistScripts(next);
    setSelectedScriptId(SAMPLE_SCRIPT_STUB.id);
    setScriptText(SAMPLE_SCRIPT_STUB.source);
  };

  const handleRunScript = async () => {
    const candles = await marketApi.getCandles(activePane.symbol, activePane.timeframe);
    const activeScript = allScripts.find((s) => s.id === selectedScriptId) ?? SAMPLE_SCRIPT_STUB;
    const result = evaluateScriptStub(
      { ...activeScript, source: scriptText, enabled: true },
      candles
    );
    setScriptResult(result);
    setScriptPlot({
      lines: [
        { id: 'fast-sma-9', color: '#26a69a', values: computeSMA(candles, 9) },
        { id: 'slow-sma-21', color: '#ef5350', values: computeSMA(candles, 21) },
      ],
      markers: result.signals,
    });
  };

  const handleClearPlot = () => {
    setScriptPlot(null);
  };

  const handleStartResizeDrawer = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = scriptDrawerHeight;
    let latestHeight = startHeight;

    const onMouseMove = (moveEvent: MouseEvent) => {
      latestHeight = Math.min(500, Math.max(140, startHeight + (startY - moveEvent.clientY)));
      setScriptDrawerHeight(latestHeight);
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      try {
        localStorage.setItem(SCRIPT_DRAWER_HEIGHT_KEY, String(latestHeight));
      } catch {
        // ignore storage errors
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const symbolChoices = (
    watchlist.length > 0
      ? watchlist.map((item) => ({ symbol: item.symbol, name: item.name }))
      : FALLBACK_SYMBOLS.map((symbol) => ({ symbol, name: symbol }))
  ).filter((item) => {
    const q = symbolQuery.trim().toLowerCase();
    const qNorm = q.replace(/-/g, '');
    return (
      item.symbol.toLowerCase().includes(q) ||
      item.symbol.toLowerCase().replace(/-/g, '').includes(qNorm) ||
      item.name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="tv-shell">
      <header className="tv-topbar" style={{ overflowX: 'auto', scrollbarWidth: 'none' }}>
        <div className="tv-topbar-left">
          <span className="tv-brand">ChartView</span>
          <span className="tv-divider" />
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className={`tv-feature-btn ${showSymbolSearch ? 'active' : ''}`}
              onClick={() => {
                setShowSymbolSearch((v) => !v);
                setSymbolQuery('');
              }}
              title="Search & switch symbol"
            >
              <Search size={14} />
              <span className="tv-active-symbol">{activePane.symbol}</span>
            </button>
            {showSymbolSearch && (
              <div
                className="tv-stub-popover"
                style={{ position: 'fixed', left: 16, right: 'auto', top: 52, zIndex: 100 }}
              >
                <input
                  type="text"
                  autoFocus
                  placeholder="Search symbol..."
                  value={symbolQuery}
                  onChange={(e) => setSymbolQuery(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#1e222d',
                    color: '#d1d4dc',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    padding: '5px 8px',
                    fontSize: 12,
                    marginBottom: 6,
                  }}
                />
                <div style={{ maxHeight: 200, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {isSearchingSymbols && symbolQuery.trim().length >= 1 && (
                    <div style={{ color: '#787b86', fontSize: 11, padding: '2px 8px' }}>
                      Searching...
                    </div>
                  )}
                  {[
                    ...symbolChoices,
                    ...(symbolQuery.trim().length >= 1
                      ? apiSearchResults.filter(
                          (apiItem) => !symbolChoices.some((localItem) => localItem.symbol === apiItem.symbol)
                        )
                      : []),
                  ].map((item) => (
                    <button
                      key={item.symbol}
                      type="button"
                      className={`tv-tf-btn ${activePane.symbol === item.symbol ? 'active' : ''}`}
                      style={{ display: 'flex', justifyContent: 'space-between', width: '100%', padding: '5px 8px' }}
                      onClick={() => {
                        updatePane(activePane.id, { symbol: item.symbol });
                        setShowSymbolSearch(false);
                      }}
                    >
                      <span>{item.symbol}</span>
                      <span style={{ color: '#787b86', fontSize: 11 }}>{item.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="tv-timeframes">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                className={`tv-tf-btn ${activePane.timeframe === tf ? 'active' : ''}`}
                onClick={() => updatePane(activePane.id, { timeframe: tf })}
              >
                {tf}
              </button>
            ))}
          </div>
          <span className="tv-divider" />
          <div className="tv-layout-picker" title="Charts in layout">
            <LayoutGrid size={14} />
            {[
              { label: '1x1', count: 1 },
              { label: '1x2', count: 2 },
              { label: '2x2', count: 4 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                className={`tv-tf-btn ${panes.length === preset.count ? 'active' : ''}`}
                onClick={() => handleChartCountChange(preset.count)}
              >
                {preset.label}
              </button>
            ))}
            <select
              className="tv-layout-select"
              value={panes.length}
              onChange={(e) => handleChartCountChange(Number(e.target.value))}
              aria-label="Number of charts"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'Chart' : 'Charts'}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="tv-topbar-right">
          <select
            className="tv-layout-select"
            value={chartType}
            onChange={(e) => setChartType(e.target.value as ChartType)}
            aria-label="Chart type"
            title="Chart Type"
          >
            <option value="candlestick">Candles</option>
            <option value="hollow">Hollow</option>
            <option value="line">Line</option>
            <option value="area">Area</option>
          </select>
          <span className="tv-divider" />
          <button
            type="button"
            className="tv-icon-btn"
            title="Zoom In"
            onClick={handleZoomIn}
          >
            <ZoomIn size={16} />
          </button>
          <button
            type="button"
            className="tv-icon-btn"
            title="Zoom Out"
            onClick={handleZoomOut}
          >
            <ZoomOut size={16} />
          </button>
          <button
            type="button"
            className="tv-icon-btn"
            title="Reset Zoom"
            onClick={handleResetZoom}
          >
            <RotateCcw size={15} />
          </button>
          <span className="tv-divider" />
          <button
            type="button"
            className="tv-icon-btn"
            title="Undo (Ctrl+Z)"
            disabled={(pastDrawingsBySymbol[activePane.symbol] ?? []).length === 0}
            onClick={handleUndo}
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            className="tv-icon-btn"
            title="Redo (Ctrl+Y)"
            disabled={(futureDrawingsBySymbol[activePane.symbol] ?? []).length === 0}
            onClick={handleRedo}
          >
            <Redo2 size={15} />
          </button>
          <span className="tv-divider" />
          <button
            type="button"
            className={`tv-feature-btn ${showLayouts ? 'active' : ''}`}
            onClick={() => setShowLayouts((v) => !v)}
          >
            <LayoutGrid size={15} />
            <span>Layouts</span>
          </button>
          <button
            type="button"
            className={`tv-feature-btn ${showLayers ? 'active' : ''}`}
            onClick={() => setShowLayers((v) => !v)}
          >
            <Layers size={15} />
            <span>Layers ({activeDrawings.length})</span>
          </button>
          <button
            type="button"
            className={`tv-feature-btn ${showAlerts ? 'active' : ''}`}
            onClick={() => setShowAlerts((v) => !v)}
          >
            <Bell size={15} />
            <span>Alerts ({alerts.filter((a) => !a.triggered).length})</span>
          </button>
          <button
            type="button"
            className={`tv-feature-btn ${showIndicators ? 'active' : ''}`}
            onClick={() => setShowIndicators((v) => !v)}
          >
            <Activity size={15} />
            <span>Indicators</span>
          </button>
          <button
            type="button"
            className={`tv-feature-btn ${showScriptPanel ? 'active' : ''}`}
            onClick={() => setShowScriptPanel((v) => !v)}
          >
            <Code2 size={15} />
            <span>Script</span>
          </button>
        </div>
      </header>

      <div className="tv-workspace">
        <DrawingToolbar
          activeTool={activeTool}
          onSelectTool={setActiveTool}
          drawingLock={drawingLock}
          onToggleDrawingLock={() => setDrawingLock((v) => !v)}
          onClearDrawings={handleClearDrawings}
        />

        <main className="tv-center">
          <div className="tv-chart-area">
            <div className={`tv-chart-grid ${getGridClass(panes.length)}`}>
              {panes.map((pane) => (
                <ChartPane
                  key={pane.id}
                  pane={pane}
                  isActive={pane.id === activePane.id}
                  watchlist={watchlist}
                  timeframes={TIMEFRAMES}
                  activeTool={activeTool}
                  drawings={drawingsBySymbol[pane.symbol] ?? []}
                  indicators={indicators}
                  alerts={alerts.filter((a) => a.symbol === pane.symbol)}
                  chartType={chartType}
                  scriptPlot={pane.id === activePane.id ? scriptPlot : null}
                  onLivePrice={handleLivePrice}
                  selectedDrawingId={selectedDrawingId}
                  onSelectDrawing={setSelectedDrawingId}
                  onContextMenuDrawing={(id, x, y) =>
                    setContextMenu({ drawingId: id, symbol: pane.symbol, x, y })
                  }
                  onContextMenu={(x, y, drawingId) =>
                    setContextMenu({ drawingId, symbol: pane.symbol, x, y })
                  }
                  onAddDrawing={handleAddDrawing}
                  onUpdateDrawing={handleUpdateDrawing}
                  onSelect={setActivePaneId}
                  onChangeSymbol={(id, symbol) => updatePane(id, { symbol })}
                  onChangeTimeframe={(id, tf) => updatePane(id, { timeframe: tf })}
                  onChangeVisibleCount={(id, count) => updatePane(id, { visibleCount: count })}
                />
              ))}
            </div>

            {showLayouts && (
              <div className="tv-stub-popover tv-layouts-popover">
                <div className="stub-header">
                  <span>Chart Layouts</span>
                </div>
                <form
                  className="tv-layouts-save-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSaveLayout();
                  }}
                >
                  <input
                    type="text"
                    className="tv-layouts-input"
                    placeholder="Layout name..."
                    value={layoutNameInput}
                    onChange={(e) => setLayoutNameInput(e.target.value)}
                  />
                  <button type="submit" className="tv-layouts-save-btn">
                    Save
                  </button>
                </form>

                <div className="tv-layouts-section-label">Presets</div>
                <div className="tv-layouts-list">
                  {BUILTIN_LAYOUT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="tv-layouts-item"
                      onClick={() => handleLoadLayout(preset)}
                    >
                      <span className="tv-layouts-item-name">{preset.name}</span>
                      <span className="tv-layouts-item-meta">
                        {preset.panes.length} {preset.panes.length === 1 ? 'pane' : 'panes'}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="tv-layouts-section-label">Saved Layouts</div>
                {savedLayouts.length === 0 ? (
                  <div className="tv-layouts-empty">No saved layouts yet</div>
                ) : (
                  <div className="tv-layouts-list">
                    {savedLayouts.map((layout) => (
                      <div key={layout.id} className="tv-layouts-saved-row">
                        <button
                          type="button"
                          className="tv-layouts-item"
                          onClick={() => handleLoadLayout(layout)}
                        >
                          <span className="tv-layouts-item-name">{layout.name}</span>
                          <span className="tv-layouts-item-meta">
                            {layout.panes.length}p · {layout.savedAt}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="tv-layouts-delete-btn"
                          title="Delete layout"
                          onClick={() => handleDeleteLayout(layout.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {showLayers && (
              <div className="tv-stub-popover tv-stub-popover--wide" style={{ right: 16 }}>
                <div className="stub-header">
                  <span>Layers — {activePane.symbol}</span>
                </div>
                {activeDrawings.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#787b86', padding: '6px 0' }}>
                    No drawings on {activePane.symbol}
                  </div>
                ) : (
                  activeDrawings.map((rawD, idx) => {
                    const d = rawD as LayerDrawing;
                    const isSelected = d.id === selectedDrawingId;
                    const updateLayer = (patch: Partial<LayerDrawing>) => {
                      handleUpdateDrawing(activePane.symbol, { ...d, ...patch } as DrawingObject);
                    };
                    return (
                      <div
                        key={d.id}
                        onClick={() => setSelectedDrawingId(d.id)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setContextMenu({
                            drawingId: d.id,
                            symbol: activePane.symbol,
                            x: e.clientX,
                            y: e.clientY,
                          });
                        }}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          padding: '6px 8px',
                          marginBottom: 4,
                          borderRadius: 4,
                          cursor: 'pointer',
                          border: isSelected ? '1px solid #2962ff' : '1px solid #2a2e39',
                          background: isSelected ? 'rgba(41, 98, 255, 0.12)' : 'rgba(255,255,255,0.02)',
                          fontSize: 12,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
                            <span
                              style={{
                                width: 10,
                                height: 10,
                                borderRadius: 2,
                                background: d.color,
                                opacity: d.hidden ? 0.35 : (d.opacity ?? 1),
                                display: 'inline-block',
                                flexShrink: 0,
                              }}
                            />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', opacity: d.hidden ? 0.5 : 1 }}>
                              {d.label?.trim() ? d.label.trim() : `${d.type} #${idx + 1}`}
                            </span>
                          </span>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                            <button
                              type="button"
                              className="tv-tf-btn"
                              title={d.alertOnTouch ? 'Disable Alert on Touch' : 'Alert on Touch'}
                              style={{ color: d.alertOnTouch ? '#f59e0b' : '#787b86', padding: '2px 4px' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                updateLayer({ alertOnTouch: !d.alertOnTouch });
                              }}
                            >
                              <Bell size={13} />
                            </button>
                            <button
                              type="button"
                              className="tv-tf-btn"
                              title={d.locked ? 'Unlock' : 'Lock'}
                              style={{ color: d.locked ? '#2962ff' : '#787b86', padding: '2px 4px' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                updateLayer({ locked: !d.locked });
                              }}
                            >
                              {d.locked ? <Lock size={13} /> : <Unlock size={13} />}
                            </button>
                            <button
                              type="button"
                              className="tv-tf-btn"
                              title={d.hidden ? 'Show' : 'Hide'}
                              style={{ color: d.hidden ? '#787b86' : '#d1d4dc', padding: '2px 4px' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                updateLayer({ hidden: !d.hidden });
                              }}
                            >
                              {d.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                            </button>
                            <button
                              type="button"
                              className="tv-tf-btn"
                              title="Delete"
                              style={{ color: '#ef5350', padding: '2px 4px' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteDrawing(activePane.symbol, d.id);
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </span>
                        </div>

                        {isSelected && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 1fr',
                              gap: 6,
                              paddingTop: 6,
                              borderTop: '1px solid #2a2e39',
                              fontSize: 11,
                              color: '#b2b5be',
                            }}
                          >
                            <label style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ width: 48 }}>Label</span>
                              <input
                                type="text"
                                value={d.label ?? ''}
                                placeholder={`${d.type} #${idx + 1}`}
                                onChange={(e) => updateLayer({ label: e.target.value })}
                                style={{
                                  flex: 1,
                                  background: '#131722',
                                  color: '#d1d4dc',
                                  border: '1px solid #2a2e39',
                                  borderRadius: 3,
                                  padding: '3px 6px',
                                  fontSize: 11,
                                }}
                              />
                            </label>

                            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span>Color</span>
                              <input
                                type="color"
                                value={d.color}
                                onChange={(e) => updateLayer({ color: e.target.value })}
                                style={{ width: 26, height: 20, border: 'none', background: 'transparent', cursor: 'pointer' }}
                              />
                            </label>

                            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span>Style</span>
                              <select
                                value={d.lineStyle ?? 'solid'}
                                onChange={(e) => updateLayer({ lineStyle: e.target.value as 'solid' | 'dashed' | 'dotted' })}
                                style={{
                                  flex: 1,
                                  background: '#131722',
                                  color: '#d1d4dc',
                                  border: '1px solid #2a2e39',
                                  borderRadius: 3,
                                  padding: '2px 4px',
                                  fontSize: 11,
                                }}
                              >
                                <option value="solid">Solid</option>
                                <option value="dashed">Dashed</option>
                                <option value="dotted">Dotted</option>
                              </select>
                            </label>

                            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span>Width ({d.lineWidth ?? 2})</span>
                              <input
                                type="range"
                                min={1}
                                max={6}
                                step={1}
                                value={d.lineWidth ?? 2}
                                onChange={(e) => updateLayer({ lineWidth: Number(e.target.value) })}
                                style={{ flex: 1 }}
                              />
                            </label>

                            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span>Opacity ({Math.round((d.opacity ?? 1) * 100)}%)</span>
                              <input
                                type="range"
                                min={0.2}
                                max={1}
                                step={0.05}
                                value={d.opacity ?? 1}
                                onChange={(e) => updateLayer({ opacity: Number(e.target.value) })}
                                style={{ flex: 1 }}
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {settingsDrawing && (
              <div
                className="tv-stub-popover"
                style={{ left: 16, right: 'auto', top: 16 }}
              >
                <div className="stub-header" style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Drawing Settings ({settingsDrawing.type})</span>
                  <button
                    type="button"
                    className="tv-tf-btn"
                    onClick={() => setSettingsDrawingId(null)}
                  >
                    ×
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6, fontSize: 12 }}>
                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>Color</span>
                    <input
                      type="color"
                      value={settingsDrawing.color}
                      onChange={(e) =>
                        handleUpdateDrawing(activePane.symbol, {
                          ...settingsDrawing,
                          color: e.target.value,
                        })
                      }
                    />
                  </label>
                  {settingsDrawing.type !== 'text' &&
                    settingsDrawing.type !== 'measure' &&
                    settingsDrawing.type !== 'longpos' &&
                    settingsDrawing.type !== 'shortpos' && (
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span>Width ({settingsDrawing.lineWidth ?? 1.5}px)</span>
                      <input
                        type="range"
                        min={1}
                        max={6}
                        step={0.5}
                        value={settingsDrawing.lineWidth ?? 1.5}
                        onChange={(e) =>
                          handleUpdateDrawing(activePane.symbol, {
                            ...settingsDrawing,
                            lineWidth: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  )}
                  {settingsDrawing.type !== 'text' &&
                    settingsDrawing.type !== 'fib' &&
                    settingsDrawing.type !== 'measure' &&
                    settingsDrawing.type !== 'longpos' &&
                    settingsDrawing.type !== 'shortpos' && (
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span>Line Style</span>
                      <select
                        value={settingsDrawing.lineStyle ?? 'solid'}
                        onChange={(e) =>
                          handleUpdateDrawing(activePane.symbol, {
                            ...settingsDrawing,
                            lineStyle: e.target.value as 'solid' | 'dashed',
                          })
                        }
                        style={{
                          background: '#1e222d',
                          color: '#d1d4dc',
                          border: '1px solid #2a2e39',
                          borderRadius: 3,
                          padding: '2px 6px',
                        }}
                      >
                        <option value="solid">Solid</option>
                        <option value="dashed">Dashed</option>
                      </select>
                    </label>
                  )}
                  {(settingsDrawing.type === 'text' ||
                    settingsDrawing.type === 'fib' ||
                    settingsDrawing.type === 'measure') && (
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span>Font Size ({settingsDrawing.fontSize ?? (settingsDrawing.type === 'text' ? 12 : 10)}px)</span>
                      <input
                        type="range"
                        min={9}
                        max={24}
                        step={1}
                        value={settingsDrawing.fontSize ?? (settingsDrawing.type === 'text' ? 12 : 10)}
                        onChange={(e) =>
                          handleUpdateDrawing(activePane.symbol, {
                            ...settingsDrawing,
                            fontSize: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  )}
                  {settingsDrawing.type === 'text' && (
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span>Text</span>
                      <input
                        type="text"
                        value={settingsDrawing.label ?? ''}
                        onChange={(e) =>
                          handleUpdateDrawing(activePane.symbol, {
                            ...settingsDrawing,
                            label: e.target.value,
                          })
                        }
                        style={{
                          background: '#1e222d',
                          color: '#d1d4dc',
                          border: '1px solid #2a2e39',
                          borderRadius: 3,
                          padding: '3px 6px',
                        }}
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    className="tv-tf-btn"
                    style={{ color: '#ef5350', marginTop: 4 }}
                    onClick={() => handleDeleteDrawing(activePane.symbol, settingsDrawing.id)}
                  >
                    Delete Layer
                  </button>
                </div>
              </div>
            )}

            {showAlerts && (
              <div className="tv-stub-popover" style={{ right: 16 }}>
                <div className="stub-header">
                  <span>Price Alerts — {activePane.symbol}</span>
                </div>
                <div style={{ display: 'flex', gap: 4, marginTop: 6, marginBottom: 8 }}>
                  <select
                    value={alertCondition}
                    onChange={(e) => setAlertCondition(e.target.value as 'above' | 'below')}
                    style={{
                      background: '#1e222d',
                      color: '#d1d4dc',
                      border: '1px solid #2a2e39',
                      borderRadius: 3,
                      padding: '3px 4px',
                      fontSize: 12,
                    }}
                  >
                    <option value="above">Above</option>
                    <option value="below">Below</option>
                  </select>
                  <input
                    type="number"
                    step="any"
                    placeholder="Price"
                    value={alertPriceInput}
                    onChange={(e) => setAlertPriceInput(e.target.value)}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      background: '#1e222d',
                      color: '#d1d4dc',
                      border: '1px solid #2a2e39',
                      borderRadius: 3,
                      padding: '3px 6px',
                      fontSize: 12,
                    }}
                  />
                  <button
                    type="button"
                    className="tv-tf-btn active"
                    onClick={() => {
                      const p = Number.parseFloat(alertPriceInput);
                      if (!Number.isFinite(p) || p <= 0) return;
                      setAlerts((prev) => [
                        ...prev,
                        {
                          id: `alert-${Date.now()}`,
                          symbol: activePane.symbol,
                          condition: alertCondition,
                          price: p,
                          triggered: false,
                        },
                      ]);
                      setAlertPriceInput('');
                    }}
                  >
                    Add
                  </button>
                </div>
                {alerts.filter((a) => a.symbol === activePane.symbol).length === 0 ? (
                  <div style={{ fontSize: 12, color: '#787b86' }}>No alerts for {activePane.symbol}</div>
                ) : (
                  alerts
                    .filter((a) => a.symbol === activePane.symbol)
                    .map((a) => (
                      <div
                        key={a.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: 12,
                          padding: '4px 0',
                          color: a.triggered ? '#787b86' : '#d1d4dc',
                        }}
                      >
                        <span>
                          {a.condition === 'above' ? '≥' : '≤'} {a.price} {a.triggered ? '(Triggered)' : ''}
                        </span>
                        <button
                          type="button"
                          className="tv-tf-btn"
                          onClick={() => setAlerts((prev) => prev.filter((x) => x.id !== a.id))}
                        >
                          ×
                        </button>
                      </div>
                    ))
                )}
              </div>
            )}

            {showIndicators && (
              <div className="tv-stub-popover tv-stub-popover--wide">
                <div className="stub-header">Indicators</div>
                {indicators.map((ind) => {
                  const isExpanded = expandedIndicatorId === ind.id;
                  return (
                    <div
                      key={ind.id}
                      style={{ borderBottom: '1px solid #2a2e39', paddingBottom: 4, marginBottom: 4 }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <label className="stub-checkbox-row" style={{ flex: 1 }}>
                          <input
                            type="checkbox"
                            checked={ind.enabled}
                            onChange={() => toggleIndicator(ind.id)}
                          />
                          <span>{ind.name}</span>
                        </label>
                        <button
                          type="button"
                          className={`tv-tf-btn ${isExpanded ? 'active' : ''}`}
                          style={{ padding: '2px 6px', fontSize: 11 }}
                          onClick={() =>
                            setExpandedIndicatorId((prev) => (prev === ind.id ? null : ind.id))
                          }
                        >
                          Settings
                        </button>
                      </div>
                      {isExpanded && (
                        <div
                          style={{
                            marginTop: 6,
                            padding: '6px 8px',
                            background: '#131722',
                            borderRadius: 4,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                            fontSize: 11,
                          }}
                        >
                          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Visible</span>
                            <input
                              type="checkbox"
                              checked={ind.enabled}
                              onChange={() => toggleIndicator(ind.id)}
                            />
                          </label>
                          {ind.id !== 'vwap' && (
                            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span>Period</span>
                              <input
                                type="number"
                                min={1}
                                max={500}
                                value={ind.period}
                                onChange={(e) => {
                                  const val = Math.max(1, Number(e.target.value) || 1);
                                  updateIndicator(ind.id, { period: val });
                                }}
                                style={{
                                  width: 64,
                                  background: '#1e222d',
                                  color: '#d1d4dc',
                                  border: '1px solid #2a2e39',
                                  borderRadius: 3,
                                  padding: '2px 4px',
                                  fontSize: 11,
                                }}
                              />
                            </label>
                          )}
                          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Color</span>
                            <input
                              type="color"
                              value={ind.color}
                              onChange={(e) => updateIndicator(ind.id, { color: e.target.value })}
                              style={{ width: 32, height: 20, border: 'none', background: 'transparent', cursor: 'pointer' }}
                            />
                          </label>
                          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Line Width</span>
                            <input
                              type="number"
                              min={1}
                              max={6}
                              step={0.5}
                              value={ind.lineWidth ?? 1.5}
                              onChange={(e) => {
                                const val = Math.min(6, Math.max(1, Number(e.target.value) || 1));
                                updateIndicator(ind.id, { lineWidth: val });
                              }}
                              style={{
                                width: 64,
                                background: '#1e222d',
                                color: '#d1d4dc',
                                border: '1px solid #2a2e39',
                                borderRadius: 3,
                                padding: '2px 4px',
                                fontSize: 11,
                              }}
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {showScriptPanel && (
            <section className="tv-script-drawer" style={{ height: scriptDrawerHeight }}>
              <div
                className="tv-script-resize-handle"
                onMouseDown={handleStartResizeDrawer}
                title="Drag to resize"
              />
              <div className="stub-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span>Pine Editor &amp; Strategy Tester — {activePane.symbol} ({activePane.timeframe})</span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <select
                    className="tv-pane-select"
                    value={selectedScriptId}
                    onChange={(e) => handleSelectScript(e.target.value)}
                    aria-label="Select script"
                    style={{ maxWidth: 180 }}
                  >
                    {allScripts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="tv-tf-btn" onClick={handleSaveScript}>
                    Save
                  </button>
                  <button type="button" className="tv-tf-btn" onClick={handleSaveAsScript}>
                    Save As
                  </button>
                  <button
                    type="button"
                    className="tv-tf-btn"
                    onClick={handleDeleteScript}
                    disabled={selectedScriptId === SAMPLE_SCRIPT_STUB.id}
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    className="tv-tf-btn active"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    onClick={handleRunScript}
                  >
                    <Play size={12} />
                    <span>Add to Chart / Run Script</span>
                  </button>
                  {scriptPlot && (
                    <button type="button" className="tv-tf-btn" onClick={handleClearPlot}>
                      Clear Plot
                    </button>
                  )}
                  <button
                    type="button"
                    className="tv-tf-btn"
                    onClick={() => setShowScriptPanel(false)}
                  >
                    Close
                  </button>
                </div>
              </div>
              <textarea
                className="script-editor"
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                spellCheck={false}
              />
              {scriptResult && (
                <>
                  <div
                    style={{
                      marginTop: 8,
                      padding: '6px 10px',
                      background: '#1e222d',
                      border: '1px solid #2a2e39',
                      borderRadius: 4,
                      fontSize: 12,
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 16,
                      alignItems: 'center',
                    }}
                  >
                    <span>
                      Trades: <strong>{scriptResult.stats.totalTrades}</strong>
                    </span>
                    <span>
                      Win Rate: <strong>{scriptResult.stats.winRate}%</strong>
                    </span>
                    <span style={{ color: scriptResult.stats.netProfitPct >= 0 ? '#26a69a' : '#ef5350' }}>
                      Net Profit: <strong>{scriptResult.stats.netProfitPct >= 0 ? '+' : ''}{scriptResult.stats.netProfitPct}%</strong>
                    </span>
                    <span style={{ color: '#787b86' }}>{scriptResult.message}</span>
                  </div>
                  {scriptResult.logs.length > 0 && (
                    <div
                      style={{
                        marginTop: 6,
                        padding: '6px 10px',
                        background: '#131722',
                        border: '1px solid #2a2e39',
                        borderRadius: 4,
                        fontSize: 11,
                        fontFamily: 'monospace',
                        color: '#b2b5be',
                        maxHeight: 84,
                        overflowY: 'auto',
                      }}
                    >
                      <div style={{ color: '#787b86', marginBottom: 4, fontWeight: 600 }}>
                        Console Logs
                      </div>
                      {scriptResult.logs.map((log, idx) => (
                        <div key={idx} style={{ lineHeight: 1.4 }}>
                          {log}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          )}
          <div
            style={{
              height: 28,
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 10px',
              background: '#1e222d',
              borderTop: '1px solid #2a2e39',
              fontSize: 12,
              color: '#9db2bd',
            }}
          >
            <button
              type="button"
              onClick={() => setShowScriptPanel((v) => !v)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 22,
                padding: '0 10px',
                borderRadius: 4,
                border: showScriptPanel ? '1px solid #2962ff' : '1px solid transparent',
                background: showScriptPanel ? 'rgba(41, 98, 255, 0.16)' : 'transparent',
                color: showScriptPanel ? '#ffffff' : '#9db2bd',
                fontSize: 12,
                fontWeight: 500,
                cursor: 'pointer',
              }}
              title="Toggle Pine Editor & Strategy Tester bottom drawer"
            >
              <span>Pine Editor</span>
              <span style={{ fontSize: 10, opacity: 0.75 }}>{showScriptPanel ? '▼' : '▲'}</span>
            </button>
            <span style={{ fontSize: 11, color: '#787b86' }}>
              {showScriptPanel ? `Drawer: ${scriptDrawerHeight}px (drag top edge to resize)` : 'Click Pine Editor to open script drawer'}
            </span>
          </div>
        </main>

        <WatchlistSidebar
          items={watchlist}
          activeSymbol={activePane.symbol}
          onSelectSymbol={(symbol) => updatePane(activePane.id, { symbol })}
        />
      </div>
      {contextMenu && (
        <div
          style={{
            position: 'fixed',
            left: contextMenu.x,
            top: contextMenu.y,
            zIndex: 1000,
            background: '#1e222d',
            border: '1px solid #2a2e39',
            borderRadius: 4,
            boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
            padding: 4,
            minWidth: 130,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="tv-tf-btn"
            style={{ textAlign: 'left', padding: '5px 10px', width: '100%' }}
            onClick={() => {
              const sym = contextMenu.symbol;
              setWatchlist((prev) =>
                prev.some((item) => item.symbol === sym)
                  ? prev
                  : [
                      ...prev,
                      {
                        symbol: sym,
                        name: sym,
                        exchange: 'COINBASE',
                        price: 0,
                        change: 0,
                        changePercent: 0,
                      },
                    ]
              );
              window.dispatchEvent(
                new CustomEvent('chartview:add-to-watchlist', { detail: { symbol: sym } })
              );
              setContextMenu(null);
            }}
          >
            Add {contextMenu.symbol} to Watchlist
          </button>
          {contextMenu.drawingId !== null && (
            <>
              <button
                type="button"
                className="tv-tf-btn"
                style={{ textAlign: 'left', padding: '5px 10px', width: '100%' }}
                onClick={() => {
                  if (contextMenu.drawingId === null) return;
                  setSelectedDrawingId(contextMenu.drawingId);
                  setSettingsDrawingId(contextMenu.drawingId);
                  setContextMenu(null);
                }}
              >
                Settings
              </button>
              <button
                type="button"
                className="tv-tf-btn"
                style={{ textAlign: 'left', padding: '5px 10px', width: '100%', color: '#ef5350' }}
                onClick={() => {
                  if (contextMenu.drawingId === null) return;
                  handleDeleteDrawing(contextMenu.symbol, contextMenu.drawingId);
                  setContextMenu(null);
                }}
              >
                Delete
              </button>
            </>
          )}
        </div>
      )}
      {alertToast && (
        <div
          style={{
            position: 'fixed',
            bottom: 20,
            right: 20,
            zIndex: 1100,
            background: '#f59e0b',
            color: '#131722',
            fontWeight: 600,
            fontSize: 13,
            padding: '10px 16px',
            borderRadius: 6,
            boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
          }}
        >
          {alertToast}
        </div>
      )}
    </div>
  );
}

export default App;
