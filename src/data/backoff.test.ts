import { describe, expect, it } from 'vitest'
import { backoffDelay } from './backoff'

describe('backoffDelay', () => {
  it('grows exponentially with attempt when random is at upper bound', () => {
    const nearOne = () => 0.999999
    expect(backoffDelay(0, { baseMs: 500, capMs: 30_000, random: nearOne })).toBe(499)
    expect(backoffDelay(1, { baseMs: 500, capMs: 30_000, random: nearOne })).toBe(999)
    expect(backoffDelay(2, { baseMs: 500, capMs: 30_000, random: nearOne })).toBe(1999)
    expect(backoffDelay(3, { baseMs: 500, capMs: 30_000, random: nearOne })).toBe(3999)
  })

  it('caps the exponential ceiling at capMs', () => {
    const nearOne = () => 0.999999
    expect(backoffDelay(10, { baseMs: 500, capMs: 5_000, random: nearOne })).toBe(4_999)
    expect(backoffDelay(30, { baseMs: 500, capMs: 30_000, random: nearOne })).toBe(29_999)
  })

  it('floors jittered delay at baseMs / 2 even when random returns 0', () => {
    expect(backoffDelay(0, { baseMs: 500, capMs: 30_000, random: () => 0 })).toBe(250)
    expect(backoffDelay(4, { baseMs: 1_000, capMs: 30_000, random: () => 0 })).toBe(500)
  })

  it('clamps negative attempts to 0', () => {
    expect(backoffDelay(-5, { baseMs: 400, capMs: 10_000, random: () => 0.999999 })).toBe(399)
  })

  it('stays within [baseMs / 2, min(capMs, baseMs * 2^attempt)] across many samples', () => {
    const baseMs = 500
    const capMs = 8_000
    for (let attempt = 0; attempt <= 6; attempt++) {
      const ceiling = Math.min(capMs, baseMs * 2 ** attempt)
      for (let i = 0; i < 50; i++) {
        const delay = backoffDelay(attempt, { baseMs, capMs })
        expect(delay).toBeGreaterThanOrEqual(baseMs / 2)
        expect(delay).toBeLessThanOrEqual(ceiling)
      }
    }
  })

  it('uses sensible defaults when options are omitted', () => {
    const delay = backoffDelay(0)
    expect(delay).toBeGreaterThanOrEqual(250)
    expect(delay).toBeLessThanOrEqual(500)
  })
})
