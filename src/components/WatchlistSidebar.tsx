import React, { useEffect, useRef, useState } from 'react';
import { Pencil, Check, Copy, Plus, Trash2, Search, X, ArrowUp, ArrowDown, LayoutGrid, List, Grid3x3, Download, Upload, RotateCcw } from 'lucide-react';
import type { WatchlistItem } from '../types/market';
import { PaperTradingPanel } from './PaperTradingPanel';

const WATCHLISTS_STORAGE_KEY = 'chartview_watchlists_v2';
const SIDEBAR_WIDTH_STORAGE_KEY = 'chartview_watchlist_width_v1';
const VIEW_MODE_STORAGE_KEY = 'chartview_watchlist_view_mode_v1';
const SIDEBAR_TAB_STORAGE_KEY = 'chartview_sidebar_tab_v1';
const MIN_SIDEBAR_WIDTH = 200;
const MAX_SIDEBAR_WIDTH = 520;
const DEFAULT_SIDEBAR_WIDTH = 280;

const getAssetCategory = (exchange: string): 'crypto' | 'stocks' | 'forex' => {
  const upper = exchange.toUpperCase();
  if (upper === 'COINBASE') return 'crypto';
  if (upper === 'FX') return 'forex';
  return 'stocks';
};

type StreamStatus = 'active' | 'delayed' | 'disconnected';

interface StreamPriceEntry {
  price: number;
  changePercent?: number;
  lastTickAt: number;
}

const toCoinbaseProductId = (symbol: string, exchange: string): string | null => {
  if (getAssetCategory(exchange) !== 'crypto') return null;
  const upper = symbol.trim().toUpperCase();
  if (upper.includes('-')) return upper;
  if (upper.endsWith('USDT') && upper.length > 4) return `${upper.slice(0, -4)}-USDT`;
  if (upper.endsWith('USD') && upper.length > 3) return `${upper.slice(0, -3)}-USD`;
  if (upper.endsWith('EUR') && upper.length > 3) return `${upper.slice(0, -3)}-EUR`;
  return null;
};

const STREAM_LED_META: Record<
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

const getTechnicalRating = (
  changePercent: number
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

const formatDetailPrice = (price: number): string =>
  price < 10 ? price.toFixed(4) : price.toFixed(2);

const formatCompactVolume = (volume: number): string => {
  if (volume >= 1_000_000) return `${(volume / 1_000_000).toFixed(2)}M`;
  if (volume >= 1_000) return `${(volume / 1_000).toFixed(1)}K`;
  return String(Math.round(volume));
};

const clampSidebarWidth = (value: number): number =>
  Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, value));

const getHeatmapTileBackground = (changePercent: number): string => {
  if (!Number.isFinite(changePercent) || Math.abs(changePercent) < 0.005) {
    return '#1e222d';
  }
  const intensity = Math.min(1, Math.abs(changePercent) / 5);
  const alpha = (0.18 + intensity * 0.47).toFixed(2);
  return changePercent > 0
    ? `rgba(38, 166, 154, ${alpha})`
    : `rgba(239, 83, 80, ${alpha})`;
};

type TrendSignal = 'Bull' | 'Bear' | 'Flat';

