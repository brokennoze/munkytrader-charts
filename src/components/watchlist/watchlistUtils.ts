export const WATCHLISTS_STORAGE_KEY = 'chartview_watchlists_v2';
export const SIDEBAR_WIDTH_STORAGE_KEY = 'chartview_watchlist_width_v1';
export const VIEW_MODE_STORAGE_KEY = 'chartview_watchlist_view_mode_v1';
export const SIDEBAR_TAB_STORAGE_KEY = 'chartview_sidebar_tab_v1';
export const MIN_SIDEBAR_WIDTH = 200;
export const MAX_SIDEBAR_WIDTH = 520;
export const DEFAULT_SIDEBAR_WIDTH = 280;

export type AssetCategory = 'crypto' | 'stocks' | 'forex';
export type StreamStatus = 'active' | 'delayed' | 'disconnected';
export type TrendSignal = 'Bull' | 'Bear' | 'Flat';
export type SidebarTab = 'watchlist' | 'screener' | 'news';
export type WatchlistViewMode = 'list' | 'heatmap' | 'matrix';
export type SortKey = 'default' | 'symbol' | 'price' | 'changePercent';
export type ChangeFilter = 'all' | 'gainers' | 'losers';
export type CategoryFilter = 'all' | AssetCategory;
export type RatingFilter = 'all' | 'buy' | 'sell';

export interface StreamPriceEntry {
  price: number;
  changePercent?: number;
  lastTickAt: number;
}

export interface SavedWatchlist {
  id: string;
  name: string;
  symbols: string[];
  favorite?: boolean;
}

export const DEFAULT_WATCHLISTS: SavedWatchlist[] = [
  { id: 'wl-all', name: 'All Instruments', symbols: [], favorite: true },
  { id: 'wl-crypto', name: 'Crypto', symbols: ['BTCUSD', 'ETHUSD', 'SOLUSD'], favorite: true },
  { id: 'wl-stocks', name: 'Equities', symbols: ['AAPL', 'NVDA', 'TSLA', 'MSFT', 'SPY'] },
];

export const getAssetCategory = (exchange: string): AssetCategory => {
  const upper = exchange.toUpperCase();
  if (upper === 'COINBASE') return 'crypto';
  if (upper === 'FX') return 'forex';
  return 'stocks';
};

export const toCoinbaseProductId = (symbol: string, exchange: string): string | null => {
  if (getAssetCategory(exchange) !== 'crypto') return null;
  const upper = symbol.trim().toUpperCase();
  if (upper.includes('-')) return upper;
  if (upper.endsWith('USDT') && upper.length > 4) return `${upper.slice(0, -4)}-USDT`;
  if (upper.endsWith('USD') && upper.length > 3) return `${upper.slice(0, -3)}-USD`;
  if (upper.endsWith('EUR') && upper.length > 3) return `${upper.slice(0, -3)}-EUR`;
  return null;
};

export const STREAM_LED_META: Record<
  StreamStatus,
  { color: string; boxShadow: string; title: string; pillLabel: string }
> = {
  active: {
    color: '#26a69a',
    boxShadow: '0 0 5px rgba(38, 166, 154, 0.85)',
    title: 'Active (Live)',
    pillLabel: 'Live',
  },
  delayed: {
    color: '#f59e0b',
    boxShadow: '0 0 5px rgba(245, 158, 11, 0.8)',
    title: 'Delayed',
    pillLabel: 'Delayed',
  },
  disconnected: {
    color: '#ef5350',
    boxShadow: '0 0 5px rgba(239, 83, 80, 0.85)',
    title: 'Disconnected',
    pillLabel: 'Offline',
  },
};

export const getTechnicalRating = (
  changePercent: number,
): { label: 'Strong Buy' | 'Buy' | 'Neutral' | 'Sell' | 'Strong Sell'; color: string; bg: string } => {
  if (changePercent >= 2) {
    return { label: 'Strong Buy', color: '#26a69a', bg: 'rgba(38, 166, 154, 0.2)' };
  }
  if (changePercent >= 0.4) {
    return { label: 'Buy', color: '#26a69a', bg: 'rgba(38, 166, 154, 0.14)' };
  }
  if (changePercent <= -2) {
    return { label: 'Strong Sell', color: '#ef5350', bg: 'rgba(239, 83, 80, 0.22)' };
  }
  if (changePercent <= -0.4) {
    return { label: 'Sell', color: '#ef5350', bg: 'rgba(239, 83, 80, 0.16)' };
  }
  return { label: 'Neutral', color: '#9ca3af', bg: 'rgba(156, 163, 175, 0.14)' };
};

export const formatDetailPrice = (price: number): string =>
  price < 10 ? price.toFixed(4) : price.toFixed(2);

export const formatCompactVolume = (volume: number): string => {
  if (volume >= 1_000_000) return `${(volume / 1_000_000).toFixed(2)}M`;
  if (volume >= 1_000) return `${(volume / 1_000).toFixed(1)}K`;
  return String(Math.round(volume));
};

