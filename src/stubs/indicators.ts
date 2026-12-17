import type { Candle } from '../types/market';

export interface IndicatorConfig {
  id: string;
  name: string;
  enabled: boolean;
  params: Record<string, number>;
}

export const DEFAULT_INDICATORS: IndicatorConfig[] = [
  { id: 'sma-20', name: 'SMA (20)', enabled: false, params: { period: 20 } },
  { id: 'ema-50', name: 'EMA (50)', enabled: false, params: { period: 50 } },
  { id: 'rsi-14', name: 'RSI (14)', enabled: false, params: { period: 14 } },
];

/**
 * Stub calculation for future technical indicators.
 */
export function computeIndicatorStub(
  _candles: Candle[],
  _config: IndicatorConfig
): number[] {
  return [];
}
