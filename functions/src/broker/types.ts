/** Server-side broker abstractions (plan §8B). Execution is never done from the browser. */

export type OrderSide = 'buy' | 'sell'
export type OrderType = 'market' | 'limit' | 'stop'
export type OrderStatus = 'pending' | 'working' | 'filled' | 'cancelled' | 'rejected'

export interface BrokerCapabilities {
  orderTypes: readonly OrderType[]
  guaranteedStops: boolean
  minSize: number
  /** UTC hour range [start, end) when trading is allowed; null = 24/7 */
  tradingHoursUtc: { start: number; end: number } | null
  demoOnly: boolean
}

export interface BrokerAccount {
  id: string
  name: string
  currency: string
  balance: number
  demo: boolean
}

export interface Position {
  id: string
  accountId: string
  instrument: string
  side: OrderSide
  size: number
  openPrice: number
  stop: number | null
  limit: number | null
}

export interface OrderRequest {
  accountId: string
  instrument: string
  side: OrderSide
  size: number
  type: OrderType
  /** required for limit/stop */
  price?: number
  stop?: number
  limit?: number
  /** one order per idempotency key, even across retries */
  idempotencyKey: string
  /** log intent only, never send */
  dryRun?: boolean
}

export interface Order {
  id: string
  accountId: string
  instrument: string
  side: OrderSide
  size: number
  type: OrderType
  status: OrderStatus
  price: number | null
  filledPrice: number | null
  idempotencyKey: string
  reason?: string
}

export interface OrderAmendment {
  price?: number
  stop?: number | null
  limit?: number | null
  size?: number
}

export interface Instrument {
  /** broker-specific id, e.g. IG EPIC `CS.D.EURUSD.CFD.IP` */
  id: string
  name: string
  minSize: number
}

export interface BrokerAdapter {
  readonly id: string
  readonly capabilities: BrokerCapabilities
  getAccounts(): Promise<BrokerAccount[]>
  getPositions(accountId: string): Promise<Position[]>
  getOrders(accountId: string): Promise<Order[]>
  placeOrder(req: OrderRequest): Promise<Order>
  amendOrder(orderId: string, patch: OrderAmendment): Promise<Order>
  cancelOrder(orderId: string): Promise<Order>
  closePosition(positionId: string): Promise<Order>
  getInstrumentMap(): Promise<Instrument[]>
}

/** One chart symbol mapped to a data-vendor ticker and a broker instrument. */
export interface SymbolMapEntry {
  chartSymbol: string
  dataProvider: string
  dataTicker: string
  broker?: { adapterId: string; instrumentId: string }
}

export interface SymbolMap {
  resolve(chartSymbol: string): SymbolMapEntry | undefined
  list(): SymbolMapEntry[]
}

export class InMemorySymbolMap implements SymbolMap {
  private readonly entries = new Map<string, SymbolMapEntry>()
  constructor(entries: readonly SymbolMapEntry[] = []) {
    for (const e of entries) this.entries.set(e.chartSymbol, e)
  }
  resolve(chartSymbol: string): SymbolMapEntry | undefined {
    return this.entries.get(chartSymbol)
  }
  list(): SymbolMapEntry[] {
    return [...this.entries.values()]
  }
}
