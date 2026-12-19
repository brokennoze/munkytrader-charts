import { z } from 'zod'
import { TtlCache, RateLimiter } from './cache'
import type { MarketDataProvider } from './providers/types'
import { ApiError, CandlesQuerySchema, SymbolSchema } from './schema'
import { bucketStart, TF_SECONDS } from './timeframes'

export interface ApiRequest {
  method: string
  /** path below /api, e.g. "/candles" */
  path: string
  query: Record<string, string | undefined>
  ip: string
}

export interface ApiResponse {
  status: number
  body: unknown
  headers: Record<string, string>
}

export interface ApiDeps {
  provider: MarketDataProvider
  cache: TtlCache<unknown>
  limiter: RateLimiter
  now?: () => number
}

const DEFAULT_LIMIT = 300
const MAX_BARS = 1000

function ok(body: unknown, maxAge: number): ApiResponse {
  return { status: 200, body, headers: { 'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}` } }
}

function fail(e: ApiError, extra: Record<string, string> = {}): ApiResponse {
  return { status: e.status, body: { error: { code: e.code, message: e.message } }, headers: { 'Cache-Control': 'no-store', ...extra } }
}

function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const r = schema.safeParse(input)
  if (!r.success) {
    const issue = r.error.issues[0]
    throw new ApiError('BAD_REQUEST', 400, `${issue?.path.join('.') || 'request'}: ${issue?.message ?? 'invalid'}`)
  }
  return r.data
}

/** Framework-agnostic request handler (unit-testable without Firebase). */
export async function handleApi(req: ApiRequest, deps: ApiDeps): Promise<ApiResponse> {
  const now = deps.now ?? Date.now
  try {
    if (req.method !== 'GET') throw new ApiError('BAD_REQUEST', 405, 'Only GET is supported')
    const wait = deps.limiter.check(req.ip)
    if (wait > 0) return fail(new ApiError('RATE_LIMITED', 429, 'Too many requests'), { 'Retry-After': String(wait) })

    switch (req.path.replace(/\/+$/, '')) {
      case '/candles':
        return await candles(req, deps, now())
      case '/search':
        return await search(req, deps)
      case '/quote':
        return await quote(req, deps)
      default:
        throw new ApiError('NOT_FOUND', 404, 'Unknown endpoint')
    }
  } catch (e) {
    if (e instanceof ApiError) return fail(e)
    return fail(new ApiError('INTERNAL', 500, 'Internal error'))
  }
}

async function cached<T>(deps: ApiDeps, key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = deps.cache.get(key)
  if (hit !== undefined) return hit as T
  const value = await load()
  deps.cache.set(key, value, ttlMs)
  return value
}

async function candles(req: ApiRequest, deps: ApiDeps, nowMs: number): Promise<ApiResponse> {
  const q = parseOrThrow(CandlesQuerySchema, req.query)
  const size = TF_SECONDS[q.tf]
  const nowSec = Math.floor(nowMs / 1000)
  // `to` is exclusive; default = end of the current bucket so keys are stable within a bar.
  const to = q.to ?? bucketStart(nowSec, q.tf) + size
  const bars = Math.min(q.limit ?? DEFAULT_LIMIT, MAX_BARS)
  const floor = to - MAX_BARS * size
  const from = Math.max(q.from ?? to - bars * size, floor)
  if (from >= to) throw new ApiError('BAD_REQUEST', 400, 'from must be before to')
  const live = to > nowSec
  const data = await cached(deps, `c|${q.symbol}|${q.tf}|${from}|${to}`, live ? 5_000 : 300_000, () =>
    deps.provider.getCandles({ symbol: q.symbol, tf: q.tf, from, to }),
  )
  const first = data[0]
  return ok(
    { symbol: q.symbol, tf: q.tf, candles: data, nextTo: first ? first.time : null, hasMore: data.length > 0 },
    live ? 2 : 60,
  )
}

async function search(req: ApiRequest, deps: ApiDeps): Promise<ApiResponse> {
  const { q, limit } = parseOrThrow(
    z.object({ q: z.string().trim().min(1).max(32), limit: z.coerce.number().int().min(1).max(50).default(20) }),
    req.query,
  )
  const results = await cached(deps, `s|${q.toUpperCase()}|${limit}`, 60_000, () => deps.provider.search(q, limit))
  return ok({ results }, 30)
}

async function quote(req: ApiRequest, deps: ApiDeps): Promise<ApiResponse> {
  const { symbol } = parseOrThrow(z.object({ symbol: SymbolSchema }), req.query)
  const data = await cached(deps, `q|${symbol}`, 2_000, () => deps.provider.getQuote(symbol))
  return ok({ quote: data }, 1)
}
