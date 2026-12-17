import watchlistData from '../data/watchlist.json';
import candlesData from '../data/candles.json';
import type { Candle, MarketDataProvider, Timeframe, WatchlistItem } from '../types/market';

const candlesBySymbol = candlesData as Record<string, Candle[]>;

/**
 * Local JSON-backed MarketDataProvider.
 * Replace `getWatchlist`, `getCandles`, and `subscribe` with real-time
 * REST / WebSocket calls when connecting a live data feed.
 */
export class LocalMarketApi implements MarketDataProvider {
  async getWatchlist(): Promise<WatchlistItem[]> {
    return watchlistData as WatchlistItem[];
  }

  async getCandles(symbol: string, _timeframe: Timeframe): Promise<Candle[]> {
    const series = candlesBySymbol[symbol] ?? [];
    return [...series];
  }

  subscribe(
    _symbol: string,
    _timeframe: Timeframe,
    _onCandle: (candle: Candle) => void
  ): () => void {
    // Stub for future WebSocket / SSE real-time candle streaming.
    return () => {};
  }
}

export const marketApi: MarketDataProvider = new LocalMarketApi();
