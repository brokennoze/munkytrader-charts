import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LocalMarketApi } from '../marketApi';

describe('LocalMarketApi', () => {
  const api = new LocalMarketApi();

  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network disabled in unit tests'))
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('getWatchlist returns non-empty watchlist items', async () => {
    const list = await api.getWatchlist();
    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBeGreaterThan(0);
    expect(list[0]).toHaveProperty('symbol');
    expect(list[0]).toHaveProperty('price');
  });

  it('searchSymbols normalizes hyphens (e.g. BTCUSD / BTC-USD)', async () => {
    const resNoHyphen = await api.searchSymbols('BTCUSD');
    const resWithHyphen = await api.searchSymbols('BTC-USD');
    expect(resNoHyphen.length).toBeGreaterThan(0);
    expect(resWithHyphen.length).toBeGreaterThan(0);
    expect(resNoHyphen[0].symbol).toBe(resWithHyphen[0].symbol);
  });

  it('getCandles returns synthetic fallback candles for unknown symbols', async () => {
    const candles = await api.getCandles('UNKNOWNSYMBOL999', '1H');
    expect(Array.isArray(candles)).toBe(true);
    expect(candles.length).toBeGreaterThan(0);
    for (const c of candles) {
      expect(typeof c.time).toBe('number');
      expect(c.high).toBeGreaterThanOrEqual(Math.max(c.open, c.close));
      expect(c.low).toBeLessThanOrEqual(Math.min(c.open, c.close));
    }
  });

  it('searchSymbols handles empty query, exchange match, and no match', async () => {
    const emptyRes = await api.searchSymbols('   ');
    expect(emptyRes.length).toBeGreaterThan(0);
    expect(emptyRes.length).toBeLessThanOrEqual(20);

    const watchlist = await api.getWatchlist();
    const firstExchange = watchlist[0].exchange;
    const exchangeRes = await api.searchSymbols(firstExchange);
    expect(exchangeRes.length).toBeGreaterThan(0);
    expect(exchangeRes.some((item) => item.exchange === firstExchange)).toBe(true);

    const noMatchRes = await api.searchSymbols('ZZZZ_NONEXISTENT_SYMBOL_999');
    expect(noMatchRes).toEqual([]);
  });

  it('getCandles returns candles for known and unknown symbols across timeframes', async () => {
    const watchlist = await api.getWatchlist();
    const knownSymbol = watchlist[0].symbol;

    for (const tf of ['1m', '4H', '1D'] as const) {
      const knownCandles = await api.getCandles(knownSymbol, tf);
      expect(knownCandles.length).toBeGreaterThan(0);

      const unknownCandles = await api.getCandles('CUSTOMTEST999', tf);
      expect(unknownCandles.length).toBe(120);
      expect(unknownCandles[1].time - unknownCandles[0].time).toBe(
        tf === '1m' ? 60 : tf === '4H' ? 14400 : 86400
      );
    }
  });

  it('subscribe returns an unsubscribe function', () => {
    const unsub = api.subscribe('BTCUSD', '1H', vi.fn());
    expect(typeof unsub).toBe('function');
    expect(() => unsub()).not.toThrow();
  });
});
