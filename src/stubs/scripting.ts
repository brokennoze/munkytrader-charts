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
  signals: ScriptSignal[];
  lines: ScriptPlotLine[];
  markers: ScriptMarker[];
  stats: BacktestStats;
  logs: string[];
}

const STORAGE_KEY = 'tradingview_clone_saved_scripts_v1';

const BUILT_IN_SCRIPTS: ScriptTrigger[] = [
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
    return parsed as ScriptTrigger[];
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

function computeSmaSeries(candles: Candle[], period: number): Array<number | null> {
  const values: Array<number | null> = new Array(candles.length).fill(null);
  if (period < 1) return values;
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) {
      sum -= candles[i - period].close;
    }
    if (i >= period - 1) {
      values[i] = sum / period;
    }
  }
  return values;
}

function computeEmaSeries(candles: Candle[], period: number): Array<number | null> {
  const values: Array<number | null> = new Array(candles.length).fill(null);
  if (period < 1 || candles.length < period) return values;

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i].close;
  }
  let prevEma = sum / period;
  values[period - 1] = prevEma;

  const multiplier = 2 / (period + 1);
  for (let i = period; i < candles.length; i++) {
    prevEma = (candles[i].close - prevEma) * multiplier + prevEma;
    values[i] = prevEma;
  }
  return values;
}

function computeRsiSeries(candles: Candle[], period: number): Array<number | null> {
  const values: Array<number | null> = new Array(candles.length).fill(null);
  if (period < 1 || candles.length <= period) return values;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  values[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    values[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return values;
}

function computeBollingerBands(
  candles: Candle[],
  period: number,
  mult: number
): { upper: Array<number | null>; middle: Array<number | null>; lower: Array<number | null> } {
  const upper: Array<number | null> = new Array(candles.length).fill(null);
  const middle = computeSmaSeries(candles, period);
  const lower: Array<number | null> = new Array(candles.length).fill(null);
  if (period < 1) return { upper, middle, lower };

  for (let i = period - 1; i < candles.length; i++) {
    const mean = middle[i];
    if (mean === null) continue;
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = candles[j].close - mean;
      variance += diff * diff;
    }
    const stdDev = Math.sqrt(variance / period);
    upper[i] = mean + mult * stdDev;
    lower[i] = mean - mult * stdDev;
  }
  return { upper, middle, lower };
}

function computeMacdSeries(
  candles: Candle[],
  fastPeriod: number,
  slowPeriod: number,
  signalPeriod: number
): { macd: Array<number | null>; signal: Array<number | null> } {
  const fastEma = computeEmaSeries(candles, fastPeriod);
  const slowEma = computeEmaSeries(candles, slowPeriod);
  const macd: Array<number | null> = new Array(candles.length).fill(null);
  const signal: Array<number | null> = new Array(candles.length).fill(null);

  const validIndices: number[] = [];
  for (let i = 0; i < candles.length; i++) {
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

interface ParsedIndicator {
  kind: 'sma' | 'ema' | 'rsi' | 'bb' | 'macd';
  period: number;
  mult?: number;
  slowPeriod?: number;
  signalPeriod?: number;
}

function parseIndicators(source: string): ParsedIndicator[] {
  const indicators: ParsedIndicator[] = [];

  const basicRegex = /(?:ta\.)?(sma|ema|rsi)\s*\((?:[^,)]*,\s*)?(\d+)\s*\)/gi;
  let match: RegExpExecArray | null;
  while ((match = basicRegex.exec(source)) !== null) {
    const kind = match[1].toLowerCase() as 'sma' | 'ema' | 'rsi';
    const period = Math.max(1, Number.parseInt(match[2], 10));
    indicators.push({ kind, period });
  }

  const bbRegex = /(?:ta\.)?bb\s*\((?:[^,)]*,\s*)?(\d+)(?:\s*,\s*([\d.]+))?\s*\)/gi;
  while ((match = bbRegex.exec(source)) !== null) {
    const period = Math.max(1, Number.parseInt(match[1], 10));
    const mult = match[2] ? Math.max(0.1, Number.parseFloat(match[2])) : 2;
    indicators.push({ kind: 'bb', period, mult });
  }

  const macdRegex = /(?:ta\.)?macd\s*\((?:[^,)]*,\s*)?(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/gi;
  while ((match = macdRegex.exec(source)) !== null) {
    const fast = Math.max(1, Number.parseInt(match[1], 10));
    const slow = Math.max(1, Number.parseInt(match[2], 10));
    const sig = Math.max(1, Number.parseInt(match[3], 10));
    indicators.push({ kind: 'macd', period: fast, slowPeriod: slow, signalPeriod: sig });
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
      signals: [],
      lines: [],
      markers: [],
      stats: emptyStats,
      logs: [formatBacktestLog(emptyStats)],
    };
  }

  const indicators = parseIndicators(source);
  const lines: ScriptPlotLine[] = [];
  const maLines: ScriptPlotLine[] = [];
  let rsiLine: ScriptPlotLine | undefined;
  let bbBands: { upper: Array<number | null>; lower: Array<number | null>; period: number } | undefined;
  let macdPair: { macd: Array<number | null>; signal: Array<number | null>; label: string } | undefined;

  indicators.forEach((ind, idx) => {
    const color = LINE_COLORS[idx % LINE_COLORS.length];
    if (ind.kind === 'bb') {
      const mult = ind.mult ?? 2;
      const bands = computeBollingerBands(candles, ind.period, mult);
      lines.push(
        { name: `BB Upper(${ind.period})`, color: '#2962ff', values: bands.upper },
        { name: `BB Basis(${ind.period})`, color: '#ff9800', values: bands.middle },
        { name: `BB Lower(${ind.period})`, color: '#2962ff', values: bands.lower }
      );
      bbBands = { upper: bands.upper, lower: bands.lower, period: ind.period };
    } else if (ind.kind === 'macd') {
      const slow = ind.slowPeriod ?? 26;
      const sig = ind.signalPeriod ?? 9;
      const series = computeMacdSeries(candles, ind.period, slow, sig);
      lines.push(
        { name: `MACD(${ind.period},${slow})`, color: '#2962ff', values: series.macd },
        { name: `Signal(${sig})`, color: '#ff9800', values: series.signal }
      );
      macdPair = { macd: series.macd, signal: series.signal, label: `MACD(${ind.period},${slow},${sig})` };
    } else if (ind.kind === 'rsi') {
      const line: ScriptPlotLine = {
        name: `RSI(${ind.period})`,
        color,
        values: computeRsiSeries(candles, ind.period),
      };
      lines.push(line);
      rsiLine = line;
    } else {
      const values =
        ind.kind === 'ema'
          ? computeEmaSeries(candles, ind.period)
          : computeSmaSeries(candles, ind.period);
      const line: ScriptPlotLine = {
        name: `${ind.kind.toUpperCase()}(${ind.period})`,
        color,
        values,
      };
      lines.push(line);
      maLines.push(line);
    }
  });

  const signals: ScriptSignal[] = [];
  const markers: ScriptMarker[] = [];
  const logs: string[] = [];
  let inPosition = false;

  if (maLines.length >= 2) {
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
    signals,
    lines,
    markers,
    stats,
    logs,
  };
}
