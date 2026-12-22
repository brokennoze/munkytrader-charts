import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, RotateCcw, Settings } from 'lucide-react';
import { LightweightChartAdapter } from '../../engine/LightweightChartAdapter';
import type { ChartAdapter, ChartType as AdapterChartType } from '../../engine/ChartAdapter';
import { TIMEFRAMES, type Candle, type Timeframe } from '../../data/timeframes';
import type { ConnectionState } from '../../data/types';
import { isAbortError } from '../../data/marketDataClient';
import type { Drawing, DrawingState, MagnetMode } from '../../domain/drawings';
import {
  computeIndicator,
  getIndicatorDefinition,
  type IndicatorInstance,
  type IndicatorOutputSeries,
} from '../../domain/indicators';
import type {
  ChartType as StorageChartType,
  IndicatorConfig,
  PaneAppearance,
} from '../../storage/schemas';
import { useDrawingsStore } from '../../store';
import { DrawingsController } from '../drawings/DrawingsController';
import { IndicatorLegend } from '../indicators';
import { runScriptSync } from '../scripting';
import { ChartSettingsDialog } from './ChartSettingsDialog';
import { IndicatorSubPane } from './IndicatorSubPane';
import { OverlayIndicatorsPrimitive } from './OverlayIndicatorsPrimitive';
import {
  normalizeCryptoSymbol,
  sharedHistoryStore,
  sharedSocketManager,
} from './marketDataRuntime';

export interface ChartPaneProps {
  symbol: string;
  timeframe: Timeframe;
  chartType?: StorageChartType;
  appearance?: PaneAppearance;
  indicators?: readonly IndicatorInstance[];
  scriptIndicators?: readonly IndicatorConfig[];
  magnetMode?: MagnetMode;
  readOnly?: boolean;
  showHeader?: boolean;
  onTimeframeChange?: (tf: Timeframe) => void;
  onChartTypeChange?: (type: StorageChartType) => void;
  onAppearanceChange?: (appearance: PaneAppearance | undefined) => void;
  onToggleIndicatorVisibility?: (id: string) => void;
  onOpenIndicatorSettings?: (instance: IndicatorInstance) => void;
  onRemoveIndicator?: (id: string) => void;
  onAdapter?: (adapter: ChartAdapter | null) => void;
  onDrawingsController?: (controller: DrawingsController | null, state: DrawingState | null) => void;
  onCandlesChange?: (candles: readonly Candle[]) => void;
  onPriceUpdate?: (symbol: string, price: number) => void;
}

interface LoadResult {
  key: string;
  status: 'ready' | 'error';
  error: string | null;
}

const CHART_TYPE_OPTIONS: readonly { value: StorageChartType; label: string }[] = [
  { value: 'candlestick', label: 'Candles' },
  { value: 'line', label: 'Line' },
  { value: 'area', label: 'Area' },
];

const CONNECTION_COLOR: Readonly<Record<ConnectionState, string>> = {
  live: '#26a69a',
  reconnecting: '#ff9800',
  offline: '#ef5350',
};

function toAdapterChartType(type: StorageChartType): AdapterChartType {
  if (type === 'line') return 'line';
  if (type === 'area') return 'area';
  return 'candles';
}

