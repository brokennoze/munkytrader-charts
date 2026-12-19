import type { MarketDataClient } from './marketDataClient'
import { mergeTick, type Tick } from './tickMerge'
import type { Candle, Timeframe } from './timeframes'

interface Entry {
  candles: readonly Candle[]
  exhausted: boolean
}

export interface HistoryOptions {
  initialBars?: number
  pageBars?: number
  maxEntries?: number
}

function abortable<T>(p: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return p
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'))
    signal.addEventListener('abort', onAbort, { once: true })
    p.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort))
  })
}

/**
 * In-memory candle cache keyed `symbol|tf` with scroll-back pagination.
 * Requests are shared (deduped) and not tied to any one caller's signal, so aborting a
 * caller only stops waiting; it never poisons the shared load.
 */
export class HistoryStore {
  private readonly client: Pick<MarketDataClient, 'getCandles'>
  private readonly entries = new Map<string, Entry>()
  private readonly inflight = new Map<string, Promise<void>>()
  private readonly initialBars: number
  private readonly pageBars: number
  private readonly maxEntries: number
  private readonly listeners = new Set<(key: string) => void>()

  constructor(
    client: Pick<MarketDataClient, 'getCandles'>,
    opts: HistoryOptions = {},
  ) {
    this.client = client
    this.initialBars = opts.initialBars ?? 300
    this.pageBars = opts.pageBars ?? 500
    this.maxEntries = opts.maxEntries ?? 40
  }

  static key(symbol: string, tf: Timeframe): string {
    return `${symbol}|${tf}`
  }

  /** Notified (with the cache key) whenever a cached series changes. */
  onChange(fn: (key: string) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  peek(symbol: string, tf: Timeframe): readonly Candle[] | undefined {
    return this.entries.get(HistoryStore.key(symbol, tf))?.candles
  }

  isExhausted(symbol: string, tf: Timeframe): boolean {
    return this.entries.get(HistoryStore.key(symbol, tf))?.exhausted ?? false
  }

  /** Load the latest window (cached after first success). Rejects on failure; never returns fabricated data. */
  async load(symbol: string, tf: Timeframe, opts: { signal?: AbortSignal; force?: boolean } = {}): Promise<readonly Candle[]> {
    const key = HistoryStore.key(symbol, tf)
    if (opts.force) this.entries.delete(key)
    const hit = this.entries.get(key)
    if (hit) return hit.candles
    await abortable(this.share(`i|${key}`, async () => {
      const page = await this.client.getCandles(symbol, tf, { limit: this.initialBars })
      this.put(key, { candles: page.candles, exhausted: page.candles.length === 0 })
    }), opts.signal)
    return this.entries.get(key)?.candles ?? []
  }

  /** Fetch one older page and prepend it. Resolves with the number of candles added. */
  async loadOlder(symbol: string, tf: Timeframe, signal?: AbortSignal): Promise<number> {
    const key = HistoryStore.key(symbol, tf)
    const entry = this.entries.get(key)
    const oldest = entry?.candles[0]
    if (!entry || !oldest || entry.exhausted) return 0
    let added = 0
    await abortable(this.share(`o|${key}`, async () => {
      const page = await this.client.getCandles(symbol, tf, { to: oldest.time, limit: this.pageBars })
      const cur = this.entries.get(key)
      if (!cur) return
      const first = cur.candles[0]
      const older = page.candles.filter((c) => !first || c.time < first.time)
      added = older.length
      this.put(key, { candles: [...older, ...cur.candles], exhausted: older.length === 0 })
    }), signal)
    return added
  }

  /** Merge a live tick into the cached series (no-op if that series isn't cached). */
  applyTick(symbol: string, tf: Timeframe, tick: Tick): readonly Candle[] | undefined {
    const key = HistoryStore.key(symbol, tf)
    const entry = this.entries.get(key)
    if (!entry) return undefined
    const next = mergeTick(entry.candles, tick, tf)
    if (next !== entry.candles) this.put(key, { ...entry, candles: next })
    return next
  }

  clear(): void {
    this.entries.clear()
  }

  private share(id: string, fn: () => Promise<void>): Promise<void> {
    const existing = this.inflight.get(id)
    if (existing) return existing
    const p = fn().finally(() => this.inflight.delete(id))
    this.inflight.set(id, p)
    return p
  }

  private put(key: string, entry: Entry): void {
    this.entries.delete(key)
    this.entries.set(key, entry)
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next()
      if (oldest.done) break
      this.entries.delete(oldest.value)
    }
    for (const l of this.listeners) l(key)
  }
}
