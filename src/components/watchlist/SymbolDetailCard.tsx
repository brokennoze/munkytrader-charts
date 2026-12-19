import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { WatchlistItem } from '../../types/market';
import { Sparkline, StatusBadge } from '../ui';
import { formatCompactVolume, formatDetailPrice, getTechnicalRating } from './watchlistUtils';

export interface SymbolDetailCardProps {
  item: WatchlistItem;
  ticks: number[] | undefined;
}

export const SymbolDetailCard: React.FC<SymbolDetailCardProps> = React.memo(({ item, ticks }) => {
  const [copiedSymbol, setCopiedSymbol] = useState(false);
  const copyTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) window.clearTimeout(copyTimeoutRef.current);
    };
  }, []);

  const handleCopySymbol = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(item.symbol).catch(() => {});
    }
    setCopiedSymbol(true);
    if (copyTimeoutRef.current !== null) window.clearTimeout(copyTimeoutRef.current);
    copyTimeoutRef.current = window.setTimeout(() => {
      setCopiedSymbol(false);
      copyTimeoutRef.current = null;
    }, 1500);
  };

  const isUp = item.changePercent >= 0;
  const accentColor = isUp ? '#26a69a' : '#ef5350';
  const series = ticks && ticks.length > 0 ? ticks : [item.price];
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

  const rating = getTechnicalRating(item.changePercent);
  const gaugePct = Math.min(100, Math.max(0, ((item.changePercent + 4) / 8) * 100));
  const prevClose = item.price - item.change;
  const basePad = Math.max(Math.abs(item.change) * 0.35, item.price * 0.006);
  const dayLow = Math.max(0, Math.min(item.price, prevClose, ...series) - basePad * 0.5);
  const dayHigh = Math.max(item.price, prevClose, ...series) + basePad * 0.5;
  const daySpan = dayHigh - dayLow;
  const dayMarkerPct =
    daySpan > 0 ? Math.min(100, Math.max(0, ((item.price - dayLow) / daySpan) * 100)) : 50;

  const seed = item.symbol.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const low52w = item.price * (0.68 + (seed % 10) * 0.01);
  const high52w = item.price * (1.22 + (seed % 12) * 0.015);
  const volume =
    (420_000 + (seed % 19) * 185_000) * (1 + Math.min(3, Math.abs(item.changePercent) * 0.25));
  const spread = item.price * (item.price < 10 ? 0.0004 : 0.0005);
  const bid = item.price - spread / 2;
  const ask = item.price + spread / 2;

  return (
    <div className="flex flex-col gap-1.5 border-t border-[#2a2e39] bg-[#131722] px-3 py-2.5 text-[11px]">
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="text-[13px] font-bold text-[#d1d4dc]">{item.symbol}</span>
          <button
            type="button"
            onClick={handleCopySymbol}
            title={copiedSymbol ? 'Copied!' : 'Copy symbol'}
            aria-label="Copy symbol"
            className={`inline-flex cursor-pointer items-center gap-1 rounded border border-[#2a2e39] px-1.5 py-px text-[10px] leading-tight ${
              copiedSymbol ? 'bg-[#26a69a]/15 text-[#26a69a]' : 'bg-[#1e222d] text-[#787b86]'
            }`}
          >
            {copiedSymbol ? <Check size={10} /> : <Copy size={10} />}
            {copiedSymbol && <span>Copied!</span>}
          </button>
          <StatusBadge color="#787b86" style={{ borderRadius: 3, padding: '1px 4px' }}>
            {item.exchange}
          </StatusBadge>
          <StatusBadge
            color={rating.color}
            background={rating.bg}
            borderColor="transparent"
            style={{ borderRadius: 3, padding: '1px 5px' }}
          >
            {rating.label}
          </StatusBadge>
        </div>
        <span
          className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
            isUp ? 'bg-[#26a69a]/15 text-[#26a69a]' : 'bg-[#ef5350]/15 text-[#ef5350]'
          }`}
        >
          {item.change >= 0 ? '+' : ''}
          {formatDetailPrice(item.change)} ({isUp ? '+' : ''}
          {item.changePercent.toFixed(2)}%)
        </span>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[#787b86]">
          {item.name}
        </div>
        <Sparkline
          points={sparkPoints}
          width={72}
          height={24}
          color={accentColor}
          ariaLabel={`${item.symbol} price sparkline`}
        />
      </div>

      <div className="flex flex-col gap-1 pt-0.5">
        <div className="flex justify-between text-[10px] text-[#787b86]">
          <span>{formatDetailPrice(dayLow)}</span>
          <span>Day Range</span>
          <span>{formatDetailPrice(dayHigh)}</span>
        </div>
        <div className="relative h-1 rounded-sm bg-[#2a2e39]">
          <div
            style={{ width: `${dayMarkerPct.toFixed(1)}%`, background: accentColor }}
            className="absolute inset-y-0 left-0 rounded-sm opacity-45"
          />
          <div
            style={{ left: `${dayMarkerPct.toFixed(1)}%`, borderColor: accentColor }}
            className="absolute -top-0.5 h-2 w-2 -translate-x-1/2 rounded-full border-[1.5px] bg-[#d1d4dc]"
          />
        </div>
      </div>

      <div className="flex flex-col gap-1 pt-0.5">
        <div className="flex justify-between text-[10px] text-[#787b86]">
          <span className="text-[#ef5350]">Strong Sell</span>
          <span>Technicals</span>
          <span className="text-[#26a69a]">Strong Buy</span>
        </div>
        <div
          role="meter"
          aria-label="Technical rating"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(gaugePct)}
          aria-valuetext={rating.label}
          style={{
            background:
              'linear-gradient(90deg, rgba(239, 83, 80, 0.75) 0%, rgba(245, 158, 11, 0.65) 32%, rgba(156, 163, 175, 0.55) 50%, rgba(52, 211, 153, 0.65) 68%, rgba(38, 166, 154, 0.8) 100%)',
          }}
          className="relative h-[5px] rounded-sm"
        >
          <div
            style={{ left: `${gaugePct.toFixed(1)}%`, background: rating.color }}
            className="absolute -top-0.5 h-[9px] w-[9px] -translate-x-1/2 rounded-full border-[1.5px] border-[#131722] shadow-[0_0_0_1px_rgba(209,212,220,0.35)]"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1 border-t border-[#1e222d] pt-1 text-[#787b86]">
        <div>
          Last: <span className="font-medium text-[#d1d4dc]">{formatDetailPrice(item.price)}</span>
        </div>
        <div className="text-right">
          Volume: <span className="font-medium text-[#d1d4dc]">{formatCompactVolume(volume)}</span>
        </div>
        <div>
          52W:{' '}
          <span className="font-medium text-[#d1d4dc]">
            {formatDetailPrice(low52w)}–{formatDetailPrice(high52w)}
          </span>
        </div>
        <div className="text-right">
          Bid/Ask:{' '}
          <span className="font-medium text-[#d1d4dc]">
            {formatDetailPrice(bid)}/{formatDetailPrice(ask)}
          </span>
        </div>
      </div>
    </div>
  );
});

SymbolDetailCard.displayName = 'SymbolDetailCard';
