import watchlistData from '../data/watchlist.json';
import candlesData from '../data/candles.json';
import type { Candle, MarketDataProvider, Timeframe, WatchlistItem } from '../types/market';

interface CoinbaseProduct {
  id: string;
  base_currency: string;
  quote_currency: string;
  display_name: string;
  status?: string;
}

const candlesBySymbol = candlesData as Record<string, Candle[]>;

const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1H': 3600,
  '4H': 14400,
  '1D': 86400,
};

const COINBASE_PRODUCTS: Record<string, string> = {
  BTCUSD: 'BTC-USD',
  ETHUSD: 'ETH-USD',
  SOLUSD: 'SOL-USD',
};

function toCoinbaseProduct(symbol: string): string | null {
  if (COINBASE_PRODUCTS[symbol]) return COINBASE_PRODUCTS[symbol];
  if (symbol.endsWith('USD') && symbol.length <= 8) {
    return `${symbol.slice(0, -3)}-USD`;
  }
  return null;
}

function toYahooSymbol(symbol: string): string {
  const upper = symbol.trim().toUpperCase();
  if (/^[A-Z]{6}$/.test(upper)) {
    return `${upper}=X`;
  }
  return upper;
}

const YAHOO_PARAMS: Record<Timeframe, { interval: string; range: string }> = {
  '1m': { interval: '1m', range: '1d' },
  '5m': { interval: '5m', range: '5d' },
  '15m': { interval: '15m', range: '5d' },
  '1H': { interval: '1h', range: '1mo' },
  '4H': { interval: '1h', range: '3mo' },
  '1D': { interval: '1d', range: '1y' },
};

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
  };
}

