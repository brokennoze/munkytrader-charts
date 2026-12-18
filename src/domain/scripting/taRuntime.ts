import type { ScriptCandle } from './types';

export interface MacdResult {
  readonly macd: (number | null)[];
  readonly signal: (number | null)[];
  readonly histogram: (number | null)[];
}

export interface BollingerResult {
  readonly upper: (number | null)[];
  readonly middle: (number | null)[];
  readonly lower: (number | null)[];
}

function isValidNumber(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Simple Moving Average over `length` bars. */
export function sma(src: readonly (number | null)[], length: number): (number | null)[] {
  const n = src.length;
  const out: (number | null)[] = new Array<number | null>(n).fill(null);
  const period = Math.floor(length);
  if (period <= 0 || n === 0) return out;

  let sum = 0;
  let validCount = 0;

  for (let i = 0; i < n; i++) {
    const curr = src[i];
    if (isValidNumber(curr)) {
      sum += curr;
      validCount++;
    }
    if (i >= period) {
      const old = src[i - period];
      if (isValidNumber(old)) {
        sum -= old;
        validCount--;
      }
    }
    if (i >= period - 1 && validCount === period) {
      out[i] = sum / period;
    }
  }
  return out;
}

/** Exponential Moving Average seeded with the first valid SMA window. */
export function ema(src: readonly (number | null)[], length: number): (number | null)[] {
  const n = src.length;
  const out: (number | null)[] = new Array<number | null>(n).fill(null);
  const period = Math.floor(length);
  if (period <= 0 || n === 0) return out;

  const mult = 2 / (period + 1);
  let prevEma: number | null = null;
  let windowSum = 0;
  let windowCount = 0;

  for (let i = 0; i < n; i++) {
    const val = src[i];
    if (!isValidNumber(val)) {
      windowSum = 0;
      windowCount = 0;
      continue;
    }

    if (prevEma === null) {
      windowSum += val;
      windowCount++;
      if (windowCount === period) {
        prevEma = windowSum / period;
        out[i] = prevEma;
      }
    } else {
      prevEma = (val - prevEma) * mult + prevEma;
      out[i] = prevEma;
    }
  }
  return out;
}

/** Relative Strength Index using Wilder's smoothing. */
export function rsi(src: readonly (number | null)[], length = 14): (number | null)[] {
  const n = src.length;
  const out: (number | null)[] = new Array<number | null>(n).fill(null);
  const period = Math.floor(length);
  if (period <= 0 || n <= period) return out;

  let avgGain = 0;
  let avgLoss = 0;
  let seeded = false;
  let validDiffs = 0;
  let gainSum = 0;
  let lossSum = 0;

  for (let i = 1; i < n; i++) {
    const curr = src[i];
    const prev = src[i - 1];
    if (!isValidNumber(curr) || !isValidNumber(prev)) continue;

    const diff = curr - prev;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    if (!seeded) {
      gainSum += gain;
      lossSum += loss;
      validDiffs++;
      if (validDiffs === period) {
        avgGain = gainSum / period;
        avgLoss = lossSum / period;
        seeded = true;
        out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
      }
    } else {
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    }
  }
  return out;
}

/** Moving Average Convergence Divergence. */
export function macd(
  src: readonly (number | null)[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): MacdResult {
  const fastEma = ema(src, fast);
  const slowEma = ema(src, slow);
  const n = src.length;
  const macdLine: (number | null)[] = new Array<number | null>(n).fill(null);

  for (let i = 0; i < n; i++) {
    const f = fastEma[i];
    const s = slowEma[i];
    if (isValidNumber(f) && isValidNumber(s)) {
      macdLine[i] = f - s;
    }
  }

  const signalLine = ema(macdLine, signalPeriod);
  const histogram: (number | null)[] = new Array<number | null>(n).fill(null);

  for (let i = 0; i < n; i++) {
    const m = macdLine[i];
    const sig = signalLine[i];
    if (isValidNumber(m) && isValidNumber(sig)) {
      histogram[i] = m - sig;
    }
  }

  return { macd: macdLine, signal: signalLine, histogram };
}

/** Bollinger Bands (SMA + population standard deviation * mult). */
export function bollinger(
  src: readonly (number | null)[],
  length = 20,
  mult = 2,
): BollingerResult {
  const n = src.length;
  const period = Math.floor(length);
  const middle = sma(src, period);
  const upper: (number | null)[] = new Array<number | null>(n).fill(null);
  const lower: (number | null)[] = new Array<number | null>(n).fill(null);

  if (period <= 0 || n === 0) return { upper, middle, lower };

  for (let i = period - 1; i < n; i++) {
    const mean = middle[i];
    if (!isValidNumber(mean)) continue;

    let sqSum = 0;
    let valid = true;
    for (let j = i - period + 1; j <= i; j++) {
      const v = src[j];
      if (!isValidNumber(v)) {
        valid = false;
        break;
      }
      const d = v - mean;
      sqSum += d * d;
    }
    if (!valid) continue;

    const stdDev = Math.sqrt(sqSum / period);
    upper[i] = mean + mult * stdDev;
    lower[i] = mean - mult * stdDev;
  }

  return { upper, middle, lower };
}

/** Average True Range using Wilder's smoothing. */
export function atr(bars: readonly ScriptCandle[], length = 14): (number | null)[] {
  const n = bars.length;
  const out: (number | null)[] = new Array<number | null>(n).fill(null);
  const period = Math.floor(length);
  if (period <= 0 || n < period) return out;

  const tr: number[] = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const bar = bars[i];
    const hl = bar.high - bar.low;
    if (i === 0) {
      tr[i] = hl;
    } else {
      const prevClose = bars[i - 1].close;
      tr[i] = Math.max(hl, Math.abs(bar.high - prevClose), Math.abs(bar.low - prevClose));
    }
  }

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += tr[i];
  }
  let prevAtr = sum / period;
  out[period - 1] = prevAtr;

  for (let i = period; i < n; i++) {
    prevAtr = (prevAtr * (period - 1) + tr[i]) / period;
    out[i] = prevAtr;
  }
  return out;
}

