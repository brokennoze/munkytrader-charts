import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ListFilter,
  Newspaper,
  Plus,
  Star,
  Table2,
} from 'lucide-react';
import { SectionHeading } from '../ui';
import { HIGH_IMPACT_EVENT_COUNT } from './newsCalendarData';
import type { SavedWatchlist, SidebarTab } from './watchlistUtils';

export interface WatchlistDropdownProps {
  watchlists: SavedWatchlist[];
  activeWatchlist: SavedWatchlist;
  sidebarTab: SidebarTab;
  onSelectWatchlist: (id: string) => void;
  onSelectTab: (tab: SidebarTab) => void;
  onToggleFavorite: (id: string) => void;
  onCreateWatchlist: () => void;
}

function getWatchlistShortBadge(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || 'WL';
}

export const WatchlistDropdown: React.FC<WatchlistDropdownProps> = ({
  watchlists,
  activeWatchlist,
  sidebarTab,
  onSelectWatchlist,
  onSelectTab,
  onToggleFavorite,
  onCreateWatchlist,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const favorites = watchlists.filter((w) => w.favorite);
  const currentLabel =
    sidebarTab === 'screener'
      ? 'Screener'
      : sidebarTab === 'news'
        ? HIGH_IMPACT_EVENT_COUNT > 0
          ? `News & Cal (${HIGH_IMPACT_EVENT_COUNT})`
          : 'News & Cal'
        : activeWatchlist.name;

  return (
    <div ref={containerRef} className="relative flex min-w-0 flex-1 items-center gap-1">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Select watchlist or panel"
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-1 rounded border border-[#2a2e39] bg-[#1e222d] px-2 py-1 text-left text-xs font-semibold text-[#d1d4dc] hover:border-[#3d4455]"
      >
        <span className="truncate">{currentLabel}</span>
        <ChevronDown size={13} className={`shrink-0 text-[#787b86] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {favorites.length > 0 && (
        <div
          role="group"
          aria-label="Favorite watchlists"
          className="flex shrink-0 items-center gap-0.5"
        >
          {favorites.map((wl) => {
            const isActive = sidebarTab === 'watchlist' && activeWatchlist.id === wl.id;
            return (
              <button
                key={wl.id}
                type="button"
                title={`Switch to ${wl.name}`}
                aria-label={`Favorite watchlist: ${wl.name}`}
                aria-pressed={isActive}
                onClick={() => {
                  onSelectTab('watchlist');
                  onSelectWatchlist(wl.id);
                }}
                className={`inline-flex h-5 cursor-pointer items-center gap-0.5 rounded border px-1 text-[9px] font-bold tracking-wide transition-colors ${
                  isActive
                    ? 'border-[#2962ff] bg-[#2962ff]/20 text-[#f0f3fa]'
                    : 'border-[#2a2e39] bg-[#1e222d] text-[#9598a1] hover:border-[#3d4455] hover:text-[#d1d4dc]'
                }`}
              >
                <Star size={9} fill={isActive ? '#f59e0b' : 'none'} className={isActive ? 'text-[#f59e0b]' : 'text-[#787b86]'} />
                <span>{getWatchlistShortBadge(wl.name)}</span>
              </button>
            );
          })}
        </div>
      )}

      {open && (
        <div
          role="menu"
          aria-label="Watchlists and panels"
          className="absolute left-0 top-[calc(100%+4px)] z-[1000] flex min-w-[210px] flex-col gap-0.5 rounded-md border border-[#2a2e39] bg-[#1e222d] p-1.5 shadow-2xl"
        >
          <SectionHeading className="px-2 pb-0.5 pt-0.5">Watchlists</SectionHeading>
          {watchlists.map((wl) => {
            const isActive = sidebarTab === 'watchlist' && activeWatchlist.id === wl.id;
            return (
              <div
                key={wl.id}
                role="menuitem"
                onClick={() => {
                  onSelectTab('watchlist');
                  onSelectWatchlist(wl.id);
                  setOpen(false);
                }}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-xs ${
                  isActive
                    ? 'bg-[#2962ff]/20 font-semibold text-[#f0f3fa]'
                    : 'text-[#d1d4dc] hover:bg-[#2a2e39]'
                }`}
              >
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <ListFilter size={12} className="shrink-0 text-[#787b86]" />
                  <span className="truncate">{wl.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  {isActive && <Check size={12} className="text-[#5b9cf6]" />}
                  <button
                    type="button"
                    title={wl.favorite ? 'Remove from favorites' : 'Add to favorites'}
                    aria-label={wl.favorite ? `Unstar ${wl.name}` : `Star ${wl.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(wl.id);
                    }}
                    className={`inline-flex cursor-pointer items-center justify-center border-none bg-transparent p-0.5 ${
                      wl.favorite ? 'text-[#f59e0b]' : 'text-[#787b86] hover:text-[#d1d4dc]'
                    }`}
                  >
                    <Star size={12} fill={wl.favorite ? '#f59e0b' : 'none'} />
                  </button>
                </span>
              </div>
            );
          })}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCreateWatchlist();
              setOpen(false);
            }}
            className="mt-0.5 flex w-full cursor-pointer items-center gap-1.5 rounded border border-dashed border-[#363a45] bg-transparent px-2 py-1.5 text-left text-xs font-medium text-[#5b9cf6] hover:bg-[#2962ff]/10"
          >
            <Plus size={12} />
            <span>New Watchlist</span>
          </button>

          <div role="separator" className="my-1 h-px bg-[#2a2e39]" />
          <SectionHeading className="px-2 pb-0.5">Panels</SectionHeading>

          <button
            type="button"
            role="menuitemradio"
            aria-checked={sidebarTab === 'screener'}
            onClick={() => {
              onSelectTab('screener');
              setOpen(false);
            }}
            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs ${
              sidebarTab === 'screener'
                ? 'bg-[#2962ff]/20 font-semibold text-[#f0f3fa]'
                : 'bg-transparent text-[#d1d4dc] hover:bg-[#2a2e39]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Table2 size={12} className="text-[#787b86]" />
              <span>Screener</span>
            </span>
            {sidebarTab === 'screener' && <Check size={12} className="text-[#5b9cf6]" />}
          </button>

          <button
            type="button"
            role="menuitemradio"
            aria-checked={sidebarTab === 'news'}
            onClick={() => {
              onSelectTab('news');
              setOpen(false);
            }}
            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs ${
              sidebarTab === 'news'
                ? 'bg-[#2962ff]/20 font-semibold text-[#f0f3fa]'
                : 'bg-transparent text-[#d1d4dc] hover:bg-[#2a2e39]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Newspaper size={12} className="text-[#787b86]" />
              <span>
                {HIGH_IMPACT_EVENT_COUNT > 0
                  ? `News & Cal (${HIGH_IMPACT_EVENT_COUNT})`
                  : 'News & Cal'}
              </span>
            </span>
            {sidebarTab === 'news' && <Check size={12} className="text-[#5b9cf6]" />}
          </button>
        </div>
      )}
    </div>
  );
};
