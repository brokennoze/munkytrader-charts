import { createServer } from 'node:http';
import { ensureRecentGapFilled } from './coinbaseGapFill.mjs';
import { SqliteCandleStore, VALID_TIMEFRAMES, normalizeSymbol } from './db.mjs';

const PORT = Number(process.env.DATA_SERVER_PORT ?? 8787);
const HOST = process.env.DATA_SERVER_HOST ?? '127.0.0.1';
const DB_PATH = process.env.DATA_DB_PATH ?? 'data/market.db';

const SUPPORTED_SYMBOLS = [
  { symbol: 'BTC-USD', name: 'Bitcoin / US Dollar', base: 'BTC', quote: 'USD', exchange: 'Massive', type: 'crypto' },
  { symbol: 'ETH-USD', name: 'Ethereum / US Dollar', base: 'ETH', quote: 'USD', exchange: 'Massive', type: 'crypto' },
  { symbol: 'SOL-USD', name: 'Solana / US Dollar', base: 'SOL', quote: 'USD', exchange: 'Massive', type: 'crypto' },
];

const store = new SqliteCandleStore(DB_PATH);

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

const server = createServer(async (req, res) => {
  if (!req.url) {
    sendJson(res, 400, { error: 'Missing request URL' });
    return;
  }

  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  const path = url.pathname;

  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  if (path === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      db: DB_PATH,
      stats: store.getStats(),
    });
    return;
  }

  if (path === '/api/candles') {
    const symbol = normalizeSymbol(url.searchParams.get('symbol'));
    const tf = url.searchParams.get('tf') ?? '1m';
    if (!symbol) {
      sendJson(res, 400, { error: 'Missing required query param: symbol' });
      return;
    }
    if (!VALID_TIMEFRAMES.includes(tf)) {
      sendJson(res, 400, { error: `Unsupported timeframe: ${tf}` });
      return;
    }

    const toParam = url.searchParams.get('to');
    const fromParam = url.searchParams.get('from');
    const limitParam = url.searchParams.get('limit');
    const requestedTo = toParam !== null ? Number(toParam) : undefined;
    const nowSec = Math.floor(Date.now() / 1000);

    // Automatically fill today's gap (after Massive's EOD cutoff) via free Coinbase 1m REST.
    if (requestedTo === undefined || requestedTo >= nowSec - 3600) {
      await ensureRecentGapFilled(store, symbol);
    }

    const page = store.getCandles(symbol, tf, {
      to: requestedTo,
      from: fromParam !== null ? Number(fromParam) : undefined,
      limit: limitParam !== null ? Number(limitParam) : 250,
    });

    // Return 404 when DB has no rows yet so resilientClient falls back to Coinbase cleanly.
    if (page.candles.length === 0) {
      sendJson(res, 404, { error: `No cached candles for ${symbol} (${tf})` });
      return;
    }

    sendJson(res, 200, page);
    return;
  }

  if (path === '/api/quote') {
    const symbol = normalizeSymbol(url.searchParams.get('symbol'));
    if (!symbol) {
      sendJson(res, 400, { error: 'Missing required query param: symbol' });
      return;
    }
    const latest = store.getLatestCandle(symbol);
    if (!latest) {
      sendJson(res, 404, { error: `No cached quote for ${symbol}` });
      return;
    }
    sendJson(res, 200, {
      symbol,
      price: latest.close,
      bid: null,
      ask: null,
      volume24h: null,
      time: latest.time,
    });
    return;
  }

  if (path === '/api/search') {
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const matches = q
      ? SUPPORTED_SYMBOLS.filter(
          (item) =>
            item.symbol.toLowerCase().includes(q) ||
            item.name.toLowerCase().includes(q) ||
            item.base.toLowerCase().includes(q),
        )
      : SUPPORTED_SYMBOLS;
    sendJson(res, 200, matches);
    return;
  }

  sendJson(res, 404, { error: `Not found: ${path}` });
});

server.listen(PORT, HOST, () => {
  console.log(`MunkyCharts local SQLite data server listening at http://${HOST}:${PORT} (db: ${DB_PATH})`);
});

const shutdown = () => {
  server.close(() => {
    store.close();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
