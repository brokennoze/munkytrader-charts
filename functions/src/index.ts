import { onRequest } from 'firebase-functions/v2/https'
import { handleApi } from './api'
import { RateLimiter, TtlCache } from './cache'
import { CoinbaseProvider } from './providers/coinbase'

const provider = new CoinbaseProvider()
const cache = new TtlCache<unknown>()
const limiter = new RateLimiter(120, 60_000)

/** Mounted at /api/** via Hosting rewrite (see firebase.json). */
export const api = onRequest({ region: 'us-central1', cors: false, maxInstances: 10, timeoutSeconds: 30 }, async (req, res) => {
  const path = req.path.replace(/^\/api/, '') || '/'
  const query: Record<string, string | undefined> = {}
  for (const [k, v] of Object.entries(req.query)) query[k] = typeof v === 'string' ? v : undefined
  const forwarded = req.header('x-forwarded-for')?.split(',')[0]?.trim()
  const result = await handleApi({ method: req.method, path, query, ip: forwarded ?? req.ip ?? 'unknown' }, { provider, cache, limiter })
  res.status(result.status)
  for (const [k, v] of Object.entries(result.headers)) res.setHeader(k, v)
  res.json(result.body)
})