function aggregateCandles(candles: Candle[], bucketSec: number): Candle[] {
  const buckets = new Map<number, Candle>();
  for (const c of candles) {
    const bucketTime = Math.floor(c.time / bucketSec) * bucketSec;
    const existing = buckets.get(bucketTime);
    if (!existing) {
      buckets.set(bucketTime, { ...c, time: bucketTime });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

/**
 * Local JSON-backed MarketDataProvider (used as fallback for non-crypto symbols).
 */
export class LocalMarketApi implements MarketDataProvider {
  async getWatchlist(): Promise<WatchlistItem[]> {
    return watchlistData as WatchlistItem[];
  }

  async searchSymbols(query: string): Promise<WatchlistItem[]> {
    const q = query.trim().toLowerCase();
    const qNorm = q.replace(/-/g, '');
    const items = watchlistData as WatchlistItem[];
    if (!q) return items.slice(0, 20);
    return items
      .filter(
        (item) =>
          item.symbol.toLowerCase().includes(q) ||
          item.symbol.toLowerCase().replace(/-/g, '').includes(qNorm) ||
          item.name.toLowerCase().includes(q) ||
          item.exchange.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }

  async getCandles(symbol: string, timeframe: Timeframe): Promise<Candle[]> {
    const series = candlesBySymbol[symbol] ?? [];
    if (series.length > 0) return [...series];

    // Deterministic synthetic fallback so searched/custom symbols never render blank
    const stepSec = TIMEFRAME_SECONDS[timeframe];
    let seed = 0;
    for (let i = 0; i < symbol.length; i += 1) {
      seed = (seed * 31 + symbol.charCodeAt(i)) % 100000;
    }
    let price = 20 + (seed % 300);
    const now = Math.floor(Date.now() / 1000);
    const start = now - 120 * stepSec;
    const out: Candle[] = [];
    for (let i = 0; i < 120; i += 1) {
      const wave = Math.sin((i + seed) * 0.27) * 0.014 + Math.cos((i + seed) * 0.11) * 0.008;
      const open = price;
      const close = Math.max(0.01, open * (1 + wave));
      const wick = Math.abs(close - open) * 0.6 + open * 0.004;
      out.push({
        time: start + i * stepSec,
        open: Number(open.toFixed(4)),
        high: Number((Math.max(open, close) + wick).toFixed(4)),
        low: Number(Math.max(0.01, Math.min(open, close) - wick).toFixed(4)),
        close: Number(close.toFixed(4)),
        volume: Math.round(1000 + ((seed + i * 137) % 9000)),
      });
      price = close;
    }
    return out;
  }

  subscribe(
    _symbol: string,
    _timeframe: Timeframe,
    _onCandle: (candle: Candle) => void
  ): () => void {
    return () => {};
  }
}

/**
 * Live Coinbase Exchange public REST + WebSocket MarketDataProvider.
 * Falls back to LocalMarketApi for equities/non-Coinbase symbols.
 */
export class CoinbaseMarketApi implements MarketDataProvider {
  private fallback = new LocalMarketApi();
  private cachedProducts: CoinbaseProduct[] | null = null;

  async getWatchlist(): Promise<WatchlistItem[]> {
    return this.fallback.getWatchlist();
  }

  async searchSymbols(query: string): Promise<WatchlistItem[]> {
    const q = query.trim().toLowerCase();
    try {
      if (!this.cachedProducts) {
        const res = await fetch('https://api.exchange.coinbase.com/products');
        if (!res.ok) {
          return this.fallback.searchSymbols(query);
        }
        const raw = (await res.json()) as CoinbaseProduct[];
        if (!Array.isArray(raw)) {
          return this.fallback.searchSymbols(query);
        }
        this.cachedProducts = raw;
      }

      const qNorm = q.replace(/-/g, '');
      return this.cachedProducts
        .filter(
          (p) =>
            p.status === 'online' &&
            (!q ||
              p.id.toLowerCase().includes(q) ||
              p.id.toLowerCase().replace(/-/g, '').includes(qNorm) ||
              p.base_currency.toLowerCase().includes(q) ||
              p.display_name.toLowerCase().includes(q))
        )
        .slice(0, 20)
        .map((p) => ({
          symbol: p.base_currency && p.quote_currency ? `${p.base_currency}${p.quote_currency}` : p.id.replace('-', ''),
          name: p.display_name,
          exchange: 'COINBASE',
          price: 0,
          change: 0,
          changePercent: 0,
        }));
    } catch {
      return this.fallback.searchSymbols(query);
    }
  }

  private async getYahooCandles(symbol: string, timeframe: Timeframe): Promise<Candle[]> {
    const yahooSymbol = toYahooSymbol(symbol);
    const { interval, range } = YAHOO_PARAMS[timeframe];
    try {
      const res = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=${interval}&range=${range}`
      );
      if (!res.ok) {
        return this.fallback.getCandles(symbol, timeframe);
      }

      const data = (await res.json()) as YahooChartResponse;
      const result = data.chart?.result?.[0];
      const timestamps = result?.timestamp;
      const quote = result?.indicators?.quote?.[0];
      if (!timestamps || !quote || timestamps.length === 0) {
        return this.fallback.getCandles(symbol, timeframe);
      }

      const candles: Candle[] = [];
      for (let i = 0; i < timestamps.length; i += 1) {
        const time = timestamps[i];
        const open = quote.open?.[i];
        const high = quote.high?.[i];
        const low = quote.low?.[i];
        const close = quote.close?.[i];
        const volume = quote.volume?.[i] ?? 0;

        if (
          typeof time !== 'number' ||
          typeof open !== 'number' ||
          typeof high !== 'number' ||
          typeof low !== 'number' ||
          typeof close !== 'number' ||
          !Number.isFinite(open) ||
          !Number.isFinite(high) ||
          !Number.isFinite(low) ||
          !Number.isFinite(close)
        ) {
          continue;
        }

        candles.push({
          time,
          open,
          high,
          low,
          close,
          volume: typeof volume === 'number' && Number.isFinite(volume) ? volume : 0,
        });
      }

      if (candles.length === 0) {
        return this.fallback.getCandles(symbol, timeframe);
      }

      candles.sort((a, b) => a.time - b.time);
      return timeframe === '4H' ? aggregateCandles(candles, TIMEFRAME_SECONDS['4H']) : candles;
    } catch {
      return this.fallback.getCandles(symbol, timeframe);
    }
  }

  async getCandles(symbol: string, timeframe: Timeframe): Promise<Candle[]> {
    const productId = toCoinbaseProduct(symbol);
    if (!productId) {
      return this.getYahooCandles(symbol, timeframe);
    }

    // Coinbase REST supports: 60, 300, 900, 3600, 21600, 86400
    const intervalSec = TIMEFRAME_SECONDS[timeframe];
    const granularity = timeframe === '4H' ? 3600 : intervalSec;

    try {
      const res = await fetch(
        `https://api.exchange.coinbase.com/products/${productId}/candles?granularity=${granularity}`
      );
      if (!res.ok) {
        return this.fallback.getCandles(symbol, timeframe);
      }

      const raw = (await res.json()) as [number, number, number, number, number, number][];
      if (!Array.isArray(raw) || raw.length === 0) {
        return this.fallback.getCandles(symbol, timeframe);
      }

      const candles: Candle[] = raw
        .map(([time, low, high, open, close, volume]) => ({
          time,
          open,
          high,
          low,
          close,
          volume,
        }))
        .sort((a, b) => a.time - b.time);

      return timeframe === '4H' ? aggregateCandles(candles, intervalSec) : candles;
    } catch {
      return this.fallback.getCandles(symbol, timeframe);
    }
  }

  subscribe(
    symbol: string,
    timeframe: Timeframe,
    onCandle: (candle: Candle) => void
  ): () => void {
    const productId = toCoinbaseProduct(symbol);
    if (!productId) {
      let closed = false;
      const timer = setInterval(() => {
        if (closed) return;
        void this.getCandles(symbol, timeframe).then((candles) => {
          if (closed || candles.length === 0) return;
          onCandle(candles[candles.length - 1]);
        });
      }, 30_000);
      return () => {
        closed = true;
        clearInterval(timer);
      };
    }

    const intervalSec = TIMEFRAME_SECONDS[timeframe];
    let currentCandle: Candle | null = null;
    let closed = false;

    const ws = new WebSocket('wss://ws-feed.exchange.coinbase.com');

    ws.onopen = () => {
      if (closed) return;
      ws.send(
        JSON.stringify({
          type: 'subscribe',
          product_ids: [productId],
          channels: ['ticker'],
        })
      );
    };

    ws.onmessage = (event) => {
      if (closed) return;
      try {
        const msg = JSON.parse(event.data as string);
        if (msg.type !== 'ticker' || msg.product_id !== productId || !msg.price) {
          return;
        }

        const price = Number.parseFloat(msg.price);
        if (!Number.isFinite(price)) return;

        const tsSec = msg.time ? Math.floor(Date.parse(msg.time) / 1000) : Math.floor(Date.now() / 1000);
        const bucketTime = Math.floor(tsSec / intervalSec) * intervalSec;
        const size = msg.last_size ? Number.parseFloat(msg.last_size) || 0 : 0;

        if (!currentCandle || currentCandle.time !== bucketTime) {
          currentCandle = {
            time: bucketTime,
            open: price,
            high: price,
            low: price,
            close: price,
            volume: size,
          };
        } else {
          currentCandle = {
            ...currentCandle,
            high: Math.max(currentCandle.high, price),
            low: Math.min(currentCandle.low, price),
            close: price,
            volume: currentCandle.volume + size,
          };
        }

        onCandle(currentCandle);
      } catch {
        // Ignore malformed WS frames
      }
    };

    return () => {
      closed = true;
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'unsubscribe',
            product_ids: [productId],
            channels: ['ticker'],
          })
        );
        ws.close();
      } else if (ws.readyState === WebSocket.CONNECTING) {
        ws.addEventListener('open', () => ws.close(), { once: true });
      }
    };
  }
}

const coinbaseMarketApi = new CoinbaseMarketApi();

export const marketApi: MarketDataProvider = coinbaseMarketApi;

export const searchSymbols = (query: string): Promise<WatchlistItem[]> =>
  coinbaseMarketApi.searchSymbols(query);
