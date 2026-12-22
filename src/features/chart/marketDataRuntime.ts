import { HistoryStore } from '../../data/history';
import { MarketDataClient, isAbortError } from '../../data/marketDataClient';
import { SocketManager } from '../../data/socketManager';
import { aggregateCandles, TF_SECONDS, type Candle, type Timeframe } from '../../data/timeframes';
import { DataError, type CandlePage, type Quote, type SymbolInfo } from '../../data/types';

const COINBASE_API = 'https://api.exchange.coinbase.com';

const COINBASE_GRANULARITY: Readonly<Record<Timeframe, number>> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 3600, // fetched as 1h and aggregated cleanly via aggregateCandles
  '1d': 86400,
};

export const POPULAR_CRYPTO_SYMBOLS: readonly SymbolInfo[] = [
  { symbol: 'BTC-USD', name: 'Bitcoin / US Dollar', base: 'BTC', quote: 'USD', exchange: 'Coinbase', type: 'crypto' },
  { symbol: 'ETH-USD', name: 'Ethereum / US Dollar', base: 'ETH', quote: 'USD', exchange: 'Coinbase', type: 'crypto' },
  { symbol: 'SOL-USD', name: 'Solana / US Dollar', base: 'SOL', quote: 'USD', exchange: 'Coinbase', type: 'crypto' },
  { symbol: 'XRP-USD', name: 'XRP / US Dollar', base: 'XRP', quote: 'USD', exchange: 'Coinbase', type: 'crypto' },
  { symbol: 'DOGE-USD', name: 'Dogecoin / US Dollar', base: 'DOGE', quote: 'USD', exchange: 'Coinbase', type: 'crypto' },
  { symbol: 'ADA-USD', name: 'Cardano / US Dollar', base: 'ADA', quote: 'USD', exchange: 'Coinbase', type: 'crypto' },
  { symbol: 'AVAX-USD', name: 'Avalanche / US Dollar', base: 'AVAX', quote: 'USD', exchange: 'Coinbase', type: 'crypto' },
  { symbol: 'LINK-USD', name: 'Chainlink / US Dollar', base: 'LINK', quote: 'USD', exchange: 'Coinbase', type: 'crypto' },
  { symbol: 'LTC-USD', name: 'Litecoin / US Dollar', base: 'LTC', quote: 'USD', exchange: 'Coinbase', type: 'crypto' },
  { symbol: 'DOT-USD', name: 'Polkadot / US Dollar', base: 'DOT', quote: 'USD', exchange: 'Coinbase', type: 'crypto' },
];

/** Normalizes symbols like `BTCUSD` -> `BTC-USD` for Coinbase REST/WS. */
export function normalizeCryptoSymbol(raw: string): string {
  const s = raw.trim().toUpperCase();
  if (s.includes('-')) return s;
  if (s.endsWith('USDT') && s.length > 4) return `${s.slice(0, -4)}-USDT`;
  if (s.endsWith('USD') && s.length > 3) return `${s.slice(0, -3)}-USD`;
  if (s.endsWith('EUR') && s.length > 3) return `${s.slice(0, -3)}-EUR`;
  return s;
}

async function fetchCoinbaseCandlesDirect(
  symbol: string,
  tf: Timeframe,
  opts: { to?: number; limit?: number; signal?: AbortSignal } = {},
): Promise<CandlePage> {
  const productId = normalizeCryptoSymbol(symbol);
  const gran = COINBASE_GRANULARITY[tf];
  const rawBars = tf === '4h' ? Math.min(300, (opts.limit ?? 150) * 4) : Math.min(300, opts.limit ?? 200);
  const endSec = opts.to ?? Math.floor(Date.now() / 1000);
  const startSec = endSec - rawBars * gran;

  const qs = new URLSearchParams({
    granularity: String(gran),
    start: new Date(startSec * 1000).toISOString(),
    end: new Date(endSec * 1000).toISOString(),
  });

  const res = await fetch(`${COINBASE_API}/products/${encodeURIComponent(productId)}/candles?${qs.toString()}`, {
    signal: opts.signal,
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new DataError(
      'COINBASE_HTTP',
      res.status === 404 ? `Symbol "${productId}" not found on Coinbase` : `Coinbase error (${res.status})`,
      res.status,
      res.status === 429 || res.status >= 500,
    );
  }

  const raw: unknown = await res.json();
  if (!Array.isArray(raw)) {
    throw new DataError('INVALID_DATA', 'Malformed Coinbase candles response');
  }

  const parsed: Candle[] = [];
  for (const row of raw) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const [time, low, high, open, close, volume] = row as unknown[];
    if (
      typeof time === 'number' &&
      typeof low === 'number' &&
      typeof high === 'number' &&
      typeof open === 'number' &&
      typeof close === 'number' &&
      typeof volume === 'number' &&
      Number.isFinite(time) &&
      Number.isFinite(close)
    ) {
      parsed.push({ time, open, high, low, close, volume });
    }
  }

  parsed.sort((a, b) => a.time - b.time);
  const deduped: Candle[] = [];
  for (const c of parsed) {
    const prev = deduped[deduped.length - 1];
    if (!prev || c.time > prev.time) deduped.push(c);
  }

  const candles = tf === '4h' ? aggregateCandles(deduped, '4h') : deduped;
  const first = candles[0];
  return {
    symbol,
    tf,
    candles,
    nextTo: first ? first.time - TF_SECONDS[tf] : null,
    hasMore: candles.length > 0,
  };
}

