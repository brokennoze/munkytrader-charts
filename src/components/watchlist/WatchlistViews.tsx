import React from 'react';
import type { WatchlistItem } from '../../types/market';
import { Sparkline, StatusDot } from '../ui';
import {
  STREAM_LED_META,
  buildSparklinePoints,
  computePearsonCorrelation,
  formatDetailPrice,
  getCorrelationCellStyle,
  getDerivedSeries,
  getHeatmapTileBackground,
  getTimeframeTrends,
  type StreamStatus,
} from './watchlistUtils';

export interface WatchlistViewCommonProps {
  items: WatchlistItem[];
  activeSymbol: string;
  priceHistory: Record<string, number[]>;
  onSelectSymbol: (symbol: string) => void;
}

export interface WatchlistListViewProps extends WatchlistViewCommonProps {
  getTickerStreamStatus: (symbol: string, exchange: string) => StreamStatus;
  onRemoveSymbol: (symbol: string) => void;
}

export const WatchlistListView: React.FC<WatchlistListViewProps> = React.memo(
  ({ items, activeSymbol, priceHistory, getTickerStreamStatus, onSelectSymbol, onRemoveSymbol }) => (
    <>
      {items.map((item) => {
        const isPositive = item.changePercent >= 0;
        const isActive = item.symbol === activeSymbol;
        const tickerLedMeta = STREAM_LED_META[getTickerStreamStatus(item.symbol, item.exchange)];
        const rowSparkPoints = buildSparklinePoints(
          priceHistory[item.symbol],
          item.price,
          item.changePercent,
          36,
          16,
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
                <StatusDot
                  color={tickerLedMeta.color}
                  boxShadow={tickerLedMeta.boxShadow}
                  title={tickerLedMeta.title}
                />
                <span className="wl-symbol">{item.symbol}</span>
              </div>
              <span className="wl-exchange">{item.exchange}</span>
            </div>
            <Sparkline
              points={rowSparkPoints}
              width={36}
              height={16}
              color={isPositive ? '#26a69a' : '#ef5350'}
              style={{ marginRight: 4 }}
            />
            <span className="wl-price">{formatDetailPrice(item.price)}</span>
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
                onRemoveSymbol(item.symbol);
              }}
              style={{ color: '#787b86', marginLeft: 4, fontSize: 13, lineHeight: 1 }}
            >
              ×
            </span>
          </button>
        );
      })}
    </>
  ),
);

WatchlistListView.displayName = 'WatchlistListView';

export const WatchlistHeatmapView: React.FC<WatchlistViewCommonProps> = React.memo(
  ({ items, activeSymbol, onSelectSymbol }) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6, padding: 8 }}>
      {items.map((item) => {
        const isPositive = item.changePercent > 0;
        const isNeutral = Math.abs(item.changePercent) < 0.005;
        const isActive = item.symbol === activeSymbol;
        return (
          <button
            key={item.symbol}
            type="button"
            onClick={() => onSelectSymbol(item.symbol)}
            style={{
              background: getHeatmapTileBackground(item.changePercent),
              border: isActive ? '1px solid #2962ff' : '1px solid rgba(255, 255, 255, 0.08)',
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
            <span style={{ fontSize: 12, fontWeight: 700, color: '#f0f3fa', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%' }}>
              {item.symbol}
            </span>
            <span style={{ fontSize: 11, color: '#d1d4dc', fontVariantNumeric: 'tabular-nums' }}>
              {formatDetailPrice(item.price)}
            </span>
            <span style={{ fontSize: 11, fontWeight: 600, color: isNeutral ? '#9598a1' : isPositive ? '#4dd0e1' : '#ff8a80', fontVariantNumeric: 'tabular-nums' }}>
              {isPositive ? '+' : ''}
              {item.changePercent.toFixed(2)}%
            </span>
          </button>
        );
      })}
    </div>
  ),
);

WatchlistHeatmapView.displayName = 'WatchlistHeatmapView';

export const WatchlistMatrixView: React.FC<WatchlistViewCommonProps> = React.memo(
  ({ items, activeSymbol, priceHistory, onSelectSymbol }) => (
    <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ fontSize: 10, fontWeight: 600, color: '#787b86', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Multi-Timeframe Screener
        </div>
        {items.length === 0 ? (
          <div style={{ fontSize: 11, color: '#787b86', padding: '6px 0' }}>No symbols to display</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {items.map((item) => {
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
                      const color = signal === 'Bull' ? '#26a69a' : signal === 'Bear' ? '#ef5350' : '#9ca3af';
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
                          style={{ fontSize: 9, fontWeight: 600, color, background: bg, padding: '1px 4px', borderRadius: 3, whiteSpace: 'nowrap' }}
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

      {items.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ fontSize: 10, fontWeight: 600, color: '#787b86', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Correlation Matrix (Pearson)
          </div>
          <div style={{ overflowX: 'auto' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `46px repeat(${items.length}, minmax(34px, 1fr))`,
                gap: 2,
                minWidth: 46 + items.length * 36,
              }}
            >
              <div />
              {items.map((col) => (
                <div
                  key={`col-${col.symbol}`}
                  title={col.symbol}
                  style={{ fontSize: 9, fontWeight: 600, color: '#9ca3af', textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '2px 0' }}
                >
                  {col.symbol}
                </div>
              ))}
              {items.map((row) => {
                const rowSeries = getDerivedSeries(priceHistory[row.symbol], row.price, row.changePercent);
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
                    {items.map((col) => {
                      const corr =
                        row.symbol === col.symbol
                          ? 1
                          : computePearsonCorrelation(
                              rowSeries,
                              getDerivedSeries(priceHistory[col.symbol], col.price, col.changePercent),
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
  ),
);

WatchlistMatrixView.displayName = 'WatchlistMatrixView';
