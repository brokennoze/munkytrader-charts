import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const TF_SECONDS = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
};

export const VALID_TIMEFRAMES = Object.keys(TF_SECONDS);

/** Normalize symbols like `BTCUSD` or `btc-usd` -> `BTC-USD`. */
export function normalizeSymbol(raw) {
  const s = String(raw ?? '').trim().toUpperCase();
  if (!s) return '';
  if (s.includes('-')) return s;
  if (s.endsWith('USDT') && s.length > 4) return `${s.slice(0, -4)}-USDT`;
  if (s.endsWith('USD') && s.length > 3) return `${s.slice(0, -3)}-USD`;
  if (s.endsWith('EUR') && s.length > 3) return `${s.slice(0, -3)}-EUR`;
  return s;
}

/**
 * Aggregates ascending 1m candles into a higher timeframe bucket.
 * Guarantees OHLCV correctness: first open, max high, min low, last close, sum volume.
 */
export function aggregateCandles(bars, tf) {
  const bucketSec = TF_SECONDS[tf];
  if (!bucketSec || tf === '1m') return bars;

  const out = [];
  for (const bar of bars) {
    const bucketTime = Math.floor(bar.time / bucketSec) * bucketSec;
    const prev = out[out.length - 1];
    if (!prev || prev.time !== bucketTime) {
      out.push({
        time: bucketTime,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        volume: bar.volume,
      });
    } else {
      if (bar.high > prev.high) prev.high = bar.high;
      if (bar.low < prev.low) prev.low = bar.low;
      prev.close = bar.close;
      prev.volume += bar.volume;
    }
  }
  return out;
}

/**
 * SQLite-backed implementation of the CandleStore interface using Node's built-in `node:sqlite`.
 * Pass `':memory:'` for unit tests.
 */
export class SqliteCandleStore {
  constructor(dbPath = 'data/market.db') {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
    this.#initSchema();

    this.#upsertStmt = this.db.prepare(`
      INSERT INTO candles (symbol, timeframe, time, open, high, low, close, volume)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(symbol, timeframe, time) DO UPDATE SET
        open = excluded.open,
        high = excluded.high,
        low = excluded.low,
        close = excluded.close,
        volume = excluded.volume
    `);

    this.#rangeDescStmt = this.db.prepare(`
      SELECT time, open, high, low, close, volume
      FROM candles
      WHERE symbol = ? AND timeframe = '1m' AND time >= ? AND time <= ?
      ORDER BY time DESC
      LIMIT ?
    `);

    this.#hasOlderStmt = this.db.prepare(`
      SELECT 1 AS found
      FROM candles
      WHERE symbol = ? AND timeframe = '1m' AND time < ?
      LIMIT 1
    `);

    this.#latestStmt = this.db.prepare(`
      SELECT time, open, high, low, close, volume
      FROM candles
      WHERE symbol = ? AND timeframe = '1m'
      ORDER BY time DESC
      LIMIT 1
    `);

    this.#upsertSyncStmt = this.db.prepare(`
      INSERT INTO sync_state (symbol, timeframe, oldest_time, newest_time, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(symbol, timeframe) DO UPDATE SET
        oldest_time = CASE
          WHEN excluded.oldest_time IS NULL THEN sync_state.oldest_time
          WHEN sync_state.oldest_time IS NULL THEN excluded.oldest_time
          WHEN excluded.oldest_time < sync_state.oldest_time THEN excluded.oldest_time
          ELSE sync_state.oldest_time
        END,
        newest_time = CASE
          WHEN excluded.newest_time IS NULL THEN sync_state.newest_time
          WHEN sync_state.newest_time IS NULL THEN excluded.newest_time
          WHEN excluded.newest_time > sync_state.newest_time THEN excluded.newest_time
          ELSE sync_state.newest_time
        END,
        updated_at = excluded.updated_at
    `);

    this.#getSyncStmt = this.db.prepare(`
      SELECT symbol, timeframe, oldest_time, newest_time, updated_at
      FROM sync_state
      WHERE symbol = ? AND timeframe = ?
    `);

    this.#statsStmt = this.db.prepare(`
      SELECT
        symbol,
        COUNT(*) AS count,
        MIN(time) AS oldest_time,
        MAX(time) AS newest_time
      FROM candles
      WHERE timeframe = '1m'
      GROUP BY symbol
      ORDER BY symbol ASC
    `);
  }

  #upsertStmt;
  #rangeDescStmt;
  #hasOlderStmt;
  #latestStmt;
  #upsertSyncStmt;
  #getSyncStmt;
  #statsStmt;

  #initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS candles (
        symbol    TEXT    NOT NULL,
        timeframe TEXT    NOT NULL,
        time      INTEGER NOT NULL,
        open      REAL    NOT NULL,
        high      REAL    NOT NULL,
        low       REAL    NOT NULL,
        close     REAL    NOT NULL,
        volume    REAL    NOT NULL,
        PRIMARY KEY (symbol, timeframe, time)
      ) WITHOUT ROWID;

      CREATE TABLE IF NOT EXISTS sync_state (
        symbol      TEXT    NOT NULL,
        timeframe   TEXT    NOT NULL,
        oldest_time INTEGER,
        newest_time INTEGER,
        updated_at  INTEGER NOT NULL,
        PRIMARY KEY (symbol, timeframe)
      );
    `);
  }

