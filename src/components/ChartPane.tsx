import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, History, Maximize2, Minimize2, Pause, Play, RotateCcw, SkipBack, SkipForward, X } from 'lucide-react';
import { marketApi } from '../services/marketApi';
import type { Candle, PriceAlert, Timeframe, WatchlistItem } from '../types/market';
import type { DrawingObject, DrawingToolType } from '../stubs/drawings';
import type { IndicatorConfig } from '../stubs/indicators';
import { CandlestickChart, type ChartType } from './CandlestickChart';
import { OscillatorSubPane, type OscillatorMode } from './OscillatorSubPane';

export interface ScriptPlotLine {
  id: string;
  color: string;
  values: (number | null)[];
}

export interface ScriptPlotMarker {
  time: number;
  type: 'buy' | 'sell';
  price: number;
  reason: string;
}

export interface ScriptPlotData {
  lines: ScriptPlotLine[];
  markers: ScriptPlotMarker[];
}

export interface ChartPaneConfig {
  id: string;
  symbol: string;
  timeframe: Timeframe;
  visibleCount: number;
}

interface ChartPaneProps {
  pane: ChartPaneConfig;
  isActive: boolean;
  watchlist: WatchlistItem[];
  timeframes: Timeframe[];
  activeTool: DrawingToolType;
  drawings: DrawingObject[];
  indicators: IndicatorConfig[];
  alerts: PriceAlert[];
  chartType?: ChartType;
  scriptPlot?: ScriptPlotData | null;
  onLivePrice?: (symbol: string, price: number) => void;
  selectedDrawingId: string | null;
  onSelectDrawing: (id: string | null) => void;
  onContextMenuDrawing: (id: string, clientX: number, clientY: number) => void;
  onContextMenu?: (x: number, y: number, drawingId: string | null) => void;
  onAddDrawing: (symbol: string, drawing: DrawingObject) => void;
  onUpdateDrawing: (symbol: string, drawing: DrawingObject) => void;
  onSelect: (id: string) => void;
  onChangeSymbol: (id: string, symbol: string) => void;
  onChangeTimeframe: (id: string, timeframe: Timeframe) => void;
  onChangeVisibleCount: (id: string, count: number) => void;
}

