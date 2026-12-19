import React, { useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { Button, Input, SegmentedControl, Select } from '../ui';
import type { CategoryFilter, ChangeFilter, RatingFilter } from './watchlistUtils';

export interface WatchlistFiltersProps {
  activeWatchlistName: string;
  searchQuery: string;
  canAddSymbol: boolean;
  normalizedQuery: string;
  changeFilter: ChangeFilter;
  categoryFilter: CategoryFilter;
  ratingFilter: RatingFilter;
  onSearchChange: (q: string) => void;
  onChangeFilter: (f: ChangeFilter) => void;
  onCategoryFilter: (f: CategoryFilter) => void;
  onRatingFilter: (f: RatingFilter) => void;
  onAddSymbol: (symbol: string) => void;
}

const CHANGE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'gainers', label: 'Gainers' },
  { value: 'losers', label: 'Losers' },
] as const;

export const WatchlistFilters: React.FC<WatchlistFiltersProps> = ({
  activeWatchlistName,
  searchQuery,
  canAddSymbol,
  normalizedQuery,
  changeFilter,
  categoryFilter,
  ratingFilter,
  onSearchChange,
  onChangeFilter,
  onCategoryFilter,
  onRatingFilter,
  onAddSymbol,
}) => {
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddSymbol, setQuickAddSymbol] = useState('');

  const submitQuickAdd = (sym: string) => {
    if (!sym.trim()) return;
    onAddSymbol(sym);
    setQuickAddSymbol('');
    setIsQuickAddOpen(false);
  };

  return (
    <div className="flex flex-col gap-1 border-b border-[#2a2e39] px-2 py-1.5">
      <div className="flex items-center gap-1">
        <SegmentedControl
          ariaLabel="Change filter"
          fullWidth
          options={CHANGE_OPTIONS}
          value={changeFilter}
          onChange={onChangeFilter}
          className="min-w-0 flex-1"
        />
        <Select
          aria-label="Category filter"
          value={categoryFilter}
          onChange={(e) => onCategoryFilter(e.target.value as CategoryFilter)}
          className={`px-1 py-0.5 text-[10px] ${
            categoryFilter !== 'all'
              ? 'border-[#2962ff] bg-[#2962ff]/15 font-semibold text-[#60a5fa]'
              : 'text-[#787b86]'
          }`}
        >
          <option value="all">Category: All</option>
          <option value="crypto">Crypto</option>
          <option value="stocks">Stocks</option>
          <option value="forex">Forex</option>
        </Select>
        <Select
          aria-label="Rating filter"
          value={ratingFilter}
          onChange={(e) => onRatingFilter(e.target.value as RatingFilter)}
          className={`px-1 py-0.5 text-[10px] ${
            ratingFilter === 'buy'
              ? 'border-[#26a69a] bg-[#26a69a]/15 font-semibold text-[#26a69a]'
              : ratingFilter === 'sell'
                ? 'border-[#ef5350] bg-[#ef5350]/15 font-semibold text-[#ef5350]'
                : 'text-[#787b86]'
          }`}
        >
          <option value="all">Rating: All</option>
          <option value="buy">Buy+</option>
          <option value="sell">Sell</option>
        </Select>
      </div>

      <div className="flex items-center gap-1">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded border border-[#2a2e39] bg-[#1e222d] px-1.5 py-0.5">
          <Search size={13} className="shrink-0 text-[#787b86]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canAddSymbol) onAddSymbol(normalizedQuery);
            }}
            placeholder="Filter or add symbol..."
            className="min-w-0 flex-1 border-none bg-transparent text-xs text-[#d1d4dc] outline-none placeholder-[#787b86]"
          />
          {searchQuery && (
            <Button
              variant="icon"
              onClick={() => onSearchChange('')}
              title="Clear search"
              className="p-0"
            >
              <X size={12} />
            </Button>
          )}
        </div>
        <Button
          variant="default"
          active={isQuickAddOpen}
          onClick={() => setIsQuickAddOpen((prev) => !prev)}
          title="Quick add symbol"
          aria-label="Quick add symbol"
          className={`flex items-center justify-center px-1.5 py-1 ${
            isQuickAddOpen ? 'border-[#2962ff] bg-[#2962ff]/20 text-[#60a5fa]' : ''
          }`}
        >
          <Plus size={13} />
        </Button>
      </div>

      {isQuickAddOpen && (
        <div className="flex items-center gap-1">
          <Input
            type="text"
            value={quickAddSymbol}
            onChange={(e) => setQuickAddSymbol(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitQuickAdd(quickAddSymbol);
              if (e.key === 'Escape') {
                setIsQuickAddOpen(false);
                setQuickAddSymbol('');
              }
            }}
            placeholder="Symbol (e.g. AAPL)"
            autoFocus
            className="min-w-0 flex-1 border-[#2962ff] bg-[#1e222d] py-0.5"
          />
          <Button
            variant={quickAddSymbol.trim() ? 'primary' : 'default'}
            onClick={() => submitQuickAdd(quickAddSymbol)}
            disabled={!quickAddSymbol.trim()}
            className="px-2 py-0.5 text-[11px] font-semibold"
          >
            Add
          </Button>
        </div>
      )}

      {canAddSymbol && (
        <Button
          variant="default"
          onClick={() => onAddSymbol(normalizedQuery)}
          className="border-[#2962ff] bg-[#2962ff]/20 px-1.5 py-0.5 text-left text-[11px] text-[#60a5fa]"
        >
          + Add {normalizedQuery} to {activeWatchlistName}
        </Button>
      )}
    </div>
  );
};
