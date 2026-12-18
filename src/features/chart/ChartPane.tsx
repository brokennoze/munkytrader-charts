import { useEffect, useRef, useState } from 'react';
import { LightweightChartAdapter } from '../../engine/LightweightChartAdapter';
import type { ChartAdapter, ChartType } from '../../engine/ChartAdapter';
import { marketApi } from '../../services/marketApi';
import type { Timeframe } from '../../types/market';


export interface ChartPaneProps {
  symbol: string;
  timeframe: Timeframe;
  chartType?: ChartType;
  /** Called once the adapter exists (and with null on teardown). */
  onAdapter?: (adapter: ChartAdapter | null) => void;
}

type Status = 'loading' | 'ready' | 'error';

export function ChartPane({ symbol, timeframe, chartType = 'candles', onAdapter }: ChartPaneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const adapterRef = useRef<ChartAdapter | null>(null);
  const onAdapterRef = useRef(onAdapter);
  const [status, setStatus] = useState<Status>('loading');
  const [legend, setLegend] = useState<string>('');

  useEffect(() => {
    onAdapterRef.current = onAdapter;
  }, [onAdapter]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const adapter = new LightweightChartAdapter(host);
    adapterRef.current = adapter;
    onAdapterRef.current?.(adapter);
    const off = adapter.onCrosshairMove((info) =>
      setLegend(info && info.price !== null ? `Price ${info.price.toFixed(2)}` : ''),
    );
    return () => {
      off();
      onAdapterRef.current?.(null);
      adapter.destroy();
      adapterRef.current = null;
    };
  }, []);

  useEffect(() => {
    adapterRef.current?.setChartType(chartType);
  }, [chartType]);

  useEffect(() => {
    const adapter = adapterRef.current;
    if (!adapter) return;
    let cancelled = false;
    let unsub: (() => void) | null = null;
    setStatus('loading');
    marketApi
      .getCandles(symbol, timeframe)
      .then((candles) => {
        if (cancelled) return;
        adapter.setCandles(candles);
        setStatus('ready');
        unsub = marketApi.subscribe(symbol, timeframe, (c) => {
          if (!cancelled) adapter.updateLast(c);
        });
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [symbol, timeframe]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={hostRef} style={{ width: '100%', height: '100%' }} />
      <div style={{ position: 'absolute', top: 8, left: 8, color: '#b2b5be', font: '12px sans-serif', pointerEvents: 'none' }}>
        {symbol} · {timeframe} {status === 'loading' ? '· loading…' : ''}
        {status === 'error' ? '· failed to load data' : ''} {legend}
      </div>
    </div>
  );
}

