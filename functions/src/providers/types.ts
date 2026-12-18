import type { Candle, Timeframe } from '../timeframes'
import type { Quote, SymbolInfo } from '../schema'

export interface CandleRequest {
  symbol: string
  tf: Timeframe
  /** inclusive unix seconds */
  from: number
  /** exclusive unix seconds */
  to: number
}

export interface ProviderCapabilities {
  timeframes: readonly Timeframe[]
  realtime: boolean
  delayedSeconds: number
}

/** Server-side market data source. Implementations must return normalised, ascending candles. */
export interface MarketDataProvider {
  readonly id: string
  readonly capabilities: ProviderCapabilities
  getCandles(req: CandleRequest, signal?: AbortSignal): Promise<Candle[]>
  search(query: string, limit: number, signal?: AbortSignal): Promise<SymbolInfo[]>
  getQuote(symbol: string, signal?: AbortSignal): Promise<Quote>
}

export type FetchFn = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>
