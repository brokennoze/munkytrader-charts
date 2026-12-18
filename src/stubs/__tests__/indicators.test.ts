import { describe, it, expect } from 'vitest';
import type { Candle } from '../../types/market';
import {
  getSourceSeries,
  computeSMA,
  computeEMA,
  computeBollinger,
  computeVWAP,
  computeRSI,
  computeMACD,
  computeStochastic,
  computeATR,
} from '../indicators';

function makeCandles(count: number, basePrice = 100): Candle[] {
  const candles: Candle[] = [];
  for (let i = 0; i < count; i++) {
    const open = basePrice + i;
    const close = basePrice + i + (i % 2 === 0 ? 1 : -0.5);
    const high = Math.max(open, close) + 2;
    const low = Math.min(open, close) - 2;
    candles.push({
      time: 1700000000 + i * 60,
      open,
      high,
      low,
      close,
      volume: 1000 + i * 100,
    });
  }
  return candles;
}

describe('indicators', () => {
  describe('getSourceSeries', () => {
    const sample: Candle[] = [
      { time: 1, open: 10, high: 20, low: 5, close: 15, volume: 100 },
    ];

    it('returns close by default and for "close"', () => {
      expect(getSourceSeries(sample)).toEqual([15]);
      expect(getSourceSeries(sample, 'close')).toEqual([15]);
    });

    it('returns open, high, low', () => {
      expect(getSourceSeries(sample, 'open')).toEqual([10]);
      expect(getSourceSeries(sample, 'high')).toEqual([20]);
      expect(getSourceSeries(sample, 'low')).toEqual([5]);
    });

    it('computes hl2, hlc3, ohlc4', () => {
      expect(getSourceSeries(sample, 'hl2')).toEqual([(20 + 5) / 2]);
      expect(getSourceSeries(sample, 'hlc3')).toEqual([(20 + 5 + 15) / 3]);
      expect(getSourceSeries(sample, 'ohlc4')).toEqual([(10 + 20 + 5 + 15) / 4]);
    });
  });

  describe('computeSMA', () => {
    it('returns nulls before period-1 and exact averages thereafter', () => {
      const candles = [10, 20, 30, 40, 50].map((c, i) => ({
        time: i,
        open: c,
        high: c,
        low: c,
        close: c,
        volume: 100,
      }));
      const sma = computeSMA(candles, 3);
      expect(sma).toEqual([null, null, 20, 30, 40]);
    });
  });

  describe('computeEMA', () => {
    it('returns all nulls when candles.length < period', () => {
      const candles = makeCandles(3);
      expect(computeEMA(candles, 5)).toEqual([null, null, null]);
    });

    it('seeds with SMA at period-1 and applies EMA smoothing', () => {
      const candles = [10, 20, 30, 40].map((c, i) => ({
        time: i,
        open: c,
        high: c,
        low: c,
        close: c,
        volume: 100,
      }));
      const ema = computeEMA(candles, 3);
      expect(ema[0]).toBeNull();
      expect(ema[1]).toBeNull();
      expect(ema[2]).toBe(20);
      // k = 2 / (3 + 1) = 0.5 -> 40 * 0.5 + 20 * 0.5 = 30
      expect(ema[3]).toBe(30);
    });
  });

  describe('computeBollinger', () => {
    it('computes upper >= mid >= lower and equals mid when stdDev is 0', () => {
      const flat = Array.from({ length: 5 }, (_, i) => ({
        time: i,
        open: 50,
        high: 50,
        low: 50,
        close: 50,
        volume: 100,
      }));
      const bb = computeBollinger(flat, 3, 2);
      expect(bb.mid).toEqual([null, null, 50, 50, 50]);
      expect(bb.upper).toEqual([null, null, 50, 50, 50]);
      expect(bb.lower).toEqual([null, null, 50, 50, 50]);

      const varied = makeCandles(10);
      const bb2 = computeBollinger(varied, 5, 2);
      for (let i = 4; i < varied.length; i++) {
        expect(bb2.upper[i]).toBeGreaterThan(bb2.mid[i]!);
        expect(bb2.lower[i]).toBeLessThan(bb2.mid[i]!);
      }
    });
  });

  describe('computeVWAP', () => {
    it('computes cumulative volume-weighted average price', () => {
      const candles: Candle[] = [
        { time: 1, open: 10, high: 12, low: 8, close: 10, volume: 100 }, // tp=10, pv=1000
        { time: 2, open: 20, high: 22, low: 18, close: 20, volume: 300 }, // tp=20, pv=6000
      ];
      const vwap = computeVWAP(candles);
      expect(vwap[0]).toBe(10);
      expect(vwap[1]).toBe((1000 + 6000) / 400);
    });
  });

  describe('computeRSI', () => {
    it('returns values in [0, 100] after warmup', () => {
      const candles = makeCandles(30);
      const rsi = computeRSI(candles, 14);
      expect(rsi.length).toBe(30);
      for (let i = 0; i < 14; i++) {
        expect(rsi[i]).toBeNull();
      }
      for (let i = 14; i < 30; i++) {
        expect(rsi[i]).not.toBeNull();
        expect(rsi[i]!).toBeGreaterThanOrEqual(0);
        expect(rsi[i]!).toBeLessThanOrEqual(100);
      }
    });
  });

  describe('computeMACD', () => {
    it('returns macd, signal, and histogram arrays of matching length', () => {
      const candles = makeCandles(50);
      const res = computeMACD(candles, 12, 26, 9);
      expect(res.macd.length).toBe(50);
      expect(res.signal.length).toBe(50);
      expect(res.histogram.length).toBe(50);
      // After slow + signal warmup, values should be populated
      const last = 49;
      expect(res.macd[last]).not.toBeNull();
      expect(res.signal[last]).not.toBeNull();
      expect(res.histogram[last]).toBeCloseTo(res.macd[last]! - res.signal[last]!, 10);
    });
  });

  describe('computeStochastic', () => {
    it('returns %K and %D in [0, 100]', () => {
      const candles = makeCandles(30);
      const { k, d } = computeStochastic(candles, 14, 3);
      expect(k.length).toBe(30);
      expect(d.length).toBe(30);
      for (let i = 15; i < 30; i++) {
        expect(k[i]).not.toBeNull();
        expect(k[i]!).toBeGreaterThanOrEqual(0);
        expect(k[i]!).toBeLessThanOrEqual(100);
      }
      expect(d[29]).not.toBeNull();
    });
  });

  describe('computeATR', () => {
    it('returns positive ATR values after period', () => {
      const candles = makeCandles(25);
      const atr = computeATR(candles, 14);
      expect(atr.length).toBe(25);
      for (let i = 0; i < 13; i++) {
        expect(atr[i]).toBeNull();
      }
      for (let i = 13; i < 25; i++) {
        expect(atr[i]).toBeGreaterThan(0);
      }
    });
  });

  describe('edge cases', () => {
    it('handles empty candle arrays across all indicators', () => {
      expect(getSourceSeries([])).toEqual([]);
      expect(computeSMA([], 5)).toEqual([]);
      expect(computeEMA([], 5)).toEqual([]);
      expect(computeBollinger([], 5, 2)).toEqual({ mid: [], upper: [], lower: [] });
      expect(computeVWAP([])).toEqual([]);
      expect(computeRSI([], 14)).toEqual([]);
      expect(computeMACD([], 12, 26, 9)).toEqual({ macd: [], signal: [], histogram: [] });
      expect(computeStochastic([], 14, 3)).toEqual({ k: [], d: [] });
      expect(computeATR([], 14)).toEqual([]);
    });

    it('returns all nulls when period > candles.length', () => {
      const short = makeCandles(3);
      expect(computeSMA(short, 10)).toEqual([null, null, null]);
      expect(computeEMA(short, 10)).toEqual([null, null, null]);
      const bb = computeBollinger(short, 10, 2);
      expect(bb.mid).toEqual([null, null, null]);
      expect(bb.upper).toEqual([null, null, null]);
      expect(bb.lower).toEqual([null, null, null]);
      expect(computeRSI(short, 10)).toEqual([null, null, null]);
      expect(computeATR(short, 10)).toEqual([null, null, null]);
      const stoch = computeStochastic(short, 10, 3);
      expect(stoch.k).toEqual([null, null, null]);
      expect(stoch.d).toEqual([null, null, null]);
    });

    it('handles constant-price candles for RSI, Stochastic, and ATR without NaN', () => {
      const flat: Candle[] = Array.from({ length: 30 }, (_, i) => ({
        time: 1700000000 + i * 60,
        open: 100,
        high: 100,
        low: 100,
        close: 100,
        volume: 1000,
      }));

      const rsi = computeRSI(flat, 14);
      for (let i = 14; i < flat.length; i++) {
        expect(rsi[i]).not.toBeNull();
        expect(Number.isFinite(rsi[i]!)).toBe(true);
      }

      const stoch = computeStochastic(flat, 14, 3);
      for (const v of stoch.k) {
        if (v !== null) {
          expect(Number.isFinite(v)).toBe(true);
        }
      }

      const atr = computeATR(flat, 14);
      for (let i = 13; i < flat.length; i++) {
        expect(atr[i]).toBe(0);
      }
    });
  });
});
