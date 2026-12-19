import { useEffect, useRef, useState } from 'react';
import type { WatchlistItem } from '../../types/market';
import {
  appendThrottledPrice,
  toCoinbaseProductId,
  type StreamPriceEntry,
  type StreamStatus,
} from './watchlistUtils';

export interface UseCoinbaseTickerStreamResult {
  streamPrices: Record<string, StreamPriceEntry>;
  priceHistory: Record<string, number[]>;
  headerStreamStatus: StreamStatus;
  getTickerStreamStatus: (symbol: string, exchange: string) => StreamStatus;
}

export function useCoinbaseTickerStream(items: WatchlistItem[]): UseCoinbaseTickerStreamResult {
  const [prevItems, setPrevItems] = useState<WatchlistItem[]>(items);
  const [priceHistory, setPriceHistory] = useState<Record<string, number[]>>({});
  const lastHistoryAppendRef = useRef<Record<string, number>>({});
  const [streamPrices, setStreamPrices] = useState<Record<string, StreamPriceEntry>>({});
  const pendingTicksRef = useRef<
    Record<string, { price: number; changePercent?: number; lastTickAt: number }>
  >({});
  const [wsStatus, setWsStatus] = useState<'connecting' | 'open' | 'closed' | 'error'>('connecting');
  const [statusNow, setStatusNow] = useState<number>(() => Date.now());

  if (items !== prevItems) {
    setPrevItems(items);
    setPriceHistory((prev) => {
      const now = Date.now();
      let changed = false;
      const next = { ...prev };
      for (const item of items) {
        if (!Number.isFinite(item.price) || item.price <= 0) continue;
        const updated = appendThrottledPrice(
          next[item.symbol],
          item.price,
          item.symbol,
          lastHistoryAppendRef.current,
          now,
        );
        if (updated) {
          next[item.symbol] = updated;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }

  useEffect(() => {
    const id = window.setInterval(() => setStatusNow(Date.now()), 2000);
    return () => window.clearInterval(id);
  }, []);

  const cryptoProductEntries = items
    .map((item) => {
      const productId = toCoinbaseProductId(item.symbol, item.exchange);
      return productId ? { symbol: item.symbol, productId } : null;
    })
    .filter((entry): entry is { symbol: string; productId: string } => entry !== null);

  const cryptoProductsKey = cryptoProductEntries
    .map((e) => `${e.symbol}:${e.productId}`)
    .sort()
    .join(',');

  useEffect(() => {
    if (!cryptoProductsKey) return;

    const entries = cryptoProductsKey.split(',').map((pair) => {
      const [symbol, productId] = pair.split(':');
      return { symbol, productId };
    });
    const productIds = Array.from(new Set(entries.map((e) => e.productId)));
    const productIdToSymbol = new Map<string, string>();
    for (const entry of entries) {
      productIdToSymbol.set(entry.productId, entry.symbol);
    }

    const flushInterval = window.setInterval(() => {
      const batch = pendingTicksRef.current;
      const keys = Object.keys(batch);
      if (keys.length === 0) return;
      pendingTicksRef.current = {};
      setStreamPrices((prev) => {
        const next = { ...prev };
        for (const sym of keys) {
          const entry = batch[sym];
          next[sym] = {
            price: entry.price,
            changePercent: entry.changePercent ?? prev[sym]?.changePercent,
            lastTickAt: entry.lastTickAt,
          };
        }
        return next;
      });
    }, 300);

    const ws = new WebSocket('wss://ws-feed.exchange.coinbase.com');

    ws.onopen = () => {
      setWsStatus('open');
      ws.send(
        JSON.stringify({
          type: 'subscribe',
          product_ids: productIds,
          channels: ['ticker'],
        }),
      );
    };

    ws.onmessage = (event: MessageEvent<string>) => {
      try {
        const msg = JSON.parse(event.data) as {
          type?: string;
          product_id?: string;
          price?: string | number;
          open_24h?: string | number;
        };
        if (msg.type !== 'ticker' || typeof msg.product_id !== 'string' || msg.price == null) {
          return;
        }
        const symbol = productIdToSymbol.get(msg.product_id);
        if (!symbol) return;

        const price = Number(msg.price);
        if (!Number.isFinite(price) || price <= 0) return;

        const open24h = msg.open_24h != null ? Number(msg.open_24h) : NaN;
        const changePercent =
          Number.isFinite(open24h) && open24h > 0
            ? ((price - open24h) / open24h) * 100
            : undefined;

        const existing = pendingTicksRef.current[symbol];
        pendingTicksRef.current[symbol] = {
          price,
          changePercent: changePercent ?? existing?.changePercent,
          lastTickAt: Date.now(),
        };

        setPriceHistory((prev) => {
          const updated = appendThrottledPrice(
            prev[symbol],
            price,
            symbol,
            lastHistoryAppendRef.current,
            Date.now(),
          );
          return updated ? { ...prev, [symbol]: updated } : prev;
        });
      } catch {
        // Ignore malformed WebSocket payloads
      }
    };

    ws.onerror = () => setWsStatus('error');
    ws.onclose = () => setWsStatus('closed');

    return () => {
      window.clearInterval(flushInterval);
      pendingTicksRef.current = {};
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    };
  }, [cryptoProductsKey]);

  const effectiveWsStatus = !cryptoProductsKey ? 'closed' : wsStatus;

  const getTickerStreamStatus = (symbol: string, exchange: string): StreamStatus => {
    if (effectiveWsStatus === 'closed' || effectiveWsStatus === 'error') return 'disconnected';
    if (effectiveWsStatus === 'connecting') return 'delayed';
    if (!toCoinbaseProductId(symbol, exchange)) return 'delayed';
    const tick = streamPrices[symbol];
    if (!tick) return 'delayed';
    const ageMs = statusNow - tick.lastTickAt;
    if (ageMs <= 12_000) return 'active';
    if (ageMs <= 35_000) return 'delayed';
    return 'disconnected';
  };

  const headerStreamStatus: StreamStatus = (() => {
    if (effectiveWsStatus === 'closed' || effectiveWsStatus === 'error') return 'disconnected';
    if (effectiveWsStatus === 'connecting') return 'delayed';
    const hasActiveTicker = cryptoProductEntries.some(
      (entry) => getTickerStreamStatus(entry.symbol, 'COINBASE') === 'active',
    );
    return hasActiveTicker ? 'active' : 'delayed';
  })();

  return { streamPrices, priceHistory, headerStreamStatus, getTickerStreamStatus };
}