  /** Idempotently insert/update a batch of candles in a single transaction. */
  upsertCandles(symbol, tf, candles) {
    const sym = normalizeSymbol(symbol);
    if (!sym || !candles.length) return 0;

    let minTime = Infinity;
    let maxTime = -Infinity;
    let written = 0;

    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const c of candles) {
        if (
          !Number.isFinite(c.time) ||
          !Number.isFinite(c.open) ||
          !Number.isFinite(c.high) ||
          !Number.isFinite(c.low) ||
          !Number.isFinite(c.close) ||
          !Number.isFinite(c.volume)
        ) {
          continue;
        }
        const t = Math.floor(c.time);
        this.#upsertStmt.run(sym, tf, t, c.open, c.high, c.low, c.close, c.volume);
        if (t < minTime) minTime = t;
        if (t > maxTime) maxTime = t;
        written += 1;
      }

      if (written > 0) {
        this.#upsertSyncStmt.run(sym, tf, minTime, maxTime, Math.floor(Date.now() / 1000));
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return written;
  }

  /**
   * Returns a CandlePage strictly ordered ascending, aggregating from stored 1m bars
   * when requesting higher timeframes (5m, 15m, 1h, 4h, 1d).
   */
  getCandles(symbol, tf = '1m', opts = {}) {
    const sym = normalizeSymbol(symbol);
    const bucketSec = TF_SECONDS[tf];
    if (!sym || !bucketSec) {
      return { symbol: sym, tf, candles: [], nextTo: null, hasMore: false };
    }

    const limit = Math.max(1, Math.min(2000, Math.floor(opts.limit ?? 250)));
    const factor = bucketSec / 60;
    const toSec = Number.isFinite(opts.to) ? Math.floor(opts.to) : Math.floor(Date.now() / 1000);
    const fromSec = Number.isFinite(opts.from) ? Math.floor(opts.from) : 0;

    // For higher timeframes, fetch full bucket boundaries and slightly more raw 1m bars.
    const alignedTo = tf === '1m' ? toSec : Math.floor(toSec / bucketSec) * bucketSec + bucketSec - 1;
    const rawLimit = tf === '1m' ? limit : Math.min(200_000, (limit + 2) * factor);

    const rowsDesc = this.#rangeDescStmt.all(sym, fromSec, alignedTo, rawLimit);
    if (rowsDesc.length === 0) {
      return { symbol: sym, tf, candles: [], nextTo: null, hasMore: false };
    }

    const rawAsc = rowsDesc.reverse().map((r) => ({
      time: Number(r.time),
      open: Number(r.open),
      high: Number(r.high),
      low: Number(r.low),
      close: Number(r.close),
      volume: Number(r.volume),
    }));

    let candles = tf === '1m' ? rawAsc : aggregateCandles(rawAsc, tf);
    if (candles.length > limit) {
      candles = candles.slice(candles.length - limit);
    }

    const first = candles[0];
    const hasOlder = first ? Boolean(this.#hasOlderStmt.get(sym, first.time)) : false;

    return {
      symbol: sym,
      tf,
      candles,
      nextTo: hasOlder && first ? first.time - 1 : null,
      hasMore: hasOlder,
    };
  }

  getLatestCandle(symbol) {
    const sym = normalizeSymbol(symbol);
    if (!sym) return null;
    const row = this.#latestStmt.get(sym);
    if (!row) return null;
    return {
      time: Number(row.time),
      open: Number(row.open),
      high: Number(row.high),
      low: Number(row.low),
      close: Number(row.close),
      volume: Number(row.volume),
    };
  }

  getSyncState(symbol, tf = '1m') {
    const sym = normalizeSymbol(symbol);
    const row = this.#getSyncStmt.get(sym, tf);
    if (!row) return null;
    return {
      symbol: String(row.symbol),
      timeframe: String(row.timeframe),
      oldestTime: row.oldest_time === null ? null : Number(row.oldest_time),
      newestTime: row.newest_time === null ? null : Number(row.newest_time),
      updatedAt: Number(row.updated_at),
    };
  }

  getStats() {
    return this.#statsStmt.all().map((r) => ({
      symbol: String(r.symbol),
      count: Number(r.count),
      oldestTime: r.oldest_time === null ? null : Number(r.oldest_time),
      newestTime: r.newest_time === null ? null : Number(r.newest_time),
    }));
  }

  close() {
    this.db.close();
  }
}
