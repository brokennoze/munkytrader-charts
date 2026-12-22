import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SqliteCandleStore, aggregateCandles, normalizeSymbol } from './db.mjs';
import { parseMassiveAggs, toMassiveTicker } from './massiveClient.mjs';

describe('SqliteCandleStore', () => {
  it('normalizes symbols and Massive tickers', () => {
    assert.equal(normalizeSymbol('btcusd'), 'BTC-USD');
    assert.equal(normalizeSymbol('ETH-USD'), 'ETH-USD');
    assert.equal(toMassiveTicker('BTC-USD'), 'X:BTCUSD');
    assert.equal(toMassiveTicker('solusd'), 'X:SOLUSD');
  });

  it('upserts idempotently and paginates 1m candles ascending', () => {
    const store = new SqliteCandleStore(':memory:');
    try {
      const base = 1_700_000_000;
      const bars = Array.from({ length: 10 }, (_, i) => ({
        time: base + i * 60,
        open: 100 + i,
        high: 105 + i,
        low: 99 + i,
        close: 102 + i,
        volume: 10 + i,
      }));

      assert.equal(store.upsertCandles('BTC-USD', '1m', bars), 10);
      // Re-inserting same timestamps updates in place instead of duplicating
      assert.equal(store.upsertCandles('BTC-USD', '1m', bars.slice(0, 3)), 3);

      const page1 = store.getCandles('BTC-USD', '1m', { limit: 4 });
      assert.equal(page1.candles.length, 4);
      assert.equal(page1.candles[0].time, base + 6 * 60);
      assert.equal(page1.candles[3].time, base + 9 * 60);
      assert.equal(page1.hasMore, true);
      assert.equal(page1.nextTo, base + 6 * 60 - 1);

      const page2 = store.getCandles('BTC-USD', '1m', { to: page1.nextTo, limit: 10 });
      assert.equal(page2.candles.length, 6);
      assert.equal(page2.candles[0].time, base);
      assert.equal(page2.hasMore, false);
      assert.equal(page2.nextTo, null);

      const stats = store.getStats();
      assert.equal(stats.length, 1);
      assert.equal(stats[0].count, 10);
    } finally {
      store.close();
    }
  });

  it('aggregates 1m candles into 5m buckets accurately', () => {
    const start = 1_700_000_100; // aligned to 300s boundary
    const bars = [
      { time: start, open: 10, high: 12, low: 9, close: 11, volume: 1 },
      { time: start + 60, open: 11, high: 18, low: 10, close: 15, volume: 2 },
      { time: start + 120, open: 15, high: 16, low: 8, close: 13, volume: 3 },
      { time: start + 300, open: 13, high: 20, low: 12, close: 19, volume: 4 },
    ];

    const agg = aggregateCandles(bars, '5m');
    assert.equal(agg.length, 2);
    assert.deepEqual(agg[0], {
      time: start,
      open: 10,
      high: 18,
      low: 8,
      close: 13,
      volume: 6,
    });
    assert.deepEqual(agg[1], {
      time: start + 300,
      open: 13,
      high: 20,
      low: 12,
      close: 19,
      volume: 4,
    });

    const store = new SqliteCandleStore(':memory:');
    try {
      store.upsertCandles('ETH-USD', '1m', bars);
      const page = store.getCandles('ETH-USD', '5m', { limit: 10 });
      assert.equal(page.candles.length, 2);
      assert.equal(page.candles[0].high, 18);
      assert.equal(page.candles[0].low, 8);
      assert.equal(page.candles[0].volume, 6);
    } finally {
      store.close();
    }
  });

  it('parses Massive aggregate payloads into epoch seconds', () => {
    const parsed = parseMassiveAggs({
      status: 'OK',
      results: [
        { t: 1_700_000_060_000, o: 2, h: 3, l: 1, c: 2.5, v: 20 },
        { t: 1_700_000_000_000, o: 1, h: 2, l: 0.5, c: 1.5, v: 10 },
        { t: 'bad', o: 1, h: 1, l: 1, c: 1, v: 1 },
      ],
    });
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].time, 1_700_000_000);
    assert.equal(parsed[1].time, 1_700_000_060);
  });
});