/** Rolling highest value over `length` bars. */
export function highest(src: readonly (number | null)[], length: number): (number | null)[] {
  const n = src.length;
  const out: (number | null)[] = new Array<number | null>(n).fill(null);
  const period = Math.floor(length);
  if (period <= 0 || n === 0) return out;

  for (let i = period - 1; i < n; i++) {
    let max = -Infinity;
    let valid = true;
    for (let j = i - period + 1; j <= i; j++) {
      const v = src[j];
      if (!isValidNumber(v)) {
        valid = false;
        break;
      }
      if (v > max) max = v;
    }
    if (valid) out[i] = max;
  }
  return out;
}

/** Rolling lowest value over `length` bars. */
export function lowest(src: readonly (number | null)[], length: number): (number | null)[] {
  const n = src.length;
  const out: (number | null)[] = new Array<number | null>(n).fill(null);
  const period = Math.floor(length);
  if (period <= 0 || n === 0) return out;

  for (let i = period - 1; i < n; i++) {
    let min = Infinity;
    let valid = true;
    for (let j = i - period + 1; j <= i; j++) {
      const v = src[j];
      if (!isValidNumber(v)) {
        valid = false;
        break;
      }
      if (v < min) min = v;
    }
    if (valid) out[i] = min;
  }
  return out;
}

/** True on bar `i` where `a` crosses above `b`. */
export function crossover(
  a: readonly (number | null)[],
  b: readonly (number | null)[],
): boolean[] {
  const n = Math.min(a.length, b.length);
  const out: boolean[] = new Array<boolean>(n).fill(false);
  for (let i = 1; i < n; i++) {
    const aPrev = a[i - 1];
    const bPrev = b[i - 1];
    const aCurr = a[i];
    const bCurr = b[i];
    if (
      isValidNumber(aPrev) &&
      isValidNumber(bPrev) &&
      isValidNumber(aCurr) &&
      isValidNumber(bCurr)
    ) {
      out[i] = aPrev <= bPrev && aCurr > bCurr;
    }
  }
  return out;
}

/** True on bar `i` where `a` crosses below `b`. */
export function crossunder(
  a: readonly (number | null)[],
  b: readonly (number | null)[],
): boolean[] {
  const n = Math.min(a.length, b.length);
  const out: boolean[] = new Array<boolean>(n).fill(false);
  for (let i = 1; i < n; i++) {
    const aPrev = a[i - 1];
    const bPrev = b[i - 1];
    const aCurr = a[i];
    const bCurr = b[i];
    if (
      isValidNumber(aPrev) &&
      isValidNumber(bPrev) &&
      isValidNumber(aCurr) &&
      isValidNumber(bCurr)
    ) {
      out[i] = aPrev >= bPrev && aCurr < bCurr;
    }
  }
  return out;
}

export const taRuntime = {
  sma,
  ema,
  rsi,
  macd,
  bollinger,
  atr,
  highest,
  lowest,
  crossover,
  crossunder,
} as const;

export type TaRuntime = typeof taRuntime;
