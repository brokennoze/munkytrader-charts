export type CalendarImpact = 'High' | 'Medium' | 'Low';
export type NewsSentiment = 'Bullish' | 'Bearish' | 'Neutral';

export interface EconomicEvent {
  id: string;
  time: string;
  currency: string;
  title: string;
  impact: CalendarImpact;
  forecast: string;
  previous: string;
}

export interface MarketNewsItem {
  id: string;
  headline: string;
  source: string;
  timestamp: string;
  sentiment: NewsSentiment;
  summary: string;
}

export const ECONOMIC_CALENDAR_EVENTS: EconomicEvent[] = [
  { id: 'fomc-rate', time: '14:00 EST', currency: 'USD', title: 'FOMC Rate Decision', impact: 'High', forecast: '4.50%', previous: '4.50%' },
  { id: 'us-cpi', time: '08:30 EST', currency: 'USD', title: 'US CPI YoY', impact: 'High', forecast: '2.9%', previous: '2.7%' },
  { id: 'nfp', time: '08:30 EST', currency: 'USD', title: 'Non-Farm Payrolls', impact: 'High', forecast: '185K', previous: '227K' },
  { id: 'ecb-press', time: '08:45 EST', currency: 'EUR', title: 'ECB Press Conference', impact: 'High', forecast: '3.00%', previous: '3.25%' },
  { id: 'us-pmi', time: '09:45 EST', currency: 'USD', title: 'S&P Global Services PMI', impact: 'Medium', forecast: '56.8', previous: '56.1' },
  { id: 'eia-crude', time: '10:30 EST', currency: 'USD', title: 'EIA Crude Oil Inventories', impact: 'Low', forecast: '-1.4M', previous: '-1.1M' },
];

export const HIGH_IMPACT_EVENT_COUNT = ECONOMIC_CALENDAR_EVENTS.filter(
  (ev) => ev.impact === 'High',
).length;

export const getContextualMarketNews = (activeSymbol: string): MarketNewsItem[] => {
  const sym = activeSymbol || 'BTCUSD';
  return [
    {
      id: `news-${sym}-1`,
      headline: `${sym} tests key intraday resistance as institutional volume picks up`,
      source: 'Bloomberg',
      timestamp: '14m ago',
      sentiment: 'Bullish',
      summary: `${sym} saw a notable surge in block-level liquidity during the New York session, with buyers defending short-term moving average support.`,
    },
    {
      id: `news-${sym}-2`,
      headline: `Options desk notes elevated implied volatility on ${sym} ahead of macro prints`,
      source: 'Reuters',
      timestamp: '42m ago',
      sentiment: 'Neutral',
      summary: `Derivatives traders are pricing in wider near-term ranges for ${sym} as market participants await upcoming central bank guidance.`,
    },
    {
      id: `news-${sym}-3`,
      headline: `Profit-taking emerges in ${sym} following multi-session rally`,
      source: 'WSJ',
      timestamp: '2h ago',
      sentiment: 'Bearish',
      summary: `Short-term momentum indicators cooled after ${sym} approached overbought territory, prompting tactical trimming from systematic funds.`,
    },
    {
      id: 'news-macro-1',
      headline: 'Treasury yields steady as traders digest Fed rate path expectations',
      source: 'CNBC',
      timestamp: '3h ago',
      sentiment: 'Neutral',
      summary: 'The 10-year Treasury yield held near recent highs while equity and digital asset markets weighed the timing of future policy adjustments.',
    },
    {
      id: 'news-macro-2',
      headline: 'Global risk appetite improves on resilient corporate earnings outlook',
      source: 'FT',
      timestamp: '5h ago',
      sentiment: 'Bullish',
      summary: 'Broad-based earnings beats across technology and financials supported risk-on flows across major global indices.',
    },
  ];
};
