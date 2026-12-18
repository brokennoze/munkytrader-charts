import { describe, expect, it, vi } from 'vitest'
import { HistoryStore } from './history'
import type { MarketDataClient } from './marketDataClient'
import { DataError, type Candle, type CandlePage, type Timeframe } from './types'

function makeCandle(time: number, price: number, volume = 10): Candle {
  return { time, open: price, high: price + 5, low: price - 5, close: price, volume }
}

function makePage(symbol: string, tf: Timeframe, candles: Candle[]): CandlePage {
  return {
    symbol,
    tf,
    candles,
    nextTo: candles[0]?.time ?? null,
    hasMore: candles.length > 0,
  }
}

describe('HistoryStore', () => {
  it('caches loaded candles and bypasses cache when force is true', async () => {
    const initial = [makeCandle(120, 100), makeCandle(180, 105)]
    const refreshed = [makeCandle(180, 106), makeCandle(240, 110)]
    const getCandles = vi
      .fn<MarketDataClient['getCandles']>()
      .mockResolvedValueOnce(makePage('BTC-USD', '1m', initial))
      .mockResolvedValueOnce(makePage('BTC-USD', '1m', refreshed))

    const store = new HistoryStore({ getCandles }, { initialBars: 200 })
    const changes: string[] = []
    const unsub = store.onChange((key) => changes.push(key))

    const first = await store.load('BTC-USD', '1m')
    const second = await store.load('BTC-USD', '1m')

    expect(first).toEqual(initial)
    expect(second).toEqual(initial)
    expect(store.peek('BTC-USD', '1m')).toEqual(initial)
    expect(getCandles).toHaveBeenCalledTimes(1)
    expect(getCandles).toHaveBeenCalledWith('BTC-USD', '1m', { limit: 200 })

    const forced = await store.load('BTC-USD', '1m', { force: true })
    expect(forced).toEqual(refreshed)
    expect(getCandles).toHaveBeenCalledTimes(2)
    expect(changes).toEqual(['BTC-USD|1m', 'BTC-USD|1m'])

    unsub()
  })

  it('prepends older candles on loadOlder, deduplicates overlap, and marks exhausted when empty', async () => {
    const page1 = [makeCandle(300, 103), makeCandle(360, 104)]
    // Intentionally include overlapping bar at time=300 to ensure filtering
    const page2 = [makeCandle(180, 101), makeCandle(240, 102), makeCandle(300, 103)]
    const page3: Candle[] = []

    const getCandles = vi
      .fn<MarketDataClient['getCandles']>()
      .mockResolvedValueOnce(makePage('ETH-USD', '1m', page1))
      .mockResolvedValueOnce(makePage('ETH-USD', '1m', page2))
      .mockResolvedValueOnce(makePage('ETH-USD', '1m', page3))

    const store = new HistoryStore({ getCandles }, { initialBars: 100, pageBars: 50 })
    await store.load('ETH-USD', '1m')
    expect(store.isExhausted('ETH-USD', '1m')).toBe(false)

    const added1 = await store.loadOlder('ETH-USD', '1m')
    expect(added1).toBe(2)
    expect(store.peek('ETH-USD', '1m')?.map((c) => c.time)).toEqual([180, 240, 300, 360])
    expect(store.isExhausted('ETH-USD', '1m')).toBe(false)
    expect(getCandles).toHaveBeenLastCalledWith('ETH-USD', '1m', { to: 300, limit: 50 })

    const added2 = await store.loadOlder('ETH-USD', '1m')
    expect(added2).toBe(0)
    expect(store.isExhausted('ETH-USD', '1m')).toBe(true)

    // Subsequent loadOlder after exhaustion is a no-op (no network call)
    const added3 = await store.loadOlder('ETH-USD', '1m')
    expect(added3).toBe(0)
    expect(getCandles).toHaveBeenCalledTimes(3)
  })

  it('deduplicates concurrent loads and does not poison shared load when one caller aborts', async () => {
    let resolveFetch!: (page: CandlePage) => void
    const getCandles = vi.fn<MarketDataClient['getCandles']>(
      () =>
        new Promise<CandlePage>((resolve) => {
          resolveFetch = resolve
        }),
    )

    const store = new HistoryStore({ getCandles })
    const ctrl = new AbortController()

    const p1 = store.load('SOL-USD', '5m', { signal: ctrl.signal })
    const p2 = store.load('SOL-USD', '5m')

    expect(getCandles).toHaveBeenCalledTimes(1)

    ctrl.abort()
    await expect(p1).rejects.toMatchObject({ name: 'AbortError' })

    const candles = [makeCandle(300, 20), makeCandle(600, 22)]
    resolveFetch(makePage('SOL-USD', '5m', candles))

    await expect(p2).resolves.toEqual(candles)
    expect(store.peek('SOL-USD', '5m')).toEqual(candles)
  })

  it('merges live ticks into cached series and ignores uncached series', async () => {
    const initial = [makeCandle(60, 100, 10)]
    const getCandles = vi
      .fn<MarketDataClient['getCandles']>()
      .mockResolvedValueOnce(makePage('BTC-USD', '1m', initial))

    const store = new HistoryStore({ getCandles })

    // Uncached series is a no-op
    expect(store.applyTick('BTC-USD', '1m', { price: 101, size: 2, time: 75 })).toBeUndefined()

    await store.load('BTC-USD', '1m')
    const changes: string[] = []
    store.onChange((k) => changes.push(k))

    // Update within same 1m bucket (60..119)
    const updated = store.applyTick('BTC-USD', '1m', { price: 112, size: 5, time: 90 })
    expect(updated).toHaveLength(1)
    expect(updated?.[0]).toEqual({
      time: 60,
      open: 100,
      high: 112,
      low: 95,
      close: 112,
      volume: 15,
    })

    // Advance into next 1m bucket (120..179)
    const appended = store.applyTick('BTC-USD', '1m', { price: 115, size: 3, time: 130 })
    expect(appended).toHaveLength(2)
    expect(appended?.[1]).toEqual({
      time: 120,
      open: 112,
      high: 115,
      low: 112,
      close: 115,
      volume: 3,
    })
    expect(changes).toEqual(['BTC-USD|1m', 'BTC-USD|1m'])
  })

  it('propagates errors and never caches fabricated data', async () => {
    const err = new DataError('UPSTREAM_ERROR', 'Exchange unavailable', 502, true)
    const getCandles = vi.fn<MarketDataClient['getCandles']>().mockRejectedValueOnce(err)

    const store = new HistoryStore({ getCandles })
    await expect(store.load('UNKNOWN-USD', '1h')).rejects.toThrow('Exchange unavailable')
    expect(store.peek('UNKNOWN-USD', '1h')).toBeUndefined()
  })

  it('evicts the least recently used entry when maxEntries is exceeded', async () => {
    const getCandles = vi.fn<MarketDataClient['getCandles']>(async (symbol, tf) =>
      makePage(symbol, tf, [makeCandle(60, 10)]),
    )
    const store = new HistoryStore({ getCandles }, { maxEntries: 2 })

    await store.load('A-USD', '1m')
    await store.load('B-USD', '1m')
    await store.load('C-USD', '1m')

    expect(store.peek('A-USD', '1m')).toBeUndefined()
    expect(store.peek('B-USD', '1m')).toBeDefined()
    expect(store.peek('C-USD', '1m')).toBeDefined()
  })
})