export function ChartPane({
  symbol,
  timeframe,
  chartType = 'candlestick',
  appearance,
  indicators = [],
  scriptIndicators = [],
  magnetMode = 'weak',
  readOnly = false,
  showHeader = true,
  onTimeframeChange,
  onChartTypeChange,
  onAppearanceChange,
  onToggleIndicatorVisibility,
  onOpenIndicatorSettings,
  onRemoveIndicator,
  onAdapter,
  onDrawingsController,
  onCandlesChange,
  onPriceUpdate,
}: ChartPaneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const adapterRef = useRef<ChartAdapter | null>(null);
  const overlayRef = useRef<OverlayIndicatorsPrimitive | null>(null);
  const controllerRef = useRef<DrawingsController | null>(null);

  const onAdapterRef = useRef(onAdapter);
  const onDrawingsControllerRef = useRef(onDrawingsController);
  const onCandlesChangeRef = useRef(onCandlesChange);
  const onPriceUpdateRef = useRef(onPriceUpdate);

  const [retryNonce, setRetryNonce] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loadResult, setLoadResult] = useState<LoadResult | null>(null);
  const [candles, setCandles] = useState<readonly Candle[]>([]);
  const [crosshairPrice, setCrosshairPrice] = useState<number | null>(null);
  const [connState, setConnState] = useState<ConnectionState>(() => sharedSocketManager.getState());

  const loadDrawingsForSymbol = useDrawingsStore((s) => s.loadDrawingsForSymbol);
  const setDrawingsForSymbol = useDrawingsStore((s) => s.setDrawingsForSymbol);

  const normalizedSymbol = normalizeCryptoSymbol(symbol);
  const requestKey = `${normalizedSymbol}|${timeframe}|${retryNonce}`;
  const status: 'loading' | 'ready' | 'error' =
    loadResult && loadResult.key === requestKey ? loadResult.status : 'loading';
  const errorMessage = loadResult && loadResult.key === requestKey ? loadResult.error : null;

  useEffect(() => {
    onAdapterRef.current = onAdapter;
    onDrawingsControllerRef.current = onDrawingsController;
    onCandlesChangeRef.current = onCandlesChange;
    onPriceUpdateRef.current = onPriceUpdate;
  });

  // Mount LightweightChartAdapter + overlay primitive once per pane instance.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const adapter = new LightweightChartAdapter(host);
    const overlay = new OverlayIndicatorsPrimitive(adapter);
    const detachOverlay = adapter.attachPrimitive(overlay);
    adapterRef.current = adapter;
    overlayRef.current = overlay;
    onAdapterRef.current?.(adapter);

    const offCrosshair = adapter.onCrosshairMove((info) => {
      setCrosshairPrice(info && info.price !== null ? info.price : null);
    });

    return () => {
      offCrosshair();
      detachOverlay();
      onAdapterRef.current?.(null);
      adapter.destroy();
      adapterRef.current = null;
      overlayRef.current = null;
    };
  }, []);

  useEffect(() => {
    adapterRef.current?.setChartType(toAdapterChartType(chartType));
  }, [chartType]);

  // Wire DrawingsController per symbol and persist changes to useDrawingsStore.
  useEffect(() => {
    const adapter = adapterRef.current;
    if (!adapter) return;

    const initial = useDrawingsStore.getState().drawingsBySymbol[normalizedSymbol] ?? [];
    const controller = new DrawingsController(adapter, normalizedSymbol, initial, readOnly);
    controller.setMagnet(magnetMode);
    controllerRef.current = controller;
    onDrawingsControllerRef.current?.(controller, controller.state);

    let lastSaved: readonly Drawing[] = controller.state.drawings;
    const unsub = controller.subscribe((nextState) => {
      onDrawingsControllerRef.current?.(controller, nextState);
      if (!readOnly && nextState.drawings !== lastSaved) {
        lastSaved = nextState.drawings;
        void setDrawingsForSymbol(normalizedSymbol, nextState.drawings);
      }
    });

    let cancelled = false;
    void loadDrawingsForSymbol(normalizedSymbol).then((loaded) => {
      if (cancelled || controllerRef.current !== controller) return;
      lastSaved = loaded;
      controller.load(normalizedSymbol, loaded);
    });

    return () => {
      cancelled = true;
      unsub();
      onDrawingsControllerRef.current?.(null, null);
      controller.destroy();
      controllerRef.current = null;
    };
  }, [normalizedSymbol, readOnly, loadDrawingsForSymbol, setDrawingsForSymbol, magnetMode]);

  useEffect(() => {
    controllerRef.current?.setMagnet(magnetMode);
  }, [magnetMode]);

  // Observe shared socket connection state.
  useEffect(() => {
    return sharedSocketManager.onState((s) => setConnState(s));
  }, []);

  // Load real candles & subscribe to live ticks.
  useEffect(() => {
    const adapter = adapterRef.current;
    if (!adapter) return;
    const abortCtrl = new AbortController();
    let cancelled = false;
    let unsubTick: (() => void) | null = null;

    sharedHistoryStore
      .load(normalizedSymbol, timeframe, { signal: abortCtrl.signal, force: retryNonce > 0 })
      .then((loaded) => {
        if (cancelled) return;
        if (loaded.length === 0) {
          setCandles([]);
          setLoadResult({
            key: requestKey,
            status: 'error',
            error: `No market data returned for ${normalizedSymbol} (${timeframe}).`,
          });
          return;
        }
        adapter.setCandles(loaded);
        setCandles(loaded);
        onCandlesChangeRef.current?.(loaded);
        const last = loaded[loaded.length - 1];
        if (last) onPriceUpdateRef.current?.(normalizedSymbol, last.close);
        setLoadResult({ key: requestKey, status: 'ready', error: null });

        let loadingOlder = false;
        const offViewport = adapter.onViewportChange(() => {
          if (cancelled || loadingOlder || sharedHistoryStore.isExhausted(normalizedSymbol, timeframe)) {
            return;
          }
          const range = adapter.getVisibleLogicalRange?.();
          if (!range || range.from > 60) return;

          loadingOlder = true;
          const prevRange = range;
          void sharedHistoryStore
            .loadOlder(normalizedSymbol, timeframe, abortCtrl.signal)
            .then((added) => {
              if (cancelled || added <= 0) return;
              const expanded = sharedHistoryStore.peek(normalizedSymbol, timeframe);
              if (!expanded) return;
              adapter.setCandles(expanded, { fit: false });
              adapter.setVisibleLogicalRange?.({
                from: prevRange.from + added,
                to: prevRange.to + added,
              });
              setCandles(expanded);
              onCandlesChangeRef.current?.(expanded);
            })
            .catch(() => {
              // Ignore transient scroll-back failures
            })
            .finally(() => {
              loadingOlder = false;
            });
        });

        unsubTick = sharedSocketManager.subscribe(normalizedSymbol, (tick) => {
          if (cancelled) return;
          const updated = sharedHistoryStore.applyTick(normalizedSymbol, timeframe, tick);
          const latest = updated?.[updated.length - 1];
          if (latest) {
            adapter.updateLast(latest);
            setCandles(updated);
            onCandlesChangeRef.current?.(updated);
            onPriceUpdateRef.current?.(normalizedSymbol, latest.close);
          }
        });

        const prevUnsub = unsubTick;
        unsubTick = () => {
          offViewport();
          prevUnsub();
        };
      })
      .catch((err: unknown) => {
        if (cancelled || isAbortError(err)) return;
        const msg = err instanceof Error ? err.message : `Failed to load ${normalizedSymbol}`;
        setLoadResult({ key: requestKey, status: 'error', error: msg });
      });

    return () => {
      cancelled = true;
      abortCtrl.abort();
      unsubTick?.();
    };
  }, [normalizedSymbol, timeframe, retryNonce, requestKey]);

  useEffect(() => {
    adapterRef.current?.setAppearance?.(appearance ?? {});
  }, [appearance]);

  // Compute active indicators whenever candles or indicator instances change.
  const computedIndicators = useMemo(() => {
    const byId: Record<string, IndicatorOutputSeries[]> = {};
    const overlays: IndicatorOutputSeries[] = [];
    const subPanes: Array<{ instance: IndicatorInstance; series: IndicatorOutputSeries[] }> = [];

    if (candles.length === 0) {
      return { byId, overlays, subPanes };
    }

    for (const inst of indicators) {
      if (!inst.visible) continue;
      const series = computeIndicator(inst, candles);
      byId[inst.id] = series;
      const def = getIndicatorDefinition(inst.indicatorId);
      if (def.placement === 'overlay') {
        overlays.push(...series);
      } else {
        subPanes.push({ instance: inst, series });
      }
    }

    for (const cfg of scriptIndicators) {
      if (!cfg.enabled || !cfg.scriptCode) continue;
      try {
        const res = runScriptSync({
          code: cfg.scriptCode,
          bars: candles,
          symbol: normalizedSymbol,
          timeframe,
          inputOverrides: cfg.inputs,
        });
        if (!res.ok) continue;
        const singlePlot = res.plots.length === 1;
        for (const plot of res.plots) {
          if (!plot.overlay) continue;
          const data: Array<{ time: number; value: number }> = [];
          for (const pt of plot.points) {
            if (pt.value !== null && Number.isFinite(pt.value)) {
              data.push({ time: pt.time, value: pt.value });
            }
          }
          overlays.push({
            key: `${cfg.id}:${plot.id}`,
            label: plot.title || cfg.scriptName || 'Script',
            type: plot.style === 'histogram' ? 'histogram' : plot.style === 'area' ? 'area' : 'line',
            color: singlePlot && cfg.color ? cfg.color : plot.color,
            lineWidth: cfg.lineWidth ?? plot.lineWidth,
            lineStyle: plot.style === 'dashed' ? 'dashed' : (cfg.lineStyle ?? 'solid'),
            data,
          });
        }
      } catch {
        // Keep chart rendering even if a script fails on the current bars
      }
    }
    return { byId, overlays, subPanes };
  }, [indicators, scriptIndicators, candles, normalizedSymbol, timeframe]);

  useEffect(() => {
    overlayRef.current?.setSeries(computedIndicators.overlays);
  }, [computedIndicators.overlays]);

  const lastCandle = candles[candles.length - 1];
  const displayPrice = crosshairPrice ?? lastCandle?.close ?? null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#0f1115' }}>
      {showHeader && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '4px 8px',
            background: '#161a25',
            borderBottom: '1px solid #2a2e39',
            fontSize: 12,
            color: '#d1d4dc',
            flexWrap: 'wrap',
            flexShrink: 0,
          }}
        >
          <span
            title={`Feed: ${connState}`}
            aria-label={`Connection status: ${connState}`}
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: CONNECTION_COLOR[connState],
              flexShrink: 0,
            }}
          />
          <strong style={{ color: '#f0f3fa', letterSpacing: 0.2 }}>{normalizedSymbol}</strong>
          {displayPrice !== null && (
            <span style={{ color: '#9598a1', fontVariantNumeric: 'tabular-nums' }}>
              {displayPrice >= 100 ? displayPrice.toFixed(2) : displayPrice.toFixed(4)}
            </span>
          )}

          {!readOnly && onTimeframeChange && (
            <div style={{ display: 'inline-flex', gap: 2, marginLeft: 4 }}>
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => onTimeframeChange(tf)}
                  style={{
                    padding: '2px 6px',
                    borderRadius: 3,
                    border: 'none',
                    background: tf === timeframe ? 'rgba(41, 98, 255, 0.28)' : 'transparent',
                    color: tf === timeframe ? '#5b9cf6' : '#868d9d',
                    cursor: 'pointer',
                    fontSize: 11,
                    fontWeight: tf === timeframe ? 600 : 400,
                  }}
                >
                  {tf.toUpperCase()}
                </button>
              ))}
            </div>
          )}

          {!readOnly && onChartTypeChange && (
            <div style={{ display: 'inline-flex', gap: 2, marginLeft: 'auto' }}>
              {CHART_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChartTypeChange(opt.value)}
                  style={{
                    padding: '2px 6px',
                    borderRadius: 3,
                    border: 'none',
                    background: opt.value === chartType ? '#2a2e39' : 'transparent',
                    color: opt.value === chartType ? '#f0f3fa' : '#868d9d',
                    cursor: 'pointer',
                    fontSize: 11,
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        <div ref={hostRef} style={{ width: '100%', height: '100%' }} />

        {indicators.length > 0 && onToggleIndicatorVisibility && onOpenIndicatorSettings && onRemoveIndicator && (
          <div style={{ position: 'absolute', top: 8, left: 8, zIndex: 10, pointerEvents: 'none' }}>
            <IndicatorLegend
              instances={indicators}
              seriesByInstanceId={computedIndicators.byId}
              onToggleVisibility={onToggleIndicatorVisibility}
              onOpenSettings={onOpenIndicatorSettings}
              onRemove={onRemoveIndicator}
            />
          </div>
        )}

        {onAppearanceChange && (
          <button
            type="button"
            aria-label="Chart settings"
            title="Chart settings"
            onClick={(e) => {
              e.stopPropagation();
              setSettingsOpen(true);
            }}
            className="absolute bottom-1 right-1 z-20 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded border border-[#2a2e39]/80 bg-[#1e222d]/85 text-[#868d9d] hover:border-[#3d4455] hover:text-[#f0f3fa]"
          >
            <Settings size={11} />
          </button>
        )}

        {status === 'loading' && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(15, 17, 21, 0.72)',
              color: '#b2b5be',
              fontSize: 13,
              zIndex: 15,
            }}
          >
            Loading {normalizedSymbol} ({timeframe.toUpperCase()})…
          </div>
        )}

        {status === 'error' && (
          <div
            role="alert"
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              padding: 16,
              background: 'rgba(15, 17, 21, 0.92)',
              color: '#d1d4dc',
              textAlign: 'center',
              zIndex: 20,
            }}
          >
            <AlertCircle size={24} color="#ef5350" />
            <div style={{ fontSize: 13, fontWeight: 600 }}>Unable to load market data</div>
            <div style={{ fontSize: 12, color: '#868d9d', maxWidth: 320 }}>{errorMessage}</div>
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                borderRadius: 5,
                border: 'none',
                background: '#2962ff',
                color: '#ffffff',
                fontSize: 12,
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              <RotateCcw size={13} />
              Retry
            </button>
          </div>
        )}
      </div>

      {computedIndicators.subPanes.map(({ instance, series }) => (
        <IndicatorSubPane key={instance.id} instance={instance} series={series} />
      ))}

      {onAppearanceChange && (
        <ChartSettingsDialog
          open={settingsOpen}
          symbol={normalizedSymbol}
          appearance={appearance ?? {}}
          onChange={(next) => onAppearanceChange(next)}
          onReset={() => onAppearanceChange(undefined)}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
