import type { Candle } from '../types/market';

export interface ScriptTrigger {
  id: string;
  name: string;
  source: string;
  enabled: boolean;
}

export interface ScriptSignal {
  time: number;
  type: 'buy' | 'sell';
  price: number;
  reason: string;
}

export interface ScriptPlotLine {
  name: string;
  color: string;
  lineWidth?: number;
  values: Array<number | null>;
}

export interface ScriptMarker {
  index: number;
  type: 'buy' | 'sell';
  price: number;
  label: string;
}

export interface BacktestStats {
  totalTrades: number;
  winRate: number;
  netProfitPct: number;
  maxDrawdownPct: number;
  profitFactor: number;
}

export interface ScriptEvaluationResult {
  triggered: boolean;
  message?: string;
  overlay: boolean;
  hlines?: Array<{ value: number; color?: string }>;
  signals: ScriptSignal[];
  lines: ScriptPlotLine[];
  markers: ScriptMarker[];
  stats: BacktestStats;
  logs: string[];
}

const STORAGE_KEY = 'tradingview_clone_saved_scripts_v1';

export const BUILT_IN_SCRIPTS: ScriptTrigger[] = [
  {
    id: 'sma-crossover',
    name: 'SMA 9/21 Crossover',
    source: `//@version=5
strategy("SMA 9/21 Crossover", overlay=true)
fast = ta.sma(close, 9)
slow = ta.sma(close, 21)

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)

if ta.crossunder(fast, slow)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'ema-trend',
    name: 'EMA 12/26 Trend',
    source: `//@version=5
strategy("EMA 12/26 Trend", overlay=true)
fast = ta.ema(close, 12)
slow = ta.ema(close, 26)

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)

if ta.crossunder(fast, slow)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'rsi-mean-reversion',
    name: 'RSI Mean Reversion',
    source: `//@version=5
strategy("RSI Mean Reversion", overlay=false)
rsiVal = ta.rsi(close, 14)

if ta.crossover(rsiVal, 30)
    strategy.entry("Long", strategy.long)

if ta.crossunder(rsiVal, 70)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'rsi-overbought-oversold',
    name: 'RSI Overbought/Oversold',
    source: `//@version=5
strategy("RSI Overbought/Oversold", overlay=false)
rsiVal = ta.rsi(close, 14)

if ta.crossover(rsiVal, 30)
    strategy.entry("Long", strategy.long)

if ta.crossunder(rsiVal, 70)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'bb-mean-reversion',
    name: 'Bollinger Band Mean Reversion',
    source: `//@version=5
strategy("Bollinger Band Mean Reversion", overlay=true)
[middle, upper, lower] = ta.bb(close, 20, 2)

if ta.crossover(close, lower)
    strategy.entry("Long", strategy.long)

if ta.crossunder(close, upper)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'macd-momentum',
    name: 'MACD Momentum',
    source: `//@version=5
strategy("MACD Momentum", overlay=false)
[macdLine, signalLine, histLine] = ta.macd(close, 12, 26, 9)

if ta.crossover(macdLine, signalLine)
    strategy.entry("Long", strategy.long)

if ta.crossunder(macdLine, signalLine)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'golden-cross',
    name: 'Golden Cross (SMA 50/200)',
    source: `//@version=5
strategy("Golden Cross (SMA 50/200)", overlay=true)
fast = ta.sma(close, 50)
slow = ta.sma(close, 200)

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)

if ta.crossunder(fast, slow)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'vwap-intraday-trend',
    name: 'VWAP Intraday Trend',
    source: `//@version=5
strategy("VWAP Intraday Trend", overlay=true)
vwapVal = ta.vwap()
emaFast = ta.ema(close, 9)

if ta.crossover(emaFast, vwapVal)
    strategy.entry("Long", strategy.long)

if ta.crossunder(emaFast, vwapVal)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'triple-ema-ribbon',
    name: 'Triple EMA Ribbon (8/21/55)',
    source: `//@version=5
strategy("Triple EMA Ribbon (8/21/55)", overlay=true)
ema8 = ta.ema(close, 8)
ema21 = ta.ema(close, 21)
ema55 = ta.ema(close, 55)

if ta.crossover(ema8, ema21) and ema21 > ema55
    strategy.entry("Long", strategy.long)

if ta.crossunder(ema8, ema21)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'atr-volatility-channel',
    name: 'ATR Volatility Channel',
    source: `//@version=5
strategy("ATR Volatility Channel", overlay=true)
basis = ta.ema(close, 20)
atrVal = ta.atr(14)
upper = basis + atrVal * 2
lower = basis - atrVal * 2

if ta.crossover(close, upper)
    strategy.entry("Long", strategy.long)

if ta.crossunder(close, basis)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'rsi-bollinger-confluence',
    name: 'RSI + Bollinger Confluence',
    source: `//@version=5
strategy("RSI + Bollinger Confluence", overlay=true)
rsiVal = ta.rsi(close, 14)
[middle, upper, lower] = ta.bb(close, 20, 2)

if ta.crossover(close, lower) and rsiVal < 35
    strategy.entry("Long", strategy.long)

if ta.crossunder(close, upper) or rsiVal > 70
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'fast-scalp-ema',
    name: 'Fast Scalp EMA (5/13)',
    source: `//@version=5
strategy("Fast Scalp EMA (5/13)", overlay=true)
fast = ta.ema(close, 5)
slow = ta.ema(close, 13)

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)