async function fetchCoinbaseQuoteDirect(symbol: string, signal?: AbortSignal): Promise<Quote> {
  const productId = normalizeCryptoSymbol(symbol);
  const res = await fetch(`${COINBASE_API}/products/${encodeURIComponent(productId)}/ticker`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new DataError('COINBASE_HTTP', `Failed to fetch quote for ${productId}`, res.status);
  }
  const raw: unknown = await res.json();
  if (typeof raw !== 'object' || raw === null) {
    throw new DataError('INVALID_DATA', 'Malformed quote');
  }
  const rec = raw as Record<string, unknown>;
  const price = Number(rec.price);
  if (!Number.isFinite(price)) {
    throw new DataError('INVALID_DATA', 'Invalid quote price');
  }
  const bid = Number(rec.bid);
  const ask = Number(rec.ask);
  const vol = Number(rec.volume);
  const parsedTime = typeof rec.time === 'string' ? Date.parse(rec.time) : Number.NaN;
  return {
    symbol: productId,
    price,
    bid: Number.isFinite(bid) ? bid : null,
    ask: Number.isFinite(ask) ? ask : null,
    volume24h: Number.isFinite(vol) ? vol : null,
    time: Number.isFinite(parsedTime) ? Math.floor(parsedTime / 1000) : Math.floor(Date.now() / 1000),
  };
}

const apiClient = new MarketDataClient({ retries: 1, timeoutMs: 8000 });

/**
 * Market data facade that prefers the `/api` Cloud Functions proxy and falls back
 * to Coinbase public REST when `/api` is unavailable in local `vite dev`.
 * Never fabricates synthetic candle data.
 */
const resilientClient = {
  async getCandles(
    symbol: string,
    tf: Timeframe,
    opts: { to?: number; from?: number; limit?: number; signal?: AbortSignal } = {},
  ): Promise<CandlePage> {
    const normalized = normalizeCryptoSymbol(symbol);
    try {
      return await apiClient.getCandles(normalized, tf, opts);
    } catch (err) {
      if (isAbortError(err)) throw err;
      return fetchCoinbaseCandlesDirect(normalized, tf, opts);
    }
  },

  async getQuote(symbol: string, signal?: AbortSignal): Promise<Quote> {
    const normalized = normalizeCryptoSymbol(symbol);
    try {
      return await apiClient.getQuote(normalized, signal);
    } catch (err) {
      if (isAbortError(err)) throw err;
      return fetchCoinbaseQuoteDirect(normalized, signal);
    }
  },

  async search(query: string, signal?: AbortSignal): Promise<SymbolInfo[]> {
    const trimmed = query.trim();
    try {
      return await apiClient.search(trimmed, signal);
    } catch (err) {
      if (isAbortError(err)) throw err;
      const q = trimmed.toLowerCase();
      if (!q) return [...POPULAR_CRYPTO_SYMBOLS];
      return POPULAR_CRYPTO_SYMBOLS.filter(
        (item) =>
          item.symbol.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.base.toLowerCase().includes(q),
      );
    }
  },
};

export const sharedHistoryStore = new HistoryStore(resilientClient, {
  initialBars: 1000,
  pageBars: 1000,
});

export const sharedSocketManager = new SocketManager();

export const marketDataFacade = resilientClient;
