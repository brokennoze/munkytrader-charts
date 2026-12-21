import React, { useState } from 'react';
import { SectionHeading, SegmentedControl, StatusBadge } from '../ui';
import { ECONOMIC_CALENDAR_EVENTS, getContextualMarketNews } from './newsCalendarData';

export interface NewsCalendarPanelProps {
  activeSymbol: string;
  showTitle?: boolean;
}

const IMPACT_OPTIONS = [
  { value: 'All', label: 'All' },
  { value: 'High', label: 'High' },
] as const;

export const NewsCalendarPanel: React.FC<NewsCalendarPanelProps> = React.memo(({ activeSymbol, showTitle = true }) => {
  const [impactFilter, setImpactFilter] = useState<'All' | 'High'>('All');
  const [expandedNewsId, setExpandedNewsId] = useState<string | null>(null);

  return (
    <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto p-2.5">
      <div>
        <div className={`mb-2 flex items-center ${showTitle ? 'justify-between' : 'justify-end'}`}>
          {showTitle && (
            <SectionHeading className="text-[11px] text-[#d1d4dc]">Economic Calendar</SectionHeading>
          )}
          <SegmentedControl
            ariaLabel="Impact filter"
            options={IMPACT_OPTIONS}
            value={impactFilter}
            onChange={setImpactFilter}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          {ECONOMIC_CALENDAR_EVENTS.filter(
            (ev) => impactFilter === 'All' || ev.impact === 'High',
          ).map((ev) => {
            const color =
              ev.impact === 'High' ? '#ef5350' : ev.impact === 'Medium' ? '#f59e0b' : '#787b86';
            const bg =
              ev.impact === 'High'
                ? 'rgba(239, 83, 80, 0.16)'
                : ev.impact === 'Medium'
                  ? 'rgba(245, 158, 11, 0.16)'
                  : 'rgba(120, 123, 134, 0.16)';
            return (
              <div
                key={ev.id}
                className="flex flex-col gap-1 rounded border border-[#2a2e39] bg-[#1e222d] px-2 py-1.5"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[10px] text-[#787b86]">
                    {ev.time} · {ev.currency}
                  </span>
                  <StatusBadge color={color} background={bg} borderColor="transparent" style={{ borderRadius: 3, padding: '1px 5px' }}>
                    {ev.impact}
                  </StatusBadge>
                </div>
                <div className="text-xs font-semibold text-[#d1d4dc]">{ev.title}</div>
                <div className="flex justify-between text-[11px] text-[#787b86]">
                  <span>
                    Forecast: <strong className="font-medium text-[#d1d4dc]">{ev.forecast}</strong>
                  </span>
                  <span>
                    Prev: <strong className="font-medium text-[#d1d4dc]">{ev.previous}</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <SectionHeading className="mb-2 text-[11px] text-[#d1d4dc]">
          Market News · {activeSymbol}
        </SectionHeading>
        <div className="flex flex-col gap-1.5">
          {getContextualMarketNews(activeSymbol).map((item) => {
            const isExpanded = expandedNewsId === item.id;
            const color =
              item.sentiment === 'Bullish'
                ? '#26a69a'
                : item.sentiment === 'Bearish'
                  ? '#ef5350'
                  : '#9ca3af';
            const bg =
              item.sentiment === 'Bullish'
                ? 'rgba(38, 166, 154, 0.16)'
                : item.sentiment === 'Bearish'
                  ? 'rgba(239, 83, 80, 0.16)'
                  : 'rgba(156, 163, 175, 0.14)';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setExpandedNewsId(isExpanded ? null : item.id)}
                className={`flex w-full cursor-pointer flex-col gap-1 rounded border bg-[#1e222d] p-2 text-left transition-colors ${
                  isExpanded ? 'border-[#2962ff]' : 'border-[#2a2e39] hover:border-[#3d4455]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-[#2a2e39] px-1.5 py-px text-[10px] font-semibold text-[#d1d4dc]">
                      {item.source}
                    </span>
                    <span className="text-[10px] text-[#787b86]">{item.timestamp}</span>
                  </div>
                  <StatusBadge color={color} background={bg} borderColor="transparent" style={{ borderRadius: 3, padding: '1px 5px' }}>
                    {item.sentiment}
                  </StatusBadge>
                </div>
                <div className="text-xs font-medium leading-snug text-[#d1d4dc]">
                  {item.headline}
                </div>
                {isExpanded && (
                  <div className="border-t border-[#2a2e39] pt-1 text-[11px] leading-relaxed text-[#9ca3af]">
                    {item.summary}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});

NewsCalendarPanel.displayName = 'NewsCalendarPanel';
