import { useEffect, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Activity, Code2 } from 'lucide-react';
import { marketApi } from './services/marketApi';
import type { Candle, Timeframe, WatchlistItem } from './types/market';
import type { DrawingToolType } from './stubs/drawings';
import { DEFAULT_INDICATORS, type IndicatorConfig } from './stubs/indicators';
import { SAMPLE_SCRIPT_STUB } from './stubs/scripting';
import { CandlestickChart } from './components/CandlestickChart';
import { WatchlistSidebar } from './components/WatchlistSidebar';
import { DrawingToolbar } from './components/DrawingToolbar';
import './App.css';

const TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '1H', '4H', '1D'];
const DEFAULT_VISIBLE_COUNT = 60;

export function App() {
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [activeSymbol, setActiveSymbol] = useState('BTCUSD');
  const [timeframe, setTimeframe] = useState<Timeframe>('1H');
  const [candles, setCandles] = useState<Candle[]>([]);
  const [visibleCount, setVisibleCount] = useState(DEFAULT_VISIBLE_COUNT);
  const [activeTool, setActiveTool] = useState<DrawingToolType>('cursor');

  // Feature stubs state
  const [indicators, setIndicators] = useState<IndicatorConfig[]>(DEFAULT_INDICATORS);
  const [showIndicators, setShowIndicators] = useState(false);
  const [showScriptPanel, setShowScriptPanel] = useState(false);
  const [scriptText, setScriptText] = useState(SAMPLE_SCRIPT_STUB.source);

  useEffect(() => {
    marketApi.getWatchlist().then(setWatchlist);
  }, []);

  useEffect(() => {
    marketApi.getCandles(activeSymbol, timeframe).then(setCandles);
  }, [activeSymbol, timeframe]);

  const handleZoomIn = () => setVisibleCount((c) => Math.max(15, c - 10));
  const handleZoomOut = () => setVisibleCount((c) => Math.min(200, c + 10));
  const handleResetZoom = () => setVisibleCount(DEFAULT_VISIBLE_COUNT);

  const toggleIndicator = (id: string) => {
    setIndicators((prev) =>
      prev.map((ind) => (ind.id === id ? { ...ind, enabled: !ind.enabled } : ind))
    );
  };

  return (
    <div className="tv-shell">
      <header className="tv-topbar">
        <div className="tv-topbar-left">
          <span className="tv-brand">ChartView</span>
          <span className="tv-divider" />
          <span className="tv-active-symbol">{activeSymbol}</span>
          <div className="tv-timeframes">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                className={`tv-tf-btn ${timeframe === tf ? 'active' : ''}`}
                onClick={() => setTimeframe(tf)}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        <div className="tv-topbar-right">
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
        <DrawingToolbar activeTool={activeTool} onSelectTool={setActiveTool} />

        <main className="tv-center">
          <div className="tv-chart-area">
            <CandlestickChart
              symbol={activeSymbol}
              candles={candles}
              activeTool={activeTool}
              visibleCount={visibleCount}
              onVisibleCountChange={setVisibleCount}
            />

            {showIndicators && (
              <div className="tv-stub-popover">
                <div className="stub-header">Indicators (Stub)</div>
                {indicators.map((ind) => (
                  <label key={ind.id} className="stub-checkbox-row">
                    <input
                      type="checkbox"
                      checked={ind.enabled}
                      onChange={() => toggleIndicator(ind.id)}
                    />
                    <span>{ind.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {showScriptPanel && (
            <section className="tv-script-drawer">
              <div className="stub-header">
                <span>Scripting &amp; Triggers (Stub)</span>
                <button
                  type="button"
                  className="tv-tf-btn"
                  onClick={() => setShowScriptPanel(false)}
                >
                  Close
                </button>
              </div>
              <textarea
                className="script-editor"
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                spellCheck={false}
              />
            </section>
          )}
        </main>

        <WatchlistSidebar
          items={watchlist}
          activeSymbol={activeSymbol}
          onSelectSymbol={setActiveSymbol}
        />
      </div>
    </div>
  );
}

export default App;
