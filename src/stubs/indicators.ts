import type { Candle } from '../types/market';

export interface IndicatorConfig {
  id: string;
  name: string;
  enabled: boolean;
  color: string;
  period: number;
  lineWidth?: number;
  source?: 'close' | 'open' | 'high' | 'low' | 'hl2' | 'hlc3' | 'ohlc4';
  stdDev?: number;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  opacity?: number;
  offset?: number;
  customName?: boolean;
}

export function getSourceSeries(
  candles: Candle[],
  source: IndicatorConfig['source'] = 'close'
): number[] {
  return candles.map((c) => {
    switch (source) {
      case 'open':
        return c.open;
      case 'high':
        return c.high;
      case 'low':
        return c.low;
      case 'hl2':
        return (c.high + c.low) / 2;
      case 'hlc3':
        return (c.high + c.low + c.close) / 3;
      case 'ohlc4':
        return (c.open + c.high + c.low + c.close) / 4;
      case 'close':
      default:
        return c.close;
    }
  });
}

export const DEFAULT_INDICATORS: IndicatorConfig[] = [
  { id: 'sma-20', name: 'SMA (20)', enabled: true, color: '#f59e0b', period: 20, lineWidth: 1.5 },
  { id: 'ema-50', name: 'EMA (50)', enabled: false, color: '#3b82f6', period: 50, lineWidth: 1.5 },
  { id: 'bb-20', name: 'Bollinger Bands (20, 2)', enabled: false, color: '#a855f7', period: 20, lineWidth: 1 },
  { id: 'vwap', name: 'VWAP', enabled: false, color: '#06b6d4', period: 0, lineWidth: 1.5 },
];

export function computeSMA(
  candles: Candle[],
  period: number,
  source?: IndicatorConfig['source']
): (number | null)[] {
  const values = getSourceSeries(candles, source);
  const out: (number | null)[] = new Array(candles.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function computeEMA(
  candles: Candle[],
  period: number,
  source?: IndicatorConfig['source']
): (number | null)[] {
  const values = getSourceSeries(candles, source);
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

export function computeBollinger(
  candles: Candle[],
  period: number,
  mult = 2,
  source?: IndicatorConfig['source']
): { upper: (number | null)[]; mid: (number | null)[]; lower: (number | null)[] } {
  const values = getSourceSeries(candles, source);
  const mid = computeSMA(candles, period, source);
  const upper: (number | null)[] = new Array(candles.length).fill(null);
  const lower: (number | null)[] = new Array(candles.length).fill(null);
  for (let i = period - 1; i < values.length; i++) {
    const m = mid[i];
    if (m === null) continue;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = values[j] - m;
      sq += d * d;
    }
    const std = Math.sqrt(sq / period);
    upper[i] = m + mult * std;
    lower[i] = m - mult * std;
  }
  return { upper, mid, lower };
}

export function computeVWAP(candles: Candle[]): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  let cumPV = 0;
  let cumVol = 0;
  let currentDay = -1;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const day = Math.floor(c.time / 86400);
    if (day !== currentDay) {
      currentDay = day;
      cumPV = 0;
      cumVol = 0;
    }
    const typicalPrice = (c.high + c.low + c.close) / 3;
    cumPV += typicalPrice * c.volume;
    cumVol += c.volume;
    out[i] = cumVol > 0 ? cumPV / cumVol : typicalPrice;
  }
  return out;
}

export function computeRSI(
  candles: Candle[],
  period = 14,
  source?: IndicatorConfig['source']
): (number | null)[] {
  const values = getSourceSeries(candles, source);
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (values.length <= period) return out;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum -= diff;
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function computeMACD(
  candles: Candle[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9,
  source?: IndicatorConfig['source']
): {
  macd: (number | null)[];
  signal: (number | null)[];
  histogram: (number | null)[];
} {
  const fast = computeEMA(candles, fastPeriod, source);
  const slow = computeEMA(candles, slowPeriod, source);
  const macd: (number | null)[] = new Array(candles.length).fill(null);
  const signal: (number | null)[] = new Array(candles.length).fill(null);
  const histogram: (number | null)[] = new Array(candles.length).fill(null);

  for (let i = 0; i < candles.length; i++) {
    if (fast[i] !== null && slow[i] !== null) {
      macd[i] = fast[i]! - slow[i]!;
    }
  }

  const k = 2 / (signalPeriod + 1);
  let validCount = 0;
  let sum = 0;
  let ema: number | null = null;

  for (let i = 0; i < candles.length; i++) {
    const m = macd[i];
    if (m === null) continue;
    if (ema === null) {
      sum += m;
      validCount++;
      if (validCount === signalPeriod) {
        ema = sum / signalPeriod;
        signal[i] = ema;
        histogram[i] = m - ema;
      }
    } else {
      ema = m * k + ema * (1 - k);
      signal[i] = ema;
      histogram[i] = m - ema;
    }
  }

  return { macd, signal, histogram };
}

function smaNullable(values: (number | null)[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 1) return values.slice();
  let sum = 0;
  let count = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null) {
      sum = 0;
      count = 0;
      continue;
    }
    sum += v;
    count++;
    if (count > period) {
      sum -= values[i - period]!;
      count = period;
    }
    if (count === period) {
      out[i] = sum / period;
    }
  }
  return out;
}

export function computeStochastic(
  candles: Candle[],
  kPeriod = 14,
  dPeriod = 3,
  smooth = 3
): { k: (number | null)[]; d: (number | null)[] } {
  const rawK: (number | null)[] = new Array(candles.length).fill(null);
  for (let i = kPeriod - 1; i < candles.length; i++) {
    let highestHigh = -Infinity;
    let lowestLow = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (candles[j].high > highestHigh) highestHigh = candles[j].high;
      if (candles[j].low < lowestLow) lowestLow = candles[j].low;
    }
    const range = highestHigh - lowestLow;
    rawK[i] = range === 0 ? 50 : ((candles[i].close - lowestLow) / range) * 100;
  }

  const k = smaNullable(rawK, smooth);
  const d = smaNullable(k, dPeriod);
  return { k, d };
}

export function computeATR(candles: Candle[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length < period || period <= 0) return out;

  const tr: number[] = new Array(candles.length);
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i === 0) {
      tr[i] = c.high - c.low;
    } else {
      const prevClose = candles[i - 1].close;
      tr[i] = Math.max(
        c.high - c.low,
        Math.abs(c.high - prevClose),
        Math.abs(c.low - prevClose)
      );
    }
  }

  let sum = 0;
  for (let i = 0; i < period; i++) sum += tr[i];
  let atr = sum / period;
  out[period - 1] = atr;

  for (let i = period; i < candles.length; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    out[i] = atr;
  }

  return out;
}
