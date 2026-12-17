import React from 'react';
import type { WatchlistItem } from '../types/market';

interface WatchlistSidebarProps {
  items: WatchlistItem[];
  activeSymbol: string;
  onSelectSymbol: (symbol: string) => void;
}

export const WatchlistSidebar: React.FC<WatchlistSidebarProps> = ({
  items,
  activeSymbol,
  onSelectSymbol,
}) => {
  return (
    <aside className="watchlist-sidebar">
      <div className="watchlist-header">
        <span>Watchlist</span>
      </div>
      <div className="watchlist-columns">
        <span>Symbol</span>
        <span>Last</span>
        <span>Chg%</span>
      </div>
      <div className="watchlist-list">
        {items.map((item) => {
          const isPositive = item.changePercent >= 0;
          const isActive = item.symbol === activeSymbol;
          return (
            <button
              key={item.symbol}
              type="button"
              className={`watchlist-row ${isActive ? 'active' : ''}`}
              onClick={() => onSelectSymbol(item.symbol)}
            >
              <div className="wl-symbol-col">
                <span className="wl-symbol">{item.symbol}</span>
                <span className="wl-exchange">{item.exchange}</span>
              </div>
              <span className="wl-price">
                {item.price < 10 ? item.price.toFixed(4) : item.price.toFixed(2)}
              </span>
              <span className={`wl-change ${isPositive ? 'up' : 'down'}`}>
                {isPositive ? '+' : ''}
                {item.changePercent.toFixed(2)}%
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
};
