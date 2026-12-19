import { describe, expect, it } from 'vitest';
import type { Candle } from '../../data/timeframes';
import {
  computeBollinger,
  computeEMA,
  computeIndicator,
  computeMACD,
  computeRSI,
  computeSMA,
  computeVolume,
  computeVWAP,
  createIndicatorInstance,
  formatIndicatorTitle,
  getIndicatorDefinition,
  INDICATOR_IDS,
  listIndicatorDefinitions,
  parseIndicatorInstances,
  updateIndicatorLastBar,
} from './index';

function makeCandles(
  closes: number[],
  opts?: { startTime?: number; stepSec?: number; volume?: number | number[] },
): Candle[] {
  const start = opts?.startTime ?? 1_700_000_000;
  const step = opts?.stepSec ?? 3600;
  return closes.map((close, i) => ({
    time: start + i * step,
    open: i === 0 ? close : closes[i - 1]!,
    high: close + 2,
    low: close - 2,
    close,
    volume: Array.isArray(opts?.volume) ? (opts.volume[i] ?? 100) : (opts?.volume ?? 100),
  }));
}

describe('domain/indicators math', () => {
  it('computes SMA against hand-calculated reference values', () => {
    const candles = makeCandles([10, 20, 30, 40, 50]);
    const sma = computeSMA(candles, 3);
    expect(sma.map((p) => p.value)).toEqual([20, 30, 40]);
    expect(sma[0]!.time).toBe(candles[2]!.time);
  });

  it('handles SMA NaN safety without poisoning subsequent windows', () => {
    const candles = makeCandles([10, Number.NaN, 30, 40, 50]);
    const sma = computeSMA(candles, 2);
    // Windows: [10, NaN] invalid, [NaN, 30] invalid, [30, 40] = 35, [40, 50] = 45
    expect(sma.map((p) => p.value)).toEqual([35, 45]);
  });

  it('computes EMA against hand-calculated reference values', () => {
    // Period 3 -> k = 2 / 4 = 0.5
    // Closes: 10, 20, 30, 40, 50
    // Seed at idx 2: (10+20+30)/3 = 20
    // idx 3: 40*0.5 + 20*0.5 = 30
    // idx 4: 50*0.5 + 30*0.5 = 40
    const candles = makeCandles([10, 20, 30, 40, 50]);
    const ema = computeEMA(candles, 3);
    expect(ema.map((p) => p.value)).toEqual([20, 30, 40]);
  });

  it('computes Bollinger Bands (population stdDev) accurately', () => {
    // Window [10, 20, 30]: mean = 20, variance = (100+0+100)/3 = 66.6666667, sd = sqrt(200/3)
    const candles = makeCandles([10, 20, 30]);
    const bb = computeBollinger(candles, 3, 2);
    const expectedSd = Math.sqrt(200 / 3);
    expect(bb.middle).toHaveLength(1);
    expect(bb.middle[0]!.value).toBeCloseTo(20, 8);
    expect(bb.upper[0]!.value).toBeCloseTo(20 + 2 * expectedSd, 8);
    expect(bb.lower[0]!.value).toBeCloseTo(20 - 2 * expectedSd, 8);
  });

  it('computes session-anchored VWAP and resets on UTC day boundary', () => {
    const day1 = 1_700_006_400; // 2023-11-15T00:00:00Z (multiple of 86400)
    const day2 = day1 + 86_400;
    const candles: Candle[] = [
      { time: day1, open: 10, high: 12, low: 6, close: 12, volume: 10 }, // tp = 10, pv = 100
      { time: day1 + 3600, open: 12, high: 24, low: 18, close: 18, volume: 30 }, // tp = 20, pv = 600 -> cum = 700/40 = 17.5
      { time: day2, open: 50, high: 53, low: 47, close: 50, volume: 20 }, // resets -> tp = 50
    ];
    const vwap = computeVWAP(candles);
    expect(vwap.map((p) => p.value)).toEqual([10, 17.5, 50]);
  });

  it('computes Wilder RSI against hand-calculated values', () => {
    // Period 3; closes: 10, 12 (+2), 11 (-1), 14 (+3), 13 (-1)
    // Initial avgGain = (2+0+3)/3 = 5/3, avgLoss = (0+1+0)/3 = 1/3 -> RS = 5 -> RSI = 100 - 100/6 = 83.333333...
    // Next delta = -1 -> avgGain = (5/3 * 2 + 0)/3 = 10/9, avgLoss = (1/3 * 2 + 1)/3 = 5/9 -> RS = 2 -> RSI = 100 - 100/3 = 66.666667...
    const candles = makeCandles([10, 12, 11, 14, 13]);
    const rsi = computeRSI(candles, 3);
    expect(rsi).toHaveLength(2);
    expect(rsi[0]!.value).toBeCloseTo(100 - 100 / 6, 6);
    expect(rsi[1]!.value).toBeCloseTo(100 - 100 / 3, 6);
  });

  it('handles flat and all-gain RSI without NaN', () => {
    const flat = makeCandles([50, 50, 50, 50, 50]);
    expect(computeRSI(flat, 3)[0]!.value).toBe(50);

    const up = makeCandles([10, 20, 30, 40, 50]);
    expect(computeRSI(up, 3)[0]!.value).toBe(100);
  });

  it('computes MACD line, signal, and histogram accurately', () => {
    // Fast=2, Slow=4, Signal=2 on 6 candles
    const candles = makeCandles([10, 12, 14, 16, 18, 20]);
    const fast = computeEMA(candles, 2);
    const slow = computeEMA(candles, 4);
    const res = computeMACD(candles, 2, 4, 2);

    expect(res.macd).toHaveLength(3); // indices 3, 4, 5
    expect(res.signal).toHaveLength(2); // indices 4, 5
    expect(res.histogram).toHaveLength(2);

    // Check first MACD value = fast(idx3) - slow(idx3)
    const f3 = fast.find((p) => p.time === candles[3]!.time)!.value;
    const s3 = slow.find((p) => p.time === candles[3]!.time)!.value;
    expect(res.macd[0]!.value).toBeCloseTo(f3 - s3, 8);
    expect(res.histogram[0]!.value).toBeCloseTo(res.macd[1]!.value - res.signal[0]!.value, 8);
  });

  it('computes Volume with up/down colouring and skips invalid bars', () => {
    const candles: Candle[] = [
      { time: 100, open: 10, high: 12, low: 9, close: 11, volume: 250 },
      { time: 200, open: 11, high: 11, low: 8, close: 9, volume: 400 },
      { time: 300, open: 9, high: 10, low: 8, close: 10, volume: Number.NaN },
    ];
    const vol = computeVolume(candles, '#00ff00', '#ff0000');
    expect(vol).toEqual([
      { time: 100, value: 250, color: '#00ff00' },
      { time: 200, value: 400, color: '#ff0000' },
    ]);
  });

  it('returns empty arrays on empty or too-short candle series', () => {
    const empty: Candle[] = [];
    const one = makeCandles([100]);
    expect(computeSMA(empty, 5)).toEqual([]);
    expect(computeEMA(one, 5)).toEqual([]);
    expect(computeBollinger(one, 5, 2)).toEqual({ upper: [], middle: [], lower: [] });
    expect(computeVWAP(empty)).toEqual([]);
    expect(computeRSI(one, 14)).toEqual([]);
    expect(computeMACD(one, 12, 26, 9)).toEqual({ macd: [], signal: [], histogram: [] });
    expect(computeVolume(empty)).toEqual([]);
  });
});

