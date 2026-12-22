import { normalizeSymbol } from './db.mjs';

const DEFAULT_BASE_URL = 'https://api.massive.com';
const MAX_BARS_PER_REQUEST = 50_000;

/** Maps MunkyCharts symbols (`BTC-USD`) to Massive crypto tickers (`X:BTCUSD`). */
export function toMassiveTicker(symbol) {
  const normalized = normalizeSymbol(symbol);
  if (normalized.startsWith('X:')) return normalized;
  return `X:${normalized.replace('-', '')}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Parses a Massive (Polygon-compatible) aggregates JSON payload into ascending
 * MunkyCharts candles with UTC epoch seconds.
 */
export function parseMassiveAggs(payload) {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.results)) {
    return [];
  }
  const out = [];
  for (const r of payload.results) {
    if (!r || typeof r !== 'object') continue;
    const tMs = Number(r.t);
    const o = Number(r.o);
    const h = Number(r.h);
    const l = Number(r.l);
    const c = Number(r.c);
    const v = Number(r.v ?? 0);
    if (
      !Number.isFinite(tMs) ||
      !Number.isFinite(o) ||
      !Number.isFinite(h) ||
      !Number.isFinite(l) ||
      !Number.isFinite(c) ||
      !Number.isFinite(v)
    ) {
      continue;
    }
    out.push({
      time: Math.floor(tMs / 1000),
      open: o,
      high: h,
      low: l,
      close: c,
      volume: v,
    });
  }
  out.sort((a, b) => a.time - b.time);
  return out;
}

/**
 * Rate-limit-aware client for Massive crypto 1-minute aggregates.
 * Defaults to 5 requests/minute for the free tier (~12.5s spacing + 429 backoff).
 */
export class MassiveClient {
  constructor({
    apiKey,
    baseUrl = DEFAULT_BASE_URL,
    requestsPerMinute = 5,
    fetchFn = fetch,
    logger = console,
  }) {
    if (!apiKey) {
      throw new Error('Missing MASSIVE_API_KEY. Add it to .env.local before running sync.');
    }
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.minIntervalMs = Math.ceil(60_000 / Math.max(1, requestsPerMinute)) + 500;
    this.fetchFn = fetchFn;
    this.logger = logger;
    this.lastRequestAt = 0;
    this.requestCount = 0;
  }

  async #waitForSlot() {
    const now = Date.now();
    const elapsed = now - this.lastRequestAt;
    if (this.lastRequestAt > 0 && elapsed < this.minIntervalMs) {
      const waitMs = this.minIntervalMs - elapsed;
      this.logger.log(`  [throttle] waiting ${(waitMs / 1000).toFixed(1)}s for rate limit...`);
      await sleep(waitMs);
    }
    this.lastRequestAt = Date.now();
  }

  /**
   * Fetch 1-minute candles in [fromSec, toSec] inclusive (up to 50,000 bars per call).
   * Never logs the API key.
   */
  async fetchMinuteBars(symbol, fromSec, toSec, { maxRetries = 3 } = {}) {
    const ticker = toMassiveTicker(symbol);
    const fromMs = Math.floor(fromSec) * 1000;
    const toMs = Math.floor(toSec) * 1000;

    const url = new URL(
      `${this.baseUrl}/v2/aggs/ticker/${encodeURIComponent(ticker)}/range/1/minute/${fromMs}/${toMs}`,
    );
    url.searchParams.set('adjusted', 'true');
    url.searchParams.set('sort', 'asc');
    url.searchParams.set('limit', String(MAX_BARS_PER_REQUEST));
    url.searchParams.set('apiKey', this.apiKey);

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      await this.#waitForSlot();
      this.requestCount += 1;

      const res = await this.fetchFn(url.toString(), {
        headers: { Accept: 'application/json' },
      });

      if (res.status === 429 && attempt < maxRetries) {
        const retryAfter = Number(res.headers.get('retry-after'));
        const backoffMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : Math.max(this.minIntervalMs, 15_000 * attempt);
        this.logger.warn(`  [429] rate limited on ${ticker}, backing off ${(backoffMs / 1000).toFixed(0)}s...`);
        await sleep(backoffMs);
        continue;
      }

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        const safeSnippet = body.replaceAll(this.apiKey, '[REDACTED]').slice(0, 200);
        throw new Error(`Massive HTTP ${res.status} for ${ticker}: ${safeSnippet}`);
      }

      const json = await res.json();
      return {
        candles: parseMassiveAggs(json),
        resultsCount: Number(json.resultsCount ?? 0),
        status: json.status,
      };
    }

    throw new Error(`Massive request exhausted retries for ${ticker}`);
  }
}
