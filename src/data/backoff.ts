/** Exponential backoff with full jitter: random in [0, min(cap, base * 2^attempt)], floored at base/2. */
export function backoffDelay(attempt: number, opts: { baseMs?: number; capMs?: number; random?: () => number } = {}): number {
  const base = opts.baseMs ?? 500
  const cap = opts.capMs ?? 30_000
  const rnd = opts.random ?? Math.random
  const ceiling = Math.min(cap, base * 2 ** Math.max(0, attempt))
  return Math.max(base / 2, Math.floor(rnd() * ceiling))
}