describe('domain/indicators registry & updateLastBar', () => {
  it('registers all 7 indicators with valid placements', () => {
    const defs = listIndicatorDefinitions();
    expect(defs.map((d) => d.id).sort()).toEqual([...INDICATOR_IDS].sort());
    expect(getIndicatorDefinition('sma').placement).toBe('overlay');
    expect(getIndicatorDefinition('ema').placement).toBe('overlay');
    expect(getIndicatorDefinition('bollinger').placement).toBe('overlay');
    expect(getIndicatorDefinition('vwap').placement).toBe('overlay');
    expect(getIndicatorDefinition('rsi').placement).toBe('pane');
    expect(getIndicatorDefinition('macd').placement).toBe('pane');
    expect(getIndicatorDefinition('volume').placement).toBe('pane');
  });

  it('updateLastBar matches full compute on tick update and new bar', () => {
    const base = makeCandles(
      Array.from({ length: 40 }, (_, i) => 100 + Math.sin(i / 3) * 10 + i * 0.5),
    );
    const updatedSameBar = [
      ...base.slice(0, -1),
      { ...base[base.length - 1]!, close: 135, high: 136, volume: 999 },
    ];
    const withNewBar = [
      ...base,
      {
        time: base[base.length - 1]!.time + 3600,
        open: 120,
        high: 125,
        low: 118,
        close: 124,
        volume: 300,
      },
    ];

    for (const id of INDICATOR_IDS) {
      const inst = createIndicatorInstance(id);
      const initial = computeIndicator(inst, base);

      const incSame = updateIndicatorLastBar(inst, updatedSameBar, initial);
      const fullSame = computeIndicator(inst, updatedSameBar);
      expect(incSame.length).toBe(fullSame.length);
      for (let s = 0; s < fullSame.length; s++) {
        const a = incSame[s]!.data;
        const b = fullSame[s]!.data;
        expect(a.length).toBe(b.length);
        expect(a[a.length - 1]!.value).toBeCloseTo(b[b.length - 1]!.value, 8);
      }

      const incNew = updateIndicatorLastBar(inst, withNewBar, initial);
      const fullNew = computeIndicator(inst, withNewBar);
      for (let s = 0; s < fullNew.length; s++) {
        const a = incNew[s]!.data;
        const b = fullNew[s]!.data;
        expect(a.length).toBe(b.length);
        expect(a[a.length - 1]!.value).toBeCloseTo(b[b.length - 1]!.value, 8);
      }
    }
  });

  it('validates indicator instances via Zod and drops corrupt entries', () => {
    const valid = createIndicatorInstance('bollinger', { inputs: { period: 10, stdDev: 2.5 } });
    expect(formatIndicatorTitle(valid)).toBe('BB (10, 2.5, close)');
    const parsed = parseIndicatorInstances([
      valid,
      { id: '', indicatorId: 'sma', visible: true, inputs: {}, style: { color: '#fff' } },
      { id: 'bad', indicatorId: 'unknown', visible: true, inputs: {}, style: { color: '#fff' } },
      null,
    ]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]!.id).toBe(valid.id);
  });
});
