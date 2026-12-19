import { describe, expect, it } from 'vitest'
import { RateLimiter, TtlCache } from './cache'

describe('TtlCache', () => {
  it('returns cached values until TTL expires', () => {
    let now = 1000
    const cache = new TtlCache<string>(10, () => now)

    cache.set('k1', 'v1', 500)
    expect(cache.get('k1')).toBe('v1')
    expect(cache.size).toBe(1)

    now = 1500
    expect(cache.get('k1')).toBeUndefined()
    expect(cache.size).toBe(0)
  })

  it('evicts the oldest inserted entry when exceeding maxEntries', () => {
    const cache = new TtlCache<number>(2, () => 0)
    cache.set('a', 1, 1000)
    cache.set('b', 2, 1000)
    cache.set('c', 3, 1000)

    expect(cache.size).toBe(2)
    expect(cache.get('a')).toBeUndefined()
    expect(cache.get('b')).toBe(2)
    expect(cache.get('c')).toBe(3)
  })
})

describe('RateLimiter', () => {
  it('allows up to limit requests per window and resets afterward', () => {
    let now = 0
    const limiter = new RateLimiter(2, 10_000, () => now)

    expect(limiter.check('1.2.3.4')).toBe(0)
    expect(limiter.check('1.2.3.4')).toBe(0)
    expect(limiter.check('1.2.3.4')).toBe(10)

    // Different IP has its own bucket
    expect(limiter.check('5.6.7.8')).toBe(0)

    now = 10_000
    expect(limiter.check('1.2.3.4')).toBe(0)
  })
})