if ta.crossunder(fast, slow)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'hlc3-trend-rider',
    name: 'HLC3 Trend Rider (EMA 21)',
    source: `//@version=5
strategy("HLC3 Trend Rider (EMA 21)", overlay=true)
fast = ta.ema(hlc3, 21)
slow = ta.sma(hlc3, 50)

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)

if ta.crossunder(fast, slow)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'sma-200-institutional',
    name: 'SMA 200 Institutional',
    source: `//@version=5
indicator("SMA 200 Institutional", overlay=true)
sma200 = ta.sma(close, 200)
plot(sma200, title="SMA 200", color=color.orange)`,
    enabled: true,
  },
  {
    id: 'ema-50-200-cross',
    name: 'EMA 50/200 Death/Golden Cross',
    source: `//@version=5
strategy("EMA 50/200 Death/Golden Cross", overlay=true)
fast = ta.ema(close, 50)
slow = ta.ema(close, 200)

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)

if ta.crossunder(fast, slow)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'rsi-7-fast-scalp',
    name: 'RSI (7) Fast Scalp',
    source: `//@version=5
indicator("RSI (7) Fast Scalp", overlay=false)
rsiVal = ta.rsi(close, 7)
plot(rsiVal, title="RSI 7", color=color.purple)
hline(80, "Overbought", color=color.red)
hline(20, "Oversold", color=color.green)`,
    enabled: true,
  },
  {
    id: 'rsi-21-swing',
    name: 'RSI (21) Swing',
    source: `//@version=5
indicator("RSI (21) Swing", overlay=false)
rsiVal = ta.rsi(close, 21)
plot(rsiVal, title="RSI 21", color=color.purple)
hline(65, "Upper", color=color.red)
hline(35, "Lower", color=color.green)`,
    enabled: true,
  },
  {
    id: 'macd-fast-5-13-6',
    name: 'MACD Fast (5/13/6)',
    source: `//@version=5
strategy("MACD Fast (5/13/6)", overlay=false)
[macdLine, signalLine, histLine] = ta.macd(close, 5, 13, 6)

if ta.crossover(macdLine, signalLine)
    strategy.entry("Long", strategy.long)

if ta.crossunder(macdLine, signalLine)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'macd-slow-24-52-18',
    name: 'MACD Slow (24/52/18)',
    source: `//@version=5
strategy("MACD Slow (24/52/18)", overlay=false)
[macdLine, signalLine, histLine] = ta.macd(close, 24, 52, 18)

if ta.crossover(macdLine, signalLine)
    strategy.entry("Long", strategy.long)

if ta.crossunder(macdLine, signalLine)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'bb-tight-20-15',
    name: 'Bollinger Bands Tight (20, 1.5)',
    source: `//@version=5
strategy("Bollinger Bands Tight (20, 1.5)", overlay=true)
[middle, upper, lower] = ta.bb(close, 20, 1.5)

if ta.crossover(close, lower)
    strategy.entry("Long", strategy.long)

if ta.crossunder(close, upper)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'bb-wide-20-25',
    name: 'Bollinger Bands Wide (20, 2.5)',
    source: `//@version=5
strategy("Bollinger Bands Wide (20, 2.5)", overlay=true)
[middle, upper, lower] = ta.bb(close, 20, 2.5)

if ta.crossover(close, lower)
    strategy.entry("Long", strategy.long)

if ta.crossunder(close, upper)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'sma-10-20-momentum',
    name: 'SMA 10/20 Momentum',
    source: `//@version=5
strategy("SMA 10/20 Momentum", overlay=true)
fast = ta.sma(close, 10)
slow = ta.sma(close, 20)

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)

if ta.crossunder(fast, slow)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'ema-21-55-swing',
    name: 'EMA 21/55 Swing',
    source: `//@version=5
strategy("EMA 21/55 Swing", overlay=true)
fast = ta.ema(close, 21)
slow = ta.ema(close, 55)

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)

if ta.crossunder(fast, slow)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'vwap-sma-20-confluence',
    name: 'VWAP + SMA 20 Confluence',
    source: `//@version=5
strategy("VWAP + SMA 20 Confluence", overlay=true)
vwapVal = ta.vwap()
sma20 = ta.sma(close, 20)

if ta.crossover(sma20, vwapVal)
    strategy.entry("Long", strategy.long)

if ta.crossunder(sma20, vwapVal)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'atr-7-short-term',
    name: 'ATR (7) Short-Term Volatility',
    source: `//@version=5
indicator("ATR (7) Short-Term Volatility", overlay=false)
atrVal = ta.atr(7)
plot(atrVal, title="ATR 7", color=color.orange)`,
    enabled: true,
  },
  {
    id: 'atr-21-swing',
    name: 'ATR (21) Swing Volatility',
    source: `//@version=5
indicator("ATR (21) Swing Volatility", overlay=false)
atrVal = ta.atr(21)
plot(atrVal, title="ATR 21", color=color.blue)`,
    enabled: true,
  },
  {
    id: 'hl2-mean-reversion',
    name: 'HL2 Mean Reversion (EMA 14)',
    source: `//@version=5
