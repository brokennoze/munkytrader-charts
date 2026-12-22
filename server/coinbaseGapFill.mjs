const COINBASE_API = 'https://api.exchange.coinbase.com';
const MAX_BARS_PER_PAGE = 300;
const MAX_PAGES = 10; // up to 3,000 minutes (~50 hours) of automatic gap-fill
const CHECK_COOLDOWN_MS = 30_000;

const lastCheckBySymbol = new Map();
const inflightBySymbol = new Map();

/**
 * Fetches missing 1m candles from Coinbase public REST API between `fromSec` and `toSec`.
 * Free, no API key required.
 */
async function fetchCoinbaseRange(symbol, fromSec, toSec) {
  const collected = [];
  let cursorEnd = Math.floor(toSec);
  const stopAt = Math.floor(fromSec);

  for (let page = 0; page < MAX_PAGES && cursorEnd > stopAt; page++) {
    const cursorStart = Math.max(stopAt, cursorEnd - MAX_BARS_PER_PAGE * 60);
    const qs = new URLSearchParams({
      granularity: '60',
      start: new Date(cursorStart * 1000).toISOString(),
      end: new Date(cursorEnd * 1000).toISOString(),
    });

    const url = `${COINBASE_API}/products/${encodeURIComponent(symbol)}/candles?${qs.toString()}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) break;

    const raw = await res.json();
    if (!Array.isArray(raw) || raw.length === 0) break;

    for (const row of raw) {
      if (!Array.isArray(row) || row.length < 6) continue;
      const [time, low, high, open, close, volume] = row;
      if (
        typeof time === 'number' &&
        typeof low === 'number' &&
        typeof high === 'number' &&
        typeof open === 'number' &&
        typeof close === 'number' &&
        typeof volume === 'number' &&
        Number.isFinite(time) &&
        Number.isFinite(close)
      ) {
        collected.push({ time, open, high, low, close, volume });
      }
    }

    cursorEnd = cursorStart - 60;
  }

  collected.sort((a, b) => a.time - b.time);
  return collected;
}

/**
 * Ensures SQLite has recent 1m bars up to `now` by filling any gap after the newest stored bar
 * (such as today's session after Massive's end-of-day cutoff) using Coinbase public REST.
 * Throttled per symbol and deduplicated across concurrent requests.
 */
export async function ensureRecentGapFilled(store, symbol) {
  const nowMs = Date.now();
  const lastCheck = lastCheckBySymbol.get(symbol) ?? 0;
  if (nowMs - lastCheck < CHECK_COOLDOWN_MS) return 0;

  const existingPromise = inflightBySymbol.get(symbol);
  if (existingPromise) return existingPromise;

  const latest = store.getLatestCandle(symbol);
  if (!latest) return 0;

  const nowSec = Math.floor(nowMs / 1000);
  // Gap smaller than 2 minutes — nothing to fill.
  if (nowSec - latest.time < 120) {
    lastCheckBySymbol.set(symbol, nowMs);
    return 0;
  }

  const job = (async () => {
    try {
      const candles = await fetchCoinbaseRange(symbol, latest.time + 60, nowSec);
      const written = candles.length > 0 ? store.upsertCandles(symbol, '1m', candles) : 0;
      lastCheckBySymbol.set(symbol, Date.now());
      if (written > 0) {
        console.log(`  [gap-fill] ${symbol}: +${written} recent 1m bars from Coinbase`);
      }
      return written;
    } catch (err) {
      lastCheckBySymbol.set(symbol, Date.now());
      console.warn(
        `  [gap-fill] ${symbol} failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return 0;
    } finally {
      inflightBySymbol.delete(symbol);
    }
  })();

  inflightBySymbol.set(symbol, job);
  return job;
}