const getDerivedSeries = (
  ticks: number[] | undefined,
  price: number,
  changePercent: number
): number[] => {
  if (ticks && ticks.length >= 3) {
    return ticks;
  }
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

const computePearsonCorrelation = (a: number[], b: number[]): number => {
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

const getCorrelationCellStyle = (corr: number): { background: string; color: string } => {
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

const getTimeframeTrends = (
  ticks: number[] | undefined,
  changePercent: number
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

const appendThrottledPrice = (
  existing: number[] | undefined,
  price: number,
  symbol: string,
  lastAppendMap: Record<string, number>,
  now: number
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

const buildSparklinePoints = (
  ticks: number[] | undefined,
  price: number,
  changePercent: number,
  width: number,
  height: number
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
    for (let i = 0; i < 16; i++) {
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

interface SavedWatchlist {
  id: string;
  name: string;
  symbols: string[];
}

type SidebarTab = 'watchlist' | 'screener' | 'news';
type CalendarImpact = 'High' | 'Medium' | 'Low';
type NewsSentiment = 'Bullish' | 'Bearish' | 'Neutral';

interface EconomicEvent {
  id: string;
  time: string;
  currency: string;
  title: string;
  impact: CalendarImpact;
  forecast: string;
  previous: string;
}

interface MarketNewsItem {
  id: string;
  headline: string;
  source: string;
  timestamp: string;
  sentiment: NewsSentiment;
  summary: string;
}

const ECONOMIC_CALENDAR_EVENTS: EconomicEvent[] = [
  {
    id: 'fomc-rate',
    time: '14:00 EST',
    currency: 'USD',
    title: 'FOMC Rate Decision',
    impact: 'High',
    forecast: '4.50%',
    previous: '4.50%',
  },
  {
    id: 'us-cpi',
    time: '08:30 EST',
    currency: 'USD',
    title: 'US CPI YoY',
    impact: 'High',
    forecast: '2.9%',
    previous: '2.7%',
  },
  {
    id: 'nfp',
    time: '08:30 EST',
    currency: 'USD',
    title: 'Non-Farm Payrolls',
    impact: 'High',
    forecast: '185K',
    previous: '227K',
  },
  {
    id: 'ecb-press',
    time: '08:45 EST',
    currency: 'EUR',
    title: 'ECB Press Conference',
    impact: 'High',
    forecast: '3.00%',
    previous: '3.25%',
  },
  {
    id: 'us-pmi',
    time: '09:45 EST',
    currency: 'USD',
    title: 'S&P Global Services PMI',
    impact: 'Medium',
    forecast: '56.8',
    previous: '56.1',
  },
  {
    id: 'eia-crude',
    time: '10:30 EST',
    currency: 'USD',
    title: 'EIA Crude Oil Inventories',
    impact: 'Low',
    forecast: '-1.4M',
    previous: '-1.1M',
  },
];

const getContextualMarketNews = (activeSymbol: string): MarketNewsItem[] => {
  const sym = activeSymbol || 'BTCUSD';
  return [
    {
      id: `news-${sym}-1`,
      headline: `${sym} tests key intraday resistance as institutional volume picks up`,
      source: 'Bloomberg',
      timestamp: '14m ago',
      sentiment: 'Bullish',
      summary: `${sym} saw a notable surge in block-level liquidity during the New York session, with buyers defending short-term moving average support.`,
    },
    {
      id: `news-${sym}-2`,
      headline: `Options desk notes elevated implied volatility on ${sym} ahead of macro prints`,
      source: 'Reuters',
      timestamp: '42m ago',
      sentiment: 'Neutral',
      summary: `Derivatives traders are pricing in wider near-term ranges for ${sym} as market participants await upcoming central bank guidance.`,
    },
    {
      id: `news-${sym}-3`,
      headline: `Profit-taking emerges in ${sym} following multi-session rally`,
      source: 'WSJ',
      timestamp: '2h ago',
      sentiment: 'Bearish',
      summary: `Short-term momentum indicators cooled after ${sym} approached overbought territory, prompting tactical trimming from systematic funds.`,
    },
    {
      id: 'news-macro-1',
      headline: 'Treasury yields steady as traders digest Fed rate path expectations',
      source: 'CNBC',
      timestamp: '3h ago',
      sentiment: 'Neutral',
      summary: 'The 10-year Treasury yield held near recent highs while equity and digital asset markets weighed the timing of future policy adjustments.',
    },
    {
      id: 'news-macro-2',
      headline: 'Global risk appetite improves on resilient corporate earnings outlook',
      source: 'FT',
      timestamp: '5h ago',
      sentiment: 'Bullish',
      summary: 'Broad-based earnings beats across technology and financials supported risk-on flows across major global indices.',
    },
  ];
};

interface WatchlistSidebarProps {
  items: WatchlistItem[];
  activeSymbol: string;
  onSelectSymbol: (symbol: string) => void;
}

const DEFAULT_WATCHLISTS: SavedWatchlist[] = [
  { id: 'wl-all', name: 'All Instruments', symbols: [] },
  { id: 'wl-crypto', name: 'Crypto', symbols: ['BTCUSD', 'ETHUSD', 'SOLUSD'] },
  { id: 'wl-stocks', name: 'Equities', symbols: ['AAPL', 'NVDA', 'TSLA', 'MSFT', 'SPY'] },
];

export const WatchlistSidebar: React.FC<WatchlistSidebarProps> = React.memo(({
  items,
  activeSymbol,
  onSelectSymbol,
}) => {
  const [watchlists, setWatchlists] = useState<SavedWatchlist[]>(() => {
    try {
      const raw = localStorage.getItem(WATCHLISTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedWatchlist[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_WATCHLISTS;
  });
  const [activeId, setActiveId] = useState<string>(() => watchlists[0]?.id ?? 'wl-1');
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [copiedSymbol, setCopiedSymbol] = useState(false);
  const copyTimeoutRef = useRef<number | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportWatchlists = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? ''));
        if (!Array.isArray(parsed)) return;
        const valid: SavedWatchlist[] = parsed
          .filter(
            (item): item is SavedWatchlist =>
              typeof item === 'object' &&
              item !== null &&
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              Array.isArray(item.symbols)
          )
          .map((item) => ({
            id: item.id,
            name: item.name,
            symbols: item.symbols.filter((s): s is string => typeof s === 'string'),
          }));
        if (valid.length > 0) {
          setWatchlists(valid);
          setActiveId(valid[0].id);
        }
      } catch {
        // Ignore invalid JSON files
      }
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  const handleCopySymbol = (symbol: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(symbol).catch(() => {});
    }
    setCopiedSymbol(true);
    if (copyTimeoutRef.current !== null) {
      window.clearTimeout(copyTimeoutRef.current);
    }
    copyTimeoutRef.current = window.setTimeout(() => {
      setCopiedSymbol(false);
      copyTimeoutRef.current = null;
    }, 1500);
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddSymbol, setQuickAddSymbol] = useState('');
  const [prevItems, setPrevItems] = useState<WatchlistItem[]>(items);
  const [priceHistory, setPriceHistory] = useState<Record<string, number[]>>({});
  const lastHistoryAppendRef = useRef<Record<string, number>>({});
  const [streamPrices, setStreamPrices] = useState<Record<string, StreamPriceEntry>>({});
  const pendingTicksRef = useRef<Record<string, { price: number; changePercent?: number; lastTickAt: number }>>({});
  const [wsStatus, setWsStatus] = useState<'connecting' | 'open' | 'closed' | 'error'>('connecting');
  const [statusNow, setStatusNow] = useState<number>(() => Date.now());
  const [sortKey, setSortKey] = useState<'default' | 'symbol' | 'price' | 'changePercent'>('default');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [changeFilter, setChangeFilter] = useState<'all' | 'gainers' | 'losers'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'crypto' | 'stocks' | 'forex'>('all');
  const [ratingFilter, setRatingFilter] = useState<'all' | 'buy' | 'sell'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'heatmap' | 'matrix'>(() => {
    try {
      const raw = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (raw === 'heatmap' || raw === 'list' || raw === 'matrix') return raw;
    } catch {
      // Ignore storage errors
    }
    return 'list';
  });
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>(() => {
    try {
      const raw = localStorage.getItem(SIDEBAR_TAB_STORAGE_KEY);
      if (raw === 'watchlist' || raw === 'screener' || raw === 'news') return raw;
    } catch {
      // Ignore storage errors
    }
    return 'watchlist';
  });
  const [calendarImpactFilter, setCalendarImpactFilter] = useState<'All' | 'High'>('All');
  const [expandedNewsId, setExpandedNewsId] = useState<string | null>(null);
  const [screenerSortKey, setScreenerSortKey] = useState<
    'symbol' | 'price' | 'change' | 'volatility' | 'rating' | null
  >(null);
  const [screenerSortDir, setScreenerSortDir] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_TAB_STORAGE_KEY, sidebarTab);
    } catch {
      // Ignore storage errors
    }
  }, [sidebarTab]);
  const [width, setWidth] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) return clampSidebarWidth(parsed);
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_SIDEBAR_WIDTH;
  });
  const [isResizing, setIsResizing] = useState(false);
  const [isHandleHovered, setIsHandleHovered] = useState(false);
  const dragStartXRef = useRef(0);
  const dragStartWidthRef = useRef(DEFAULT_SIDEBAR_WIDTH);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(width));
    } catch {
      // Ignore storage errors
    }
  }, [width]);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, viewMode);
    } catch {
      // Ignore storage errors
    }
  }, [viewMode]);

  useEffect(() => {
    if (!isResizing) return;

    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handleMouseMove = (ev: MouseEvent) => {
      const delta = dragStartXRef.current - ev.clientX;
      setWidth(clampSidebarWidth(dragStartWidthRef.current + delta));
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  const handleResizeMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragStartXRef.current = e.clientX;
    dragStartWidthRef.current = width;
    setIsResizing(true);
  };

  useEffect(() => {
    try {
      localStorage.setItem(WATCHLISTS_STORAGE_KEY, JSON.stringify(watchlists));
    } catch {
      // Ignore storage errors
    }
  }, [watchlists]);

  if (items !== prevItems) {
    setPrevItems(items);
    setPriceHistory((prev) => {
      const now = Date.now();
      let changed = false;
      const next = { ...prev };
      for (const item of items) {
        if (!Number.isFinite(item.price) || item.price <= 0) continue;
        const updated = appendThrottledPrice(
          next[item.symbol],
          item.price,
          item.symbol,
          lastHistoryAppendRef.current,
          now
        );
        if (updated) {
          next[item.symbol] = updated;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }

  useEffect(() => {
    const id = window.setInterval(() => {
      setStatusNow(Date.now());
    }, 2000);
    return () => window.clearInterval(id);
  }, []);

  const cryptoProductEntries = items
    .map((item) => {
      const productId = toCoinbaseProductId(item.symbol, item.exchange);
      return productId ? { symbol: item.symbol, productId } : null;
    })
    .filter((entry): entry is { symbol: string; productId: string } => entry !== null);

  const cryptoProductsKey = cryptoProductEntries
    .map((e) => `${e.symbol}:${e.productId}`)
    .sort()
    .join(',');

  useEffect(() => {
    if (!cryptoProductsKey) {
      return;
    }

    const entries = cryptoProductsKey.split(',').map((pair) => {
      const [symbol, productId] = pair.split(':');
      return { symbol, productId };
    });
    const productIds = Array.from(new Set(entries.map((e) => e.productId)));
    const productIdToSymbol = new Map<string, string>();
    for (const entry of entries) {
      productIdToSymbol.set(entry.productId, entry.symbol);
    }

    const flushInterval = window.setInterval(() => {
      const batch = pendingTicksRef.current;
      const keys = Object.keys(batch);
      if (keys.length === 0) return;
      pendingTicksRef.current = {};
      setStreamPrices((prev) => {
        const next = { ...prev };
        for (const sym of keys) {
          const entry = batch[sym];
          next[sym] = {
            price: entry.price,
            changePercent: entry.changePercent ?? prev[sym]?.changePercent,
            lastTickAt: entry.lastTickAt,
          };
        }
        return next;
      });
    }, 300);

    const ws = new WebSocket('wss://ws-feed.exchange.coinbase.com');

    ws.onopen = () => {
      setWsStatus('open');
      ws.send(
        JSON.stringify({
          type: 'subscribe',
          product_ids: productIds,
          channels: ['ticker'],
        })
      );
    };

    ws.onmessage = (event: MessageEvent<string>) => {
      try {
        const msg = JSON.parse(event.data) as {
          type?: string;
          product_id?: string;
          price?: string | number;
          open_24h?: string | number;
        };
        if (msg.type !== 'ticker' || typeof msg.product_id !== 'string' || msg.price == null) {
          return;
        }
        const symbol = productIdToSymbol.get(msg.product_id);
        if (!symbol) return;

        const price = Number(msg.price);
        if (!Number.isFinite(price) || price <= 0) return;

        const open24h = msg.open_24h != null ? Number(msg.open_24h) : NaN;
        const changePercent =
          Number.isFinite(open24h) && open24h > 0
            ? ((price - open24h) / open24h) * 100
            : undefined;

        const existing = pendingTicksRef.current[symbol];
        pendingTicksRef.current[symbol] = {
          price,
          changePercent: changePercent ?? existing?.changePercent,
          lastTickAt: Date.now(),
        };

        setPriceHistory((prev) => {
          const updated = appendThrottledPrice(
            prev[symbol],
            price,
            symbol,
            lastHistoryAppendRef.current,
            Date.now()
          );
          return updated ? { ...prev, [symbol]: updated } : prev;
        });
      } catch {
        // Ignore malformed WebSocket payloads
      }
    };

    ws.onerror = () => {
      setWsStatus('error');
    };

    ws.onclose = () => {
      setWsStatus('closed');
    };

    return () => {
      window.clearInterval(flushInterval);
      pendingTicksRef.current = {};
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    };
  }, [cryptoProductsKey]);

  const effectiveWsStatus = !cryptoProductsKey ? 'closed' : wsStatus;

  const getTickerStreamStatus = (symbol: string, exchange: string): StreamStatus => {
    if (effectiveWsStatus === 'closed' || effectiveWsStatus === 'error') return 'disconnected';
    if (effectiveWsStatus === 'connecting') return 'delayed';
    if (!toCoinbaseProductId(symbol, exchange)) return 'delayed';
    const tick = streamPrices[symbol];
    if (!tick) return 'delayed';
    const ageMs = statusNow - tick.lastTickAt;
    if (ageMs <= 12_000) return 'active';
    if (ageMs <= 35_000) return 'delayed';
    return 'disconnected';
  };

  const headerStreamStatus: StreamStatus = (() => {
    if (effectiveWsStatus === 'closed' || effectiveWsStatus === 'error') return 'disconnected';
    if (effectiveWsStatus === 'connecting') return 'delayed';
    const hasActiveTicker = cryptoProductEntries.some(
      (entry) => getTickerStreamStatus(entry.symbol, 'COINBASE') === 'active'
    );
    return hasActiveTicker ? 'active' : 'delayed';
  })();
  const headerLedMeta = STREAM_LED_META[headerStreamStatus];

  const activeWatchlist = watchlists.find((w) => w.id === activeId) ?? watchlists[0];

  const startRename = () => {
    setDraftTitle(activeWatchlist.name);
    setIsEditing(true);
  };

  const commitRename = () => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      setWatchlists((prev) =>
        prev.map((w) => (w.id === activeWatchlist.id ? { ...w, name: trimmed } : w))
      );
    }
    setIsEditing(false);
  };

  const handleAddWatchlist = () => {
    const nextId = `wl-${Date.now()}`;
    const nextName = `Watchlist ${watchlists.length + 1}`;
    const next: SavedWatchlist = {
      id: nextId,
      name: nextName,
      symbols: items.map((i) => i.symbol),
    };
    setWatchlists((prev) => [...prev, next]);
    setActiveId(nextId);
    setDraftTitle(nextName);
    setIsEditing(true);
  };

  const handleDeleteWatchlist = () => {
    if (watchlists.length <= 1) return;
    setWatchlists((prev) => {
      const remaining = prev.filter((w) => w.id !== activeWatchlist.id);
      setActiveId(remaining[0].id);
      return remaining;
    });
    setIsEditing(false);
  };

  const activeSymbols =
    activeWatchlist.id === 'wl-all' && activeWatchlist.symbols.length === 0
      ? items.map((i) => i.symbol)
      : activeWatchlist.symbols;

  const normalizedQuery = searchQuery.trim().toUpperCase();
  const baseItems = (
    activeSymbols.length > 0
      ? activeSymbols.map((sym) => {
          const found = items.find((i) => i.symbol === sym);
          return (
            found ?? {
              symbol: sym,
              name: sym,
              exchange: 'COINBASE',
              price: 0,
              change: 0,
              changePercent: 0,
            }
          );
        })
      : items
  ).map((item) => {
    const stream = streamPrices[item.symbol];
    if (!stream) return item;
    const nextChangePercent = stream.changePercent ?? item.changePercent;
    const nextChange =
      stream.changePercent !== undefined
        ? (stream.price * nextChangePercent) / 100
        : item.change;
    return {
      ...item,
      price: stream.price,
      change: nextChange,
      changePercent: nextChangePercent,
    };
  });

  const filteredItems = baseItems.filter((i) => {
    if (
      normalizedQuery &&
      !i.symbol.toUpperCase().includes(normalizedQuery) &&
      !i.name.toUpperCase().includes(normalizedQuery)
    ) {
      return false;
    }
    if (categoryFilter !== 'all' && getAssetCategory(i.exchange) !== categoryFilter) {
      return false;
    }
    if (ratingFilter !== 'all') {
      const ratingLabel = getTechnicalRating(i.changePercent).label;
      if (ratingFilter === 'buy' && ratingLabel !== 'Buy' && ratingLabel !== 'Strong Buy') {
        return false;
      }
      if (ratingFilter === 'sell' && ratingLabel !== 'Sell') {
        return false;
      }
    }
    if (changeFilter === 'gainers') return i.changePercent > 0;
    if (changeFilter === 'losers') return i.changePercent < 0;
    return true;
  });

  const visibleItems = (() => {
    if (sortKey === 'default') return filteredItems;
    const sorted = [...filteredItems].sort((a, b) => {
      if (sortKey === 'symbol') {
        return a.symbol.localeCompare(b.symbol);
      }
      return a[sortKey] - b[sortKey];
    });
    return sortDir === 'asc' ? sorted : sorted.reverse();
  })();

  const handleSort = (key: 'symbol' | 'price' | 'changePercent') => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir(key === 'symbol' ? 'asc' : 'desc');
    } else if ((key === 'symbol' && sortDir === 'asc') || (key !== 'symbol' && sortDir === 'desc')) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey('default');
    }
  };

  const canAddSymbol =
    normalizedQuery.length >= 2 &&
    !activeSymbols.includes(normalizedQuery);

  const handleAddSymbolToWatchlist = (sym: string) => {
    const normalized = sym.trim().toUpperCase();
    if (!normalized) return;
    setWatchlists((prev) =>
      prev.map((w) => {
        if (w.id !== activeWatchlist.id) return w;
        const currentSymbols =
          w.id === 'wl-all' && w.symbols.length === 0 ? items.map((i) => i.symbol) : w.symbols;
        if (currentSymbols.includes(normalized)) return w;
        return { ...w, symbols: [...currentSymbols, normalized] };
      })
    );
    setSearchQuery('');
    setQuickAddSymbol('');
    setIsQuickAddOpen(false);
    onSelectSymbol(normalized);
  };

  useEffect(() => {
    const handleAddToWatchlistEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{ symbol?: string } | string>;
      const rawSymbol =
        typeof customEvent.detail === 'string'
          ? customEvent.detail
          : customEvent.detail?.symbol;
      if (typeof rawSymbol === 'string' && rawSymbol.trim()) {
        handleAddSymbolToWatchlist(rawSymbol);
      }
    };
    window.addEventListener('chartview:add-to-watchlist', handleAddToWatchlistEvent);
    return () => {
      window.removeEventListener('chartview:add-to-watchlist', handleAddToWatchlistEvent);
    };
  });

  const handleRemoveSymbolFromWatchlist = (sym: string) => {
    setWatchlists((prev) =>
      prev.map((w) => {
        if (w.id !== activeWatchlist.id) return w;
        const currentSymbols =
          w.id === 'wl-all' && w.symbols.length === 0 ? items.map((i) => i.symbol) : w.symbols;
        return { ...w, symbols: currentSymbols.filter((s) => s !== sym) };
      })
    );
  };

  const selectedItem =
    items.find((i) => i.symbol === activeSymbol) ??
    baseItems.find((i) => i.symbol === activeSymbol) ??
    visibleItems[0];

  return (
    <aside
      className="watchlist-sidebar"
      style={{ width, minWidth: width, position: 'relative' }}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize watchlist sidebar"
        onMouseDown={handleResizeMouseDown}
        onMouseEnter={() => setIsHandleHovered(true)}
        onMouseLeave={() => setIsHandleHovered(false)}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          bottom: 0,
          width: 5,
          cursor: 'col-resize',
          zIndex: 10,
          background: isResizing
            ? 'rgba(41, 98, 255, 0.5)'
            : isHandleHovered
              ? 'rgba(41, 98, 255, 0.28)'
              : 'transparent',
          transition: 'background 0.15s ease',
        }}
      />
      <div
        role="tablist"
        aria-label="Sidebar view"
        style={{
          display: 'flex',
          borderBottom: '1px solid #2a2e39',
          background: '#131722',
          padding: '4px 6px 0',
          gap: 4,
          flexShrink: 0,
        }}
      >
        {(
          [
            { id: 'watchlist', label: `Watchlist (${visibleItems.length})` },
            { id: 'screener', label: 'Screener' },
            {
              id: 'news',
              label: (() => {
                const highImpactCount = ECONOMIC_CALENDAR_EVENTS.filter(
                  (ev) => ev.impact === 'High'
                ).length;
                return highImpactCount > 0 ? `News & Cal (${highImpactCount})` : 'News & Cal';
              })(),
            },
          ] as const
        ).map((tab) => {
          const isActive = sidebarTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSidebarTab(tab.id)}
              style={{
                flex: 1,
                padding: '6px 8px',
                fontSize: 11,
                fontWeight: isActive ? 600 : 500,
                color: isActive ? '#d1d4dc' : '#787b86',
                background: isActive ? '#1e222d' : 'transparent',
                border: 'none',
                borderBottom: isActive ? '2px solid #2962ff' : '2px solid transparent',
                borderRadius: '4px 4px 0 0',
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {sidebarTab === 'screener' ? (
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'auto',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            style={{
              padding: '8px 10px',
              borderBottom: '1px solid #2a2e39',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 11,
              fontWeight: 600,
              color: '#d1d4dc',
              background: '#131722',
              flexShrink: 0,
            }}
          >
            <span>{activeWatchlist.name} Screener</span>
            <span style={{ fontSize: 10, color: '#787b86', fontWeight: 500 }}>
              {baseItems.length} symbols
            </span>
          </div>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: 11,
              color: '#d1d4dc',
            }}
          >
            <thead>
              <tr
                style={{
                  borderBottom: '1px solid #2a2e39',
                  color: '#787b86',
                  fontSize: 10,
                  textTransform: 'uppercase',
                  letterSpacing: '0.03em',
                  background: '#131722',
                }}
              >
                {(
                  [
                    { key: 'symbol', label: 'Symbol', align: 'left', pad: '6px 8px' },
                    { key: 'price', label: 'Price', align: 'right', pad: '6px 6px' },
                    { key: 'change', label: '24h %', align: 'right', pad: '6px 6px' },
                    { key: 'volatility', label: 'Volatility', align: 'right', pad: '6px 6px' },
                    { key: 'rating', label: 'Technical Rating', align: 'right', pad: '6px 8px' },
                  ] as const
                ).map((col) => {
                  const isActive = screenerSortKey === col.key;
                  return (
                    <th
                      key={col.key}
                      onClick={() => {
                        if (screenerSortKey === col.key) {
                          setScreenerSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                        } else {
                          setScreenerSortKey(col.key);
                          setScreenerSortDir(col.key === 'symbol' ? 'asc' : 'desc');
                        }
                      }}
                      style={{
                        textAlign: col.align,
                        padding: col.pad,
                        fontWeight: 600,
                        cursor: 'pointer',
                        userSelect: 'none',
                        color: isActive ? '#d1d4dc' : '#787b86',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {col.label}
                      {isActive && (
                        <span style={{ marginLeft: 3, fontSize: 8, opacity: 0.85 }}>
                          {screenerSortDir === 'asc' ? '▲' : '▼'}
                        </span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {[...baseItems]
                .sort((a, b) => {
                  if (!screenerSortKey) return 0;
                  const liveA = streamPrices[a.symbol];
                  const liveB = streamPrices[b.symbol];
                  const priceA = liveA?.price ?? a.price;
                  const priceB = liveB?.price ?? b.price;
                  const changeA = liveA?.changePercent ?? a.changePercent;
                  const changeB = liveB?.changePercent ?? b.changePercent;
                  let cmp = 0;
                  switch (screenerSortKey) {
                    case 'symbol':
                      cmp = a.symbol.localeCompare(b.symbol);
                      break;
                    case 'price':
                      cmp = priceA - priceB;
                      break;
                    case 'change':
                    case 'rating':
                      cmp = changeA - changeB;
                      break;
                    case 'volatility':
                      cmp = Math.abs(changeA) - Math.abs(changeB);
                      break;
                  }
                  return screenerSortDir === 'asc' ? cmp : -cmp;
                })
                .map((item) => {
                const live = streamPrices[item.symbol];
                const effectivePrice = live?.price ?? item.price;
                const effectiveChange = live?.changePercent ?? item.changePercent;
                const volatility = Math.abs(effectiveChange) * 1.45;
                const rating = getTechnicalRating(effectiveChange);
                const isSelected = item.symbol === activeSymbol;
                const changeColor =
                  effectiveChange > 0 ? '#26a69a' : effectiveChange < 0 ? '#ef5350' : '#9ca3af';

                return (
                  <tr
                    key={item.symbol}
                    onClick={() => onSelectSymbol(item.symbol)}
                    style={{
                      borderBottom: '1px solid #1e222d',
                      background: isSelected ? 'rgba(41, 98, 255, 0.14)' : 'transparent',
                      cursor: 'pointer',
                    }}
                  >
                    <td style={{ padding: '7px 8px', fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {item.symbol}
                    </td>
                    <td
                      style={{
                        padding: '7px 6px',
                        textAlign: 'right',
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatDetailPrice(effectivePrice)}
                    </td>
                    <td
                      style={{
                        padding: '7px 6px',
                        textAlign: 'right',
                        color: changeColor,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {effectiveChange >= 0 ? '+' : ''}
                      {effectiveChange.toFixed(2)}%
                    </td>
                    <td
                      style={{
                        padding: '7px 6px',
                        textAlign: 'right',
                        color: '#b2b5be',
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {volatility.toFixed(2)}%
                    </td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '2px 6px',
                          borderRadius: 3,
                          fontSize: 10,
                          fontWeight: 600,
                          color: rating.color,
                          background: rating.bg,
                        }}
                      >
                        {rating.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : sidebarTab === 'news' ? (
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '10px',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 600, color: '#d1d4dc', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Economic Calendar
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                {(['All', 'High'] as const).map((filter) => {
                  const active = calendarImpactFilter === filter;
                  return (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setCalendarImpactFilter(filter)}
                      style={{
                        padding: '2px 7px',
                        fontSize: 10,
                        fontWeight: 600,
                        borderRadius: 3,
                        border: `1px solid ${active ? '#2962ff' : '#2a2e39'}`,
                        background: active ? 'rgba(41, 98, 255, 0.18)' : '#1e222d',
                        color: active ? '#d1d4dc' : '#787b86',
                        cursor: 'pointer',
                      }}
                    >
                      {filter}
                    </button>
                  );
                })}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {ECONOMIC_CALENDAR_EVENTS.filter(
                (ev) => calendarImpactFilter === 'All' || ev.impact === 'High'
              ).map((ev) => {
                const impactColor =
                  ev.impact === 'High'
                    ? '#ef5350'
                    : ev.impact === 'Medium'
                      ? '#f59e0b'
                      : '#787b86';
                const impactBg =
                  ev.impact === 'High'
                    ? 'rgba(239, 83, 80, 0.16)'
                    : ev.impact === 'Medium'
                      ? 'rgba(245, 158, 11, 0.16)'
                      : 'rgba(120, 123, 134, 0.16)';
                return (
                  <div
                    key={ev.id}
                    style={{
                      background: '#1e222d',
                      border: '1px solid #2a2e39',
                      borderRadius: 4,
                      padding: '7px 8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <span style={{ fontSize: 10, color: '#787b86' }}>
                        {ev.time} · {ev.currency}
                      </span>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          color: impactColor,
                          background: impactBg,
                          padding: '1px 5px',
                          borderRadius: 3,
                        }}
                      >
                        {ev.impact}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#d1d4dc' }}>
                      {ev.title}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#787b86' }}>
                      <span>
                        Forecast: <strong style={{ color: '#d1d4dc', fontWeight: 500 }}>{ev.forecast}</strong>
                      </span>
                      <span>
                        Prev: <strong style={{ color: '#d1d4dc', fontWeight: 500 }}>{ev.previous}</strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: '#d1d4dc',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                marginBottom: 8,
              }}
            >
              Market News · {activeSymbol}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {getContextualMarketNews(activeSymbol).map((item) => {
                const isExpanded = expandedNewsId === item.id;
                const sentimentColor =
                  item.sentiment === 'Bullish'
                    ? '#26a69a'
                    : item.sentiment === 'Bearish'
                      ? '#ef5350'
                      : '#9ca3af';
                const sentimentBg =
                  item.sentiment === 'Bullish'
                    ? 'rgba(38, 166, 154, 0.16)'
                    : item.sentiment === 'Bearish'
                      ? 'rgba(239, 83, 80, 0.16)'
                      : 'rgba(156, 163, 175, 0.14)';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setExpandedNewsId(isExpanded ? null : item.id)}
                    style={{
                      textAlign: 'left',
                      width: '100%',
                      background: '#1e222d',
                      border: `1px solid ${isExpanded ? '#2962ff' : '#2a2e39'}`,
                      borderRadius: 4,
                      padding: '8px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 600,
                            color: '#d1d4dc',
                            background: '#2a2e39',
                            padding: '1px 5px',
                            borderRadius: 3,
                          }}
                        >
                          {item.source}
                        </span>
                        <span style={{ fontSize: 10, color: '#787b86' }}>{item.timestamp}</span>
                      </div>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          color: sentimentColor,
                          background: sentimentBg,
                          padding: '1px 5px',
                          borderRadius: 3,
                        }}
                      >
                        {item.sentiment}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 500, color: '#d1d4dc', lineHeight: 1.35 }}>
                      {item.headline}
                    </div>
                    {isExpanded && (
                      <div
                        style={{
                          fontSize: 11,
                          color: '#9ca3af',
                          lineHeight: 1.4,
                          paddingTop: 4,
                          borderTop: '1px solid #2a2e39',
                        }}
                      >
                        {item.summary}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
      <div className="watchlist-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
        {isEditing ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, width: '100%' }}>
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') setIsEditing(false);
              }}
              autoFocus
              style={{
                flex: 1,
                minWidth: 0,
                background: '#1e222d',
                color: '#d1d4dc',
                border: '1px solid #2962ff',
                borderRadius: 3,
                padding: '2px 6px',
                fontSize: 12,
                fontWeight: 600,
              }}
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={commitRename}
              title="Save name"
              style={{ background: 'none', border: 'none', color: '#26a69a', cursor: 'pointer', padding: 2 }}
            >
              <Check size={14} />
            </button>
          </div>
        ) : (
          <>
            <select
              value={activeWatchlist.id}
              onChange={(e) => {
                const nextId = e.target.value;
                setActiveId(nextId);
                const nextWl = watchlists.find((w) => w.id === nextId);
                if (nextWl && nextWl.symbols.length > 0 && !nextWl.symbols.includes(activeSymbol)) {
                  onSelectSymbol(nextWl.symbols[0]);
                }
              }}
              aria-label="Select watchlist"
              style={{
                flex: 1,
                minWidth: 0,
                background: '#1e222d',
                color: '#d1d4dc',
                border: '1px solid #2a2e39',
                borderRadius: 3,
                padding: '2px 4px',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {watchlists.map((wl) => (
                <option key={wl.id} value={wl.id}>
                  {wl.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={startRename}
              title="Rename watchlist"
              style={{ background: 'none', border: 'none', color: '#787b86', cursor: 'pointer', padding: 2, display: 'flex' }}
            >
              <Pencil size={13} />
            </button>
            <button
              type="button"
              onClick={handleAddWatchlist}
              title="New watchlist"
              style={{ background: 'none', border: 'none', color: '#787b86', cursor: 'pointer', padding: 2, display: 'flex' }}
            >
              <Plus size={14} />
            </button>
            {watchlists.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteWatchlist}
                title="Delete watchlist"
                style={{ background: 'none', border: 'none', color: '#787b86', cursor: 'pointer', padding: 2, display: 'flex' }}
              >
                <Trash2 size={13} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([JSON.stringify(watchlists, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = 'watchlists-backup.json';
                link.click();
                URL.revokeObjectURL(url);
              }}
              title="Export watchlists"
              aria-label="Export watchlists"
              style={{ background: 'none', border: 'none', color: '#787b86', cursor: 'pointer', padding: 2, display: 'flex' }}
            >
              <Download size={13} />
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".json"
              onChange={handleImportWatchlists}
              style={{ display: 'none' }}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              title="Import watchlists"
              aria-label="Import watchlists"
              style={{ background: 'none', border: 'none', color: '#787b86', cursor: 'pointer', padding: 2, display: 'flex' }}
            >
              <Upload size={13} />
            </button>
            <button
              type="button"
              onClick={() => {
                setWatchlists(DEFAULT_WATCHLISTS);
                setActiveId('wl-all');
              }}
              title="Reset watchlists to defaults"
              aria-label="Reset watchlists"
              style={{ background: 'none', border: 'none', color: '#787b86', cursor: 'pointer', padding: 2, display: 'flex' }}
            >
              <RotateCcw size={13} />
            </button>
            <span
              title={headerLedMeta.title}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '2px 6px',
                borderRadius: 999,
                background: '#1e222d',
                border: '1px solid #2a2e39',
                fontSize: 10,
                fontWeight: 600,
                color: '#d1d4dc',
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  backgroundColor: headerLedMeta.color,
                  boxShadow: headerLedMeta.boxShadow,
                  display: 'inline-block',
                  flexShrink: 0,
                }}
              />
              {headerLedMeta.pillLabel}
            </span>
            {(() => {
              const isCryptoMarket =
                categoryFilter === 'crypto' ||
                (visibleItems.length > 0 &&
                  visibleItems.every((i) => getAssetCategory(i.exchange) === 'crypto'));
              const marketStatusLabel = isCryptoMarket ? '24/7 Crypto' : 'Market Open';
              return (
                <>
                  <span
                    title={`Showing ${visibleItems.length} of ${baseItems.length} symbols`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '2px 5px',
                      borderRadius: 999,
                      background: '#1e222d',
                      border: '1px solid #2a2e39',
                      fontSize: 10,
                      fontWeight: 600,
                      color: '#9598a1',
                      fontVariantNumeric: 'tabular-nums',
                      flexShrink: 0,
                    }}
                  >
                    {visibleItems.length}/{baseItems.length}
                  </span>
                  <span
                    title={
                      isCryptoMarket
                        ? 'Cryptocurrency markets trade 24/7'
                        : 'Equities & FX markets open'
                    }
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '2px 6px',
                      borderRadius: 999,
                      background: isCryptoMarket
                        ? 'rgba(41, 98, 255, 0.14)'
                        : 'rgba(38, 166, 154, 0.14)',
                      border: `1px solid ${
                        isCryptoMarket ? 'rgba(41, 98, 255, 0.35)' : 'rgba(38, 166, 154, 0.35)'
                      }`,
                      fontSize: 10,
                      fontWeight: 600,
                      color: isCryptoMarket ? '#5b9cf6' : '#26a69a',
                      flexShrink: 0,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {marketStatusLabel}
                  </span>
                </>
              );
            })()}
            <div
              role="group"
              aria-label="Watchlist view mode"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                background: '#1e222d',
                border: '1px solid #2a2e39',
                borderRadius: 4,
                padding: 1,
                marginLeft: 2,
              }}
            >
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="List view"
                aria-pressed={viewMode === 'list'}
                style={{
                  background: viewMode === 'list' ? '#2a2e39' : 'transparent',
                  border: 'none',
                  borderRadius: 3,
                  color: viewMode === 'list' ? '#d1d4dc' : '#787b86',
                  cursor: 'pointer',
                  padding: '2px 4px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <List size={13} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('heatmap')}
                title="Heatmap view"
                aria-pressed={viewMode === 'heatmap'}
                style={{
                  background: viewMode === 'heatmap' ? '#2a2e39' : 'transparent',
                  border: 'none',
                  borderRadius: 3,
                  color: viewMode === 'heatmap' ? '#d1d4dc' : '#787b86',
                  cursor: 'pointer',
                  padding: '2px 4px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <LayoutGrid size={13} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('matrix')}
                title="Correlation matrix & screener"
                aria-pressed={viewMode === 'matrix'}
                style={{
                  background: viewMode === 'matrix' ? '#2a2e39' : 'transparent',
                  border: 'none',
                  borderRadius: 3,
                  color: viewMode === 'matrix' ? '#d1d4dc' : '#787b86',
                  cursor: 'pointer',
                  padding: '2px 4px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <Grid3x3 size={13} />
              </button>
            </div>
          </>
        )}
      </div>
      <div style={{ padding: '6px 8px', borderBottom: '1px solid #2a2e39', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2, flex: 1, minWidth: 0 }}>
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'gainers', label: 'Gainers' },
                { key: 'losers', label: 'Losers' },
              ] as const
            ).map((tab) => {
              const isActiveFilter = changeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={isActiveFilter}
                  onClick={() => setChangeFilter(tab.key)}
                  style={{
                    flex: 1,
                    background: isActiveFilter ? '#2a2e39' : 'transparent',
                    border: '1px solid #2a2e39',
                    borderRadius: 4,
                    color: isActiveFilter ? '#d1d4dc' : '#787b86',
                    fontSize: 10,
                    fontWeight: isActiveFilter ? 600 : 500,
                    padding: '2px 4px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <select
            aria-label="Category filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | 'crypto' | 'stocks' | 'forex')}
            style={{
              background: categoryFilter !== 'all' ? 'rgba(41, 98, 255, 0.16)' : '#1e222d',
              border: `1px solid ${categoryFilter !== 'all' ? '#2962ff' : '#2a2e39'}`,
              borderRadius: 4,
              color: categoryFilter !== 'all' ? '#60a5fa' : '#787b86',
              fontSize: 10,
              fontWeight: categoryFilter !== 'all' ? 600 : 500,
              padding: '2px 4px',
              cursor: 'pointer',
              outline: 'none',
            }}
          >
            <option value="all" style={{ background: '#1e222d', color: '#d1d4dc' }}>Category: All</option>
            <option value="crypto" style={{ background: '#1e222d', color: '#d1d4dc' }}>Crypto</option>
            <option value="stocks" style={{ background: '#1e222d', color: '#d1d4dc' }}>Stocks</option>
            <option value="forex" style={{ background: '#1e222d', color: '#d1d4dc' }}>Forex</option>
          </select>
          <select
            aria-label="Rating filter"
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value as 'all' | 'buy' | 'sell')}
            style={{
              background:
                ratingFilter === 'buy'
                  ? 'rgba(38, 166, 154, 0.16)'
                  : ratingFilter === 'sell'
                    ? 'rgba(239, 83, 80, 0.16)'
                    : '#1e222d',
              border: `1px solid ${
                ratingFilter === 'buy' ? '#26a69a' : ratingFilter === 'sell' ? '#ef5350' : '#2a2e39'
              }`,
              borderRadius: 4,
              color: ratingFilter === 'buy' ? '#26a69a' : ratingFilter === 'sell' ? '#ef5350' : '#787b86',
              fontSize: 10,
              fontWeight: ratingFilter !== 'all' ? 600 : 500,
              padding: '2px 4px',
              cursor: 'pointer',
              outline: 'none',
            }}
          >
            <option value="all" style={{ background: '#1e222d', color: '#d1d4dc' }}>Rating: All</option>
            <option value="buy" style={{ background: '#1e222d', color: '#d1d4dc' }}>Buy+</option>
            <option value="sell" style={{ background: '#1e222d', color: '#d1d4dc' }}>Sell</option>
          </select>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, background: '#1e222d', border: '1px solid #2a2e39', borderRadius: 4, padding: '3px 6px' }}>
            <Search size={13} color="#787b86" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && canAddSymbol) {
                  handleAddSymbolToWatchlist(normalizedQuery);
                }
              }}
              placeholder="Filter or add symbol..."
              style={{
                flex: 1,
                minWidth: 0,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#d1d4dc',
                fontSize: 12,
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                title="Clear search"
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#787b86',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={12} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsQuickAddOpen((prev) => !prev)}
            title="Quick add symbol"
            aria-label="Quick add symbol"
            style={{
              background: isQuickAddOpen ? 'rgba(41, 98, 255, 0.18)' : '#1e222d',
              border: `1px solid ${isQuickAddOpen ? '#2962ff' : '#2a2e39'}`,
              borderRadius: 4,
              color: isQuickAddOpen ? '#60a5fa' : '#d1d4dc',
              cursor: 'pointer',
              padding: '4px 6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Plus size={13} />
          </button>
        </div>
        {isQuickAddOpen && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input
              type="text"
              value={quickAddSymbol}
              onChange={(e) => setQuickAddSymbol(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && quickAddSymbol.trim()) {
                  handleAddSymbolToWatchlist(quickAddSymbol);
                }
                if (e.key === 'Escape') {
                  setIsQuickAddOpen(false);
                  setQuickAddSymbol('');
                }
              }}
              placeholder="Symbol (e.g. AAPL)"
              autoFocus
              style={{
                flex: 1,
                minWidth: 0,
                background: '#1e222d',
                color: '#d1d4dc',
                border: '1px solid #2962ff',
                borderRadius: 4,
                padding: '3px 6px',
                fontSize: 12,
                outline: 'none',
              }}
            />
            <button
              type="button"
              onClick={() => handleAddSymbolToWatchlist(quickAddSymbol)}
              disabled={!quickAddSymbol.trim()}
              style={{
                background: quickAddSymbol.trim() ? '#2962ff' : '#1e222d',
                color: quickAddSymbol.trim() ? '#ffffff' : '#787b86',
                border: '1px solid #2a2e39',
                borderRadius: 4,
                padding: '3px 8px',
                fontSize: 11,
                fontWeight: 600,
                cursor: quickAddSymbol.trim() ? 'pointer' : 'default',
              }}
            >
              Add
            </button>
          </div>
        )}
        {canAddSymbol && (
          <button
            type="button"
            onClick={() => handleAddSymbolToWatchlist(normalizedQuery)}
            style={{
              background: 'rgba(41, 98, 255, 0.18)',
              color: '#60a5fa',
              border: '1px solid #2962ff',
              borderRadius: 3,
              padding: '3px 6px',
              fontSize: 11,
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            + Add {normalizedQuery} to {activeWatchlist.name}
          </button>
        )}
      </div>
      <div className="watchlist-columns">
        <button
          type="button"
          onClick={() => handleSort('symbol')}
          style={{
            background: 'none',
            border: 'none',
            color: sortKey === 'symbol' ? '#d1d4dc' : 'inherit',
            font: 'inherit',
            cursor: 'pointer',
            padding: 0,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
          }}
        >
          <span>Symbol</span>
          {sortKey === 'symbol' && (sortDir === 'asc' ? <ArrowUp size={10} /> : <ArrowDown size={10} />)}
        </button>
        <button
          type="button"
          onClick={() => handleSort('price')}
          style={{
            background: 'none',
            border: 'none',
            color: sortKey === 'price' ? '#d1d4dc' : 'inherit',
            font: 'inherit',
            cursor: 'pointer',
            padding: 0,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 3,
          }}
        >
          <span>Last</span>
          {sortKey === 'price' && (sortDir === 'asc' ? <ArrowUp size={10} /> : <ArrowDown size={10} />)}
        </button>
        <button
          type="button"
          onClick={() => handleSort('changePercent')}
          style={{
            background: 'none',
            border: 'none',
            color: sortKey === 'changePercent' ? '#d1d4dc' : 'inherit',
            font: 'inherit',
            cursor: 'pointer',
            padding: 0,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 3,
          }}
        >
          <span>Chg%</span>
          {sortKey === 'changePercent' && (sortDir === 'asc' ? <ArrowUp size={10} /> : <ArrowDown size={10} />)}
        </button>
      </div>
      <div className="watchlist-list">
        {viewMode === 'matrix' ? (
          <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: '#787b86', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Multi-Timeframe Screener
              </div>
              {visibleItems.length === 0 ? (
                <div style={{ fontSize: 11, color: '#787b86', padding: '6px 0' }}>No symbols to display</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {visibleItems.map((item) => {
                    const trends = getTimeframeTrends(priceHistory[item.symbol], item.changePercent);
                    const isActive = item.symbol === activeSymbol;
                    return (
                      <button
                        key={item.symbol}
                        type="button"
                        onClick={() => onSelectSymbol(item.symbol)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          padding: '4px 6px',
                          borderRadius: 4,
                          background: isActive ? 'rgba(41, 98, 255, 0.14)' : '#1e222d',
                          border: isActive ? '1px solid rgba(41, 98, 255, 0.45)' : '1px solid #2a2e39',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <span style={{ fontSize: 11, fontWeight: 600, color: '#d1d4dc', minWidth: 44 }}>
                          {item.symbol}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          {trends.map(({ tf, signal }) => {
                            const color =
                              signal === 'Bull' ? '#26a69a' : signal === 'Bear' ? '#ef5350' : '#9ca3af';
                            const bg =
                              signal === 'Bull'
                                ? 'rgba(38, 166, 154, 0.16)'
                                : signal === 'Bear'
                                  ? 'rgba(239, 83, 80, 0.16)'
                                  : 'rgba(156, 163, 175, 0.12)';
                            return (
                              <span
                                key={tf}
                                title={`${item.symbol} ${tf}: ${signal}`}
                                style={{
                                  fontSize: 9,
                                  fontWeight: 600,
                                  color,
                                  background: bg,
                                  padding: '1px 4px',
                                  borderRadius: 3,
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {tf} {signal}
                              </span>
                            );
                          })}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {visibleItems.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontSize: 10, fontWeight: 600, color: '#787b86', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Correlation Matrix (Pearson)
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `46px repeat(${visibleItems.length}, minmax(34px, 1fr))`,
                      gap: 2,
                      minWidth: 46 + visibleItems.length * 36,
                    }}
                  >
                    <div />
                    {visibleItems.map((col) => (
                      <div
                        key={`col-${col.symbol}`}
                        title={col.symbol}
                        style={{
                          fontSize: 9,
                          fontWeight: 600,
                          color: '#9ca3af',
                          textAlign: 'center',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          padding: '2px 0',
                        }}
                      >
                        {col.symbol}
                      </div>
                    ))}
                    {visibleItems.map((row) => {
                      const rowSeries = getDerivedSeries(
                        priceHistory[row.symbol],
                        row.price,
                        row.changePercent
                      );
                      return (
                        <React.Fragment key={`row-${row.symbol}`}>
                          <button
                            type="button"
                            onClick={() => onSelectSymbol(row.symbol)}
                            title={row.symbol}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              padding: '0 4px 0 0',
                              fontSize: 9,
                              fontWeight: 600,
                              color: row.symbol === activeSymbol ? '#2962ff' : '#9ca3af',
                              textAlign: 'left',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              cursor: 'pointer',
                            }}
                          >
                            {row.symbol}
                          </button>
                          {visibleItems.map((col) => {
                            const corr =
                              row.symbol === col.symbol
                                ? 1
                                : computePearsonCorrelation(
                                    rowSeries,
                                    getDerivedSeries(
                                      priceHistory[col.symbol],
                                      col.price,
                                      col.changePercent
                                    )
                                  );
                            const cellStyle = getCorrelationCellStyle(corr);
                            return (
                              <div
                                key={`${row.symbol}-${col.symbol}`}
                                title={`${row.symbol} vs ${col.symbol}: ${corr.toFixed(2)}`}
                                style={{
                                  background: cellStyle.background,
                                  color: cellStyle.color,
                                  fontSize: 9,
                                  fontWeight: 600,
                                  textAlign: 'center',
                                  padding: '4px 2px',
                                  borderRadius: 3,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {corr.toFixed(2)}
                              </div>
                            );
                          })}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : viewMode === 'heatmap' ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 6,
              padding: 8,
            }}
          >
            {visibleItems.map((item) => {
              const isPositive = item.changePercent > 0;
              const isNeutral = Math.abs(item.changePercent) < 0.005;
              const isActive = item.symbol === activeSymbol;
              const formattedPrice =
                item.price < 10 ? item.price.toFixed(4) : item.price.toFixed(2);
              const signedChange = `${isPositive ? '+' : ''}${item.changePercent.toFixed(2)}%`;

              return (
                <button
                  key={item.symbol}
                  type="button"
                  onClick={() => onSelectSymbol(item.symbol)}
                  style={{
                    background: getHeatmapTileBackground(item.changePercent),
                    border: isActive
                      ? '1px solid #2962ff'
                      : '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: 6,
                    padding: '8px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 3,
                    cursor: 'pointer',
                    textAlign: 'left',
                    minWidth: 0,
                    transition: 'border-color 0.15s ease, filter 0.15s ease',
                  }}
                >
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#f0f3fa',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      width: '100%',
                    }}
                  >
                    {item.symbol}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      color: '#d1d4dc',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formattedPrice}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: isNeutral ? '#9598a1' : isPositive ? '#4dd0e1' : '#ff8a80',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {signedChange}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          visibleItems.map((item) => {
            const isPositive = item.changePercent >= 0;
            const isActive = item.symbol === activeSymbol;
            const tickerLedMeta = STREAM_LED_META[getTickerStreamStatus(item.symbol, item.exchange)];
            const rowSparkPoints = buildSparklinePoints(
              priceHistory[item.symbol],
              item.price,
              item.changePercent,
              36,
              16
            );
            return (
              <button
                key={item.symbol}
                type="button"
                className={`watchlist-row ${isActive ? 'active' : ''}`}
                onClick={() => onSelectSymbol(item.symbol)}
              >
                <div className="wl-symbol-col">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span
                      title={tickerLedMeta.title}
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        backgroundColor: tickerLedMeta.color,
                        boxShadow: tickerLedMeta.boxShadow,
                        flexShrink: 0,
                        display: 'inline-block',
                      }}
                    />
                    <span className="wl-symbol">{item.symbol}</span>
                  </div>
                  <span className="wl-exchange">{item.exchange}</span>
                </div>
                <svg
                  width={36}
                  height={16}
                  viewBox="0 0 36 16"
                  aria-hidden="true"
                  style={{ flexShrink: 0, marginRight: 4 }}
                >
                  <polyline
                    fill="none"
                    stroke={isPositive ? '#26a69a' : '#ef5350'}
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={rowSparkPoints}
                  />
                </svg>
                <span className="wl-price">
                  {item.price < 10 ? item.price.toFixed(4) : item.price.toFixed(2)}
                </span>
                <span
                  className={`wl-change ${isPositive ? 'up' : 'down'}`}
                  style={{
                    background: isPositive ? 'rgba(38, 166, 154, 0.16)' : 'rgba(239, 83, 80, 0.16)',
                    color: isPositive ? '#26a69a' : '#ef5350',
                    borderRadius: 4,
                    padding: '2px 5px',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                >
                  {isPositive ? '+' : ''}
                  {item.changePercent.toFixed(2)}%
                </span>
                <span
                  role="button"
                  title={`Remove ${item.symbol}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveSymbolFromWatchlist(item.symbol);
                  }}
                  style={{ color: '#787b86', marginLeft: 4, fontSize: 13, lineHeight: 1 }}
                >
                  ×
                </span>
              </button>
            );
          })
        )}
      </div>
      {selectedItem && (() => {
        const isUp = selectedItem.changePercent >= 0;
        const accentColor = isUp ? '#26a69a' : '#ef5350';
        const ticks = priceHistory[selectedItem.symbol];
        const series = ticks && ticks.length > 0 ? ticks : [selectedItem.price];
        const minTick = Math.min(...series);
        const maxTick = Math.max(...series);
        const span = maxTick - minTick;
        const sparkPoints =
          series.length <= 1 || span === 0
            ? '0,12 72,12'
            : series
                .map((val, idx) => {
                  const x = (idx / (series.length - 1)) * 72;
                  const y = 22 - ((val - minTick) / span) * 20;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ');

        const rating = getTechnicalRating(selectedItem.changePercent);
        const gaugePct = Math.min(100, Math.max(0, ((selectedItem.changePercent + 4) / 8) * 100));
        const prevClose = selectedItem.price - selectedItem.change;
        const basePad = Math.max(Math.abs(selectedItem.change) * 0.35, selectedItem.price * 0.006);
        const dayLow = Math.max(
          0,
          Math.min(selectedItem.price, prevClose, ...series) - basePad * 0.5
        );
        const dayHigh = Math.max(selectedItem.price, prevClose, ...series) + basePad * 0.5;
        const daySpan = dayHigh - dayLow;
        const dayMarkerPct =
          daySpan > 0
            ? Math.min(100, Math.max(0, ((selectedItem.price - dayLow) / daySpan) * 100))
            : 50;
        const seed = selectedItem.symbol
          .split('')
          .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
        const low52w = selectedItem.price * (0.68 + (seed % 10) * 0.01);
        const high52w = selectedItem.price * (1.22 + (seed % 12) * 0.015);
        const volume =
          (420_000 + (seed % 19) * 185_000) * (1 + Math.min(3, Math.abs(selectedItem.changePercent) * 0.25));
        const spread = selectedItem.price * (selectedItem.price < 10 ? 0.0004 : 0.0005);
        const bid = selectedItem.price - spread / 2;
        const ask = selectedItem.price + spread / 2;

        return (
          <div
            style={{
              borderTop: '1px solid #2a2e39',
              padding: '10px 12px',
              background: '#131722',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              fontSize: 11,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <span style={{ fontWeight: 700, fontSize: 13, color: '#d1d4dc' }}>{selectedItem.symbol}</span>
                <button
                  type="button"
                  onClick={() => handleCopySymbol(selectedItem.symbol)}
                  title={copiedSymbol ? 'Copied!' : 'Copy symbol'}
                  aria-label="Copy symbol"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    padding: '1px 5px',
                    borderRadius: 3,
                    border: '1px solid #2a2e39',
                    background: copiedSymbol ? 'rgba(38, 166, 154, 0.16)' : '#1e222d',
                    color: copiedSymbol ? '#26a69a' : '#787b86',
                    fontSize: 10,
                    cursor: 'pointer',
                    lineHeight: 1.3,
                  }}
                >
                  {copiedSymbol ? <Check size={10} /> : <Copy size={10} />}
                  {copiedSymbol && <span>Copied!</span>}
                </button>
                <span
                  style={{
                    fontSize: 10,
                    color: '#787b86',
                    background: '#1e222d',
                    border: '1px solid #2a2e39',
                    borderRadius: 3,
                    padding: '1px 4px',
                  }}
                >
                  {selectedItem.exchange}
                </span>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    color: rating.color,
                    background: rating.bg,
                    borderRadius: 3,
                    padding: '1px 5px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {rating.label}
                </span>
              </div>
              <span
                style={{
                  fontWeight: 600,
                  color: accentColor,
                  background: isUp ? 'rgba(38, 166, 154, 0.16)' : 'rgba(239, 83, 80, 0.16)',
                  borderRadius: 4,
                  padding: '2px 6px',
                  fontSize: 11,
                }}
              >
                {selectedItem.change >= 0 ? '+' : ''}
                {formatDetailPrice(selectedItem.change)} (
                {isUp ? '+' : ''}
                {selectedItem.changePercent.toFixed(2)}%)
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ color: '#787b86', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1, minWidth: 0 }}>
                {selectedItem.name}
              </div>
              <svg
                width={72}
                height={24}
                viewBox="0 0 72 24"
                aria-label={`${selectedItem.symbol} price sparkline`}
                style={{ flexShrink: 0 }}
              >
                <polyline
                  fill="none"
                  stroke={accentColor}
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={sparkPoints}
                />
              </svg>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, paddingTop: 2 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#787b86' }}>
                <span>{formatDetailPrice(dayLow)}</span>
                <span>Day Range</span>
                <span>{formatDetailPrice(dayHigh)}</span>
              </div>
              <div
                style={{
                  position: 'relative',
                  height: 4,
                  background: '#2a2e39',
                  borderRadius: 2,
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: `${dayMarkerPct.toFixed(1)}%`,
                    background: accentColor,
                    borderRadius: 2,
                    opacity: 0.45,
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    left: `${dayMarkerPct.toFixed(1)}%`,
                    top: -2,
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: '#d1d4dc',
                    border: `1.5px solid ${accentColor}`,
                    transform: 'translateX(-50%)',
                  }}
                />
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, paddingTop: 2 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#787b86' }}>
                <span style={{ color: '#ef5350' }}>Strong Sell</span>
                <span>Technicals</span>
                <span style={{ color: '#26a69a' }}>Strong Buy</span>
              </div>
              <div
                role="meter"
                aria-label="Technical rating"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(gaugePct)}
                aria-valuetext={rating.label}
                style={{
                  position: 'relative',
                  height: 5,
                  borderRadius: 3,
                  background:
                    'linear-gradient(90deg, rgba(239, 83, 80, 0.75) 0%, rgba(245, 158, 11, 0.65) 32%, rgba(156, 163, 175, 0.55) 50%, rgba(52, 211, 153, 0.65) 68%, rgba(38, 166, 154, 0.8) 100%)',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: `${gaugePct.toFixed(1)}%`,
                    top: -2,
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    background: rating.color,
                    border: '1.5px solid #131722',
                    boxShadow: '0 0 0 1px rgba(209, 212, 220, 0.35)',
                    transform: 'translateX(-50%)',
                  }}
                />
              </div>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '4px 8px',
                paddingTop: 4,
                borderTop: '1px solid #1e222d',
                color: '#787b86',
              }}
            >
              <div>
                <span>Last: </span>
                <span style={{ color: '#d1d4dc', fontWeight: 500 }}>
                  {formatDetailPrice(selectedItem.price)}
                </span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span>Volume: </span>
                <span style={{ color: '#d1d4dc', fontWeight: 500 }}>
                  {formatCompactVolume(volume)}
                </span>
              </div>
              <div>
                <span>52W: </span>
                <span style={{ color: '#d1d4dc', fontWeight: 500 }}>
                  {formatDetailPrice(low52w)}–{formatDetailPrice(high52w)}
                </span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span>Bid/Ask: </span>
                <span style={{ color: '#d1d4dc', fontWeight: 500 }}>
                  {formatDetailPrice(bid)}/{formatDetailPrice(ask)}
                </span>
              </div>
            </div>
          </div>
        );
      })()}
      <PaperTradingPanel
        activeSymbol={activeSymbol}
        currentPrice={items.find((item) => item.symbol === activeSymbol)?.price ?? 0}
        items={items}
      />
        </>
      )}
    </aside>
  );
});
