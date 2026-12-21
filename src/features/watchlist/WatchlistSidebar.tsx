import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  List,
  Newspaper,
  Plus,
  Search,
  Star,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  Button,
  ContextMenu,
  Input,
  ResizeHandle,
  ScrollArea,
  SectionHeading,
  useResizablePane,
} from '../../components/ui';
import { NewsCalendarPanel } from '../../components/watchlist/NewsCalendarPanel';
import { ScreenerTable } from '../../components/watchlist/ScreenerTable';
import { SymbolDetailCard } from '../../components/watchlist/SymbolDetailCard';
import type { StreamPriceEntry } from '../../components/watchlist/watchlistUtils';
import type { WatchlistItem } from '../../types/market';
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

function shortBadge(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || 'WL';
}

type RightPanelView = 'watchlist' | 'screener' | 'news';

const SIDEBAR_WIDTH_KEY = 'munkycharts_v2_right_sidebar_width';

const FAVORITE_COLORS = [
  '#2962ff', '#5b9cf6', '#00bcd4', '#26a69a',
  '#4caf50', '#8bc34a', '#cddc39', '#ffeb3b',
  '#f59e0b', '#ff9800', '#ff5722', '#ef5350',
  '#e91e63', '#ab47bc', '#7e57c2', '#78909c',
] as const;

const DEFAULT_FAV_COLOR = '#2962ff';

const FAVORITE_EMOJIS = [
  '🚀', '🔥', '⭐', '💎', '📈', '📉',
  '🪙', '💰', '⚡', '🎯', '🛡️', '👀',
] as const;

