import { DataError, type CandlePage, type Quote, type SymbolInfo } from './types'
import { isTimeframe, type Candle, type Timeframe } from './timeframes'

export interface MarketDataClientOptions {
  baseUrl?: string
  fetchFn?: typeof fetch
  /** extra attempts after the first (network errors, 429, 5xx only) */
  retries?: number
  baseDelayMs?: number
  timeoutMs?: number
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === 'AbortError'
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(t)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function finiteNum(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new DataError('INVALID_DATA', `Invalid ${what} in response`)
  return v
}

export function parseCandle(v: unknown): Candle {
  if (!isRecord(v)) throw new DataError('INVALID_DATA', 'Malformed candle')
  return {
    time: finiteNum(v.time, 'time'),
    open: finiteNum(v.open, 'open'),
    high: finiteNum(v.high, 'high'),
    low: finiteNum(v.low, 'low'),
    close: finiteNum(v.close, 'close'),
    volume: finiteNum(v.volume, 'volume'),
  }
}

export function parseCandlePage(v: unknown): CandlePage {
  if (!isRecord(v) || !Array.isArray(v.candles) || typeof v.symbol !== 'string' || !isTimeframe(v.tf)) {
    throw new DataError('INVALID_DATA', 'Malformed candles response')
  }
  const candles = v.candles.map(parseCandle)
  for (let i = 1; i < candles.length; i++) {
    const a = candles[i - 1]
    const b = candles[i]
    if (a && b && b.time <= a.time) throw new DataError('INVALID_DATA', 'Candles not strictly ascending')
  }
  return {
    symbol: v.symbol,
    tf: v.tf,
    candles,
    nextTo: typeof v.nextTo === 'number' ? v.nextTo : null,
    hasMore: v.hasMore === true,
  }
}

/** Typed fetch client for the /api proxy. Cancellable, retries transient failures, never invents data. */
export class MarketDataClient {
  private readonly baseUrl: string
  private readonly fetchFn: typeof fetch
  private readonly retries: number
  private readonly baseDelayMs: number
  private readonly timeoutMs: number

  constructor(opts: MarketDataClientOptions = {}) {
    this.baseUrl = opts.baseUrl ?? '/api'
    this.fetchFn = opts.fetchFn ?? ((input, init) => fetch(input, init))
    this.retries = opts.retries ?? 2
    this.baseDelayMs = opts.baseDelayMs ?? 300
    this.timeoutMs = opts.timeoutMs ?? 15_000
  }

  async getCandles(
    symbol: string,
    tf: Timeframe,
    opts: { to?: number; from?: number; limit?: number; signal?: AbortSignal } = {},
  ): Promise<CandlePage> {
    const json = await this.request('/candles', { symbol, tf, to: opts.to, from: opts.from, limit: opts.limit }, opts.signal)
    const page = parseCandlePage(json)
    if (page.symbol !== symbol || page.tf !== tf) throw new DataError('INVALID_DATA', 'Response does not match request')
    return page
  }

  async search(q: string, signal?: AbortSignal): Promise<SymbolInfo[]> {
    const json = await this.request('/search', { q }, signal)
    if (!isRecord(json) || !Array.isArray(json.results)) throw new DataError('INVALID_DATA', 'Malformed search response')
    return json.results.filter(
      (r): r is SymbolInfo => isRecord(r) && typeof r.symbol === 'string' && typeof r.name === 'string',
    )
  }

  async getQuote(symbol: string, signal?: AbortSignal): Promise<Quote> {
    const json = await this.request('/quote', { symbol }, signal)
    const q = isRecord(json) ? json.quote : undefined
    if (!isRecord(q) || typeof q.symbol !== 'string') throw new DataError('INVALID_DATA', 'Malformed quote response')
    return {
      symbol: q.symbol,
      price: finiteNum(q.price, 'price'),
      bid: typeof q.bid === 'number' ? q.bid : null,
      ask: typeof q.ask === 'number' ? q.ask : null,
      volume24h: typeof q.volume24h === 'number' ? q.volume24h : null,
      time: finiteNum(q.time, 'time'),
    }
  }

  private async request(path: string, params: Record<string, string | number | undefined>, signal?: AbortSignal): Promise<unknown> {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) if (v !== undefined) qs.set(k, String(v))
    const url = `${this.baseUrl}${path}?${qs.toString()}`
    let lastError: DataError = new DataError('NETWORK', 'Request failed', 0, true)
    for (let attempt = 0; attempt <= this.retries; attempt++) {
      if (attempt > 0) await sleep(this.baseDelayMs * 2 ** (attempt - 1), signal)
      try {
        return await this.once(url, signal)
      } catch (e) {
        if (!(e instanceof DataError) || !e.retryable) throw e
        lastError = e
      }
    }
    throw lastError
  }

  private async once(url: string, signal?: AbortSignal): Promise<unknown> {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const ctrl = new AbortController()
    const onAbort = () => ctrl.abort()
    signal?.addEventListener('abort', onAbort, { once: true })
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      ctrl.abort()
    }, this.timeoutMs)
    try {
      const res = await this.fetchFn(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } })
      if (!res.ok) {
        let code = 'HTTP_ERROR'
        let message = `Request failed (${res.status})`
        try {
          const body: unknown = await res.json()
          const err = isRecord(body) ? body.error : undefined
          if (isRecord(err) && typeof err.code === 'string') code = err.code
          if (isRecord(err) && typeof err.message === 'string') message = err.message
        } catch {
          /* non-JSON error body */
        }
        throw new DataError(code, message, res.status, res.status === 429 || res.status >= 500)
      }
      return await res.json()
    } catch (e) {
      if (e instanceof DataError) throw e
      if (isAbort(e) && !timedOut) throw e
      if (isAbort(e)) throw new DataError('TIMEOUT', 'Request timed out', 0, true)
      throw new DataError('NETWORK', 'Network error', 0, true)
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
  }
}

export { isAbort as isAbortError }
