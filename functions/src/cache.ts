/** Small in-memory TTL cache with a size cap (oldest-inserted evicted). Per function instance. */
export class TtlCache<V> {
  private readonly map = new Map<string, { value: V; expires: number }>()

  constructor(
    private readonly maxEntries = 500,
    private readonly now: () => number = Date.now,
  ) {}

  get(key: string): V | undefined {
    const hit = this.map.get(key)
    if (!hit) return undefined
    if (hit.expires <= this.now()) {
      this.map.delete(key)
      return undefined
    }
    return hit.value
  }

  set(key: string, value: V, ttlMs: number): void {
    this.map.delete(key)
    this.map.set(key, { value, expires: this.now() + ttlMs })
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next()
      if (oldest.done) break
      this.map.delete(oldest.value)
    }
  }

  get size(): number {
    return this.map.size
  }
}

/** Fixed-window per-key rate limiter (per instance; coarse protection only). */
export class RateLimiter {
  private readonly hits = new Map<string, { windowStart: number; count: number }>()

  constructor(
    private readonly limit = 120,
    private readonly windowMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  /** Returns 0 if allowed, otherwise seconds until the window resets. */
  check(key: string): number {
    const t = this.now()
    if (this.hits.size > 5000) {
      for (const [k, v] of this.hits) if (t - v.windowStart >= this.windowMs) this.hits.delete(k)
    }
    const entry = this.hits.get(key)
    if (!entry || t - entry.windowStart >= this.windowMs) {
      this.hits.set(key, { windowStart: t, count: 1 })
      return 0
    }
    entry.count += 1
    return entry.count > this.limit ? Math.max(1, Math.ceil((entry.windowStart + this.windowMs - t) / 1000)) : 0
  }
}
