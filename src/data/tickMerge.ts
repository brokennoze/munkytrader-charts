import type { Candle, Timeframe } from './timeframes'
import { bucketStart } from './timeframes'

export interface Tick {
  price: number
  /** trade size; 0 when unknown */
  size: number
  /** unix seconds */
  time: number
}

/**
 * Merge a live tick into an ascending candle series (pure, returns a new array only if changed).
 * - tick inside the last bucket: updates high/low/close/volume
 * - tick in a later bucket: appends a new candle opening at the previous close (no gap)
 * - tick older than the last bucket, or invalid: ignored (history is never rewritten)
 */
export function mergeTick(series: readonly Candle[], tick: Tick, tf: Timeframe): readonly Candle[] {
  if (!Number.isFinite(tick.price) || tick.price <= 0 || !Number.isFinite(tick.time)) return series
  const size = Number.isFinite(tick.size) && tick.size > 0 ? tick.size : 0
  const start = bucketStart(tick.time, tf)
  const last = series[series.length - 1]
  if (!last) return [{ time: start, open: tick.price, high: tick.price, low: tick.price, close: tick.price, volume: size }]
  if (start < last.time) return series
  if (start === last.time) {
    const next: Candle = {
      ...last,
      high: Math.max(last.high, tick.price),
      low: Math.min(last.low, tick.price),
      close: tick.price,
      volume: last.volume + size,
    }
    return [...series.slice(0, -1), next]
  }
  const open = last.close
  const fresh: Candle = {
    time: start,
    open,
    high: Math.max(open, tick.price),
    low: Math.min(open, tick.price),
    close: tick.price,
    volume: size,
  }
  return [...series, fresh]
}
