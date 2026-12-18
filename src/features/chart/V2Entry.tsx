import { useEffect, useRef, useState } from 'react';
import { ChartPane } from './ChartPane';
import type { ChartAdapter } from '../../engine/ChartAdapter';
import { DrawingsController } from '../drawings/DrawingsController';
import { DRAWING_KINDS, type DrawingKind } from '../../domain/drawings';
import type { Timeframe } from '../../types/market';

const TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '1H', '4H', '1D'];

/** Dev entry for `?v2=1`: chart pane + minimal drawing toolbar. */
export default function V2Entry() {
  const [symbol, setSymbol] = useState('BTCUSD');
  const [tf, setTf] = useState<Timeframe>('1H');
  const [adapter, setAdapter] = useState<ChartAdapter | null>(null);
  const ctlRef = useRef<DrawingsController | null>(null);

  useEffect(() => {
    if (!adapter) return;
    const c = new DrawingsController(adapter, symbol);
    ctlRef.current = c;
    return () => {
      c.destroy();
      ctlRef.current = null;
    };
  }, [adapter, symbol]);

  const arm = (k: DrawingKind) => ctlRef.current?.arm(k);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#0f1115' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: 8, color: '#d1d4dc' }}>
        <input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} />
        {TIMEFRAMES.map((t) => (
          <button key={t} disabled={t === tf} onClick={() => setTf(t)}>{t}</button>
        ))}
        <span style={{ width: 12 }} />
        {DRAWING_KINDS.map((k) => (
          <button key={k} onClick={() => arm(k)}>{k}</button>
        ))}
        <button onClick={() => ctlRef.current?.dispatch({ type: 'undo' })}>undo</button>
        <button onClick={() => ctlRef.current?.dispatch({ type: 'redo' })}>redo</button>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <ChartPane symbol={symbol} timeframe={tf} onAdapter={setAdapter} />
      </div>
    </div>
  );
}