export const getHeatmapTileBackground = (changePercent: number): string => {
  if (!Number.isFinite(changePercent) || Math.abs(changePercent) < 0.005) {
    return '#1e222d';
  }
  const intensity = Math.min(1, Math.abs(changePercent) / 5);
  const alpha = (0.18 + intensity * 0.47).toFixed(2);
  return changePercent > 0
    ? `rgba(38, 166, 154, ${alpha})`
    : `rgba(239, 83, 80, ${alpha})`;
};

export const getDerivedSeries = (
  ticks: number[] | undefined,
  price: number,
  changePercent: number,
): number[] => {
  if (ticks && ticks.length >= 3) return ticks;
  if (Math.abs(changePercent) >= 0.005) {
    const startPrice = price / (1 + changePercent / 100);
    const delta = price - startPrice;
    return [
      startPrice,
      startPrice + delta * 0.2,
      startPrice + delta * 0.55,
      startPrice + delta * 0.45,
      price,
    ];
  }
  return [price, price, price];
};

export const computePearsonCorrelation = (a: number[], b: number[]): number => {
  const len = Math.min(a.length, b.length);
  if (len < 2) return 0;
  const sliceA = a.slice(-len);
  const sliceB = b.slice(-len);

  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < len; i += 1) {
    sumA += sliceA[i];
    sumB += sliceB[i];
  }
  const meanA = sumA / len;
  const meanB = sumB / len;

  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < len; i += 1) {
    const da = sliceA[i] - meanA;
    const db = sliceB[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }

  const denom = Math.sqrt(denA * denB);
  if (denom === 0) return 0;
  return Math.max(-1, Math.min(1, num / denom));
};

export const getCorrelationCellStyle = (corr: number): { background: string; color: string } => {
  if (Math.abs(corr) < 0.15) {
    return { background: '#1e222d', color: '#9ca3af' };
  }
  const alpha = (0.18 + Math.min(1, Math.abs(corr)) * 0.48).toFixed(2);
  return corr > 0
    ? { background: `rgba(38, 166, 154, ${alpha})`, color: '#e6f7f5' }
    : { background: `rgba(239, 83, 80, ${alpha})`, color: '#fdecec' };
};

const classifyTrend = (pct: number): TrendSignal => {
  if (pct >= 0.15) return 'Bull';
  if (pct <= -0.15) return 'Bear';
  return 'Flat';
};

export const getTimeframeTrends = (
  ticks: number[] | undefined,
  changePercent: number,
): { tf: '15m' | '1H' | '1D'; signal: TrendSignal }[] => {
  const series = ticks && ticks.length >= 2 ? ticks : [];
  const last = series.length >= 2 ? series[series.length - 1] : 0;
  const shortBase = series.length >= 3 ? series[series.length - 3] : series[0] ?? 0;
  const midBase = series.length >= 2 ? series[0] : 0;

  const pct15m = shortBase > 0 ? ((last - shortBase) / shortBase) * 100 : changePercent * 0.35;
  const pct1H = midBase > 0 ? ((last - midBase) / midBase) * 100 : changePercent * 0.7;

  return [
    { tf: '15m', signal: classifyTrend(pct15m) },
    { tf: '1H', signal: classifyTrend(pct1H) },
    { tf: '1D', signal: classifyTrend(changePercent) },
  ];
};

const HISTORY_BUCKET_MS = 30_000;
const MAX_HISTORY_POINTS = 20;

export const appendThrottledPrice = (
  existing: number[] | undefined,
  price: number,
  symbol: string,
  lastAppendMap: Record<string, number>,
  now: number,
): number[] | null => {
  if (!existing || existing.length === 0) {
    lastAppendMap[symbol] = now;
    return [price];
  }
  const lastAppend = lastAppendMap[symbol] ?? 0;
  if (now - lastAppend >= HISTORY_BUCKET_MS) {
    lastAppendMap[symbol] = now;
    return [...existing, price].slice(-MAX_HISTORY_POINTS);
  }
  if (existing[existing.length - 1] === price) {
    return null;
  }
  return [...existing.slice(0, -1), price];
};

export const buildSparklinePoints = (
  ticks: number[] | undefined,
  price: number,
  changePercent: number,
  width: number,
  height: number,
): string => {
  let series: number[];
  if (ticks && ticks.length >= 2) {
    series = ticks;
  } else if (Math.abs(changePercent) >= 0.005) {
    const startPrice = price / (1 + changePercent / 100);
    const delta = price - startPrice;
    series = [
      startPrice,
      startPrice + delta * 0.2,
      startPrice + delta * 0.55,
      startPrice + delta * 0.45,
      price,
    ];
  } else {
    series = [price];
  }

  if (series.length > 16) {
    const sampled: number[] = [];
    const lastIdx = series.length - 1;
    for (let i = 0; i < 16; i += 1) {
      sampled.push(series[Math.round((i / 15) * lastIdx)]);
    }
    series = sampled;
  }

  const minTick = Math.min(...series);
  const maxTick = Math.max(...series);
  const span = maxTick - minTick;
  const midY = (height / 2).toFixed(1);

  if (series.length <= 1 || span === 0) {
    return `0,${midY} ${width},${midY}`;
  }

  const padY = 2;
  const usableH = Math.max(1, height - padY * 2);
  return series
    .map((val, idx) => {
      const x = (idx / (series.length - 1)) * width;
      const y = height - padY - ((val - minTick) / span) * usableH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
};
