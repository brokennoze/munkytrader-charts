import { existsSync, readFileSync } from 'node:fs';
import { SqliteCandleStore, normalizeSymbol } from './db.mjs';
import { MassiveClient } from './massiveClient.mjs';

const DEFAULT_SYMBOLS = ['BTC-USD', 'ETH-USD', 'SOL-USD'];
const CHUNK_SECONDS = 30 * 86400; // 30 days = 43,200 1m bars (fits inside Massive's 50k limit)

/** Minimal .env / .env.local loader (no extra dependency). */
function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const raw = readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

function parseArgs(argv) {
  const args = {
    symbols: [...DEFAULT_SYMBOLS],
    days: 30,
    rpm: 5,
    db: 'data/market.db',
    backfill: false,
    status: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--symbols' && argv[i + 1]) {
      args.symbols = argv[++i].split(',').map(normalizeSymbol).filter(Boolean);
    } else if (a === '--days' && argv[i + 1]) {
      args.days = Math.max(1, Number(argv[++i]) || 30);
    } else if (a === '--rpm' && argv[i + 1]) {
      args.rpm = Math.max(1, Number(argv[++i]) || 5);
    } else if (a === '--db' && argv[i + 1]) {
      args.db = argv[++i];
    } else if (a === '--backfill') {
      args.backfill = true;
    } else if (a === '--status') {
      args.status = true;
    }
  }
  return args;
}

function fmtIso(sec) {
  return sec === null || sec === undefined ? '—' : new Date(sec * 1000).toISOString();
}

function printStatus(store) {
  const stats = store.getStats();
  if (stats.length === 0) {
    console.log(`SQLite DB (${store.dbPath}) has no 1m candles yet.`);
    return;
  }
  console.log(`SQLite DB (${store.dbPath}):`);
  for (const s of stats) {
    console.log(`  ${s.symbol.padEnd(8)} ${String(s.count).padStart(8)} bars  ${fmtIso(s.oldestTime)}  →  ${fmtIso(s.newestTime)}`);
  }
}

async function syncSymbol({ store, client, symbol, days, backfill }) {
  const nowSec = Math.floor(Date.now() / 1000);
  const targetOldestSec = nowSec - Math.floor(days * 86400);
  const state = store.getSyncState(symbol, '1m');

  console.log(`\nSyncing ${symbol} (1m)...`);

  // 1. Catch up forward if we already have data
  if (state?.newestTime) {
    let cursorFrom = state.newestTime + 60;
    while (cursorFrom < nowSec - 60) {
      const cursorTo = Math.min(nowSec, cursorFrom + CHUNK_SECONDS);
      const { candles } = await client.fetchMinuteBars(symbol, cursorFrom, cursorTo);
      const written = store.upsertCandles(symbol, '1m', candles);
      console.log(`  [forward] ${fmtIso(cursorFrom)} → ${fmtIso(cursorTo)}: +${written} bars`);
      if (candles.length === 0) break;
      cursorFrom = cursorTo + 60;
    }
  }

  // 2. Backfill backward when empty or --backfill passed
  if (!state?.oldestTime || backfill) {
    let cursorTo = state?.oldestTime ? state.oldestTime - 60 : nowSec;
    while (cursorTo > targetOldestSec) {
      const cursorFrom = Math.max(targetOldestSec, cursorTo - CHUNK_SECONDS);
      const { candles } = await client.fetchMinuteBars(symbol, cursorFrom, cursorTo);
      const written = store.upsertCandles(symbol, '1m', candles);
      console.log(`  [backfill] ${fmtIso(cursorFrom)} → ${fmtIso(cursorTo)}: +${written} bars`);
      if (candles.length === 0) break;
      cursorTo = cursorFrom - 60;
    }
  }
}

async function main() {
  loadEnvFile('.env.local');
  loadEnvFile('.env');

  const args = parseArgs(process.argv.slice(2));
  const store = new SqliteCandleStore(args.db);

  try {
    if (args.status) {
      printStatus(store);
      return;
    }

    const apiKey = process.env.MASSIVE_API_KEY;
    const baseUrl = process.env.MASSIVE_BASE_URL || 'https://api.massive.com';
    const client = new MassiveClient({
      apiKey,
      baseUrl,
      requestsPerMinute: args.rpm,
    });

    console.log(`Massive sync starting: symbols=${args.symbols.join(',')} days=${args.days} rpm=${args.rpm} db=${args.db}`);
    for (const sym of args.symbols) {
      await syncSymbol({ store, client, symbol: sym, days: args.days, backfill: args.backfill });
    }
    console.log(`\nDone! Total API requests: ${client.requestCount}`);
    printStatus(store);
  } finally {
    store.close();
  }
}

main().catch((err) => {
  console.error(`\n[sync error] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
