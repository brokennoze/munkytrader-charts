import { describe, expect, it } from 'vitest'
import { ApiError, normalizeCandles } from './schema'

const c = (time: number, o = 1, h = 2, l = 0.5, cl = 1.5, v = 1) => ({ time, open: o, high: h, low: l, close: cl, volume: v })

describe('normalizeCandles', () => {
  it('sorts ascending and dedupes keeping the last', () => {
    const out = normalizeCandles([c(120), c(60), c(120, 1, 3, 1, 2)])
    expect(out.map((x) => x.time)).toEqual([60, 120])
    expect(out[1]?.high).toBe(3)
  })

  it.each([
    ['NaN', { ...c(60), close: Number.NaN }],
    ['Infinity', { ...c(60), high: Infinity }],
    ['high < low', c(60, 1, 0.4, 0.5, 1)],
    ['negative volume', c(60, 1, 2, 0.5, 1.5, -1)],
    ['fractional time', c(60.5)],
    ['missing field', { time: 60, open: 1 }],
  ])('rejects %s', (_name, row) => {
    expect(() => normalizeCandles([row])).toThrow(ApiError)
  })
})