export const ChartPane: React.FC<ChartPaneProps> = ({
  pane,
  isActive,
  watchlist,
  timeframes,
  activeTool,
  drawings,
  indicators,
  alerts,
  chartType = 'candlestick',
  scriptPlot,
  onLivePrice,
  selectedDrawingId,
  onSelectDrawing,
  onContextMenuDrawing,
  onContextMenu,
  onAddDrawing,
  onUpdateDrawing,
  onSelect,
  onChangeSymbol,
  onChangeTimeframe,
  onChangeVisibleCount,
}) => {
  const [candles, setCandles] = useState<Candle[]>([]);
  const [saved, setSaved] = useState(false);
  const [oscillatorMode, setOscillatorMode] = useState<OscillatorMode>('rsi');
  const [activeOscillators, setActiveOscillators] = useState<Array<'rsi' | 'macd'>>(['rsi']);

  useEffect(() => {
    const onSetOscillator = (e: Event) => {
      const mode = (e as CustomEvent<OscillatorMode>).detail;
      if (mode) setOscillatorMode(mode);
    };
    const onSetOscillators = (e: Event) => {
      const next = (e as CustomEvent<Array<'rsi' | 'macd'>>).detail;
      if (Array.isArray(next)) setActiveOscillators(next);
    };
    window.addEventListener('chartview:set-oscillator', onSetOscillator);
    window.addEventListener('chartview:set-oscillators', onSetOscillators);
    return () => {
      window.removeEventListener('chartview:set-oscillator', onSetOscillator);
      window.removeEventListener('chartview:set-oscillators', onSetOscillators);
    };
  }, []);
  const [replayMode, setReplayMode] = useState(false);
  const [replayIndex, setReplayIndex] = useState(15);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<'1x' | '2x' | '5x' | '10x'>('1x');
  const [isMaximized, setIsMaximized] = useState(false);
  const paneRef = useRef<HTMLDivElement>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onLivePriceRef = useRef(onLivePrice);
  const replayModeRef = useRef(replayMode);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isMaximized) {
        setIsMaximized(false);
      } else if (isActive && e.altKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setIsMaximized(v => !v);
      } else if (isActive && e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setReplayMode(v => !v);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMaximized, isActive]);

  const handleExportPng = () => {
    const canvas = paneRef.current?.querySelector('canvas');
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${pane.symbol}_${pane.timeframe}_${new Date().toISOString().slice(0, 10)}.png`;
    link.click();
    setSaved(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSaved(false), 1500);
  };

  useEffect(() => {
    onLivePriceRef.current = onLivePrice;
  }, [onLivePrice]);

  useEffect(() => {
    replayModeRef.current = replayMode;
  }, [replayMode]);

  useEffect(() => {
    if (!replayMode || !isPlaying) return;
    const intervalMs =
      playbackSpeed === '1x'
        ? 600
        : playbackSpeed === '2x'
          ? 300
          : playbackSpeed === '5x'
            ? 120
            : 60;
    const timer = setInterval(() => {
      setReplayIndex((prev) => {
        if (prev >= candles.length) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [replayMode, isPlaying, playbackSpeed, candles.length]);

  useEffect(() => {
    let cancelled = false;
    marketApi.getCandles(pane.symbol, pane.timeframe).then((data) => {
      if (!cancelled) {
        setCandles(data);
      }
    });

    const unsubscribe = marketApi.subscribe(pane.symbol, pane.timeframe, (incoming) => {
      if (cancelled || replayModeRef.current) return;
      onLivePriceRef.current?.(pane.symbol, incoming.close);
      setCandles((prev) => {
        if (prev.length === 0) return [incoming];
        const last = prev[prev.length - 1];
        if (incoming.time === last.time) {
          return [...prev.slice(0, -1), { ...last, high: Math.max(last.high, incoming.high), low: Math.min(last.low, incoming.low), close: incoming.close, volume: Math.max(last.volume, incoming.volume) }];
        }
        if (incoming.time > last.time) {
          return [...prev, incoming];
        }
        return prev;
      });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [pane.symbol, pane.timeframe]);

  const minReplayIndex = Math.min(15, candles.length);

  const toggleReplayMode = () => {
    if (replayMode) {
      setReplayMode(false);
      setIsPlaying(false);
    } else {
      const initial = Math.min(
        candles.length,
        Math.max(minReplayIndex, Math.round(candles.length * 0.6))
      );
      setReplayIndex(initial);
      setIsPlaying(false);
      setReplayMode(true);
    }
  };

  const handleResetView = () => {
    onChangeVisibleCount(pane.id, 60);
    if (replayMode) {
      setReplayMode(false);
      setIsPlaying(false);
    }
  };

  const displayedCandles = replayMode ? candles.slice(0, replayIndex) : candles;

  return (
    <div
      ref={paneRef}
      className={`tv-chart-pane ${isActive ? 'active' : ''}`}
      onMouseDown={() => onSelect(pane.id)}
      style={
        isMaximized
          ? { position: 'fixed', inset: 0, zIndex: 40, background: '#131722' }
          : undefined
      }
    >
      <div className="tv-pane-toolbar" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        <select
          className="tv-pane-select"
          value={pane.symbol}
          onChange={(e) => onChangeSymbol(pane.id, e.target.value)}
          title="Select instrument"
          aria-label="Select instrument"
          style={{ height: '24px', boxSizing: 'border-box' }}
        >
          {!watchlist.some((item) => item.symbol === pane.symbol) && (
            <option key={pane.symbol} value={pane.symbol}>
              {pane.symbol}
            </option>
          )}
          {watchlist.map((item) => (
            <option key={item.symbol} value={item.symbol}>
              {item.symbol}
            </option>
          ))}
        </select>

        <select
          className="tv-pane-select tv-pane-tf-select"
          value={pane.timeframe}
          onChange={(e) => onChangeTimeframe(pane.id, e.target.value as Timeframe)}
          title="Select timeframe"
          aria-label="Select timeframe"
          style={{ height: '24px', boxSizing: 'border-box' }}
        >
          {timeframes.map((tf) => (
            <option key={tf} value={tf}>
              {tf}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="tv-pane-osc-btn"
          onClick={() =>
            setOscillatorMode((prev) =>
              prev === 'off' ? 'rsi' : prev === 'rsi' ? 'macd' : 'off'
            )
          }
          title="Cycle oscillator sub-pane (RSI / MACD / Off)"
          aria-label="Cycle oscillator sub-pane"
          style={{
            marginLeft: 'auto',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '24px',
            boxSizing: 'border-box',
            background: oscillatorMode === 'off' ? 'transparent' : 'rgba(41, 98, 255, 0.2)',
            border: '1px solid rgba(148, 163, 184, 0.25)',
            borderRadius: '3px',
            color: oscillatorMode === 'off' ? 'inherit' : '#60a5fa',
            cursor: 'pointer',
            fontSize: '11px',
            padding: '0 6px',
          }}
        >
          {oscillatorMode === 'off' ? 'OSC' : oscillatorMode.toUpperCase()}
        </button>

        <button
          type="button"
          className="tv-pane-replay-btn"
          onClick={toggleReplayMode}
          title={replayMode ? 'Exit Bar Replay' : 'Bar Replay Mode'}
          aria-label={replayMode ? 'Exit Bar Replay' : 'Bar Replay Mode'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            height: '24px',
            boxSizing: 'border-box',
            background: replayMode ? 'rgba(41, 98, 255, 0.2)' : 'transparent',
            border: replayMode ? '1px solid rgba(96, 165, 250, 0.4)' : '1px solid transparent',
            borderRadius: '3px',
            color: replayMode ? '#60a5fa' : 'inherit',
            cursor: 'pointer',
            fontSize: '11px',
            padding: '0 6px',
          }}
        >
          <History size={14} />
          <span>Replay</span>
        </button>

        <button
          type="button"
          className="tv-pane-export-btn"
          onClick={handleExportPng}
          title={saved ? 'Saved!' : 'Export chart as PNG'}
          aria-label={saved ? 'Saved!' : 'Export chart as PNG'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '24px',
            boxSizing: 'border-box',
            background: 'transparent',
            border: 'none',
            borderRadius: '3px',
            color: saved ? '#22c55e' : 'inherit',
            cursor: 'pointer',
            padding: '0 5px',
          }}
        >
          {saved ? <Check size={14} /> : <Camera size={14} />}
        </button>

        <button
          type="button"
          className="tv-pane-reset-btn"
          onClick={handleResetView}
          title="Reset View"
          aria-label="Reset View"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '24px',
            boxSizing: 'border-box',
            background: 'transparent',
            border: 'none',
            borderRadius: '3px',
            color: 'inherit',
            cursor: 'pointer',
            padding: '0 5px',
          }}
        >
          <RotateCcw size={14} />
        </button>

        <button
          type="button"
          className="tv-pane-maximize-btn"
          onClick={() => setIsMaximized((prev) => !prev)}
          title={isMaximized ? 'Restore Pane (Esc)' : 'Maximize Pane'}
          aria-label={isMaximized ? 'Restore Pane' : 'Maximize Pane'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '24px',
            boxSizing: 'border-box',
            background: isMaximized ? 'rgba(41, 98, 255, 0.2)' : 'transparent',
            border: 'none',
            borderRadius: '3px',
            color: isMaximized ? '#60a5fa' : 'inherit',
            cursor: 'pointer',
            padding: '0 5px',
          }}
        >
          {isMaximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>
      </div>

      {replayMode && (
        <div
          className="tv-replay-bar"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '4px 10px',
            background: 'rgba(15, 23, 42, 0.9)',
            borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
            fontSize: '11px',
            color: '#e2e8f0',
          }}
        >
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setReplayIndex((prev) => Math.max(minReplayIndex, prev - 1));
            }}
            disabled={replayIndex <= minReplayIndex}
            title="Step Backward (-1)"
            aria-label="Step Backward"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: 'transparent',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              borderRadius: '3px',
              color: 'inherit',
              cursor: replayIndex <= minReplayIndex ? 'not-allowed' : 'pointer',
              opacity: replayIndex <= minReplayIndex ? 0.4 : 1,
              padding: '2px 4px',
            }}
          >
            <SkipBack size={12} />
          </button>

          <button
            type="button"
            onClick={() => {
              if (replayIndex >= candles.length) {
                setReplayIndex(minReplayIndex);
                setIsPlaying(true);
              } else {
                setIsPlaying((prev) => !prev);
              }
            }}
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: 'rgba(41, 98, 255, 0.25)',
              border: '1px solid rgba(96, 165, 250, 0.4)',
              borderRadius: '3px',
              color: '#60a5fa',
              cursor: 'pointer',
              padding: '2px 6px',
            }}
          >
            {isPlaying ? <Pause size={12} /> : <Play size={12} />}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setReplayIndex((prev) => Math.min(candles.length, prev + 1));
            }}
            disabled={replayIndex >= candles.length}
            title="Step Forward (+1)"
            aria-label="Step Forward"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: 'transparent',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              borderRadius: '3px',
              color: 'inherit',
              cursor: replayIndex >= candles.length ? 'not-allowed' : 'pointer',
              opacity: replayIndex >= candles.length ? 0.4 : 1,
              padding: '2px 4px',
            }}
          >
            <SkipForward size={12} />
          </button>

          <select
            value={playbackSpeed}
            onChange={(e) => setPlaybackSpeed(e.target.value as '1x' | '2x' | '5x' | '10x')}
            aria-label="Playback speed"
            style={{
              background: 'rgba(30, 41, 59, 0.9)',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              borderRadius: '3px',
              color: 'inherit',
              fontSize: '11px',
              padding: '1px 4px',
              cursor: 'pointer',
            }}
          >
            <option value="1x">1x</option>
            <option value="2x">2x</option>
            <option value="5x">5x</option>
            <option value="10x">10x</option>
          </select>

          <input
            type="range"
            min={minReplayIndex}
            max={candles.length}
            value={replayIndex}
            onChange={(e) => {
              setIsPlaying(false);
              setReplayIndex(Number(e.target.value));
            }}
            aria-label="Replay scrubber"
            style={{ flex: 1, minWidth: '80px', cursor: 'pointer' }}
          />

          <span style={{ whiteSpace: 'nowrap', color: '#94a3b8' }}>
            Bar {replayIndex} / {candles.length}
            {candles[replayIndex - 1] && (
              <> · {new Date(candles[replayIndex - 1].time * 1000).toLocaleString()}</>
            )}
          </span>

          <button
            type="button"
            onClick={() => {
              setReplayMode(false);
              setIsPlaying(false);
            }}
            title="Exit Replay"
            aria-label="Exit Replay"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2px',
              background: 'transparent',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              borderRadius: '3px',
              color: '#f87171',
              cursor: 'pointer',
              fontSize: '11px',
              padding: '2px 5px',
            }}
          >
            <X size={12} />
            <span>Exit</span>
          </button>
        </div>
      )}

      <div className="tv-pane-canvas-wrap">
        <CandlestickChart
          symbol={pane.symbol}
          candles={displayedCandles}
          chartType={chartType}
          oscillatorMode={oscillatorMode}
          activeOscillators={activeOscillators}
          activeTool={activeTool}
          drawings={drawings.filter((d) => !(d as { hidden?: boolean }).hidden)}
          indicators={indicators}
          alerts={alerts}
          selectedDrawingId={selectedDrawingId}
          onSelectDrawing={onSelectDrawing}
          onContextMenuDrawing={onContextMenuDrawing}
          onContextMenu={onContextMenu}
          onAddDrawing={(drawing) => onAddDrawing(pane.symbol, drawing)}
          onUpdateDrawing={(drawing) => onUpdateDrawing(pane.symbol, drawing)}
          visibleCount={pane.visibleCount}
          onVisibleCountChange={(count) => onChangeVisibleCount(pane.id, count)}
          {...({ scriptPlot: scriptPlot ?? null } as Record<string, unknown>)}
        />
        <OscillatorSubPane
          candles={displayedCandles}
          visibleCount={pane.visibleCount}
          mode={oscillatorMode}
          onModeChange={setOscillatorMode}
        />
      </div>
    </div>
  );
};
