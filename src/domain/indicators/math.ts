import type { Candle } from '../../data/timeframes';
import type { IndicatorPoint, PriceSource } from './types';

export function getSourcePrice(c: Candle, source: PriceSource = 'close'): number {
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
}

function isFiniteTime(t: number): boolean {
  return Number.isFinite(t);
}

/** Simple Moving Average over `period` finite samples. */
export function computeSMA(
  candles: readonly Candle[],
  period: number,
  source: PriceSource = 'close',
): IndicatorPoint[] {
  const n = Math.floor(period);
  if (n < 1 || candles.length < n) return [];

  const values: number[] = new Array(candles.length);
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]!;
    values[i] = isFiniteTime(c.time) ? getSourcePrice(c, source) : Number.NaN;
  }

  const out: IndicatorPoint[] = [];
  let sum = 0;
  let invalidCount = 0;

  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (Number.isFinite(v)) {
      sum += v;
    } else {
      invalidCount++;
    }

    if (i >= n) {
      const leaving = values[i - n]!;
      if (Number.isFinite(leaving)) {
        sum -= leaving;
      } else {
        invalidCount--;
      }
    }

    if (i >= n - 1 && invalidCount === 0) {
      out.push({ time: candles[i]!.time, value: sum / n });
    }
  }
  return out;
}

/** Compute EMA on a generic `{ time, value }[]` stream, seeded with SMA of first `period` points. */
export function computeEMAFromPoints(
  points: readonly IndicatorPoint[],
  period: number,
): IndicatorPoint[] {
  const n = Math.floor(period);
  if (n < 1 || points.length < n) return [];

  const k = 2 / (n + 1);
  const out: IndicatorPoint[] = [];
  let seedSum = 0;
  let seedCount = 0;
  let prevEma: number | null = null;

  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    if (!Number.isFinite(p.time) || !Number.isFinite(p.value)) continue;

    if (prevEma === null) {
      seedSum += p.value;
      seedCount++;
      if (seedCount === n) {
        prevEma = seedSum / n;
        out.push({ time: p.time, value: prevEma });
      }
    } else {
      prevEma = p.value * k + prevEma * (1 - k);
      out.push({ time: p.time, value: prevEma });
    }
  }
  return out;
}

/** Exponential Moving Average seeded with SMA of the first `period` valid bars. */
export function computeEMA(
  candles: readonly Candle[],
  period: number,
  source: PriceSource = 'close',
): IndicatorPoint[] {
  const pts: IndicatorPoint[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]!;
    const v = getSourcePrice(c, source);
    if (isFiniteTime(c.time) && Number.isFinite(v)) {
      pts.push({ time: c.time, value: v });
    }
  }
  return computeEMAFromPoints(pts, period);
}

export interface BollingerResult {
  upper: IndicatorPoint[];
  middle: IndicatorPoint[];
  lower: IndicatorPoint[];
}

/** Bollinger Bands using population standard deviation (TradingView convention). */
export function computeBollinger(
  candles: readonly Candle[],
  period: number,
  stdDevMultiplier: number,
  source: PriceSource = 'close',
): BollingerResult {
  const n = Math.floor(period);
  const upper: IndicatorPoint[] = [];
  const middle: IndicatorPoint[] = [];
  const lower: IndicatorPoint[] = [];

  if (n < 1 || !Number.isFinite(stdDevMultiplier) || candles.length < n) {
    return { upper, middle, lower };
  }

  for (let i = n - 1; i < candles.length; i++) {
    const time = candles[i]!.time;
    if (!isFiniteTime(time)) continue;

    let sum = 0;
    let valid = true;
    for (let j = i - n + 1; j <= i; j++) {
      const v = getSourcePrice(candles[j]!, source);
      if (!Number.isFinite(v)) {
        valid = false;
        break;
      }
      sum += v;
    }
    if (!valid) continue;

    const mean = sum / n;
    let sqDiffSum = 0;
    for (let j = i - n + 1; j <= i; j++) {
      const diff = getSourcePrice(candles[j]!, source) - mean;
      sqDiffSum += diff * diff;
    }
    const sd = Math.sqrt(sqDiffSum / n);
    const band = stdDevMultiplier * sd;

    middle.push({ time, value: mean });
    upper.push({ time, value: mean + band });
    lower.push({ time, value: mean - band });
  }

  return { upper, middle, lower };
}

const SECONDS_PER_DAY = 86_400;

