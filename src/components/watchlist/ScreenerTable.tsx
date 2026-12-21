import React, { useState } from 'react';
import type { WatchlistItem } from '../../types/market';
import { PanelHeader, StatusBadge } from '../ui';
import { formatDetailPrice, getTechnicalRating, type StreamPriceEntry } from './watchlistUtils';

type ScreenerSortKey = 'symbol' | 'price' | 'change' | 'volatility' | 'rating';

export interface ScreenerTableProps {
  title?: string;
  items: WatchlistItem[];
  streamPrices: Record<string, StreamPriceEntry>;
  activeSymbol: string;
  onSelectSymbol: (symbol: string) => void;
}

const COLUMNS: Array<{
  key: ScreenerSortKey;
  label: string;
  align: 'left' | 'right';
}> = [
  { key: 'symbol', label: 'Symbol', align: 'left' },
  { key: 'price', label: 'Price', align: 'right' },
  { key: 'change', label: '24h %', align: 'right' },
  { key: 'volatility', label: 'Volatility', align: 'right' },
  { key: 'rating', label: 'Rating', align: 'right' },
];

export const ScreenerTable: React.FC<ScreenerTableProps> = React.memo(
  ({ title, items, streamPrices, activeSymbol, onSelectSymbol }) => {
    const [sortKey, setSortKey] = useState<ScreenerSortKey | null>(null);
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

    const sortedItems = [...items].sort((a, b) => {
      if (!sortKey) return 0;
      const liveA = streamPrices[a.symbol];
      const liveB = streamPrices[b.symbol];
      const priceA = liveA?.price ?? a.price;
      const priceB = liveB?.price ?? b.price;
      const changeA = liveA?.changePercent ?? a.changePercent;
      const changeB = liveB?.changePercent ?? b.changePercent;
      let cmp = 0;
      switch (sortKey) {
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
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return (
      <div className="flex flex-1 flex-col overflow-auto">
        {title && (
          <PanelHeader
            title={title}
            actions={<span className="text-[10px] font-medium text-[#787b86]">{items.length} symbols</span>}
            className="px-2.5 py-2 text-[11px]"
          />
        )}
        <table className="w-full border-collapse text-[11px] text-[#d1d4dc]">
          <thead>
            <tr className="border-b border-[#2a2e39] bg-[#131722] text-[10px] uppercase tracking-wide text-[#787b86]">
              {COLUMNS.map((col) => {
                const isActive = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    onClick={() => {
                      if (sortKey === col.key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                      else {
                        setSortKey(col.key);
                        setSortDir(col.key === 'symbol' ? 'asc' : 'desc');
                      }
                    }}
                    className={`cursor-pointer select-none whitespace-nowrap px-2 py-1.5 font-semibold ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    } ${isActive ? 'text-[#d1d4dc]' : 'text-[#787b86]'}`}
                  >
                    {col.label}
                    {isActive && (
                      <span className="ml-1 text-[8px] opacity-85">
                        {sortDir === 'asc' ? '▲' : '▼'}
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sortedItems.map((item) => {
              const live = streamPrices[item.symbol];
              const effectivePrice = live?.price ?? item.price;
              const effectiveChange = live?.changePercent ?? item.changePercent;
              const volatility = Math.abs(effectiveChange) * 1.45;
              const rating = getTechnicalRating(effectiveChange);
              const isSelected = item.symbol === activeSymbol;
              const changeColor =
                effectiveChange > 0
                  ? 'text-[#26a69a]'
                  : effectiveChange < 0
                    ? 'text-[#ef5350]'
                    : 'text-[#9ca3af]';

              return (
                <tr
                  key={item.symbol}
                  onClick={() => onSelectSymbol(item.symbol)}
                  className={`cursor-pointer border-b border-[#1e222d] ${
                    isSelected ? 'bg-[#2962ff]/15' : 'hover:bg-[#1e222d]'
                  }`}
                >
                  <td className="whitespace-nowrap px-2 py-1.5 font-semibold">{item.symbol}</td>
                  <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">
                    {formatDetailPrice(effectivePrice)}
                  </td>
                  <td className={`whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums ${changeColor}`}>
                    {effectiveChange >= 0 ? '+' : ''}
                    {effectiveChange.toFixed(2)}%
                  </td>
                  <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums text-[#b2b5be]">
                    {volatility.toFixed(2)}%
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right">
                    <StatusBadge
                      color={rating.color}
                      background={rating.bg}
                      borderColor="transparent"
                      style={{ borderRadius: 3, padding: '2px 6px' }}
                    >
                      {rating.label}
                    </StatusBadge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  },
);

ScreenerTable.displayName = 'ScreenerTable';
