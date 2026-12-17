export type Timeframe = '1m' | '5m' | '15m' | '1H' | '4H' | '1D';

export interface Candle {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface WatchlistItem {
  symbol: string;
  name: string;
  exchange: string;
  price: number;
  change: number;
  changePercent: number;
}

/**
 * Abstraction for market data.
 * Currently backed by local JSON files; swap this implementation
 * for a REST + WebSocket provider when connecting to a real-time API.
 */
export interface MarketDataProvider {
  getWatchlist(): Promise<WatchlistItem[]>;
  getCandles(symbol: string, timeframe: Timeframe): Promise<Candle[]>;
  subscribe(
    symbol: string,
    timeframe: Timeframe,
    onCandle: (candle: Candle) => void
  ): () => void;
}
