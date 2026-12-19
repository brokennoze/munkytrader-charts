import { describe, expect, it } from 'vitest'
import { LatestOnly, STALE } from './latestOnly'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('LatestOnly', () => {
  it('returns the resolved value when not superseded', async () => {
    const runner = new LatestOnly()
    const result = await runner.run(async () => 'BTC-USD')
    expect(result).toBe('BTC-USD')
  })

  it('aborts the earlier request and returns STALE when a newer request starts', async () => {
    const runner = new LatestOnly()
    const first = deferred<string>()
    const second = deferred<string>()
    let firstAborted = false
    let secondAborted = false

    const p1 = runner.run(async (signal) => {
      signal.addEventListener('abort', () => {
        firstAborted = true
      })
      return first.promise
    })

    const p2 = runner.run(async (signal) => {
      signal.addEventListener('abort', () => {
        secondAborted = true
      })
      return second.promise
    })

    expect(firstAborted).toBe(true)
    expect(secondAborted).toBe(false)

    // Newer finishes first, then older resolves late — older must still be STALE
    second.resolve('ETH-USD')
    first.resolve('BTC-USD')

    await expect(p2).resolves.toBe('ETH-USD')
    await expect(p1).resolves.toBe(STALE)
  })

  it('returns STALE when an earlier request rejects after being superseded', async () => {
    const runner = new LatestOnly()
    const first = deferred<string>()

    const p1 = runner.run(() => first.promise)
    const p2 = runner.run(async () => 'SOL-USD')

    first.reject(new Error('network error from stale request'))

    await expect(p1).resolves.toBe(STALE)
    await expect(p2).resolves.toBe('SOL-USD')
  })

  it('propagates errors from the active (non-superseded) request', async () => {
    const runner = new LatestOnly()
    await expect(
      runner.run(async () => {
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')
  })

  it('aborts in-flight work and returns STALE when cancel() is called', async () => {
    const runner = new LatestOnly()
    const pending = deferred<number>()
    let aborted = false

    const p = runner.run(async (signal) => {
      signal.addEventListener('abort', () => {
        aborted = true
      })
      return pending.promise
    })

    runner.cancel()
    expect(aborted).toBe(true)

    pending.resolve(42)
    await expect(p).resolves.toBe(STALE)
  })
})
