import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Plus, Search, X } from 'lucide-react';
import type { SymbolInfo } from '../../data/types';
import { selectActiveWatchlist, useWatchlistStore } from '../../store';
import {
  marketDataFacade,
  normalizeCryptoSymbol,
  POPULAR_CRYPTO_SYMBOLS,
  sharedSocketManager,
} from '../chart/marketDataRuntime';

export interface WatchlistSidebarProps {
  activeSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onCollapse?: () => void;
  /** Optional width override (e.g. full width inside mobile drawer). */
  width?: number | string;
}

interface PriceEntry {
  price: number;
  prevPrice: number | null;
}

function formatPrice(p: number): string {
  if (p >= 1000) return p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (p >= 1) return p.toFixed(2);
  return p.toFixed(4);
}

/** Right sidebar displaying watchlist symbols with live SocketManager/REST quotes and symbol search. */
export function WatchlistSidebar({
  activeSymbol,
  onSelectSymbol,
  onCollapse,
  width = 250,
}: WatchlistSidebarProps) {
  const watchlist = useWatchlistStore(selectActiveWatchlist);
  const addSymbol = useWatchlistStore((s) => s.addSymbol);
  const removeSymbol = useWatchlistStore((s) => s.removeSymbol);

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<readonly SymbolInfo[]>([]);
  const [prices, setPrices] = useState<Record<string, PriceEntry>>({});

  const symbols = useMemo(
    () => (watchlist?.symbols ?? []).map(normalizeCryptoSymbol),
    [watchlist],
  );
  const activeNormalized = normalizeCryptoSymbol(activeSymbol);

  // Subscribe to live ticks + fetch initial REST quotes for all watchlist symbols.
  useEffect(() => {
    if (symbols.length === 0) return;
    const abortCtrl = new AbortController();
    const unsubs: Array<() => void> = [];

    for (const sym of symbols) {
      void marketDataFacade
        .getQuote(sym, abortCtrl.signal)
        .then((q) => {
          setPrices((prev) => ({
            ...prev,
            [sym]: { price: q.price, prevPrice: prev[sym]?.price ?? null },
          }));
        })
        .catch(() => {
          // Non-fatal: websocket may still supply ticks
        });

      const unsub = sharedSocketManager.subscribe(sym, (tick) => {
        setPrices((prev) => {
          const existing = prev[sym];
          return {
            ...prev,
            [sym]: { price: tick.price, prevPrice: existing ? existing.price : null },
          };
        });
      });
      unsubs.push(unsub);
    }

    return () => {
      abortCtrl.abort();
      unsubs.forEach((u) => u());
    };
  }, [symbols]);

  // Debounced symbol search.
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;
    const abortCtrl = new AbortController();
    const timer = setTimeout(() => {
      void marketDataFacade
        .search(trimmed, abortCtrl.signal)
        .then((res) => setSearchResults(res))
        .catch(() => {
          const q = trimmed.toLowerCase();
          setSearchResults(
            POPULAR_CRYPTO_SYMBOLS.filter(
              (item) =>
                item.symbol.toLowerCase().includes(q) || item.name.toLowerCase().includes(q),
            ),
          );
        });
    }, 180);

    return () => {
      clearTimeout(timer);
      abortCtrl.abort();
    };
  }, [query]);

  const handleAdd = (raw: string) => {
    const normalized = normalizeCryptoSymbol(raw);
    if (!normalized) return;
    void addSymbol(normalized);
    onSelectSymbol(normalized);
    setQuery('');
    setSearchResults([]);
  };

  const trimmedQuery = query.trim();

  return (
    <aside
      aria-label="Watchlist"
      style={{
        width,
        height: '100%',
        background: '#1e222d',
        borderLeft: '1px solid #2a2e39',
        display: 'flex',
        flexDirection: 'column',
        color: '#d1d4dc',
        fontSize: 12,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          padding: '9px 10px',
          borderBottom: '1px solid #2a2e39',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontWeight: 600,
        }}
      >
        <span>{watchlist?.name ?? 'Watchlist'}</span>
        {onCollapse && (
          <button
            type="button"
            aria-label="Collapse watchlist"
            title="Hide watchlist"
            onClick={onCollapse}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#868d9d',
              cursor: 'pointer',
              padding: 2,
              display: 'inline-flex',
            }}
          >
            <ChevronRight size={15} />
          </button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmedQuery) handleAdd(trimmedQuery);
        }}
        style={{ padding: 8, borderBottom: '1px solid #2a2e39', position: 'relative' }}
      >
        <Search
          size={13}
          style={{
            position: 'absolute',
            left: 16,
            top: '50%',
            transform: 'translateY(-50%)',
            color: '#868d9d',
          }}
        />
        <input
          type="text"
          aria-label="Search or add symbol"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Add symbol (e.g. SOL-USD)…"
          style={{
            width: '100%',
            background: '#131722',
            border: '1px solid #2a2e39',
            borderRadius: 5,
            color: '#d1d4dc',
            padding: '6px 26px 6px 26px',
            fontSize: 12,
          }}
        />
        {trimmedQuery && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              setSearchResults([]);
            }}
            style={{
              position: 'absolute',
              right: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'transparent',
              border: 'none',
              color: '#868d9d',
              cursor: 'pointer',
              padding: 2,
            }}
          >
            <X size={13} />
          </button>
        )}
      </form>

      {trimmedQuery && (
        <div
          style={{
            borderBottom: '1px solid #2a2e39',
            background: '#161a25',
            maxHeight: 160,
            overflowY: 'auto',
          }}
        >
          {searchResults.map((item) => (
            <button
              key={item.symbol}
              type="button"
              onClick={() => handleAdd(item.symbol)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '6px 10px',
                background: 'transparent',
                border: 'none',
                color: '#d1d4dc',
                cursor: 'pointer',
                textAlign: 'left',
                fontSize: 12,
              }}
            >
              <span>
                <strong>{item.symbol}</strong>{' '}
                <span style={{ color: '#868d9d', fontSize: 11 }}>{item.name}</span>
              </span>
              <Plus size={13} color="#5b9cf6" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleAdd(trimmedQuery)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 10px',
              background: 'rgba(41, 98, 255, 0.12)',
              border: 'none',
              color: '#5b9cf6',
              cursor: 'pointer',
              fontSize: 12,
            }}
          >
            <span>Add &ldquo;{normalizeCryptoSymbol(trimmedQuery)}&rdquo;</span>
            <Plus size={13} />
          </button>
        </div>
      )}

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {symbols.length === 0 ? (
          <div style={{ padding: 16, textAlign: 'center', color: '#787b86' }}>
            Watchlist is empty. Add a symbol above.
          </div>
        ) : (
          symbols.map((sym) => {
            const entry = prices[sym];
            const isSelected = sym === activeNormalized;
            const deltaColor =
              entry && entry.prevPrice !== null
                ? entry.price > entry.prevPrice
                  ? '#26a69a'
                  : entry.price < entry.prevPrice
                    ? '#ef5350'
                    : '#d1d4dc'
                : '#d1d4dc';

            return (
              <div
                key={sym}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '7px 10px',
                  borderBottom: '1px solid rgba(42, 46, 57, 0.5)',
                  background: isSelected ? 'rgba(41, 98, 255, 0.16)' : 'transparent',
                }}
              >
                <button
                  type="button"
                  onClick={() => onSelectSymbol(sym)}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: 'transparent',
                    border: 'none',
                    color: '#e0e3eb',
                    cursor: 'pointer',
                    padding: 0,
                    fontSize: 12,
                    minWidth: 0,
                  }}
                >
                  <span style={{ fontWeight: isSelected ? 700 : 500 }}>{sym}</span>
                  <span style={{ color: deltaColor, fontVariantNumeric: 'tabular-nums' }}>
                    {entry ? formatPrice(entry.price) : '—'}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${sym}`}
                  title={`Remove ${sym}`}
                  onClick={() => void removeSymbol(sym)}
                  style={{
                    marginLeft: 6,
                    background: 'transparent',
                    border: 'none',
                    color: '#6b7280',
                    cursor: 'pointer',
                    padding: 2,
                    display: 'inline-flex',
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
