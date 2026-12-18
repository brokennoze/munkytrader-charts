import { describe, expect, it } from 'vitest'
import { ApiError } from '../schema'
import { bucketStart, TF_SECONDS, type Timeframe } from '../timeframes'
import type { MarketDataProvider } from './types'

/**
 * Shared contract every MarketDataProvider must satisfy. `factory` must return a provider
 * wired to deterministic test data for symbol BTC-USD (search query "btc" must match it).
 */
export function marketDataProviderContract(name: string, factory: () => MarketDataProvider): void {
  describe(`MarketDataProvider contract: ${name}`, () => {
    const tfs: Timeframe[] = ['1h', '4h', '1d']
    for (const tf of tfs) {
      it(`getCandles(${tf}) is ascending, unique, aligned and inside [from,to)`, async () => {
        const p = factory()
        const to = bucketStart(1_700_000_000, tf) + 20 * TF_SECONDS[tf]
        const from = to - 12 * TF_SECONDS[tf]
        const out = await p.getCandles({ symbol: 'BTC-USD', tf, from, to })
        expect(out.length).toBeGreaterThan(0)
        for (const [i, cd] of out.entries()) {
          expect(cd.time % TF_SECONDS[tf]).toBe(0)
          expect(cd.time).toBeGreaterThanOrEqual(from)
          expect(cd.time).toBeLessThan(to)
          for (const v of [cd.open, cd.high, cd.low, cd.close, cd.volume]) expect(Number.isFinite(v)).toBe(true)
          expect(cd.high).toBeGreaterThanOrEqual(Math.max(cd.open, cd.close))
          expect(cd.low).toBeLessThanOrEqual(Math.min(cd.open, cd.close))
          const prev = out[i - 1]
          if (prev) expect(cd.time).toBeGreaterThan(prev.time)
        }
      })
    }

    it('search returns SymbolInfo and is bounded by limit', async () => {
      const p = factory()
      expect((await p.search('btc', 1)).length).toBe(1)
      expect((await p.search('btc', 10)).map((s) => s.symbol)).toContain('BTC-USD')
    })

    it('getQuote returns a positive finite price', async () => {
      const q = await factory().getQuote('BTC-USD')
      expect(q.symbol).toBe('BTC-USD')
      expect(q.price).toBeGreaterThan(0)
      expect(Number.isFinite(q.time)).toBe(true)
    })

    it('rejects with a structured ApiError on unknown symbol', async () => {
      await expect(factory().getQuote('NOPE-USD')).rejects.toBeInstanceOf(ApiError)
    })
  })
}
