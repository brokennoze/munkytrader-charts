import React, { useRef, useState } from 'react';
import {
  Check,
  Download,
  Grid3x3,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { WatchlistItem } from '../../types/market';
import { Button, Input, SegmentedControl, StatusBadge, StatusDot } from '../ui';
import { WatchlistDropdown } from './WatchlistDropdown';
import {
  DEFAULT_WATCHLISTS,
  STREAM_LED_META,
  getAssetCategory,
  type CategoryFilter,
  type SavedWatchlist,
  type SidebarTab,
  type StreamStatus,
  type WatchlistViewMode,
} from './watchlistUtils';

export interface WatchlistHeaderProps {
  watchlists: SavedWatchlist[];
  activeWatchlist: SavedWatchlist;
  sidebarTab: SidebarTab;
  activeSymbol: string;
  visibleItems: WatchlistItem[];
  baseCount: number;
  categoryFilter: CategoryFilter;
  headerStreamStatus: StreamStatus;
  viewMode: WatchlistViewMode;
  onSelectWatchlist: (id: string) => void;
  onSelectTab: (tab: SidebarTab) => void;
  onToggleFavorite: (id: string) => void;
  onSelectSymbol: (symbol: string) => void;
  onRenameWatchlist: (id: string, name: string) => void;
  onAddWatchlist: (name: string) => void;
  onDeleteWatchlist: (id: string) => void;
  onReplaceWatchlists: (lists: SavedWatchlist[], nextActiveId: string) => void;
  onViewModeChange: (mode: WatchlistViewMode) => void;
}

const VIEW_MODE_OPTIONS = [
  { value: 'list' as const, title: 'List view', label: <List size={13} /> },
  { value: 'heatmap' as const, title: 'Heatmap view', label: <LayoutGrid size={13} /> },
  { value: 'matrix' as const, title: 'Correlation matrix & screener', label: <Grid3x3 size={13} /> },
];

export const WatchlistHeader: React.FC<WatchlistHeaderProps> = ({
  watchlists,
  activeWatchlist,
  sidebarTab,
  activeSymbol,
  visibleItems,
  baseCount,
  categoryFilter,
  headerStreamStatus,
  viewMode,
  onSelectWatchlist,
  onSelectTab,
  onToggleFavorite,
  onSelectSymbol,
  onRenameWatchlist,
  onAddWatchlist,
  onDeleteWatchlist,
  onReplaceWatchlists,
  onViewModeChange,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const headerLedMeta = STREAM_LED_META[headerStreamStatus];
  const isCryptoMarket =
    categoryFilter === 'crypto' ||
    (visibleItems.length > 0 && visibleItems.every((i) => getAssetCategory(i.exchange) === 'crypto'));

  const commitRename = () => {
    const trimmed = draftTitle.trim();
    if (trimmed) onRenameWatchlist(activeWatchlist.id, trimmed);
    setIsEditing(false);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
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
              Array.isArray(item.symbols),
          )
          .map((item) => ({
            id: item.id,
            name: item.name,
            symbols: item.symbols.filter((s): s is string => typeof s === 'string'),
          }));
        if (valid.length > 0) onReplaceWatchlists(valid, valid[0].id);
      } catch {
        // Ignore invalid JSON files
      }
    };
    reader.readAsText(file);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(watchlists, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'watchlists-backup.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="watchlist-header flex items-center justify-between gap-1">
      {isEditing ? (
        <div className="flex w-full items-center gap-1">
          <Input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') setIsEditing(false);
            }}
            autoFocus
            className="min-w-0 flex-1 border-[#2962ff] bg-[#1e222d] px-1.5 py-0.5 font-semibold text-[#d1d4dc]"
          />
          <Button
            variant="icon"
            onMouseDown={(e) => e.preventDefault()}
            onClick={commitRename}
            title="Save name"
            className="p-0.5 text-[#26a69a]"
          >
            <Check size={14} />
          </Button>
        </div>
      ) : (
        <>
          <WatchlistDropdown
            watchlists={watchlists}
            activeWatchlist={activeWatchlist}
            sidebarTab={sidebarTab}
            onSelectWatchlist={(nextId) => {
              onSelectWatchlist(nextId);
              const nextWl = watchlists.find((w) => w.id === nextId);
              if (nextWl && nextWl.symbols.length > 0 && !nextWl.symbols.includes(activeSymbol)) {
                onSelectSymbol(nextWl.symbols[0]);
              }
            }}
            onSelectTab={onSelectTab}
            onToggleFavorite={onToggleFavorite}
            onCreateWatchlist={() => {
              const nextName = `Watchlist ${watchlists.length + 1}`;
              onAddWatchlist(nextName);
              onSelectTab('watchlist');
              setDraftTitle(nextName);
              setIsEditing(true);
            }}
          />
          <Button
            variant="icon"
            onClick={() => {
              setDraftTitle(activeWatchlist.name);
              setIsEditing(true);
            }}
            title="Rename watchlist"
            className="p-0.5"
          >
            <Pencil size={13} />
          </Button>
          <Button
            variant="icon"
            onClick={() => {
              const nextName = `Watchlist ${watchlists.length + 1}`;
              onAddWatchlist(nextName);
              setDraftTitle(nextName);
              setIsEditing(true);
            }}
            title="New watchlist"
            className="p-0.5"
          >
            <Plus size={14} />
          </Button>
          {watchlists.length > 1 && (
            <Button
              variant="icon"
              onClick={() => onDeleteWatchlist(activeWatchlist.id)}
              title="Delete watchlist"
              className="p-0.5"
            >
              <Trash2 size={13} />
            </Button>
          )}
          <Button
            variant="icon"
            onClick={handleExport}
            title="Export watchlists"
            aria-label="Export watchlists"
            className="p-0.5"
          >
            <Download size={13} />
          </Button>
          <input ref={importInputRef} type="file" accept=".json" onChange={handleImport} className="hidden" />
          <Button
            variant="icon"
            onClick={() => importInputRef.current?.click()}
            title="Import watchlists"
            aria-label="Import watchlists"
            className="p-0.5"
          >
            <Upload size={13} />
          </Button>
          <Button
            variant="icon"
            onClick={() => onReplaceWatchlists(DEFAULT_WATCHLISTS, 'wl-all')}
            title="Reset watchlists to defaults"
            aria-label="Reset watchlists"
            className="p-0.5"
          >
            <RotateCcw size={13} />
          </Button>
          <StatusBadge title={headerLedMeta.title}>
            <StatusDot color={headerLedMeta.color} boxShadow={headerLedMeta.boxShadow} />
            {headerLedMeta.pillLabel}
          </StatusBadge>
          <StatusBadge
            title={`Showing ${visibleItems.length} of ${baseCount} symbols`}
            color="#9598a1"
            style={{ padding: '2px 5px', fontVariantNumeric: 'tabular-nums' }}
          >
            {visibleItems.length}/{baseCount}
          </StatusBadge>
          <StatusBadge
            title={isCryptoMarket ? 'Cryptocurrency markets trade 24/7' : 'Equities & FX markets open'}
            color={isCryptoMarket ? '#5b9cf6' : '#26a69a'}
            background={isCryptoMarket ? 'rgba(41, 98, 255, 0.14)' : 'rgba(38, 166, 154, 0.14)'}
            borderColor={isCryptoMarket ? 'rgba(41, 98, 255, 0.35)' : 'rgba(38, 166, 154, 0.35)'}
          >
            {isCryptoMarket ? '24/7 Crypto' : 'Market Open'}
          </StatusBadge>
          <SegmentedControl
            ariaLabel="Watchlist view mode"
            options={VIEW_MODE_OPTIONS}
            value={viewMode}
            onChange={onViewModeChange}
            className="ml-0.5"
          />
        </>
      )}
    </div>
  );
};
