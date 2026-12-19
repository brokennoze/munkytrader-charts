import { z } from 'zod'
import { TIMEFRAMES, type Candle } from './timeframes'

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'INVALID_DATA'
  | 'NOT_ENABLED'
  | 'INTERNAL'

const finite = z.number().refine(Number.isFinite, 'must be finite')

export const CandleSchema = z
  .object({
    time: finite.refine((n) => Number.isInteger(n) && n > 0, 'time must be positive integer seconds'),
    open: finite,
    high: finite,
    low: finite,
    close: finite,
    volume: finite.refine((n) => n >= 0, 'volume must be >= 0'),
  })
  .refine((c) => c.high >= Math.max(c.open, c.close, c.low) && c.low <= Math.min(c.open, c.close), {
    message: 'inconsistent OHLC',
  })

export const SymbolSchema = z.string().regex(/^[A-Z0-9]{2,10}-[A-Z0-9]{2,10}$/, 'symbol must look like BTC-USD')
export const TimeframeSchema = z.enum(TIMEFRAMES)

export const CandlesQuerySchema = z.object({
  symbol: SymbolSchema,
  tf: TimeframeSchema,
  from: z.coerce.number().int().positive().optional(),
  to: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(1000).optional(),
})
export type CandlesQuery = z.infer<typeof CandlesQuerySchema>

export interface SymbolInfo {
  symbol: string
  name: string
  base: string
  quote: string
  exchange: string
  type: 'crypto'
}

export interface Quote {
  symbol: string
  price: number
  bid: number | null
  ask: number | null
  volume24h: number | null
  time: number
}

/**
 * Validate and normalise candles: every row must pass CandleSchema (otherwise
 * INVALID_DATA is thrown, never silently repaired), duplicates by time keep the
 * last occurrence, output ascending by time.
 */
export function normalizeCandles(rows: readonly unknown[]): Candle[] {
  const byTime = new Map<number, Candle>()
  for (const row of rows) {
    const parsed = CandleSchema.safeParse(row)
    if (!parsed.success) {
      throw new ApiError('INVALID_DATA', 502, `Invalid candle from provider: ${parsed.error.issues[0]?.message ?? 'unknown'}`)
    }
    byTime.set(parsed.data.time, parsed.data)
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time)
}
