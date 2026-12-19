import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { WatchlistItem } from '../types/market';
import { PaperTradingPanel } from './PaperTradingPanel';
import { ResizeHandle, useResizablePane } from './ui';
import { NewsCalendarPanel } from './watchlist/NewsCalendarPanel';
import { HIGH_IMPACT_EVENT_COUNT } from './watchlist/newsCalendarData';
import { ScreenerTable } from './watchlist/ScreenerTable';
import { SymbolDetailCard } from './watchlist/SymbolDetailCard';
import { useCoinbaseTickerStream } from './watchlist/useCoinbaseTickerStream';
import { WatchlistFilters } from './watchlist/WatchlistFilters';
import { WatchlistHeader } from './watchlist/WatchlistHeader';
import {
  WatchlistHeatmapView,
  WatchlistListView,
  WatchlistMatrixView,
} from './watchlist/WatchlistViews';
import {
  DEFAULT_SIDEBAR_WIDTH,
  DEFAULT_WATCHLISTS,
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  SIDEBAR_TAB_STORAGE_KEY,
  SIDEBAR_WIDTH_STORAGE_KEY,
  VIEW_MODE_STORAGE_KEY,
  WATCHLISTS_STORAGE_KEY,
  getAssetCategory,
  getTechnicalRating,
  type CategoryFilter,
  type ChangeFilter,
  type RatingFilter,
  type SavedWatchlist,
  type SidebarTab,
  type SortKey,
  type WatchlistViewMode,
} from './watchlist/watchlistUtils';

interface WatchlistSidebarProps {
  items: WatchlistItem[];
  activeSymbol: string;
  onSelectSymbol: (symbol: string) => void;
}

