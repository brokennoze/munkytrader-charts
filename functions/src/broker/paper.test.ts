import { describe, expect, it } from 'vitest'
import { PaperBroker } from './paper'
import { InMemorySymbolMap } from './types'

const make = () => new PaperBroker(() => 100, [{ id: 'BTC-USD', name: 'BTC', minSize: 0.001 }])
const order = { accountId: 'paper-1', instrument: 'BTC-USD', side: 'buy' as const, size: 1, type: 'market' as const }

describe('PaperBroker', () => {
  it('fills market orders and tracks positions', async () => {
    const b = make()
    const o = await b.placeOrder({ ...order, idempotencyKey: 'k1' })
    expect(o).toMatchObject({ status: 'filled', filledPrice: 100 })
    expect(await b.getPositions('paper-1')).toHaveLength(1)
  })

  it('is idempotent per key', async () => {
    const b = make()
    const a = await b.placeOrder({ ...order, idempotencyKey: 'k' })
    const c = await b.placeOrder({ ...order, idempotencyKey: 'k' })
    expect(c).toBe(a)
    expect(await b.getOrders('paper-1')).toHaveLength(1)
  })

  it('rejects invalid orders and honours dryRun', async () => {
    const b = make()
    expect((await b.placeOrder({ ...order, size: 0, idempotencyKey: 'a' })).status).toBe('rejected')
    expect((await b.placeOrder({ ...order, instrument: 'X', idempotencyKey: 'b' })).reason).toBe('unknown instrument')
    expect((await b.placeOrder({ ...order, type: 'limit', idempotencyKey: 'c' })).reason).toBe('price required')
    const d = await b.placeOrder({ ...order, dryRun: true, idempotencyKey: 'd' })
    expect(d.reason).toBe('dry-run')
    expect(await b.getPositions('paper-1')).toHaveLength(0)
  })

  it('amends, cancels and closes', async () => {
    const b = make()
    const l = await b.placeOrder({ ...order, type: 'limit', price: 90, idempotencyKey: 'l' })
    expect((await b.amendOrder(l.id, { price: 95 })).price).toBe(95)
    expect((await b.cancelOrder(l.id)).status).toBe('cancelled')
    await expect(b.cancelOrder(l.id)).rejects.toThrow()
    const m = await b.placeOrder({ ...order, idempotencyKey: 'm' })
    const closed = await b.closePosition(m.id)
    expect(closed.side).toBe('sell')
    expect(await b.getPositions('paper-1')).toHaveLength(0)
  })
})

describe('InMemorySymbolMap', () => {
  it('maps chart symbol to data ticker and broker instrument', () => {
    const m = new InMemorySymbolMap([
      { chartSymbol: 'EURUSD', dataProvider: 'vendor', dataTicker: 'EUR/USD', broker: { adapterId: 'ig', instrumentId: 'CS.D.EURUSD.CFD.IP' } },
    ])
    expect(m.resolve('EURUSD')?.broker?.instrumentId).toBe('CS.D.EURUSD.CFD.IP')
    expect(m.resolve('nope')).toBeUndefined()
    expect(m.list()).toHaveLength(1)
  })
})
