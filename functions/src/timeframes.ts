/**
 * Pure timeframe / bucket utilities. Keep byte-identical in behaviour with
 * `src/data/timeframes.ts` (client); the two packages are deployed separately.
 * All times are unix seconds (UTC).
 */
export const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1d'] as const
export type Timeframe = (typeof TIMEFRAMES)[number]

export interface Candle {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export const TF_SECONDS: Readonly<Record<Timeframe, number>> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
}

export function isTimeframe(value: unknown): value is Timeframe {
  return typeof value === 'string' && (TIMEFRAMES as readonly string[]).includes(value)
}

/** Start (unix s) of the UTC-aligned bucket containing `time`. */
export function bucketStart(time: number, tf: Timeframe): number {
  const size = TF_SECONDS[tf]
  return Math.floor(time / size) * size
}

/**
 * Aggregate finer candles into `tf` buckets. Input need not be sorted; output is
 * ascending. The last bucket may be partial (the still-forming bar).
 */
export function aggregateCandles(candles: readonly Candle[], tf: Timeframe): Candle[] {
  const sorted = [...candles].sort((a, b) => a.time - b.time)
  const out: Candle[] = []
  for (const c of sorted) {
    const start = bucketStart(c.time, tf)
    const last = out[out.length - 1]
    if (last && last.time === start) {
      last.high = Math.max(last.high, c.high)
      last.low = Math.min(last.low, c.low)
      last.close = c.close
      last.volume += c.volume
    } else {
      out.push({ ...c, time: start })
    }
  }
  return out
}