/** Session-anchored (UTC day) Volume Weighted Average Price. */
export function computeVWAP(candles: readonly Candle[]): IndicatorPoint[] {
  if (candles.length === 0) return [];
  const out: IndicatorPoint[] = [];
  let currentDay: number | null = null;
  let cumPV = 0;
  let cumVol = 0;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]!;
    if (
      !isFiniteTime(c.time) ||
      !Number.isFinite(c.high) ||
      !Number.isFinite(c.low) ||
      !Number.isFinite(c.close) ||
      !Number.isFinite(c.volume) ||
      c.volume < 0
    ) {
      continue;
    }

    const day = Math.floor(c.time / SECONDS_PER_DAY);
    if (day !== currentDay) {
      currentDay = day;
      cumPV = 0;
      cumVol = 0;
    }

    const tp = (c.high + c.low + c.close) / 3;
    cumPV += tp * c.volume;
    cumVol += c.volume;

    if (cumVol > 0) {
      out.push({ time: c.time, value: cumPV / cumVol });
    }
  }
  return out;
}

/** Relative Strength Index using Wilder's smoothing (TradingView reference). */
export function computeRSI(
  candles: readonly Candle[],
  period = 14,
  source: PriceSource = 'close',
): IndicatorPoint[] {
  const n = Math.floor(period);
  if (n < 1 || candles.length <= n) return [];

  const clean: { time: number; value: number }[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]!;
    const v = getSourcePrice(c, source);
    if (isFiniteTime(c.time) && Number.isFinite(v)) {
      clean.push({ time: c.time, value: v });
    }
  }
  if (clean.length <= n) return [];

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= n; i++) {
    const delta = clean[i]!.value - clean[i - 1]!.value;
    if (delta > 0) gainSum += delta;
    else lossSum += -delta;
  }

  let avgGain = gainSum / n;
  let avgLoss = lossSum / n;
  const out: IndicatorPoint[] = [];

  const toRsi = (g: number, l: number): number => {
    if (l === 0) return g === 0 ? 50 : 100;
    const rs = g / l;
    return 100 - 100 / (1 + rs);
  };

  out.push({ time: clean[n]!.time, value: toRsi(avgGain, avgLoss) });

  for (let i = n + 1; i < clean.length; i++) {
    const delta = clean[i]!.value - clean[i - 1]!.value;
    const gain = delta > 0 ? delta : 0;
    const loss = delta < 0 ? -delta : 0;
    avgGain = (avgGain * (n - 1) + gain) / n;
    avgLoss = (avgLoss * (n - 1) + loss) / n;
    out.push({ time: clean[i]!.time, value: toRsi(avgGain, avgLoss) });
  }

  return out;
}

export interface MACDResult {
  macd: IndicatorPoint[];
  signal: IndicatorPoint[];
  histogram: IndicatorPoint[];
}

/** Moving Average Convergence Divergence (EMA fast - EMA slow, EMA signal, histogram). */
export function computeMACD(
  candles: readonly Candle[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9,
  source: PriceSource = 'close',
  histUpColor = '#26a69a',
  histDownColor = '#ef5350',
): MACDResult {
  const fast = computeEMA(candles, fastPeriod, source);
  const slow = computeEMA(candles, slowPeriod, source);

  if (fast.length === 0 || slow.length === 0) {
    return { macd: [], signal: [], histogram: [] };
  }

  const fastByTime = new Map<number, number>();
  for (let i = 0; i < fast.length; i++) {
    const p = fast[i]!;
    fastByTime.set(p.time, p.value);
  }

  const macd: IndicatorPoint[] = [];
  for (let i = 0; i < slow.length; i++) {
    const sp = slow[i]!;
    const fv = fastByTime.get(sp.time);
    if (fv !== undefined) {
      macd.push({ time: sp.time, value: fv - sp.value });
    }
  }

  const signal = computeEMAFromPoints(macd, signalPeriod);
  const macdByTime = new Map<number, number>();
  for (let i = 0; i < macd.length; i++) {
    const p = macd[i]!;
    macdByTime.set(p.time, p.value);
  }

  const histogram: IndicatorPoint[] = [];
  for (let i = 0; i < signal.length; i++) {
    const sig = signal[i]!;
    const mv = macdByTime.get(sig.time);
    if (mv !== undefined) {
      const diff = mv - sig.value;
      histogram.push({
        time: sig.time,
        value: diff,
        color: diff >= 0 ? histUpColor : histDownColor,
      });
    }
  }

  return { macd, signal, histogram };
}

/** Volume histogram coloured by candle direction (close >= open -> upColor). */
export function computeVolume(
  candles: readonly Candle[],
  upColor = 'rgba(38, 166, 154, 0.55)',
  downColor = 'rgba(239, 83, 80, 0.55)',
): IndicatorPoint[] {
  const out: IndicatorPoint[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]!;
    if (
      !isFiniteTime(c.time) ||
      !Number.isFinite(c.volume) ||
      c.volume < 0 ||
      !Number.isFinite(c.open) ||
      !Number.isFinite(c.close)
    ) {
      continue;
    }
    out.push({
      time: c.time,
      value: c.volume,
      color: c.close >= c.open ? upColor : downColor,
    });
  }
  return out;
}
