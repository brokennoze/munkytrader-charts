import { describe, expect, it } from 'vitest'
import { aggregateCandles, bucketStart, isTimeframe, type Candle } from './timeframes'

const H = 3600
const mk = (time: number, o: number, h: number, l: number, c: number, v = 1): Candle => ({ time, open: o, high: h, low: l, close: c, volume: v })

describe('bucketStart', () => {
  it('aligns to UTC buckets', () => {
    expect(bucketStart(4 * H + 5, '4h')).toBe(4 * H)
    expect(bucketStart(4 * H - 1, '4h')).toBe(0)
    expect(bucketStart(86400 + 100, '1d')).toBe(86400)
    expect(bucketStart(125, '1m')).toBe(120)
  })
})

describe('aggregateCandles 1h -> 4h', () => {
  it('builds OHLCV per aligned bucket', () => {
    const base = 1_700_006_400 // multiple of 14400? computed below
    const start = bucketStart(base, '4h')
    const hours = [0, 1, 2, 3, 4, 5].map((i) => mk(start + i * H, 10 + i, 20 + i, 5 + i, 11 + i, 2))
    const out = aggregateCandles(hours, '4h')
    expect(out).toHaveLength(2)
    expect(out[0]).toEqual({ time: start, open: 10, high: 23, low: 5, close: 14, volume: 8 })
    expect(out[1]).toEqual({ time: start + 4 * H, open: 14, high: 25, low: 9, close: 16, volume: 4 })
  })

  it('sorts unsorted input and does not mutate it', () => {
    const a = mk(0, 1, 2, 0.5, 1.5)
    const b = mk(H, 1.5, 3, 1, 2)
    const input = [b, a]
    const out = aggregateCandles(input, '4h')
    expect(out).toEqual([{ time: 0, open: 1, high: 3, low: 0.5, close: 2, volume: 2 }])
    expect(input[0]).toBe(b)
    expect(a.high).toBe(2)
  })
})

describe('isTimeframe', () => {
  it('guards', () => {
    expect(isTimeframe('4h')).toBe(true)
    expect(isTimeframe('2h')).toBe(false)
    expect(isTimeframe(5)).toBe(false)
  })
})
