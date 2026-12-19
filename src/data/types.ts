import type { Candle, Timeframe } from './timeframes'

export type { Candle, Timeframe }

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

export interface CandlePage {
  symbol: string
  tf: Timeframe
  /** ascending */
  candles: Candle[]
  /** pass as `to` to request the next older page; null when the page was empty */
  nextTo: number | null
  hasMore: boolean
}

export type ConnectionState = 'live' | 'reconnecting' | 'offline'

/** Error from the data layer. `code` mirrors the server's error codes, plus client-side ones. */
export class DataError extends Error {
  readonly code: string
  readonly status: number
  readonly retryable: boolean
  constructor(code: string, message: string, status = 0, retryable = false) {
    super(message)
    this.name = 'DataError'
    this.code = code
    this.status = status
    this.retryable = retryable
  }
}