strategy("HL2 Mean Reversion (EMA 14)", overlay=true)
fast = ta.ema(hl2, 14)
slow = ta.sma(hl2, 34)

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)

if ta.crossunder(fast, slow)
    strategy.close("Long")`,
    enabled: true,
  },
  {
    id: 'ohlc4-trend-filter',
    name: 'OHLC4 Trend Filter (SMA 50)',
    source: `//@version=5
strategy("OHLC4 Trend Filter (SMA 50)", overlay=true)
fast = ta.ema(ohlc4, 20)
slow = ta.sma(ohlc4, 50)

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)

if ta.crossunder(fast, slow)
    strategy.close("Long")`,
    enabled: true,
  },
];

export const SAMPLE_SCRIPT_STUB: ScriptTrigger = BUILT_IN_SCRIPTS[0];

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function cloneBuiltInScripts(): ScriptTrigger[] {
  return BUILT_IN_SCRIPTS.map((script) => ({ ...script }));
}

export function loadSavedScripts(): ScriptTrigger[] {
  const storage = getSafeStorage();
  if (!storage) {
    return cloneBuiltInScripts();
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = cloneBuiltInScripts();
      storage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return cloneBuiltInScripts();
    }
    const stored = parsed as ScriptTrigger[];
    const existingIds = new Set(stored.map((s) => s.id));
    const missing = cloneBuiltInScripts().filter((b) => !existingIds.has(b.id));
    if (missing.length > 0) {
      const merged = [...stored, ...missing];
      storage.setItem(STORAGE_KEY, JSON.stringify(merged));
      return merged;
    }
    return stored;
  } catch {
    return cloneBuiltInScripts();
  }
}

export function saveScript(script: ScriptTrigger): ScriptTrigger[] {
  const existing = loadSavedScripts();
  const idx = existing.findIndex((item) => item.id === script.id);
  const updated =
    idx >= 0
      ? existing.map((item, i) => (i === idx ? { ...script } : item))
      : [...existing, { ...script }];

  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota/security errors
    }
  }
  return updated;
}

export function deleteScript(id: string): ScriptTrigger[] {
  const existing = loadSavedScripts();
  const updated = existing.filter((item) => item.id !== id);

  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota/security errors
    }
  }
  return updated;
}

function extractSourceSeries(candles: Candle[], src?: string): number[] {
  const key = (src ?? 'close').trim().toLowerCase();
  switch (key) {
    case 'open':
      return candles.map((c) => c.open);
    case 'high':
      return candles.map((c) => c.high);
    case 'low':
      return candles.map((c) => c.low);
    case 'volume':
      return candles.map((c) => c.volume);
    case 'hl2':
      return candles.map((c) => (c.high + c.low) / 2);
    case 'hlc3':
      return candles.map((c) => (c.high + c.low + c.close) / 3);
    case 'ohlc4':
      return candles.map((c) => (c.open + c.high + c.low + c.close) / 4);
    case 'close':
    default:
      return candles.map((c) => c.close);
  }
}

function computeSmaSeries(source: number[], period: number): Array<number | null> {
  const values: Array<number | null> = new Array(source.length).fill(null);
  if (period < 1) return values;
  let sum = 0;
  for (let i = 0; i < source.length; i++) {
    sum += source[i];
    if (i >= period) {
      sum -= source[i - period];
    }
    if (i >= period - 1) {
      values[i] = sum / period;
    }
  }
  return values;
}

function computeEmaSeries(source: number[], period: number): Array<number | null> {
  const values: Array<number | null> = new Array(source.length).fill(null);
  if (period < 1 || source.length < period) return values;

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += source[i];
  }
  let prevEma = sum / period;
  values[period - 1] = prevEma;

  const multiplier = 2 / (period + 1);
  for (let i = period; i < source.length; i++) {
    prevEma = (source[i] - prevEma) * multiplier + prevEma;
    values[i] = prevEma;
  }
  return values;
}

function computeRsiSeries(source: number[], period: number): Array<number | null> {
  const values: Array<number | null> = new Array(source.length).fill(null);
  if (period < 1 || source.length <= period) return values;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = source[i] - source[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  values[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < source.length; i++) {
    const diff = source[i] - source[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    values[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return values;
}

function computeBollingerBands(
  source: number[],
  period: number,
  mult: number
): { upper: Array<number | null>; middle: Array<number | null>; lower: Array<number | null> } {
  const upper: Array<number | null> = new Array(source.length).fill(null);
  const middle = computeSmaSeries(source, period);
  const lower: Array<number | null> = new Array(source.length).fill(null);
  if (period < 1) return { upper, middle, lower };

  for (let i = period - 1; i < source.length; i++) {
    const mean = middle[i];
    if (mean === null) continue;
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = source[j] - mean;
      variance += diff * diff;
    }
    const stdDev = Math.sqrt(variance / period);
    upper[i] = mean + mult * stdDev;
    lower[i] = mean - mult * stdDev;
  }
  return { upper, middle, lower };
}

function computeMacdSeries(
  source: number[],
  fastPeriod: number,
  slowPeriod: number,
  signalPeriod: number
): { macd: Array<number | null>; signal: Array<number | null> } {
  const fastEma = computeEmaSeries(source, fastPeriod);
  const slowEma = computeEmaSeries(source, slowPeriod);
  const macd: Array<number | null> = new Array(source.length).fill(null);
  const signal: Array<number | null> = new Array(source.length).fill(null);

  const validIndices: number[] = [];
  for (let i = 0; i < source.length; i++) {
    const f = fastEma[i];
    const s = slowEma[i];
    if (f !== null && s !== null) {
      macd[i] = f - s;
      validIndices.push(i);
    }
  }

  if (signalPeriod >= 1 && validIndices.length >= signalPeriod) {
    let sum = 0;
    for (let k = 0; k < signalPeriod; k++) {
      sum += macd[validIndices[k]] ?? 0;
    }
    let prevSig = sum / signalPeriod;
    signal[validIndices[signalPeriod - 1]] = prevSig;

    const multiplier = 2 / (signalPeriod + 1);
    for (let k = signalPeriod; k < validIndices.length; k++) {
      const idx = validIndices[k];
      const val = macd[idx] ?? 0;
      prevSig = (val - prevSig) * multiplier + prevSig;
      signal[idx] = prevSig;
    }
  }

  return { macd, signal };
}

function computeAtrSeries(candles: Candle[], period: number): Array<number | null> {
  const values: Array<number | null> = new Array(candles.length).fill(null);
  if (period < 1 || candles.length < period) return values;

  const tr: number[] = new Array(candles.length).fill(0);
  tr[0] = candles[0].high - candles[0].low;
  for (let i = 1; i < candles.length; i++) {
    const highLow = candles[i].high - candles[i].low;
    const highPrevClose = Math.abs(candles[i].high - candles[i - 1].close);
    const lowPrevClose = Math.abs(candles[i].low - candles[i - 1].close);
    tr[i] = Math.max(highLow, highPrevClose, lowPrevClose);
  }

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += tr[i];
  }
  let prevAtr = sum / period;
  values[period - 1] = prevAtr;

  for (let i = period; i < candles.length; i++) {
    prevAtr = (prevAtr * (period - 1) + tr[i]) / period;
    values[i] = prevAtr;
  }

  return values;
}

function computeVwapSeries(candles: Candle[]): Array<number | null> {
  const values: Array<number | null> = new Array(candles.length).fill(null);
  let cumulativeTpVol = 0;
  let cumulativeVol = 0;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const tp = (c.high + c.low + c.close) / 3;
    const vol = Math.max(0, c.volume);
    cumulativeTpVol += tp * vol;
    cumulativeVol += vol;
    values[i] = cumulativeVol > 0 ? cumulativeTpVol / cumulativeVol : tp;
  }

  return values;
}

interface ParsedIndicator {
  kind: 'sma' | 'ema' | 'rsi' | 'bb' | 'macd' | 'atr' | 'vwap';
  period: number;
  src?: string;
  mult?: number;
  slowPeriod?: number;
  signalPeriod?: number;
  varNames?: string[];
}

interface PlotHint {
  target: string;
  color?: string;
  lineWidth?: number;
}

interface CrossCondition {
  kind: 'crossover' | 'crossunder';
  left: string;
  right: string;
}

const PINE_COLORS: Record<string, string> = {
  blue: '#2962ff',
  orange: '#ff9800',
  red: '#ef5350',
  green: '#26a69a',
  purple: '#ab47bc',
  teal: '#009688',
  yellow: '#fdd835',
  white: '#e0e3eb',
  gray: '#787b86',
  aqua: '#00bcd4',
  lime: '#66bb6a',
};

function resolvePlotColor(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{3,8}$/i.test(trimmed)) {
    return trimmed;
  }
  const named = trimmed.replace(/^color\./, '');
  return PINE_COLORS[named];
}

function parseHlines(source: string): Array<{ value: number; color?: string }> {
  const hlines: Array<{ value: number; color?: string }> = [];
  const hlineRegex = /\bhline\s*\(([^)]+)\)/gi;
  let match: RegExpExecArray | null;
  while ((match = hlineRegex.exec(source)) !== null) {
    const args = match[1].split(',').map((part) => part.trim());
    if (args.length === 0 || !args[0]) continue;
    const value = Number.parseFloat(args[0]);
    if (!Number.isFinite(value)) continue;

    let color: string | undefined;
    for (let i = 1; i < args.length; i++) {
      const colorMatch = /^color\s*=\s*(.+)$/i.exec(args[i]);
      if (colorMatch) {
        color = resolvePlotColor(colorMatch[1]);
        break;
      }
    }

    hlines.push(color ? { value, color } : { value });
  }
  return hlines;
}

function parseOverlay(source: string): boolean {
  const overlayMatch = /\b(?:indicator|strategy)\s*\([^)]*\boverlay\s*=\s*(true|false)/i.exec(source);
  if (overlayMatch) {
    return overlayMatch[1].toLowerCase() === 'true';
  }
  if (/\b(?:ta\.)?(?:rsi|macd)\s*\(/i.test(source)) {
    return false;
  }
  return true;
}

function parsePlotHints(source: string): Map<string, PlotHint> {
  const hints = new Map<string, PlotHint>();
  const plotRegex = /\bplot\s*\(([^)]+)\)/gi;
  let match: RegExpExecArray | null;
  while ((match = plotRegex.exec(source)) !== null) {
    const args = match[1].split(',').map((part) => part.trim());
    if (args.length === 0 || !args[0]) continue;
    const target = args[0];
    let color: string | undefined;
    let lineWidth: number | undefined;

    for (let i = 1; i < args.length; i++) {
      const arg = args[i];
      const colorMatch = /^color\s*=\s*(.+)$/i.exec(arg);
      if (colorMatch) {
        color = resolvePlotColor(colorMatch[1]);
        continue;
      }
      const lwMatch = /^linewidth\s*=\s*(\d+)$/i.exec(arg);
      if (lwMatch) {
        const parsed = Number.parseInt(lwMatch[1], 10);
        if (Number.isFinite(parsed)) {
          lineWidth = Math.min(5, Math.max(1, parsed));
        }
      }
    }

    if (color || lineWidth) {
      hints.set(target, { target, color, lineWidth });
    }
  }
  return hints;
}

function parseCrossConditions(source: string): CrossCondition[] {
  const conditions: CrossCondition[] = [];
  const crossRegex = /(?:ta\.)?(crossover|crossunder)\s*\(\s*([^,)\s]+)\s*,\s*([^)\s]+)\s*\)/gi;
  let match: RegExpExecArray | null;
  while ((match = crossRegex.exec(source)) !== null) {
    conditions.push({
      kind: match[1].toLowerCase() as 'crossover' | 'crossunder',
      left: match[2].trim(),
      right: match[3].trim(),
    });
  }
  return conditions;
}

function parseIndicators(source: string): ParsedIndicator[] {
  const indicators: ParsedIndicator[] = [];
  let match: RegExpExecArray | null;

  const basicRegex =
    /(?:([a-z_][a-z0-9_]*)\s*=\s*)?(?:ta\.)?(sma|ema|rsi)\s*\((?:([a-z_][a-z0-9_]*)\s*,\s*)?(\d+)\s*\)/gi;
  while ((match = basicRegex.exec(source)) !== null) {
    const varName = match[1]?.trim();
    const kind = match[2].toLowerCase() as 'sma' | 'ema' | 'rsi';
    const src = match[3]?.trim();
    const period = Math.max(1, Number.parseInt(match[4], 10));
    indicators.push({ kind, period, src, varNames: varName ? [varName] : undefined });
  }

  const bbRegex =
    /(?:\[([^\]]+)\]\s*=\s*)?(?:ta\.)?bb\s*\((?:([a-z_][a-z0-9_]*)\s*,\s*)?(\d+)(?:\s*,\s*([\d.]+))?\s*\)/gi;
  while ((match = bbRegex.exec(source)) !== null) {
    const varNames = match[1]
      ? match[1].split(',').map((v) => v.trim()).filter(Boolean)
      : undefined;
    const src = match[2]?.trim();
    const period = Math.max(1, Number.parseInt(match[3], 10));
    const mult = match[4] ? Math.max(0.1, Number.parseFloat(match[4])) : 2;
    indicators.push({ kind: 'bb', period, src, mult, varNames });
  }

  const macdRegex =
    /(?:\[([^\]]+)\]\s*=\s*)?(?:ta\.)?macd\s*\((?:([a-z_][a-z0-9_]*)\s*,\s*)?(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/gi;
  while ((match = macdRegex.exec(source)) !== null) {
    const varNames = match[1]
      ? match[1].split(',').map((v) => v.trim()).filter(Boolean)
      : undefined;
    const src = match[2]?.trim();
    const fast = Math.max(1, Number.parseInt(match[3], 10));
    const slow = Math.max(1, Number.parseInt(match[4], 10));
    const sig = Math.max(1, Number.parseInt(match[5], 10));
    indicators.push({ kind: 'macd', period: fast, src, slowPeriod: slow, signalPeriod: sig, varNames });
  }

  const atrRegex = /(?:([a-z_][a-z0-9_]*)\s*=\s*)?(?:ta\.)?atr\s*\(\s*(\d+)\s*\)/gi;
  while ((match = atrRegex.exec(source)) !== null) {
    const varName = match[1]?.trim();
    const period = Math.max(1, Number.parseInt(match[2], 10));
    indicators.push({ kind: 'atr', period, varNames: varName ? [varName] : undefined });
  }

  const vwapRegex = /(?:([a-z_][a-z0-9_]*)\s*=\s*)?(?:ta\.)?vwap\s*\(\s*\)/gi;
  while ((match = vwapRegex.exec(source)) !== null) {
    const varName = match[1]?.trim();
    indicators.push({ kind: 'vwap', period: 1, varNames: varName ? [varName] : undefined });
  }

  if (indicators.length === 0) {
    return [
      { kind: 'sma', period: 9 },
      { kind: 'sma', period: 21 },
    ];
  }
  return indicators;
}

function crossover(
  seriesA: Array<number | null>,
  seriesB: Array<number | null> | number
): boolean[] {
  const result = new Array<boolean>(seriesA.length).fill(false);
  for (let i = 1; i < seriesA.length; i++) {
    const prevA = seriesA[i - 1];
    const currA = seriesA[i];
    const prevB = typeof seriesB === 'number' ? seriesB : seriesB[i - 1];
    const currB = typeof seriesB === 'number' ? seriesB : seriesB[i];
    if (prevA === null || currA === null || prevB === null || currB === null) {
      continue;
    }
    if (prevA <= prevB && currA > currB) {
      result[i] = true;
    }
  }
  return result;
}

function crossunder(
  seriesA: Array<number | null>,
  seriesB: Array<number | null> | number
): boolean[] {
  const result = new Array<boolean>(seriesA.length).fill(false);
  for (let i = 1; i < seriesA.length; i++) {
    const prevA = seriesA[i - 1];
    const currA = seriesA[i];
    const prevB = typeof seriesB === 'number' ? seriesB : seriesB[i - 1];
    const currB = typeof seriesB === 'number' ? seriesB : seriesB[i];
    if (prevA === null || currA === null || prevB === null || currB === null) {
      continue;
    }
    if (prevA >= prevB && currA < currB) {
      result[i] = true;
    }
  }
  return result;
}

function simulateBacktest(markers: ScriptMarker[]): BacktestStats {
  let inPosition = false;
  let entryPrice = 0;
  let totalTrades = 0;
  let wins = 0;
  let grossProfitPct = 0;
  let grossLossPct = 0;
  let equity = 100;
  let peakEquity = 100;
  let maxDrawdownPct = 0;

  for (const marker of markers) {
    if (marker.type === 'buy' && !inPosition) {
      inPosition = true;
      entryPrice = marker.price;
    } else if (marker.type === 'sell' && inPosition && entryPrice > 0) {
      inPosition = false;
      const tradePct = ((marker.price - entryPrice) / entryPrice) * 100;
      totalTrades += 1;
      if (tradePct > 0) {
        wins += 1;
        grossProfitPct += tradePct;
      } else if (tradePct < 0) {
        grossLossPct += Math.abs(tradePct);
      }

      equity *= 1 + tradePct / 100;
      if (equity > peakEquity) {
        peakEquity = equity;
      }
      const drawdownPct = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
      if (drawdownPct > maxDrawdownPct) {
        maxDrawdownPct = drawdownPct;
      }
    }
  }

  const winRate = totalTrades > 0 ? Math.round((wins / totalTrades) * 100) : 0;
  const netProfitPct = Number((equity - 100).toFixed(2));
  const profitFactor =
    grossLossPct > 0
      ? Number((grossProfitPct / grossLossPct).toFixed(2))
      : grossProfitPct > 0
        ? Number.POSITIVE_INFINITY
        : 0;

  return {
    totalTrades,
    winRate,
    netProfitPct,
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    profitFactor,
  };
}

function formatBacktestLog(stats: BacktestStats): string {
  const pnlSign = stats.netProfitPct >= 0 ? '+' : '';
  const pfText = Number.isFinite(stats.profitFactor) ? stats.profitFactor.toFixed(2) : '∞';
  return `Backtest Summary — Trades: ${stats.totalTrades} | Win Rate: ${stats.winRate}% | Net PnL: ${pnlSign}${stats.netProfitPct.toFixed(2)}% | Max DD: ${stats.maxDrawdownPct.toFixed(2)}% | Profit Factor: ${pfText}`;
}

const LINE_COLORS = ['#2962ff', '#ff9800', '#ab47bc', '#26a69a', '#ef5350'];

/**
 * Evaluates a Pine-like script (source string or ScriptTrigger) against candle history
 * and returns plottable lines, crossover markers, signals, and strategy tester metrics.
 */
export function evaluateScriptStub(
  scriptOrCode: ScriptTrigger | string,
  candles: Candle[]
): ScriptEvaluationResult {
  const enabled = typeof scriptOrCode === 'string' ? true : scriptOrCode.enabled;
  const source = typeof scriptOrCode === 'string' ? scriptOrCode : scriptOrCode.source;
  const overlay = parseOverlay(source);
  const hlines = parseHlines(source);

  if (!enabled || candles.length === 0) {
    const emptyStats: BacktestStats = {
      totalTrades: 0,
      winRate: 0,
      netProfitPct: 0,
      maxDrawdownPct: 0,
      profitFactor: 0,
    };
    return {
      triggered: false,
      message: !enabled ? 'Script disabled.' : 'No candles to evaluate.',
      overlay,
      ...(hlines.length > 0 ? { hlines } : {}),
      signals: [],
      lines: [],
      markers: [],
      stats: emptyStats,
      logs: [formatBacktestLog(emptyStats)],
    };
  }

  const indicators = parseIndicators(source);
  const plotHints = parsePlotHints(source);
  const crossConditions = parseCrossConditions(source);

  const lines: ScriptPlotLine[] = [];
  const maLines: ScriptPlotLine[] = [];
  const varSeries = new Map<string, Array<number | null>>();
  let rsiLine: ScriptPlotLine | undefined;
  let bbBands: { upper: Array<number | null>; lower: Array<number | null>; period: number } | undefined;
  let macdPair: { macd: Array<number | null>; signal: Array<number | null>; label: string } | undefined;

  const applyPlotHint = (line: ScriptPlotLine, varName?: string) => {
    const hint = (varName ? plotHints.get(varName) : undefined) ?? plotHints.get(line.name);
    if (!hint) return;
    if (hint.color) line.color = hint.color;
    if (hint.lineWidth !== undefined) line.lineWidth = hint.lineWidth;
  };

  indicators.forEach((ind, idx) => {
    const color = LINE_COLORS[idx % LINE_COLORS.length];
    const srcSeries = extractSourceSeries(candles, ind.src);

    if (ind.kind === 'bb') {
      const mult = ind.mult ?? 2;
      const bands = computeBollingerBands(srcSeries, ind.period, mult);
      const upperLine: ScriptPlotLine = { name: `BB Upper(${ind.period})`, color: '#2962ff', values: bands.upper };
      const middleLine: ScriptPlotLine = { name: `BB Basis(${ind.period})`, color: '#ff9800', values: bands.middle };
      const lowerLine: ScriptPlotLine = { name: `BB Lower(${ind.period})`, color: '#2962ff', values: bands.lower };

      applyPlotHint(middleLine, ind.varNames?.[0]);
      applyPlotHint(upperLine, ind.varNames?.[1]);
      applyPlotHint(lowerLine, ind.varNames?.[2]);

      if (ind.varNames?.[0]) varSeries.set(ind.varNames[0], bands.middle);
      if (ind.varNames?.[1]) varSeries.set(ind.varNames[1], bands.upper);
      if (ind.varNames?.[2]) varSeries.set(ind.varNames[2], bands.lower);

      lines.push(upperLine, middleLine, lowerLine);
      bbBands = { upper: bands.upper, lower: bands.lower, period: ind.period };
    } else if (ind.kind === 'macd') {
      const slow = ind.slowPeriod ?? 26;
      const sig = ind.signalPeriod ?? 9;
      const series = computeMacdSeries(srcSeries, ind.period, slow, sig);
      const macdLine: ScriptPlotLine = { name: `MACD(${ind.period},${slow})`, color: '#2962ff', values: series.macd };
      const sigLine: ScriptPlotLine = { name: `Signal(${sig})`, color: '#ff9800', values: series.signal };

      applyPlotHint(macdLine, ind.varNames?.[0]);
      applyPlotHint(sigLine, ind.varNames?.[1]);

      if (ind.varNames?.[0]) varSeries.set(ind.varNames[0], series.macd);
      if (ind.varNames?.[1]) varSeries.set(ind.varNames[1], series.signal);

      lines.push(macdLine, sigLine);
      macdPair = { macd: series.macd, signal: series.signal, label: `MACD(${ind.period},${slow},${sig})` };
    } else if (ind.kind === 'rsi') {
      const line: ScriptPlotLine = {
        name: `RSI(${ind.period})`,
        color,
        values: computeRsiSeries(srcSeries, ind.period),
      };
      applyPlotHint(line, ind.varNames?.[0]);
      if (ind.varNames?.[0]) varSeries.set(ind.varNames[0], line.values);
      lines.push(line);
      rsiLine = line;
    } else if (ind.kind === 'atr') {
      const line: ScriptPlotLine = {
        name: `ATR(${ind.period})`,
        color,
        values: computeAtrSeries(candles, ind.period),
      };
      applyPlotHint(line, ind.varNames?.[0]);
      if (ind.varNames?.[0]) varSeries.set(ind.varNames[0], line.values);
      lines.push(line);
    } else if (ind.kind === 'vwap') {
      const line: ScriptPlotLine = {
        name: 'VWAP',
        color,
        values: computeVwapSeries(candles),
      };
      applyPlotHint(line, ind.varNames?.[0]);
      if (ind.varNames?.[0]) varSeries.set(ind.varNames[0], line.values);
      lines.push(line);
      maLines.push(line);
    } else {
      const values =
        ind.kind === 'ema'
          ? computeEmaSeries(srcSeries, ind.period)
          : computeSmaSeries(srcSeries, ind.period);
      const line: ScriptPlotLine = {
        name: `${ind.kind.toUpperCase()}(${ind.period})`,
        color,
        values,
      };
      applyPlotHint(line, ind.varNames?.[0]);
      if (ind.varNames?.[0]) varSeries.set(ind.varNames[0], values);
      lines.push(line);
      maLines.push(line);
    }
  });

  const resolveOperand = (token: string): Array<number | null> | number | null => {
    const varMatch = varSeries.get(token);
    if (varMatch) return varMatch;
    const num = Number.parseFloat(token);
    if (Number.isFinite(num) && /^-?\d+(\.\d+)?$/.test(token)) {
      return num;
    }
    const lower = token.toLowerCase();
    if (['close', 'open', 'high', 'low', 'volume', 'hl2', 'hlc3', 'ohlc4'].includes(lower)) {
      return extractSourceSeries(candles, lower);
    }
    return null;
  };

  const signals: ScriptSignal[] = [];
  const markers: ScriptMarker[] = [];
  const logs: string[] = [];
  let inPosition = false;

  const buyCond = crossConditions.find((c) => c.kind === 'crossover');
  const sellCond = crossConditions.find((c) => c.kind === 'crossunder');
  const resolvedBuyLeft = buyCond ? resolveOperand(buyCond.left) : null;
  const resolvedBuyRight = buyCond ? resolveOperand(buyCond.right) : null;
  const resolvedSellLeft = sellCond ? resolveOperand(sellCond.left) : null;
  const resolvedSellRight = sellCond ? resolveOperand(sellCond.right) : null;

  if (
    buyCond &&
    sellCond &&
    Array.isArray(resolvedBuyLeft) &&
    resolvedBuyRight !== null &&
    Array.isArray(resolvedSellLeft) &&
    resolvedSellRight !== null
  ) {
    const buyCrosses = crossover(resolvedBuyLeft, resolvedBuyRight);
    const sellCrosses = crossunder(resolvedSellLeft, resolvedSellRight);

    for (let i = 1; i < candles.length; i++) {
      const candle = candles[i];
      if (!inPosition && buyCrosses[i]) {
        inPosition = true;
        const reason = `${buyCond.left} crossed above ${buyCond.right}`;
        signals.push({ time: candle.time, type: 'buy', price: candle.close, reason });
        markers.push({ index: i, type: 'buy', price: candle.close, label: 'BUY' });
      } else if (inPosition && sellCrosses[i]) {
        inPosition = false;
        const reason = `${sellCond.left} crossed below ${sellCond.right}`;
        signals.push({ time: candle.time, type: 'sell', price: candle.close, reason });
        markers.push({ index: i, type: 'sell', price: candle.close, label: 'SELL' });
      }
    }
  } else if (maLines.length >= 2) {
    const fast = maLines[0];
    const slow = maLines[1];
    const buyCrosses = crossover(fast.values, slow.values);
    const sellCrosses = crossunder(fast.values, slow.values);

    for (let i = 1; i < candles.length; i++) {
      const candle = candles[i];
      if (!inPosition && buyCrosses[i]) {
        inPosition = true;
        const reason = `${fast.name} crossed above ${slow.name}`;
        signals.push({ time: candle.time, type: 'buy', price: candle.close, reason });
        markers.push({ index: i, type: 'buy', price: candle.close, label: 'BUY' });
      } else if (inPosition && sellCrosses[i]) {
        inPosition = false;
        const reason = `${fast.name} crossed below ${slow.name}`;
        signals.push({ time: candle.time, type: 'sell', price: candle.close, reason });
        markers.push({ index: i, type: 'sell', price: candle.close, label: 'SELL' });
      }
    }
  } else if (bbBands) {
    const closes = candles.map((c) => c.close);
    const buyCrosses = crossover(closes, bbBands.lower);
    const sellCrosses = crossunder(closes, bbBands.upper);

    for (let i = 1; i < candles.length; i++) {
      const candle = candles[i];
      if (!inPosition && buyCrosses[i]) {
        inPosition = true;
        const reason = `Close crossed above BB Lower(${bbBands.period})`;
        signals.push({ time: candle.time, type: 'buy', price: candle.close, reason });
        markers.push({ index: i, type: 'buy', price: candle.close, label: 'BUY' });
      } else if (inPosition && sellCrosses[i]) {
        inPosition = false;
        const reason = `Close crossed below BB Upper(${bbBands.period})`;
        signals.push({ time: candle.time, type: 'sell', price: candle.close, reason });
        markers.push({ index: i, type: 'sell', price: candle.close, label: 'SELL' });
      }
    }
  } else if (macdPair) {
    const buyCrosses = crossover(macdPair.macd, macdPair.signal);
    const sellCrosses = crossunder(macdPair.macd, macdPair.signal);

    for (let i = 1; i < candles.length; i++) {
      const candle = candles[i];
      if (!inPosition && buyCrosses[i]) {
        inPosition = true;
        const reason = `${macdPair.label} crossed above Signal`;
        signals.push({ time: candle.time, type: 'buy', price: candle.close, reason });
        markers.push({ index: i, type: 'buy', price: candle.close, label: 'BUY' });
      } else if (inPosition && sellCrosses[i]) {
        inPosition = false;
        const reason = `${macdPair.label} crossed below Signal`;
        signals.push({ time: candle.time, type: 'sell', price: candle.close, reason });
        markers.push({ index: i, type: 'sell', price: candle.close, label: 'SELL' });
      }
    }
  } else if (rsiLine) {
    const buyCrosses = crossover(rsiLine.values, 30);
    const sellCrosses = crossunder(rsiLine.values, 70);

    for (let i = 1; i < candles.length; i++) {
      const candle = candles[i];
      if (!inPosition && buyCrosses[i]) {
        inPosition = true;
        const reason = `${rsiLine.name} crossed above 30`;
        signals.push({ time: candle.time, type: 'buy', price: candle.close, reason });
        markers.push({ index: i, type: 'buy', price: candle.close, label: 'BUY' });
      } else if (inPosition && sellCrosses[i]) {
        inPosition = false;
        const reason = `${rsiLine.name} crossed below 70`;
        signals.push({ time: candle.time, type: 'sell', price: candle.close, reason });
        markers.push({ index: i, type: 'sell', price: candle.close, label: 'SELL' });
      }
    }
  }

  const stats = simulateBacktest(markers);
  logs.push(formatBacktestLog(stats));
  const lastSignal = signals[signals.length - 1];

  return {
    triggered: signals.length > 0,
    message: lastSignal
      ? `Last signal: ${lastSignal.type.toUpperCase()} @ ${lastSignal.price.toFixed(2)} (${lastSignal.reason})`
      : 'No crossover signals in current range.',
    overlay,
    ...(hlines.length > 0 ? { hlines } : {}),
    signals,
    lines,
    markers,
    stats,
    logs,
  };
}
