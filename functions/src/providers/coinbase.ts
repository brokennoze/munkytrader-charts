import { ApiError, normalizeCandles, type Quote, type SymbolInfo } from '../schema'
import { aggregateCandles, bucketStart, TIMEFRAMES, type Candle, type Timeframe } from '../timeframes'
import type { CandleRequest, FetchFn, MarketDataProvider, ProviderCapabilities } from './types'

const BASE = 'https://api.exchange.coinbase.com'
const MAX_PER_REQUEST = 300
const NATIVE: Readonly<Record<Exclude<Timeframe, '4h'>, number>> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '1d': 86400,
}

interface ProductRow {
  id: string
  base_currency: string
  quote_currency: string
  display_name?: string
  status?: string
  trading_disabled?: boolean
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

function num(v: unknown): number {
  const n = typeof v === 'string' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : Number.NaN
}

/** Public Coinbase Exchange REST. 4H is derived from 1H via aggregateCandles. */
export class CoinbaseProvider implements MarketDataProvider {
  readonly id = 'coinbase'
  readonly capabilities: ProviderCapabilities = { timeframes: TIMEFRAMES, realtime: true, delayedSeconds: 0 }
  private products: { at: number; rows: ProductRow[] } | null = null

  constructor(
    private readonly fetchFn: FetchFn = (url, init) => fetch(url, init),
    private readonly now: () => number = Date.now,
  ) {}

  private async getJson(path: string, signal?: AbortSignal): Promise<unknown> {
    let res: Response
    try {
      res = await this.fetchFn(`${BASE}${path}`, { signal })
    } catch (e) {
      if (signal?.aborted) throw e
      throw new ApiError('UPSTREAM_ERROR', 502, 'Coinbase unreachable')
    }
    if (res.status === 404) throw new ApiError('NOT_FOUND', 404, 'Unknown symbol')
    if (!res.ok) throw new ApiError('UPSTREAM_ERROR', 502, `Coinbase responded ${res.status}`)
    try {
      return await res.json()
    } catch {
      throw new ApiError('UPSTREAM_ERROR', 502, 'Coinbase returned malformed JSON')
    }
  }

  async getCandles(req: CandleRequest, signal?: AbortSignal): Promise<Candle[]> {
    const { symbol, tf } = req
    const granularity = tf === '4h' ? NATIVE['1h'] : NATIVE[tf]
    const from = tf === '4h' ? bucketStart(req.from, '4h') : req.from
    const span = MAX_PER_REQUEST * granularity
    const rows: unknown[] = []
    for (let start = from; start < req.to; start += span) {
      const end = Math.min(start + span, req.to)
      const qs = `granularity=${granularity}&start=${new Date(start * 1000).toISOString()}&end=${new Date((end - 1) * 1000).toISOString()}`
      const json = await this.getJson(`/products/${encodeURIComponent(symbol)}/candles?${qs}`, signal)
      if (!Array.isArray(json)) throw new ApiError('UPSTREAM_ERROR', 502, 'Unexpected candles payload')
      for (const r of json) {
        if (!Array.isArray(r) || r.length < 6) throw new ApiError('INVALID_DATA', 502, 'Malformed candle row')
        // [time, low, high, open, close, volume]
        rows.push({ time: num(r[0]), low: num(r[1]), high: num(r[2]), open: num(r[3]), close: num(r[4]), volume: num(r[5]) })
      }
    }
    let candles = normalizeCandles(rows)
    if (tf === '4h') candles = aggregateCandles(candles, '4h')
    return candles.filter((c) => c.time >= from && c.time < req.to)
  }

  private async loadProducts(signal?: AbortSignal): Promise<ProductRow[]> {
    if (this.products && this.now() - this.products.at < 10 * 60_000) return this.products.rows
    const json = await this.getJson('/products', signal)
    if (!Array.isArray(json)) throw new ApiError('UPSTREAM_ERROR', 502, 'Unexpected products payload')
    const rows = json.filter(
      (p): p is ProductRow =>
        isRecord(p) && typeof p.id === 'string' && typeof p.base_currency === 'string' && typeof p.quote_currency === 'string',
    )
    this.products = { at: this.now(), rows }
    return rows
  }

  async search(query: string, limit: number, signal?: AbortSignal): Promise<SymbolInfo[]> {
    const q = query.trim().toUpperCase()
    if (!q) return []
    const rows = (await this.loadProducts(signal)).filter((p) => p.status !== 'delisted' && !p.trading_disabled)
    const score = (p: ProductRow): number =>
      p.id === q ? 0 : p.base_currency === q ? 1 : p.id.startsWith(q) ? 2 : p.id.includes(q) ? 3 : 9
    return rows
      .filter((p) => score(p) < 9)
      .sort((a, b) => score(a) - score(b) || a.id.localeCompare(b.id))
      .slice(0, limit)
      .map((p) => ({
        symbol: p.id,
        name: p.display_name ?? p.id,
        base: p.base_currency,
        quote: p.quote_currency,
        exchange: 'Coinbase',
        type: 'crypto' as const,
      }))
  }

  async getQuote(symbol: string, signal?: AbortSignal): Promise<Quote> {
    const json = await this.getJson(`/products/${encodeURIComponent(symbol)}/ticker`, signal)
    if (!isRecord(json)) throw new ApiError('UPSTREAM_ERROR', 502, 'Unexpected ticker payload')
    const price = num(json.price)
    if (!Number.isFinite(price) || price <= 0) throw new ApiError('INVALID_DATA', 502, 'Invalid price from provider')
    const opt = (v: unknown): number | null => {
      const n = num(v)
      return Number.isFinite(n) ? n : null
    }
    const t = typeof json.time === 'string' ? Date.parse(json.time) : Number.NaN
    return {
      symbol,
      price,
      bid: opt(json.bid),
      ask: opt(json.ask),
      volume24h: opt(json.volume),
      time: Number.isFinite(t) ? Math.floor(t / 1000) : Math.floor(this.now() / 1000),
    }
  }
}