export const WatchlistSidebar: React.FC<WatchlistSidebarProps> = React.memo(
  ({ items, activeSymbol, onSelectSymbol }) => {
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
    const [searchQuery, setSearchQuery] = useState('');
    const [sortKey, setSortKey] = useState<SortKey>('default');
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
    const [changeFilter, setChangeFilter] = useState<ChangeFilter>('all');
    const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
    const [ratingFilter, setRatingFilter] = useState<RatingFilter>('all');
    const [viewMode, setViewMode] = useState<WatchlistViewMode>(() => {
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

    const { size: width, isResizing, onMouseDown: handleResizeMouseDown } = useResizablePane({
      storageKey: SIDEBAR_WIDTH_STORAGE_KEY,
      defaultSize: DEFAULT_SIDEBAR_WIDTH,
      minSize: MIN_SIDEBAR_WIDTH,
      maxSize: MAX_SIDEBAR_WIDTH,
      growDirection: 'left',
    });

    const { streamPrices, priceHistory, headerStreamStatus, getTickerStreamStatus } =
      useCoinbaseTickerStream(items);

    useEffect(() => {
      try {
        localStorage.setItem(WATCHLISTS_STORAGE_KEY, JSON.stringify(watchlists));
      } catch {
        // Ignore storage errors
      }
    }, [watchlists]);

    useEffect(() => {
      try {
        localStorage.setItem(SIDEBAR_TAB_STORAGE_KEY, sidebarTab);
      } catch {
        // Ignore storage errors
      }
    }, [sidebarTab]);

    useEffect(() => {
      try {
        localStorage.setItem(VIEW_MODE_STORAGE_KEY, viewMode);
      } catch {
        // Ignore storage errors
      }
    }, [viewMode]);

    const activeWatchlist = watchlists.find((w) => w.id === activeId) ?? watchlists[0];
    const activeSymbols =
      activeWatchlist.id === 'wl-all' && activeWatchlist.symbols.length === 0
        ? items.map((i) => i.symbol)
        : activeWatchlist.symbols;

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
        }),
      );
      setSearchQuery('');
      onSelectSymbol(normalized);
    };

    const handleRemoveSymbolFromWatchlist = (sym: string) => {
      setWatchlists((prev) =>
        prev.map((w) => {
          if (w.id !== activeWatchlist.id) return w;
          const currentSymbols =
            w.id === 'wl-all' && w.symbols.length === 0 ? items.map((i) => i.symbol) : w.symbols;
          return { ...w, symbols: currentSymbols.filter((s) => s !== sym) };
        }),
      );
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

    const normalizedQuery = searchQuery.trim().toUpperCase();
    const baseItems = (
      activeSymbols.length > 0
        ? activeSymbols.map(
            (sym) =>
              items.find((i) => i.symbol === sym) ?? {
                symbol: sym,
                name: sym,
                exchange: 'COINBASE',
                price: 0,
                change: 0,
                changePercent: 0,
              },
          )
        : items
    ).map((item) => {
      const stream = streamPrices[item.symbol];
      if (!stream) return item;
      const nextChangePercent = stream.changePercent ?? item.changePercent;
      const nextChange =
        stream.changePercent !== undefined
          ? (stream.price * nextChangePercent) / 100
          : item.change;
      return { ...item, price: stream.price, change: nextChange, changePercent: nextChangePercent };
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
        const label = getTechnicalRating(i.changePercent).label;
        if (ratingFilter === 'buy' && label !== 'Buy' && label !== 'Strong Buy') return false;
        if (ratingFilter === 'sell' && label !== 'Sell') return false;
      }
      if (changeFilter === 'gainers') return i.changePercent > 0;
      if (changeFilter === 'losers') return i.changePercent < 0;
      return true;
    });

    const visibleItems = (() => {
      if (sortKey === 'default') return filteredItems;
      const sorted = [...filteredItems].sort((a, b) =>
        sortKey === 'symbol' ? a.symbol.localeCompare(b.symbol) : a[sortKey] - b[sortKey],
      );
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

    const selectedItem =
      items.find((i) => i.symbol === activeSymbol) ??
      baseItems.find((i) => i.symbol === activeSymbol) ??
      visibleItems[0];

    const canAddSymbol = normalizedQuery.length >= 2 && !activeSymbols.includes(normalizedQuery);

    return (
      <aside className="watchlist-sidebar" style={{ width, minWidth: width, position: 'relative' }}>
        <ResizeHandle
          ariaLabel="Resize watchlist sidebar"
          isResizing={isResizing}
          onMouseDown={handleResizeMouseDown}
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
                label:
                  HIGH_IMPACT_EVENT_COUNT > 0
                    ? `News & Cal (${HIGH_IMPACT_EVENT_COUNT})`
                    : 'News & Cal',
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
          <ScreenerTable
            title={`${activeWatchlist.name} Screener`}
            items={baseItems}
            streamPrices={streamPrices}
            activeSymbol={activeSymbol}
            onSelectSymbol={onSelectSymbol}
          />
        ) : sidebarTab === 'news' ? (
          <NewsCalendarPanel activeSymbol={activeSymbol} />
        ) : (
          <>
            <WatchlistHeader
              watchlists={watchlists}
              activeWatchlist={activeWatchlist}
              activeSymbol={activeSymbol}
              visibleItems={visibleItems}
              baseCount={baseItems.length}
              categoryFilter={categoryFilter}
              headerStreamStatus={headerStreamStatus}
              viewMode={viewMode}
              onSelectWatchlist={setActiveId}
              onSelectSymbol={onSelectSymbol}
              onRenameWatchlist={(id, name) =>
                setWatchlists((prev) => prev.map((w) => (w.id === id ? { ...w, name } : w)))
              }
              onAddWatchlist={(name) => {
                const nextId = `wl-${Date.now()}`;
                setWatchlists((prev) => [
                  ...prev,
                  { id: nextId, name, symbols: items.map((i) => i.symbol) },
                ]);
                setActiveId(nextId);
              }}
              onDeleteWatchlist={(id) => {
                if (watchlists.length <= 1) return;
                setWatchlists((prev) => {
                  const remaining = prev.filter((w) => w.id !== id);
                  setActiveId(remaining[0].id);
                  return remaining;
                });
              }}
              onReplaceWatchlists={(lists, nextActiveId) => {
                setWatchlists(lists);
                setActiveId(nextActiveId);
              }}
              onViewModeChange={setViewMode}
            />

            <WatchlistFilters
              activeWatchlistName={activeWatchlist.name}
              searchQuery={searchQuery}
              canAddSymbol={canAddSymbol}
              normalizedQuery={normalizedQuery}
              changeFilter={changeFilter}
              categoryFilter={categoryFilter}
              ratingFilter={ratingFilter}
              onSearchChange={setSearchQuery}
              onChangeFilter={setChangeFilter}
              onCategoryFilter={setCategoryFilter}
              onRatingFilter={setRatingFilter}
              onAddSymbol={handleAddSymbolToWatchlist}
            />

            <div className="watchlist-columns">
              {(
                [
                  { key: 'symbol', label: 'Symbol', alignRight: false },
                  { key: 'price', label: 'Last', alignRight: true },
                  { key: 'changePercent', label: 'Chg%', alignRight: true },
                ] as const
              ).map(({ key, label, alignRight }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSort(key)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: sortKey === key ? '#d1d4dc' : 'inherit',
                    font: 'inherit',
                    cursor: 'pointer',
                    padding: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: alignRight ? 'flex-end' : 'flex-start',
                    gap: 3,
                  }}
                >
                  <span>{label}</span>
                  {sortKey === key &&
                    (sortDir === 'asc' ? <ArrowUp size={10} /> : <ArrowDown size={10} />)}
                </button>
              ))}
            </div>

            <div className="watchlist-list">
              {viewMode === 'matrix' ? (
                <WatchlistMatrixView
                  items={visibleItems}
                  activeSymbol={activeSymbol}
                  priceHistory={priceHistory}
                  onSelectSymbol={onSelectSymbol}
                />
              ) : viewMode === 'heatmap' ? (
                <WatchlistHeatmapView
                  items={visibleItems}
                  activeSymbol={activeSymbol}
                  priceHistory={priceHistory}
                  onSelectSymbol={onSelectSymbol}
                />
              ) : (
                <WatchlistListView
                  items={visibleItems}
                  activeSymbol={activeSymbol}
                  priceHistory={priceHistory}
                  getTickerStreamStatus={getTickerStreamStatus}
                  onSelectSymbol={onSelectSymbol}
                  onRemoveSymbol={handleRemoveSymbolFromWatchlist}
                />
              )}
            </div>

            {selectedItem && (
              <SymbolDetailCard item={selectedItem} ticks={priceHistory[selectedItem.symbol]} />
            )}

            <PaperTradingPanel
              activeSymbol={activeSymbol}
              currentPrice={items.find((item) => item.symbol === activeSymbol)?.price ?? 0}
              items={items}
            />
          </>
        )}
      </aside>
    );
  },
);