/** Clean V2 right sidebar displaying watchlist, screener, and news with resize gutter, dropdown switcher, and favorites. */
export function WatchlistSidebar({
  activeSymbol,
  onSelectSymbol,
  onCollapse,
  width: widthOverride,
}: WatchlistSidebarProps) {
  const lists = useWatchlistStore((s) => s.lists);
  const watchlist = useWatchlistStore(selectActiveWatchlist);
  const setActiveWatchlist = useWatchlistStore((s) => s.setActiveWatchlist);
  const createWatchlist = useWatchlistStore((s) => s.createWatchlist);
  const toggleFavorite = useWatchlistStore((s) => s.toggleFavorite);
  const setFavoriteColor = useWatchlistStore((s) => s.setFavoriteColor);
  const setFavoriteEmoji = useWatchlistStore((s) => s.setFavoriteEmoji);
  const deleteWatchlist = useWatchlistStore((s) => s.deleteWatchlist);
  const addSymbol = useWatchlistStore((s) => s.addSymbol);
  const removeSymbol = useWatchlistStore((s) => s.removeSymbol);
  const insertSectionBefore = useWatchlistStore((s) => s.insertSectionBefore);
  const renameSection = useWatchlistStore((s) => s.renameSection);
  const removeSection = useWatchlistStore((s) => s.removeSection);

  const [panelView, setPanelView] = useState<RightPanelView>('watchlist');
  const [menuOpen, setMenuOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [creatingList, setCreatingList] = useState(false);
  const [selectedDetailSymbol, setSelectedDetailSymbol] = useState<string | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [editingSectionIndex, setEditingSectionIndex] = useState<number | null>(null);
  const [draftSectionName, setDraftSectionName] = useState('');
  const [rowMenu, setRowMenu] = useState<{
    x: number;
    y: number;
    index: number;
    raw: string;
    isSection: boolean;
  } | null>(null);
  const [colorMenu, setColorMenu] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const colorMenuRef = useRef<HTMLDivElement | null>(null);

  const { size: resizedWidth, isResizing, onMouseDown: handleResizeMouseDown } = useResizablePane({
    storageKey: SIDEBAR_WIDTH_KEY,
    defaultSize: 260,
    minSize: 200,
    maxSize: 520,
    growDirection: 'left',
  });

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<readonly SymbolInfo[]>([]);
  const [prices, setPrices] = useState<Record<string, PriceEntry>>({});

  const rawEntries = useMemo(() => watchlist?.symbols ?? [], [watchlist]);
  const symbols = useMemo(
    () =>
      rawEntries
        .filter((entry) => !entry.startsWith('###'))
        .map(normalizeCryptoSymbol),
    [rawEntries],
  );
  const favorites = useMemo(() => lists.filter((w) => w.favorite), [lists]);
  const activeNormalized = normalizeCryptoSymbol(activeSymbol);

  useEffect(() => {
    if (!colorMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (colorMenuRef.current && !colorMenuRef.current.contains(e.target as Node)) {
        setColorMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setColorMenu(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [colorMenu]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setCreatingList(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
        setCreatingList(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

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

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newListName.trim();
    if (!name) return;
    void createWatchlist(name);
    setNewListName('');
    setCreatingList(false);
    setMenuOpen(false);
  };

  const trimmedQuery = query.trim();
  const effectiveWidth = widthOverride ?? resizedWidth;

  const screenerItems = useMemo<WatchlistItem[]>(
    () =>
      symbols.map((sym) => {
        const entry = prices[sym];
        const price = entry?.price ?? 0;
        const prev = entry?.prevPrice ?? null;
        const change = prev !== null && prev > 0 ? price - prev : 0;
        const changePercent = prev !== null && prev > 0 ? ((price - prev) / prev) * 100 : 0;
        return { symbol: sym, name: sym, exchange: 'COINBASE', price, change, changePercent };
      }),
    [symbols, prices],
  );

  const streamPrices = useMemo<Record<string, StreamPriceEntry>>(() => {
    const out: Record<string, StreamPriceEntry> = {};
    for (const [sym, entry] of Object.entries(prices)) {
      const changePercent =
        entry.prevPrice !== null && entry.prevPrice > 0
          ? ((entry.price - entry.prevPrice) / entry.prevPrice) * 100
          : undefined;
      out[sym] = { price: entry.price, changePercent, lastTickAt: 0 };
    }
    return out;
  }, [prices]);

  return (
    <aside
      aria-label="Watchlist"
      style={{ width: effectiveWidth }}
      className="relative flex h-full shrink-0 flex-col border-l border-[#2a2e39] bg-[#1e222d] text-xs text-[#d1d4dc]"
    >
      {widthOverride === undefined && (
        <ResizeHandle
          ariaLabel="Resize right sidebar"
          isResizing={isResizing}
          onMouseDown={handleResizeMouseDown}
        />
      )}
      <div className="flex items-center justify-between gap-1.5 border-b border-[#2a2e39] px-2.5 py-2">
        {panelView === 'watchlist' ? (
          <div ref={menuRef} className="relative min-w-0 flex-1">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Select watchlist"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex w-full cursor-pointer items-center justify-between gap-1 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-left text-xs font-semibold text-[#f0f3fa] hover:border-[#2a2e39] hover:bg-[#131722]"
            >
              <span className="truncate">{watchlist?.name ?? 'Watchlist'}</span>
              <ChevronDown
                size={14}
                className={`shrink-0 text-[#868d9d] transition-transform ${menuOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Watchlists"
                className="absolute left-0 top-[calc(100%+4px)] z-50 flex w-[220px] flex-col gap-0.5 rounded-md border border-[#2a2e39] bg-[#1e222d] p-1.5 shadow-2xl"
              >
                <SectionHeading className="px-2 py-0.5">Watchlists</SectionHeading>
                {lists.map((wl) => {
                  const isActive = wl.id === watchlist?.id;
                  return (
                    <div
                      key={wl.id}
                      role="menuitem"
                      onClick={() => {
                        void setActiveWatchlist(wl.id);
                        setMenuOpen(false);
                      }}
                      className={`flex cursor-pointer items-center justify-between gap-1.5 rounded px-2 py-1.5 text-xs ${
                        isActive
                          ? 'bg-[#2962ff]/20 font-semibold text-[#f0f3fa]'
                          : 'text-[#d1d4dc] hover:bg-[#2a2e39]'
                      }`}
                    >
                      <span className="min-w-0 flex-1 truncate">{wl.name}</span>
                      <span className="flex shrink-0 items-center gap-0.5">
                        {isActive && <Check size={12} className="text-[#5b9cf6]" />}
                        <Button
                          variant="icon"
                          title={wl.favorite ? 'Remove from favorites' : 'Favorite watchlist'}
                          aria-label={wl.favorite ? `Unstar ${wl.name}` : `Star ${wl.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            void toggleFavorite(wl.id);
                          }}
                          className={`p-0.5 ${wl.favorite ? 'text-[#f59e0b]' : ''}`}
                        >
                          <Star size={12} fill={wl.favorite ? '#f59e0b' : 'none'} />
                        </Button>
                        {lists.length > 1 && (
                          <Button
                            variant="icon"
                            title={`Delete ${wl.name}`}
                            aria-label={`Delete ${wl.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void deleteWatchlist(wl.id);
                            }}
                            className="p-0.5 hover:text-[#ef5350]"
                          >
                            <Trash2 size={12} />
                          </Button>
                        )}
                      </span>
                    </div>
                  );
                })}

                <div role="separator" className="my-1 h-px bg-[#2a2e39]" />

                {creatingList ? (
                  <form onSubmit={handleCreateList} className="flex items-center gap-1 px-1">
                    <Input
                      autoFocus
                      type="text"
                      value={newListName}
                      onChange={(e) => setNewListName(e.target.value)}
                      placeholder="Watchlist name…"
                      aria-label="New watchlist name"
                      className="min-w-0 flex-1 py-1"
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={!newListName.trim()}
                      className="px-2 py-1 text-[11px]"
                    >
                      Add
                    </Button>
                  </form>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setCreatingList(true)}
                    className="flex w-full cursor-pointer items-center gap-1.5 rounded border border-dashed border-[#363a45] bg-transparent px-2 py-1.5 text-left text-xs font-medium text-[#5b9cf6] hover:bg-[#2962ff]/10"
                  >
                    <Plus size={12} />
                    <span>New Watchlist</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <span className="min-w-0 flex-1 truncate px-1.5 py-0.5 text-xs font-semibold text-[#f0f3fa]">
            {panelView === 'screener' ? 'Watchlist Screener' : 'Economic Calendar'}
          </span>
        )}

        {onCollapse && (
          <Button
            variant="icon"
            aria-label="Collapse sidebar"
            title="Hide sidebar"
            onClick={onCollapse}
            className="shrink-0 p-0.5"
          >
            <ChevronRight size={15} />
          </Button>
        )}
      </div>

      {panelView === 'watchlist' && favorites.length > 0 && (
        <div
          role="group"
          aria-label="Favorite watchlists"
          className="flex flex-wrap items-center gap-1 border-b border-[#2a2e39] px-2 py-1.5"
        >
          {favorites.map((wl) => {
            const isActive = wl.id === watchlist?.id;
            const pillColor = wl.favoriteColor ?? DEFAULT_FAV_COLOR;
            return (
              <button
                key={wl.id}
                type="button"
                title={`${wl.name} (right-click for color)`}
                aria-label={`Favorite watchlist: ${wl.name}`}
                aria-pressed={isActive}
                onClick={() => void setActiveWatchlist(wl.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setColorMenu({ id: wl.id, x: e.clientX, y: e.clientY });
                }}
                style={{
                  backgroundColor: isActive ? `${pillColor}40` : `${pillColor}22`,
                  borderColor: isActive ? pillColor : `${pillColor}66`,
                  color: isActive ? '#f8fafc' : '#e2e8f0',
                }}
                className="inline-flex cursor-pointer items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide transition-colors hover:brightness-125"
              >
                {wl.favoriteEmoji ? <span className="text-[11px] leading-none">{wl.favoriteEmoji}</span> : shortBadge(wl.name)}
              </button>
            );
          })}
        </div>
      )}

      {colorMenu && (
        <div
          ref={colorMenuRef}
          role="menu"
          aria-label="Favorite pill color"
          style={{
            left: Math.max(8, Math.min(colorMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 160)),
            top: Math.max(8, Math.min(colorMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 245)),
          }}
          className="fixed z-[9999] flex flex-col gap-2 rounded-md border border-[#2a2e39] bg-[#1e222d] p-2 shadow-2xl"
        >
          <SectionHeading className="text-[9px]">Pill Color</SectionHeading>
          <div className="grid grid-cols-4 gap-1.5">
            {FAVORITE_COLORS.map((hex) => {
              const current = lists.find((w) => w.id === colorMenu.id)?.favoriteColor ?? DEFAULT_FAV_COLOR;
              const selected = current === hex;
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Color ${hex}`}
                  onClick={() => {
                    void setFavoriteColor(colorMenu.id, hex);
                    setColorMenu(null);
                  }}
                  style={{ backgroundColor: hex }}
                  className={`h-5 w-5 cursor-pointer rounded-full transition-transform hover:scale-110 ${
                    selected ? 'ring-2 ring-white ring-offset-1 ring-offset-[#1e222d]' : 'border border-white/15'
                  }`}
                />
              );
            })}
          </div>
          <div role="separator" className="h-px bg-[#2a2e39]" />
          <div className="flex items-center justify-between">
            <SectionHeading className="text-[9px]">Emoji</SectionHeading>
            {lists.find((w) => w.id === colorMenu.id)?.favoriteEmoji && (
              <button
                type="button"
                onClick={() => {
                  void setFavoriteEmoji(colorMenu.id, undefined);
                  setColorMenu(null);
                }}
                className="cursor-pointer border-none bg-transparent p-0 text-[10px] text-[#787b86] hover:text-[#d1d4dc]"
              >
                Use text
              </button>
            )}
          </div>
          <div className="grid grid-cols-6 gap-1">
            {FAVORITE_EMOJIS.map((emoji) => {
              const selected = lists.find((w) => w.id === colorMenu.id)?.favoriteEmoji === emoji;
              return (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`Emoji ${emoji}`}
                  onClick={() => {
                    void setFavoriteEmoji(colorMenu.id, emoji);
                    setColorMenu(null);
                  }}
                  className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded text-sm hover:bg-[#2a2e39] ${
                    selected ? 'bg-[#2962ff]/25 ring-1 ring-[#5b9cf6]' : 'bg-transparent'
                  }`}
                >
                  {emoji}
                </button>
              );
            })}
          </div>
          <div role="separator" className="h-px bg-[#2a2e39]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void toggleFavorite(colorMenu.id);
              setColorMenu(null);
            }}
            className="cursor-pointer rounded border-none bg-transparent px-1 py-1 text-left text-[11px] text-[#9598a1] hover:bg-[#2a2e39] hover:text-[#ef5350]"
          >
            Remove from favorites
          </button>
        </div>
      )}

      {panelView === 'screener' ? (
        <ScreenerTable
          items={screenerItems}
          streamPrices={streamPrices}
          activeSymbol={activeNormalized}
          onSelectSymbol={onSelectSymbol}
        />
      ) : panelView === 'news' ? (
        <NewsCalendarPanel activeSymbol={activeNormalized} showTitle={false} />
      ) : (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (trimmedQuery) handleAdd(trimmedQuery);
            }}
            className="relative border-b border-[#2a2e39] p-2"
          >
        <Search
          size={13}
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#868d9d]"
        />
        <Input
          fullWidth
          type="text"
          aria-label="Search or add symbol"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Add symbol (e.g. SOL-USD)…"
          className="px-6 py-1.5"
        />
        {trimmedQuery && (
          <Button
            variant="icon"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              setSearchResults([]);
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5"
          >
            <X size={13} />
          </Button>
        )}
      </form>

      {trimmedQuery && (
        <div className="max-h-40 overflow-y-auto border-b border-[#2a2e39] bg-[#161a25]">
          {searchResults.map((item) => (
            <button
              key={item.symbol}
              type="button"
              onClick={() => handleAdd(item.symbol)}
              className="flex w-full cursor-pointer items-center justify-between border-none bg-transparent px-2.5 py-1.5 text-left text-xs text-[#d1d4dc] hover:bg-[#2a2e39]"
            >
              <span>
                <strong>{item.symbol}</strong>{' '}
                <span className="text-[11px] text-[#868d9d]">{item.name}</span>
              </span>
              <Plus size={13} className="text-[#5b9cf6]" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleAdd(trimmedQuery)}
            className="flex w-full cursor-pointer items-center justify-between border-none bg-[#2962ff]/12 px-2.5 py-1.5 text-xs text-[#5b9cf6] hover:bg-[#2962ff]/20"
          >
            <span>Add &ldquo;{normalizeCryptoSymbol(trimmedQuery)}&rdquo;</span>
            <Plus size={13} />
          </button>
        </div>
      )}

      <ScrollArea className="flex-1">
        {rawEntries.length === 0 ? (
          <div className="p-4 text-center text-[#787b86]">
            Watchlist is empty. Add a symbol above.
          </div>
        ) : (() => {
          let currentSectionKey: string | null = null;
          return rawEntries.map((raw, index) => {
            if (raw.startsWith('###')) {
              const sectionName = raw.slice(3);
              const sectionKey = `${watchlist?.id ?? 'wl'}:${index}:${raw}`;
              currentSectionKey = sectionKey;
              const isCollapsed = Boolean(collapsedSections[sectionKey]);
              const isEditing = editingSectionIndex === index;

              return (
                <div
                  key={`sec-${index}-${raw}`}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setRowMenu({ x: e.clientX, y: e.clientY, index, raw, isSection: true });
                  }}
                  className="flex items-center gap-1 border-b border-[#2a2e39] bg-[#161a25] px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9598a1]"
                >
                  {isEditing ? (
                    <Input
                      autoFocus
                      type="text"
                      value={draftSectionName}
                      onChange={(e) => setDraftSectionName(e.target.value)}
                      onBlur={() => {
                        void renameSection(index, draftSectionName);
                        setEditingSectionIndex(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          void renameSection(index, draftSectionName);
                          setEditingSectionIndex(null);
                        } else if (e.key === 'Escape') {
                          setEditingSectionIndex(null);
                        }
                      }}
                      className="min-w-0 flex-1 py-0.5 text-[11px] font-semibold normal-case tracking-normal"
                    />
                  ) : (
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      onClick={() =>
                        setCollapsedSections((prev) => ({
                          ...prev,
                          [sectionKey]: !prev[sectionKey],
                        }))
                      }
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-1 border-none bg-transparent p-0 text-left text-[10px] font-semibold uppercase tracking-wider text-[#9598a1] hover:text-[#d1d4dc]"
                    >
                      {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                      <span className="truncate">{sectionName}</span>
                    </button>
                  )}
                </div>
              );
            }

            if (currentSectionKey && collapsedSections[currentSectionKey]) {
              return null;
            }

            const sym = normalizeCryptoSymbol(raw);
            const entry = prices[sym];
            const isSelected = sym === activeNormalized;
            const deltaColor =
              entry && entry.prevPrice !== null
                ? entry.price > entry.prevPrice
                  ? 'text-[#26a69a]'
                  : entry.price < entry.prevPrice
                    ? 'text-[#ef5350]'
                    : 'text-[#d1d4dc]'
                : 'text-[#d1d4dc]';

            return (
              <div
                key={`${sym}-${index}`}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setRowMenu({ x: e.clientX, y: e.clientY, index, raw: sym, isSection: false });
                }}
                className={`flex items-center border-b border-[#2a2e39]/50 px-2.5 py-1.5 ${
                  isSelected ? 'bg-[#2962ff]/16' : 'hover:bg-[#2a2e39]/30'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectSymbol(sym);
                    setSelectedDetailSymbol(sym);
                  }}
                  className="flex min-w-0 flex-1 cursor-pointer items-center justify-between border-none bg-transparent p-0 text-xs text-[#e0e3eb]"
                >
                  <span className={isSelected ? 'font-bold' : 'font-medium'}>{sym}</span>
                  <span className={`tabular-nums ${deltaColor}`}>
                    {entry ? formatPrice(entry.price) : '—'}
                  </span>
                </button>
                <Button
                  variant="icon"
                  aria-label={`Remove ${sym}`}
                  title={`Remove ${sym}`}
                  onClick={() => {
                    void removeSymbol(sym);
                    if (selectedDetailSymbol === sym) setSelectedDetailSymbol(null);
                  }}
                  className="ml-1.5 p-0.5 text-[#6b7280]"
                >
                  <X size={12} />
                </Button>
              </div>
            );
          });
        })()}
      </ScrollArea>

      {selectedDetailSymbol && (() => {
        const detailItem = screenerItems.find((i) => i.symbol === selectedDetailSymbol);
        if (!detailItem) return null;
        return (
          <div className="relative shrink-0">
            <Button
              variant="icon"
              aria-label="Close summary panel"
              title="Close summary"
              onClick={() => setSelectedDetailSymbol(null)}
              className="absolute right-1.5 top-1.5 z-10 p-0.5"
            >
              <X size={12} />
            </Button>
            <SymbolDetailCard item={detailItem} ticks={undefined} />
          </div>
        );
      })()}

      <ContextMenu
        open={rowMenu !== null}
        x={rowMenu?.x ?? 0}
        y={rowMenu?.y ?? 0}
        ariaLabel={rowMenu?.isSection ? 'Section actions' : 'Watchlist item actions'}
        items={
          rowMenu?.isSection
            ? [
                { id: 'rename-section', label: 'Rename Section' },
                { id: 'delete-section', label: 'Delete Section' },
              ]
            : [
                { id: 'add-section', label: 'Add Section Here' },
                { id: 'remove-symbol', label: 'Remove' },
              ]
        }
        onSelect={(actionId) => {
          if (!rowMenu) return;
          if (actionId === 'add-section') {
            void insertSectionBefore(rowMenu.index, 'New Section').then(() => {
              setDraftSectionName('New Section');
              setEditingSectionIndex(rowMenu.index);
            });
          } else if (actionId === 'rename-section') {
            setDraftSectionName(rowMenu.raw.slice(3));
            setEditingSectionIndex(rowMenu.index);
          } else if (actionId === 'delete-section') {
            void removeSection(rowMenu.index);
          } else if (actionId === 'remove-symbol') {
            void removeSymbol(rowMenu.raw);
            if (selectedDetailSymbol === rowMenu.raw) setSelectedDetailSymbol(null);
          }
        }}
        onClose={() => setRowMenu(null)}
      />
        </>
      )}

      <div
        role="tablist"
        aria-label="Right sidebar view"
        className="flex shrink-0 items-center justify-around border-t border-[#2a2e39] bg-[#161a25] px-2 py-1"
      >
        {(
          [
            { id: 'watchlist' as const, label: 'Watchlist', icon: <List size={15} /> },
            { id: 'screener' as const, label: 'Screener', icon: <Table2 size={15} /> },
            { id: 'news' as const, label: 'News & Calendar', icon: <Newspaper size={15} /> },
          ] as const
        ).map((tab) => {
          const active = panelView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={tab.label}
              title={tab.label}
              onClick={() => setPanelView(tab.id)}
              className={`inline-flex cursor-pointer items-center justify-center rounded p-1.5 transition-colors ${
                active
                  ? 'bg-[#2962ff]/20 text-[#5b9cf6]'
                  : 'bg-transparent text-[#787b86] hover:bg-[#2a2e39] hover:text-[#d1d4dc]'
              }`}
            >
              {tab.icon}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
