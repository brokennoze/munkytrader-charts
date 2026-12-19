import type {
  BrokerAccount,
  BrokerAdapter,
  BrokerCapabilities,
  Instrument,
  Order,
  OrderAmendment,
  OrderRequest,
  Position,
} from './types'

/** Simulated broker: fills market orders at the supplied mark price. Safe default and test double. */
export class PaperBroker implements BrokerAdapter {
  readonly id = 'paper'
  readonly capabilities: BrokerCapabilities = {
    orderTypes: ['market', 'limit', 'stop'],
    guaranteedStops: false,
    minSize: 0.0001,
    tradingHoursUtc: null,
    demoOnly: true,
  }
  private readonly orders = new Map<string, Order>()
  private readonly byKey = new Map<string, Order>()
  private readonly positions = new Map<string, Position>()
  private seq = 0

  constructor(
    private readonly markPrice: (instrument: string) => number,
    private readonly instruments: readonly Instrument[] = [],
    private readonly balance = 10_000,
  ) {}

  getAccounts(): Promise<BrokerAccount[]> {
    return Promise.resolve([{ id: 'paper-1', name: 'Paper', currency: 'USD', balance: this.balance, demo: true }])
  }

  getPositions(accountId: string): Promise<Position[]> {
    return Promise.resolve([...this.positions.values()].filter((p) => p.accountId === accountId))
  }

  getOrders(accountId: string): Promise<Order[]> {
    return Promise.resolve([...this.orders.values()].filter((o) => o.accountId === accountId))
  }

  placeOrder(req: OrderRequest): Promise<Order> {
    const existing = this.byKey.get(req.idempotencyKey)
    if (existing) return Promise.resolve(existing)
    const id = `paper-o-${++this.seq}`
    const base: Order = {
      id,
      accountId: req.accountId,
      instrument: req.instrument,
      side: req.side,
      size: req.size,
      type: req.type,
      status: 'rejected',
      price: req.price ?? null,
      filledPrice: null,
      idempotencyKey: req.idempotencyKey,
    }
    const reason = this.validate(req)
    let order: Order = base
    if (reason) order = { ...base, reason }
    else if (req.dryRun) order = { ...base, status: 'pending', reason: 'dry-run' }
    else if (req.type === 'market') {
      const price = this.markPrice(req.instrument)
      order = { ...base, status: 'filled', filledPrice: price }
      this.positions.set(id, {
        id,
        accountId: req.accountId,
        instrument: req.instrument,
        side: req.side,
        size: req.size,
        openPrice: price,
        stop: req.stop ?? null,
        limit: req.limit ?? null,
      })
    } else order = { ...base, status: 'working' }
    this.orders.set(id, order)
    this.byKey.set(req.idempotencyKey, order)
    return Promise.resolve(order)
  }

  private validate(req: OrderRequest): string | undefined {
    if (!Number.isFinite(req.size) || req.size < this.capabilities.minSize) return 'size below minimum'
    if (req.type !== 'market' && (req.price === undefined || !Number.isFinite(req.price))) return 'price required'
    if (this.instruments.length > 0 && !this.instruments.some((i) => i.id === req.instrument)) return 'unknown instrument'
    return undefined
  }

  private mustGet(orderId: string): Order {
    const o = this.orders.get(orderId)
    if (!o) throw new Error(`Unknown order ${orderId}`)
    return o
  }

  private store(o: Order): Order {
    this.orders.set(o.id, o)
    this.byKey.set(o.idempotencyKey, o)
    return o
  }

  amendOrder(orderId: string, patch: OrderAmendment): Promise<Order> {
    const o = this.mustGet(orderId)
    if (o.status !== 'working') return Promise.reject(new Error('Only working orders can be amended'))
    return Promise.resolve(this.store({ ...o, price: patch.price ?? o.price, size: patch.size ?? o.size }))
  }

  cancelOrder(orderId: string): Promise<Order> {
    const o = this.mustGet(orderId)
    if (o.status !== 'working') return Promise.reject(new Error('Only working orders can be cancelled'))
    return Promise.resolve(this.store({ ...o, status: 'cancelled' }))
  }

  closePosition(positionId: string): Promise<Order> {
    const p = this.positions.get(positionId)
    if (!p) return Promise.reject(new Error(`Unknown position ${positionId}`))
    this.positions.delete(positionId)
    return this.placeOrder({
      accountId: p.accountId,
      instrument: p.instrument,
      side: p.side === 'buy' ? 'sell' : 'buy',
      size: p.size,
      type: 'market',
      idempotencyKey: `close-${positionId}`,
    }).then((o) => {
      this.positions.delete(o.id) // closing order must not open a new position
      return o
    })
  }

  getInstrumentMap(): Promise<Instrument[]> {
    return Promise.resolve([...this.instruments])
  }
}
