import { describe, expect, it } from 'vitest'
import { ApiError } from '../schema'
import { CoinbaseProvider } from './coinbase'
import { marketDataProviderContract } from './contract.testkit'
import { VendorProvider } from './vendor'
import type { FetchFn } from './types'

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status })

/** Fake Coinbase: 1h candles generated for every bucket within the requested window. */
function fakeFetch(calls: string[] = []): FetchFn {
  return (url) => {
    calls.push(url)
    const u = new URL(url)
    if (u.pathname === '/products') {
      return Promise.resolve(
        json([
          { id: 'BTC-USD', base_currency: 'BTC', quote_currency: 'USD', display_name: 'BTC/USD', status: 'online' },
          { id: 'BTC-EUR', base_currency: 'BTC', quote_currency: 'EUR', status: 'online' },
          { id: 'WBTC-USD', base_currency: 'WBTC', quote_currency: 'USD', status: 'delisted' },
        ]),
      )
    }
    if (u.pathname === '/products/BTC-USD/ticker') return Promise.resolve(json({ price: '42000.5', bid: '42000', ask: '42001', volume: '10', time: '2023-11-14T22:13:20Z' }))
    if (u.pathname === '/products/BTC-USD/candles') {
      const g = Number(u.searchParams.get('granularity'))
      const start = Date.parse(u.searchParams.get('start') ?? '') / 1000
      const end = Date.parse(u.searchParams.get('end') ?? '') / 1000
      const rows: number[][] = []
      for (let t = Math.ceil(start / g) * g; t <= end; t += g) rows.push([t, 90, 110, 100, 105, 3])
      return Promise.resolve(json(rows.reverse())) // Coinbase returns newest first
    }
    return Promise.resolve(json({ message: 'NotFound' }, 404))
  }
}

marketDataProviderContract('CoinbaseProvider (mock fetch)', () => new CoinbaseProvider(fakeFetch()))

describe('CoinbaseProvider specifics', () => {
  it('derives 4h from 1h requests', async () => {
    const calls: string[] = []
    const p = new CoinbaseProvider(fakeFetch(calls))
    const out = await p.getCandles({ symbol: 'BTC-USD', tf: '4h', from: 14400, to: 14400 + 8 * 3600 })
    expect(out).toHaveLength(2)
    expect(out[0]?.volume).toBe(12)
    expect(calls.every((c) => c.includes('granularity=3600'))).toBe(true)
  })

  it('chunks ranges over 300 bars', async () => {
    const calls: string[] = []
    const p = new CoinbaseProvider(fakeFetch(calls))
    const out = await p.getCandles({ symbol: 'BTC-USD', tf: '1h', from: 3600, to: 3600 + 700 * 3600 })
    expect(calls).toHaveLength(3)
    expect(out).toHaveLength(700)
  })

  it('excludes delisted products from search', async () => {
    const r = await new CoinbaseProvider(fakeFetch()).search('btc', 10)
    expect(r.map((s) => s.symbol)).toEqual(['BTC-EUR', 'BTC-USD'])
  })

  it('fails loudly (no fake data) on NaN rows and upstream errors', async () => {
    const bad: FetchFn = () => Promise.resolve(json([[3600, 'x', 1, 1, 1, 1]]))
    await expect(new CoinbaseProvider(bad).getCandles({ symbol: 'BTC-USD', tf: '1h', from: 0, to: 7200 })).rejects.toMatchObject({ code: 'INVALID_DATA' })
    const down: FetchFn = () => Promise.resolve(json({}, 500))
    await expect(new CoinbaseProvider(down).getQuote('BTC-USD')).rejects.toMatchObject({ code: 'UPSTREAM_ERROR' })
    const throws: FetchFn = () => Promise.reject(new Error('net'))
    await expect(new CoinbaseProvider(throws).getQuote('BTC-USD')).rejects.toMatchObject({ code: 'UPSTREAM_ERROR' })
  })
})

describe('VendorProvider stub', () => {
  it('is disabled and never reads the key', async () => {
    const p = new VendorProvider(() => {
      throw new Error('key must not be read')
    })
    await expect(p.getQuote('AAPL')).rejects.toBeInstanceOf(ApiError)
    await expect(p.getCandles({ symbol: 'AAPL', tf: '1d', from: 0, to: 1 })).rejects.toMatchObject({ code: 'NOT_ENABLED' })
    await expect(p.search('a', 1)).rejects.toMatchObject({ status: 501 })
  })
})
