import { describe, expect, it } from 'vitest'
import { mergeTick } from './tickMerge'
import type { Candle } from './timeframes'

const base: Candle = { time: 3600, open: 10, high: 12, low: 9, close: 11, volume: 5 }

describe('mergeTick', () => {
  it('updates the current bar', () => {
    const out = mergeTick([base], { price: 13, size: 2, time: 3700 }, '1h')
    expect(out).toEqual([{ time: 3600, open: 10, high: 13, low: 9, close: 13, volume: 7 }])
    expect(base.close).toBe(11)
  })

  it('lowers low and keeps high', () => {
    const out = mergeTick([base], { price: 8, size: 1, time: 3601 }, '1h')
    expect(out[0]).toMatchObject({ high: 12, low: 8, close: 8 })
  })

  it('opens a new bar at the previous close on bucket rollover', () => {
    const out = mergeTick([base], { price: 14, size: 1, time: 7200 }, '1h')
    expect(out).toHaveLength(2)
    expect(out[1]).toEqual({ time: 7200, open: 11, high: 14, low: 11, close: 14, volume: 1 })
  })

  it('aligns 4h buckets in UTC', () => {
    const out = mergeTick([{ ...base, time: 0 }], { price: 11, size: 1, time: 4 * 3600 - 1 }, '4h')
    expect(out).toHaveLength(1)
  })

  it('ignores stale and invalid ticks (same reference)', () => {
    const s = [base]
    expect(mergeTick(s, { price: 1, size: 1, time: 100 }, '1h')).toBe(s)
    expect(mergeTick(s, { price: Number.NaN, size: 1, time: 3700 }, '1h')).toBe(s)
    expect(mergeTick(s, { price: -1, size: 1, time: 3700 }, '1h')).toBe(s)
  })

  it('seeds an empty series', () => {
    expect(mergeTick([], { price: 5, size: 0, time: 3700 }, '1h')).toEqual([
      { time: 3600, open: 5, high: 5, low: 5, close: 5, volume: 0 },
    ])
  })
})
