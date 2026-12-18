import { describe, expect, it, vi } from 'vitest'
import { handleApi, type ApiDeps, type ApiRequest } from './api'
import { RateLimiter, TtlCache } from './cache'
import type { MarketDataProvider } from './providers/types'
import { ApiError } from './schema'

function setup(limit = 100) {
  const getCandles = vi.fn(() => Promise.resolve([{ time: 3600, open: 1, high: 2, low: 0.5, close: 1.5, volume: 1 }]))
  const provider: MarketDataProvider = {
    id: 'fake',
    capabilities: { timeframes: ['1h'], realtime: false, delayedSeconds: 0 },
    getCandles,
    search: () => Promise.resolve([]),
    getQuote: () => Promise.reject(new ApiError('NOT_FOUND', 404, 'Unknown symbol')),
  }
  const deps: ApiDeps = { provider, cache: new TtlCache(), limiter: new RateLimiter(limit), now: () => 1_700_000_000_000 }
  const req = (path: string, query: ApiRequest['query'], ip = '1.1.1.1'): ApiRequest => ({ method: 'GET', path, query, ip })
  return { deps, getCandles, req }
}

describe('handleApi', () => {
  it('returns candles with pagination cursor', async () => {
    const { deps, req } = setup()
    const r = await handleApi(req('/candles', { symbol: 'BTC-USD', tf: '1h', to: '7200' }), deps)
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ nextTo: 3600, hasMore: true })
  })

  it('caches identical requests', async () => {
    const { deps, req, getCandles } = setup()
    const q = { symbol: 'BTC-USD', tf: '1h' }
    await handleApi(req('/candles', q), deps)
    await handleApi(req('/candles', q), deps)
    expect(getCandles).toHaveBeenCalledTimes(1)
  })

  it('clamps range to 1000 bars', async () => {
    const { deps, req, getCandles } = setup()
    await handleApi(req('/candles', { symbol: 'BTC-USD', tf: '1h', from: '1', to: '100000000' }), deps)
    const call = getCandles.mock.calls[0] as unknown as [{ from: number; to: number }]
    expect(call[0].to - call[0].from).toBe(1000 * 3600)
  })

  it.each([
    [{ symbol: 'btc', tf: '1h' }],
    [{ symbol: 'BTC-USD', tf: '2h' }],
    [{ symbol: 'BTC-USD', tf: '1h', from: '500', to: '100' }],
  ])('rejects bad input with structured 400 %#', async (q) => {
    const { deps, req } = setup()
    const r = await handleApi(req('/candles', q), deps)
    expect(r.status).toBe(400)
    expect(r.body).toMatchObject({ error: { code: 'BAD_REQUEST' } })
  })

  it('propagates provider errors as JSON, unknown routes 404', async () => {
    const { deps, req } = setup()
    expect((await handleApi(req('/quote', { symbol: 'NOPE-USD' }), deps)).body).toMatchObject({ error: { code: 'NOT_FOUND' } })
    expect((await handleApi(req('/nothing', {}), deps)).status).toBe(404)
  })

  it('rate limits per IP', async () => {
    const { deps, req } = setup(2)
    const q = { q: 'btc' }
    expect((await handleApi(req('/search', q), deps)).status).toBe(200)
    expect((await handleApi(req('/search', q), deps)).status).toBe(200)
    const blocked = await handleApi(req('/search', q), deps)
    expect(blocked.status).toBe(429)
    expect(blocked.headers['Retry-After']).toBeDefined()
    expect((await handleApi(req('/search', q, '2.2.2.2'), deps)).status).toBe(200)
  })
})

describe('TtlCache', () => {
  it('expires and evicts', () => {
    let t = 0
    const c = new TtlCache<number>(2, () => t)
    c.set('a', 1, 10)
    c.set('b', 2, 10)
    c.set('c', 3, 10)
    expect(c.get('a')).toBeUndefined()
    expect(c.get('c')).toBe(3)
    t = 11
    expect(c.get('c')).toBeUndefined()
  })
})
