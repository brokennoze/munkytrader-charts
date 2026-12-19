/** Sentinel returned when a result was superseded by a newer run. */
export const STALE = Symbol('stale')

/**
 * Race-safe "latest wins" runner: starting a new task aborts the previous one and
 * guarantees the older task's result can never be delivered as current.
 * Use one instance per logical slot (e.g. one chart pane's symbol/timeframe load).
 */
export class LatestOnly {
  private current: AbortController | null = null

  async run<T>(task: (signal: AbortSignal) => Promise<T>): Promise<T | typeof STALE> {
    this.current?.abort()
    const ctrl = new AbortController()
    this.current = ctrl
    try {
      const value = await task(ctrl.signal)
      return this.current === ctrl && !ctrl.signal.aborted ? value : STALE
    } catch (e) {
      if (this.current !== ctrl || ctrl.signal.aborted) return STALE
      throw e
    }
  }

  cancel(): void {
    this.current?.abort()
    this.current = null
  }
}
