import type { Candle } from '../types/market';

export interface ScriptTrigger {
  id: string;
  name: string;
  source: string;
  enabled: boolean;
}

export const SAMPLE_SCRIPT_STUB: ScriptTrigger = {
  id: 'cross-above',
  name: 'Price Crosses Above MA (Stub)',
  source: `// Future scripting language stub (Pine-like)\n// onCandle(candle) {\n//   if (candle.close > sma(20)) triggerAlert("Bullish Cross");\n// }`,
  enabled: false,
};

/**
 * Stub evaluator for future user-defined scripts / alert triggers.
 */
export function evaluateScriptStub(
  _script: ScriptTrigger,
  _candles: Candle[]
): { triggered: boolean; message?: string } {
  return { triggered: false };
}
