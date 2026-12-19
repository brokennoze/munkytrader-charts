import { defineSecret } from 'firebase-functions/params'
import { ApiError, type Quote, type SymbolInfo } from '../schema'
import type { Candle } from '../timeframes'
import type { CandleRequest, MarketDataProvider, ProviderCapabilities } from './types'

/**
 * Secret Manager binding. Declared here but intentionally NOT attached to any
 * function's `secrets` option yet, so deploys don't require the secret to exist.
 * Enable later: add `secrets: [vendorApiKey]` in index.ts and
 * `firebase functions:secrets:set VENDOR_API_KEY`. Local dev: functions/.secret.local.
 */
export const vendorApiKey = defineSecret('VENDOR_API_KEY')

/** Placeholder for the stocks/FX vendor (Twelve Data / Polygon / ...). Not enabled. */
export class VendorProvider implements MarketDataProvider {
  readonly id = 'vendor'
  readonly capabilities: ProviderCapabilities = { timeframes: [], realtime: false, delayedSeconds: 900 }

  constructor(private readonly getKey: () => string = () => vendorApiKey.value()) {}

  private disabled(): never {
    void this.getKey // key is read only once the vendor is implemented
    throw new ApiError('NOT_ENABLED', 501, 'Vendor market data provider is not enabled')
  }

  getCandles(_req: CandleRequest): Promise<Candle[]> {
    return Promise.resolve().then(() => this.disabled())
  }
  search(_query: string, _limit: number): Promise<SymbolInfo[]> {
    return Promise.resolve().then(() => this.disabled())
  }
  getQuote(_symbol: string): Promise<Quote> {
    return Promise.resolve().then(() => this.disabled())
  }
}
