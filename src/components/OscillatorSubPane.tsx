import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Candle } from '../types/market';
import { computeATR, computeMACD, computeRSI, computeStochastic } from '../stubs/indicators';

export type OscillatorMode =
  | 'rsi'
  | 'macd'
  | 'stoch'
  | 'atr'
  | 'cci'
  | 'willr'
  | 'obv'
  | 'mfi'
  | 'roc'
  | 'mom'
  | 'technicals'
  | 'off';

interface OscillatorSubPaneProps {
  candles: Candle[];
  visibleCount?: number;
  mode?: OscillatorMode;
  onModeChange?: (mode: OscillatorMode) => void;
}

const DEFAULT_PANE_HEIGHT = 110;
const MIN_PANE_HEIGHT = 80;
const MAX_PANE_HEIGHT = 280;
const AXIS_WIDTH = 52;
const PAD_TOP = 8;
const PAD_BOTTOM = 8;
const SETTINGS_STORAGE_KEY = 'chartview_oscillator_settings_v1';
const HEIGHT_STORAGE_KEY = 'chartview_oscillator_height_v1';

function loadPaneHeight(): number {
  try {
    const raw = window.localStorage.getItem(HEIGHT_STORAGE_KEY);
    if (!raw) return DEFAULT_PANE_HEIGHT;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return DEFAULT_PANE_HEIGHT;
    return Math.max(MIN_PANE_HEIGHT, Math.min(MAX_PANE_HEIGHT, Math.round(parsed)));
  } catch {
    return DEFAULT_PANE_HEIGHT;
  }
}

interface OscillatorSettings {
  rsiPeriod: number;
  macdFast: number;
  macdSlow: number;
  macdSignal: number;
  stochK: number;
  stochSmoothK: number;
  stochD: number;
  atrPeriod: number;
  cciPeriod: number;
  willrPeriod: number;
  mfiPeriod: number;
  rocPeriod: number;
  momPeriod: number;
}

const DEFAULT_SETTINGS: OscillatorSettings = {
  rsiPeriod: 14,
  macdFast: 12,
  macdSlow: 26,
  macdSignal: 9,
  stochK: 14,
  stochSmoothK: 3,
  stochD: 3,
  atrPeriod: 14,
  cciPeriod: 20,
  willrPeriod: 14,
  mfiPeriod: 14,
  rocPeriod: 12,
  momPeriod: 10,
};

function loadOscillatorSettings(): OscillatorSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<OscillatorSettings>;
    const num = (val: unknown, fallback: number, min: number, max: number) =>
      typeof val === 'number' && Number.isFinite(val)
        ? Math.max(min, Math.min(max, Math.round(val)))
        : fallback;
    return {
      rsiPeriod: num(parsed.rsiPeriod, DEFAULT_SETTINGS.rsiPeriod, 2, 100),
      macdFast: num(parsed.macdFast, DEFAULT_SETTINGS.macdFast, 2, 100),
      macdSlow: num(parsed.macdSlow, DEFAULT_SETTINGS.macdSlow, 2, 200),
      macdSignal: num(parsed.macdSignal, DEFAULT_SETTINGS.macdSignal, 2, 100),
      stochK: num(parsed.stochK, DEFAULT_SETTINGS.stochK, 1, 100),
      stochSmoothK: num(parsed.stochSmoothK, DEFAULT_SETTINGS.stochSmoothK, 1, 50),
      stochD: num(parsed.stochD, DEFAULT_SETTINGS.stochD, 1, 50),
      atrPeriod: num(parsed.atrPeriod, DEFAULT_SETTINGS.atrPeriod, 1, 200),
      cciPeriod: num(parsed.cciPeriod, DEFAULT_SETTINGS.cciPeriod, 2, 200),
      willrPeriod: num(parsed.willrPeriod, DEFAULT_SETTINGS.willrPeriod, 2, 200),
      mfiPeriod: num(parsed.mfiPeriod, DEFAULT_SETTINGS.mfiPeriod, 2, 200),
      rocPeriod: num(parsed.rocPeriod, DEFAULT_SETTINGS.rocPeriod, 1, 200),
      momPeriod: num(parsed.momPeriod, DEFAULT_SETTINGS.momPeriod, 1, 200),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function getLastValid(arr: (number | null)[]): number | null {
  for (let i = arr.length - 1; i >= 0; i--) {
    if (arr[i] !== null) return arr[i];
  }
  return null;
}

type SignalAction = 'buy' | 'neutral' | 'sell';

interface SignalCounts {
  buy: number;
  neutral: number;
  sell: number;
}

interface MtfBiasItem {
  tf: '5m' | '15m' | '1H' | '4H' | '1D';
  bias: 'Bull' | 'Bear' | 'Flat';
}

const MTF_TIMEFRAMES: { tf: MtfBiasItem['tf']; step: number }[] = [
  { tf: '5m', step: 1 },
  { tf: '15m', step: 3 },
  { tf: '1H', step: 6 },
  { tf: '4H', step: 12 },
  { tf: '1D', step: 24 },
];

function computeMtfConfluence(candles: Candle[]): MtfBiasItem[] {
  if (candles.length === 0) {
    return MTF_TIMEFRAMES.map(({ tf }) => ({ tf, bias: 'Flat' }));
  }

  return MTF_TIMEFRAMES.map(({ tf, step }) => {
    const sampled: number[] = [];
    for (let i = candles.length - 1; i >= 0; i -= step) {
      sampled.push(candles[i].close);
    }
    sampled.reverse();

    if (sampled.length < 3) {
      return { tf, bias: 'Flat' };
    }

    const latest = sampled[sampled.length - 1];
    const emaFast = computeLatestEMA(sampled, Math.min(5, sampled.length));
    const emaSlow = computeLatestEMA(sampled, Math.min(13, sampled.length));

    if (emaFast === null || emaSlow === null || emaSlow === 0) {
      const prev = sampled[0];
      const pct = prev !== 0 ? (latest - prev) / prev : 0;
      if (pct > 0.0005) return { tf, bias: 'Bull' };
      if (pct < -0.0005) return { tf, bias: 'Bear' };
      return { tf, bias: 'Flat' };
    }

    const emaSpread = (emaFast - emaSlow) / emaSlow;
    const priceVsFast = (latest - emaFast) / emaFast;
    const score = emaSpread * 0.65 + priceVsFast * 0.35;

    if (score > 0.0005) return { tf, bias: 'Bull' };
    if (score < -0.0005) return { tf, bias: 'Bear' };
    return { tf, bias: 'Flat' };
  });
}

interface TechnicalsSummary {
  oscillators: SignalCounts;
  movingAverages: SignalCounts;
  total: SignalCounts;
  score: number; // -1 to +1
  rating: 'Strong Sell' | 'Sell' | 'Neutral' | 'Buy' | 'Strong Buy';
  color: string;
}

function computeLatestSMA(closes: number[], period: number): number | null {
  if (closes.length < period || period <= 0) return null;
  let sum = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    sum += closes[i];
  }
  return sum / period;
}

function computeLatestEMA(closes: number[], period: number): number | null {
  if (closes.length < period || period <= 0) return null;
  let ema = 0;
  for (let i = 0; i < period; i++) {
    ema += closes[i];
  }
  ema /= period;
  const k = 2 / (period + 1);
  for (let i = period; i < closes.length; i++) {
    ema = closes[i] * k + ema * (1 - k);
  }
  return ema;
}

function computeTechnicalsSummary(candles: Candle[]): TechnicalsSummary {
  const oscillators: SignalCounts = { buy: 0, neutral: 0, sell: 0 };
  const movingAverages: SignalCounts = { buy: 0, neutral: 0, sell: 0 };

  if (candles.length === 0) {
    return {
      oscillators,
      movingAverages,
      total: { buy: 0, neutral: 0, sell: 0 },
      score: 0,
      rating: 'Neutral',
      color: '#94a3b8',
    };
  }

  const recordSignal = (counts: SignalCounts, action: SignalAction) => {
    counts[action] += 1;
  };

  // 1. RSI(14)
  const rsiVal = getLastValid(computeRSI(candles, 14));
  if (rsiVal !== null) {
    if (rsiVal < 30) recordSignal(oscillators, 'buy');
    else if (rsiVal > 70) recordSignal(oscillators, 'sell');
    else recordSignal(oscillators, 'neutral');
  }

  // 2. MACD(12, 26, 9)
  const macdRes = computeMACD(candles, 12, 26, 9);
  const macdVal = getLastValid(macdRes.macd);
  const macdSig = getLastValid(macdRes.signal);
  if (macdVal !== null && macdSig !== null) {
    if (macdVal > macdSig) recordSignal(oscillators, 'buy');
    else if (macdVal < macdSig) recordSignal(oscillators, 'sell');
    else recordSignal(oscillators, 'neutral');
  }

  // 3. Stoch(14, 3, 3)
  const stochRes = computeStochastic(candles, 14, 3, 3);
  const stochK = getLastValid(stochRes.k);
  if (stochK !== null) {
    if (stochK < 20) recordSignal(oscillators, 'buy');
    else if (stochK > 80) recordSignal(oscillators, 'sell');
    else recordSignal(oscillators, 'neutral');
  }

  // Moving Averages: SMA(10, 20, 50) & EMA(10, 20, 50)
  const closes = candles.map((c) => c.close);
  const latestClose = closes[closes.length - 1];
  for (const period of [10, 20, 50]) {
    const sma = computeLatestSMA(closes, period);
    if (sma !== null) {
      if (latestClose > sma) recordSignal(movingAverages, 'buy');
      else if (latestClose < sma) recordSignal(movingAverages, 'sell');
      else recordSignal(movingAverages, 'neutral');
    }
    const ema = computeLatestEMA(closes, period);
    if (ema !== null) {
      if (latestClose > ema) recordSignal(movingAverages, 'buy');
      else if (latestClose < ema) recordSignal(movingAverages, 'sell');
      else recordSignal(movingAverages, 'neutral');
    }
  }

  const total: SignalCounts = {
    buy: oscillators.buy + movingAverages.buy,
    neutral: oscillators.neutral + movingAverages.neutral,
    sell: oscillators.sell + movingAverages.sell,
  };
  const count = total.buy + total.neutral + total.sell;
  const score = count > 0 ? (total.buy - total.sell) / count : 0;

  let rating: TechnicalsSummary['rating'] = 'Neutral';
  let color = '#94a3b8';
  if (score >= 0.5) {
    rating = 'Strong Buy';
    color = '#22c55e';
  } else if (score >= 0.1) {
    rating = 'Buy';
    color = '#10b981';
  } else if (score <= -0.5) {
    rating = 'Strong Sell';
    color = '#ef4444';
  } else if (score <= -0.1) {
    rating = 'Sell';
    color = '#f97316';
  }

  return { oscillators, movingAverages, total, score, rating, color };
}

function computeCCI(candles: Candle[], period = 20): (number | null)[] {
  const result: (number | null)[] = new Array(candles.length).fill(null);
  if (period < 2 || candles.length < period) return result;

  const tp = candles.map((c) => (c.high + c.low + c.close) / 3);
  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += tp[j];
    }
    const sma = sum / period;
    let devSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      devSum += Math.abs(tp[j] - sma);
    }
    const meanDev = devSum / period;
    result[i] = meanDev === 0 ? 0 : (tp[i] - sma) / (0.015 * meanDev);
  }
  return result;
}

function computeWilliamsR(candles: Candle[], period = 14): (number | null)[] {
  const result: (number | null)[] = new Array(candles.length).fill(null);
  if (period < 2 || candles.length < period) return result;

  for (let i = period - 1; i < candles.length; i++) {
    let highestHigh = -Infinity;
    let lowestLow = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      if (candles[j].high > highestHigh) highestHigh = candles[j].high;
      if (candles[j].low < lowestLow) lowestLow = candles[j].low;
    }
    const range = highestHigh - lowestLow;
    result[i] = range === 0 ? -50 : ((highestHigh - candles[i].close) / range) * -100;
  }
  return result;
}

function computeOBV(candles: Candle[]): (number | null)[] {
  if (candles.length === 0) return [];
  const result: (number | null)[] = new Array(candles.length).fill(null);
  let obv = 0;
  result[0] = obv;
  for (let i = 1; i < candles.length; i++) {
    const vol = candles[i].volume ?? 0;
    if (candles[i].close > candles[i - 1].close) {
      obv += vol;
    } else if (candles[i].close < candles[i - 1].close) {
      obv -= vol;
    }
    result[i] = obv;
  }
  return result;
}

function computeROC(candles: Candle[], period = 12): (number | null)[] {
  const result: (number | null)[] = new Array(candles.length).fill(null);
  if (period < 1 || candles.length <= period) return result;

  for (let i = period; i < candles.length; i++) {
    const prevClose = candles[i - period].close;
    result[i] = prevClose === 0 ? 0 : ((candles[i].close - prevClose) / prevClose) * 100;
  }
  return result;
}

function computeMOM(candles: Candle[], period = 10): (number | null)[] {
  const result: (number | null)[] = new Array(candles.length).fill(null);
  if (period < 1 || candles.length <= period) return result;

  for (let i = period; i < candles.length; i++) {
    result[i] = candles[i].close - candles[i - period].close;
  }
  return result;
}

function computeMFI(candles: Candle[], period = 14): (number | null)[] {
  const result: (number | null)[] = new Array(candles.length).fill(null);
  if (period < 2 || candles.length <= period) return result;

  const tp = candles.map((c) => (c.high + c.low + c.close) / 3);
  const rmf = candles.map((c, i) => tp[i] * (c.volume ?? 0));

  for (let i = period; i < candles.length; i++) {
    let posFlow = 0;
    let negFlow = 0;
    for (let j = i - period + 1; j <= i; j++) {
      if (tp[j] > tp[j - 1]) {
        posFlow += rmf[j];
      } else if (tp[j] < tp[j - 1]) {
        negFlow += rmf[j];
      }
    }
    if (negFlow === 0) {
      result[i] = posFlow === 0 ? 50 : 100;
    } else {
      const mr = posFlow / negFlow;
      result[i] = 100 - 100 / (1 + mr);
    }
  }
  return result;
}

function formatCompactValue(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return val.toFixed(0);
}

const PIVOT_LOOKBACK = 5;

function drawDivergences(
  ctx: CanvasRenderingContext2D,
  candles: Candle[],
  startIdx: number,
  sliceLen: number,
  oscSeries: (number | null)[],
  xAt: (localIdx: number) => number,
  yAt: (val: number) => number,
  plotW: number,
  canvasHeight: number,
) {
  if (sliceLen < PIVOT_LOOKBACK * 2 + 1) return;

  const pivotLows: number[] = [];
  const pivotHighs: number[] = [];

  for (let i = PIVOT_LOOKBACK; i <= sliceLen - 1 - PIVOT_LOOKBACK; i++) {
    const center = oscSeries[startIdx + i];
    if (center === null) continue;

    let isLow = true;
    let isHigh = true;
    for (let j = i - PIVOT_LOOKBACK; j <= i + PIVOT_LOOKBACK; j++) {
      if (j === i) continue;
      const neighbor = oscSeries[startIdx + j];
      if (neighbor === null) {
        isLow = false;
        isHigh = false;
        break;
      }
      if (center >= neighbor) isLow = false;
      if (center <= neighbor) isHigh = false;
      if (!isLow && !isHigh) break;
    }

    if (isLow) pivotLows.push(i);
    if (isHigh) pivotHighs.push(i);
  }

  const drawSignal = (p1: number, p2: number, kind: 'BULL' | 'BEAR') => {
    const v1 = oscSeries[startIdx + p1];
    const v2 = oscSeries[startIdx + p2];
    if (v1 === null || v2 === null) return;

    const x1 = xAt(p1);
    const y1 = yAt(v1);
    const x2 = xAt(p2);
    const y2 = yAt(v2);
    const color = kind === 'BULL' ? '#22c55e' : '#ef4444';

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x1, y1, 2.5, 0, Math.PI * 2);
    ctx.arc(x2, y2, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Badge near p2
    ctx.font = 'bold 9px monospace';
    const badgeW = 30;
    const badgeH = 13;
    const badgeX = Math.max(2, Math.min(plotW - badgeW - 2, x2 - badgeW / 2));
    const rawBadgeY = kind === 'BULL' ? y2 + 5 : y2 - badgeH - 5;
    const badgeY = Math.max(PAD_TOP, Math.min(canvasHeight - PAD_BOTTOM - badgeH, rawBadgeY));

    ctx.fillStyle = kind === 'BULL' ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
    ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(kind, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);
    ctx.restore();
  };

  for (let k = 1; k < pivotLows.length; k++) {
    const p1 = pivotLows[k - 1];
    const p2 = pivotLows[k];
    const osc1 = oscSeries[startIdx + p1];
    const osc2 = oscSeries[startIdx + p2];
    if (osc1 === null || osc2 === null) continue;
    if (candles[startIdx + p2].low < candles[startIdx + p1].low && osc2 > osc1) {
      drawSignal(p1, p2, 'BULL');
    }
  }

  for (let k = 1; k < pivotHighs.length; k++) {
    const p1 = pivotHighs[k - 1];
    const p2 = pivotHighs[k];
    const osc1 = oscSeries[startIdx + p1];
    const osc2 = oscSeries[startIdx + p2];
    if (osc1 === null || osc2 === null) continue;
    if (candles[startIdx + p2].high > candles[startIdx + p1].high && osc2 < osc1) {
      drawSignal(p1, p2, 'BEAR');
    }
  }
}

export const OscillatorSubPane: React.FC<OscillatorSubPaneProps> = ({
  candles,
  visibleCount = 80,
  mode: controlledMode,
  onModeChange,
}) => {
  const [internalMode, setInternalMode] = useState<OscillatorMode>('rsi');
  const mode = controlledMode ?? internalMode;

  const setMode = (next: OscillatorMode) => {
    if (onModeChange) {
      onModeChange(next);
    } else {
      setInternalMode(next);
    }
  };

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState<number>(600);
  const [paneHeight, setPaneHeight] = useState<number>(() => loadPaneHeight());
  const [isHandleHovered, setIsHandleHovered] = useState<boolean>(false);
  const [isResizing, setIsResizing] = useState<boolean>(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(HEIGHT_STORAGE_KEY, String(paneHeight));
    } catch {
      // Ignore storage errors
    }
  }, [paneHeight]);

  const [initialSettings] = useState<OscillatorSettings>(() => loadOscillatorSettings());
  const [rsiPeriod, setRsiPeriod] = useState<number>(initialSettings.rsiPeriod);
  const [macdFast, setMacdFast] = useState<number>(initialSettings.macdFast);
  const [macdSlow, setMacdSlow] = useState<number>(initialSettings.macdSlow);
  const [macdSignal, setMacdSignal] = useState<number>(initialSettings.macdSignal);
  const [stochK, setStochK] = useState<number>(initialSettings.stochK);
  const [stochSmoothK, setStochSmoothK] = useState<number>(initialSettings.stochSmoothK);
  const [stochD, setStochD] = useState<number>(initialSettings.stochD);
  const [atrPeriod, setAtrPeriod] = useState<number>(initialSettings.atrPeriod);
  const [cciPeriod, setCciPeriod] = useState<number>(initialSettings.cciPeriod);
  const [willrPeriod, setWillrPeriod] = useState<number>(initialSettings.willrPeriod);
  const [mfiPeriod, setMfiPeriod] = useState<number>(initialSettings.mfiPeriod);
  const [rocPeriod, setRocPeriod] = useState<number>(initialSettings.rocPeriod);
  const [momPeriod, setMomPeriod] = useState<number>(initialSettings.momPeriod);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [showDivergence, setShowDivergence] = useState<boolean>(true);
  const [showRsiMa, setShowRsiMa] = useState<boolean>(true);
  const [hoverState, setHoverState] = useState<{ localIdx: number; y: number } | null>(null);

  useEffect(() => {
    try {
      const payload: OscillatorSettings = {
        rsiPeriod,
        macdFast,
        macdSlow,
        macdSignal,
        stochK,
        stochSmoothK,
        stochD,
        atrPeriod,
        cciPeriod,
        willrPeriod,
        mfiPeriod,
        rocPeriod,
        momPeriod,
      };
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [rsiPeriod, macdFast, macdSlow, macdSignal, stochK, stochSmoothK, stochD, atrPeriod, cciPeriod, willrPeriod, mfiPeriod, rocPeriod, momPeriod]);

  const rsiValues = useMemo(
    () => (mode === 'rsi' ? computeRSI(candles, rsiPeriod) : []),
    [mode, candles, rsiPeriod],
  );
  const rsiMaValues = useMemo(() => {
    if (mode !== 'rsi' || !showRsiMa) return [];
    const period = 14;
    const result: (number | null)[] = new Array(rsiValues.length).fill(null);
    let sum = 0;
    let count = 0;
    for (let i = 0; i < rsiValues.length; i++) {
      const v = rsiValues[i];
      if (v === null) {
        sum = 0;
        count = 0;
        continue;
      }
      sum += v;
      count += 1;
      if (count > period) {
        const old = rsiValues[i - period];
        if (old !== null) sum -= old;
        count = period;
      }
      if (count === period) {
        result[i] = sum / period;
      }
    }
    return result;
  }, [mode, showRsiMa, rsiValues]);
  const macdData = useMemo(
    () =>
      mode === 'macd'
        ? computeMACD(candles, macdFast, macdSlow, macdSignal)
        : { macd: [], signal: [], histogram: [] },
    [mode, candles, macdFast, macdSlow, macdSignal],
  );
  const stochData = useMemo(
    () =>
      mode === 'stoch'
        ? computeStochastic(candles, stochK, stochSmoothK, stochD)
        : { k: [], d: [] },
    [mode, candles, stochK, stochSmoothK, stochD],
  );
  const atrValues = useMemo(
    () => (mode === 'atr' ? computeATR(candles, atrPeriod) : []),
    [mode, candles, atrPeriod],
  );
  const cciValues = useMemo(
    () => (mode === 'cci' ? computeCCI(candles, cciPeriod) : []),
    [mode, candles, cciPeriod],
  );
  const willrValues = useMemo(
    () => (mode === 'willr' ? computeWilliamsR(candles, willrPeriod) : []),
    [mode, candles, willrPeriod],
  );
  const obvValues = useMemo(
    () => (mode === 'obv' ? computeOBV(candles) : []),
    [mode, candles],
  );
  const mfiValues = useMemo(
    () => (mode === 'mfi' ? computeMFI(candles, mfiPeriod) : []),
    [mode, candles, mfiPeriod],
  );
  const rocValues = useMemo(
    () => (mode === 'roc' ? computeROC(candles, rocPeriod) : []),
    [mode, candles, rocPeriod],
  );
  const momValues = useMemo(
    () => (mode === 'mom' ? computeMOM(candles, momPeriod) : []),
    [mode, candles, momPeriod],
  );
  const technicalsSummary = useMemo(
    () => (mode === 'technicals' ? computeTechnicalsSummary(candles) : null),
    [mode, candles],
  );

  const mtfConfluence = useMemo(
    () => (mode === 'technicals' ? computeMtfConfluence(candles) : []),
    [mode, candles],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const nextWidth = Math.max(100, Math.floor(el.clientWidth));
      setWidth(nextWidth);
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(paneHeight * dpr));
  }, [width, paneHeight, mode]);

  useEffect(() => {
    if (mode === 'off' || mode === 'technicals') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background
    ctx.fillStyle = '#131722';
    ctx.fillRect(0, 0, width, paneHeight);

    const plotW = Math.max(20, width - AXIS_WIDTH);
    const plotH = paneHeight - PAD_TOP - PAD_BOTTOM;

    // Top border
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0.5);
    ctx.lineTo(width, 0.5);
    ctx.stroke();

    const count = Math.min(candles.length, Math.max(10, visibleCount));
    const startIdx = Math.max(0, candles.length - count);
    const sliceLen = candles.length - startIdx;
    if (sliceLen <= 0) return;

    const stepX = plotW / sliceLen;
    const xAt = (localIdx: number) => (localIdx + 0.5) * stepX;

    if (mode === 'rsi') {
      const yAt = (val: number) => {
        const clamped = Math.max(0, Math.min(100, val));
        return PAD_TOP + ((100 - clamped) / 100) * plotH;
      };

      // Overbought (70-100) and Oversold (0-30) shaded bands
      ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
      ctx.fillRect(0, yAt(100), plotW, yAt(70) - yAt(100));
      ctx.fillStyle = 'rgba(34, 197, 94, 0.12)';
      ctx.fillRect(0, yAt(30), plotW, yAt(0) - yAt(30));

      // Dashed reference lines: 70 (overbought) and 30 (oversold)
      // Overbought (80-100) and Oversold (0-20) shaded bands
      ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
      ctx.fillRect(0, yAt(100), plotW, yAt(80) - yAt(100));
      ctx.fillStyle = 'rgba(34, 197, 94, 0.12)';
      ctx.fillRect(0, yAt(20), plotW, yAt(0) - yAt(20));

      const drawRefLine = (level: number, color: string, label: string) => {
        const y = Math.round(yAt(level)) + 0.5;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, plotW + 6, y);
      };

      drawRefLine(70, 'rgba(239, 68, 68, 0.55)', '70');
      drawRefLine(50, 'rgba(148, 163, 184, 0.25)', '50');
      drawRefLine(30, 'rgba(34, 197, 94, 0.55)', '30');

      // RSI line
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < sliceLen; i++) {
        const v = rsiValues[startIdx + i];
        if (v === null) {
          started = false;
          continue;
        }
        const x = xAt(i);
        const y = yAt(v);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();

      if (showRsiMa) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        let maStarted = false;
        for (let i = 0; i < sliceLen; i++) {
          const v = rsiMaValues[startIdx + i];
          if (v === null) {
            maStarted = false;
            continue;
          }
          const x = xAt(i);
          const y = yAt(v);
          if (!maStarted) {
            ctx.moveTo(x, y);
            maStarted = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      }

      if (showDivergence) {
        drawDivergences(ctx, candles, startIdx, sliceLen, rsiValues, xAt, yAt, plotW, paneHeight);
      }
    } else if (mode === 'macd') {
      let minVal = 0;
      let maxVal = 0;
      for (let i = 0; i < sliceLen; i++) {
        const idx = startIdx + i;
        const m = macdData.macd[idx];
        const s = macdData.signal[idx];
        const h = macdData.histogram[idx];
        if (m !== null) {
          minVal = Math.min(minVal, m);
          maxVal = Math.max(maxVal, m);
        }
        if (s !== null) {
          minVal = Math.min(minVal, s);
          maxVal = Math.max(maxVal, s);
        }
        if (h !== null) {
          minVal = Math.min(minVal, h);
          maxVal = Math.max(maxVal, h);
        }
      }

      const range = maxVal - minVal || 1;
      const yAt = (val: number) => PAD_TOP + ((maxVal - val) / range) * plotH;
      const zeroY = yAt(0);

      // Zero line
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, Math.round(zeroY) + 0.5);
      ctx.lineTo(plotW, Math.round(zeroY) + 0.5);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('0', plotW + 6, zeroY);

      // Histogram bars
      const barW = Math.max(1, stepX * 0.6);
      for (let i = 0; i < sliceLen; i++) {
        const h = macdData.histogram[startIdx + i];
        if (h === null) continue;
        const x = xAt(i) - barW / 2;
        const y = yAt(h);
        ctx.fillStyle = h >= 0 ? 'rgba(34, 197, 94, 0.65)' : 'rgba(239, 68, 68, 0.65)';
        const top = Math.min(zeroY, y);
        const height = Math.max(1, Math.abs(y - zeroY));
        ctx.fillRect(x, top, barW, height);
      }

      // Helper for MACD & Signal lines
      const drawSeries = (series: (number | null)[], color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < sliceLen; i++) {
          const v = series[startIdx + i];
          if (v === null) {
            started = false;
            continue;
          }
          const x = xAt(i);
          const y = yAt(v);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      };

      drawSeries(macdData.macd, '#3b82f6');
      drawSeries(macdData.signal, '#f59e0b');

      if (showDivergence) {
        drawDivergences(ctx, candles, startIdx, sliceLen, macdData.macd, xAt, yAt, plotW, paneHeight);
      }
    } else if (mode === 'stoch') {
      const yAt = (val: number) => {
        const clamped = Math.max(0, Math.min(100, val));
        return PAD_TOP + ((100 - clamped) / 100) * plotH;
      };

      // Overbought (80-100) and Oversold (0-20) shaded bands
      ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
      ctx.fillRect(0, yAt(100), plotW, yAt(80) - yAt(100));
      ctx.fillStyle = 'rgba(34, 197, 94, 0.12)';
      ctx.fillRect(0, yAt(20), plotW, yAt(0) - yAt(20));

      const drawRefLine = (level: number, color: string, label: string) => {
        const y = Math.round(yAt(level)) + 0.5;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, plotW + 6, y);
      };

      drawRefLine(80, 'rgba(239, 68, 68, 0.55)', '80');
      drawRefLine(20, 'rgba(34, 197, 94, 0.55)', '20');

      const drawSeries = (series: (number | null)[], color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < sliceLen; i++) {
          const v = series[startIdx + i];
          if (v === null) {
            started = false;
            continue;
          }
          const x = xAt(i);
          const y = yAt(v);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      };

      drawSeries(stochData.k, '#3b82f6');
      drawSeries(stochData.d, '#f59e0b');
    } else if (mode === 'atr') {
      let minVal = Infinity;
      let maxVal = -Infinity;
      for (let i = 0; i < sliceLen; i++) {
        const v = atrValues[startIdx + i];
        if (v !== null) {
          if (v < minVal) minVal = v;
          if (v > maxVal) maxVal = v;
        }
      }

      if (minVal !== Infinity && maxVal !== -Infinity) {
        const range = maxVal - minVal || 1;
        const yAt = (val: number) => PAD_TOP + ((maxVal - val) / range) * plotH;

        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(maxVal.toFixed(2), plotW + 6, PAD_TOP + 4);
        ctx.fillText(minVal.toFixed(2), plotW + 6, paneHeight - PAD_BOTTOM - 4);

        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < sliceLen; i++) {
          const v = atrValues[startIdx + i];
          if (v === null) {
            started = false;
            continue;
          }
          const x = xAt(i);
          const y = yAt(v);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      }
    } else if (mode === 'cci') {
      let minVal = -120;
      let maxVal = 120;
      for (let i = 0; i < sliceLen; i++) {
        const v = cciValues[startIdx + i];
        if (v !== null) {
          if (v < minVal) minVal = v;
          if (v > maxVal) maxVal = v;
        }
      }
      const range = Math.max(1, maxVal - minVal);
      const yAt = (val: number) => PAD_TOP + ((maxVal - val) / range) * plotH;

      // Overbought (> +100) and Oversold (< -100) shaded bands
      ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
      ctx.fillRect(0, PAD_TOP, plotW, Math.max(0, yAt(100) - PAD_TOP));
      ctx.fillStyle = 'rgba(34, 197, 94, 0.12)';
      ctx.fillRect(0, yAt(-100), plotW, Math.max(0, PAD_TOP + plotH - yAt(-100)));

      const drawRefLine = (level: number, color: string, label: string) => {
        const y = Math.round(yAt(level)) + 0.5;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, plotW + 6, y);
        ctx.restore();
      };

      drawRefLine(100, 'rgba(239, 68, 68, 0.45)', '+100');
      drawRefLine(0, 'rgba(148, 163, 184, 0.35)', '0');
      drawRefLine(-100, 'rgba(34, 197, 94, 0.45)', '-100');

      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < sliceLen; i++) {
        const v = cciValues[startIdx + i];
        if (v === null) {
          started = false;
          continue;
        }
        const x = xAt(i);
        const y = yAt(v);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      if (showDivergence) {
        drawDivergences(ctx, candles, startIdx, sliceLen, cciValues, xAt, yAt, plotW, paneHeight);
      }
    } else if (mode === 'willr') {
      const yAt = (val: number) => {
        const clamped = Math.max(-100, Math.min(0, val));
        return PAD_TOP + ((0 - clamped) / 100) * plotH;
      };

      // Overbought (-20 to 0) and Oversold (-100 to -80) shaded bands
      ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
      ctx.fillRect(0, yAt(0), plotW, yAt(-20) - yAt(0));
      ctx.fillStyle = 'rgba(34, 197, 94, 0.12)';
      ctx.fillRect(0, yAt(-80), plotW, yAt(-100) - yAt(-80));

      const drawRefLine = (level: number, color: string, label: string) => {
        const y = Math.round(yAt(level)) + 0.5;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, plotW + 6, y);
        ctx.restore();
      };

      drawRefLine(-20, 'rgba(239, 68, 68, 0.45)', '-20');
      drawRefLine(-80, 'rgba(34, 197, 94, 0.45)', '-80');

      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < sliceLen; i++) {
        const v = willrValues[startIdx + i];
        if (v === null) {
          started = false;
          continue;
        }
        const x = xAt(i);
        const y = yAt(v);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      if (showDivergence) {
        drawDivergences(ctx, candles, startIdx, sliceLen, willrValues, xAt, yAt, plotW, paneHeight);
      }
    } else if (mode === 'obv') {
      let minVal = Infinity;
      let maxVal = -Infinity;
      for (let i = 0; i < sliceLen; i++) {
        const v = obvValues[startIdx + i];
        if (v !== null) {
          if (v < minVal) minVal = v;
          if (v > maxVal) maxVal = v;
        }
      }
      if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
        minVal = 0;
        maxVal = 1;
      }
      const range = Math.max(1, maxVal - minVal);
      const yAt = (val: number) => PAD_TOP + ((maxVal - val) / range) * plotH;

      const drawAxisLabel = (val: number, y: number) => {
        ctx.save();
        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatCompactValue(val), plotW + 6, y);
        ctx.restore();
      };

      drawAxisLabel(maxVal, PAD_TOP + 6);
      drawAxisLabel(minVal, PAD_TOP + plotH - 6);

      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < sliceLen; i++) {
        const v = obvValues[startIdx + i];
        if (v === null) {
          started = false;
          continue;
        }
        const x = xAt(i);
        const y = yAt(v);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      if (showDivergence) {
        drawDivergences(ctx, candles, startIdx, sliceLen, obvValues, xAt, yAt, plotW, paneHeight);
      }
    } else if (mode === 'mfi') {
      const yAt = (val: number) => {
        const clamped = Math.max(0, Math.min(100, val));
        return PAD_TOP + ((100 - clamped) / 100) * plotH;
      };

      // Overbought (80-100) and Oversold (0-20) shaded bands
      ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
      ctx.fillRect(0, yAt(100), plotW, yAt(80) - yAt(100));
      ctx.fillStyle = 'rgba(34, 197, 94, 0.12)';
      ctx.fillRect(0, yAt(20), plotW, yAt(0) - yAt(20));

      const drawRefLine = (level: number, color: string, label: string) => {
        const y = Math.round(yAt(level)) + 0.5;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, plotW + 6, y);
        ctx.restore();
      };

      drawRefLine(80, 'rgba(239, 68, 68, 0.45)', '80');
      drawRefLine(50, 'rgba(148, 163, 184, 0.25)', '50');
      drawRefLine(20, 'rgba(34, 197, 94, 0.45)', '20');

      ctx.strokeStyle = '#14b8a6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < sliceLen; i++) {
        const v = mfiValues[startIdx + i];
        if (v === null) {
          started = false;
          continue;
        }
        const x = xAt(i);
        const y = yAt(v);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      if (showDivergence) {
        drawDivergences(ctx, candles, startIdx, sliceLen, mfiValues, xAt, yAt, plotW, paneHeight);
      }
    } else if (mode === 'roc' || mode === 'mom') {
      const series = mode === 'roc' ? rocValues : momValues;
      let minVal = 0;
      let maxVal = 0;
      for (let i = 0; i < sliceLen; i++) {
        const v = series[startIdx + i];
        if (v !== null) {
          if (v < minVal) minVal = v;
          if (v > maxVal) maxVal = v;
        }
      }
      if (minVal === maxVal) {
        minVal -= 1;
        maxVal += 1;
      }
      const pad = (maxVal - minVal) * 0.08;
      minVal -= pad;
      maxVal += pad;
      const range = Math.max(1e-6, maxVal - minVal);
      const yAt = (val: number) => PAD_TOP + ((maxVal - val) / range) * plotH;

      const zeroY = Math.round(yAt(0)) + 0.5;
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, zeroY);
      ctx.lineTo(plotW, zeroY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('0', plotW + 6, zeroY);
      ctx.restore();

      ctx.strokeStyle = mode === 'roc' ? '#38bdf8' : '#a855f7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < sliceLen; i++) {
        const v = series[startIdx + i];
        if (v === null) {
          started = false;
          continue;
        }
        const x = xAt(i);
        const y = yAt(v);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }

    if (hoverState && hoverState.localIdx >= 0 && hoverState.localIdx < sliceLen) {
      const hx = Math.round(xAt(hoverState.localIdx)) + 0.5;
      const hy = Math.round(hoverState.y) + 0.5;
      const dataIdx = startIdx + hoverState.localIdx;

      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);

      ctx.beginPath();
      ctx.moveTo(hx, 0);
      ctx.lineTo(hx, paneHeight);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, hy);
      ctx.lineTo(plotW, hy);
      ctx.stroke();
      ctx.restore();

      let readout = '';
      if (mode === 'rsi') {
        const v = rsiValues[dataIdx];
        readout = `RSI(${rsiPeriod}): ${v !== null ? v.toFixed(1) : '--'}`;
      } else if (mode === 'macd') {
        const m = macdData.macd[dataIdx];
        const s = macdData.signal[dataIdx];
        const h = macdData.histogram[dataIdx];
        readout = `MACD: ${m !== null ? m.toFixed(2) : '--'}  Sig: ${s !== null ? s.toFixed(2) : '--'}  Hist: ${h !== null ? h.toFixed(2) : '--'}`;
      } else if (mode === 'stoch') {
        const k = stochData.k[dataIdx];
        const d = stochData.d[dataIdx];
        readout = `%K: ${k !== null ? k.toFixed(1) : '--'}  %D: ${d !== null ? d.toFixed(1) : '--'}`;
      } else if (mode === 'atr') {
        const v = atrValues[dataIdx];
        readout = `ATR(${atrPeriod}): ${v !== null ? v.toFixed(2) : '--'}`;
      } else if (mode === 'cci') {
        const v = cciValues[dataIdx];
        readout = `CCI(${cciPeriod}): ${v !== null ? v.toFixed(1) : '--'}`;
      } else if (mode === 'willr') {
        const v = willrValues[dataIdx];
        readout = `W%R(${willrPeriod}): ${v !== null ? v.toFixed(1) : '--'}`;
      } else if (mode === 'obv') {
        const v = obvValues[dataIdx];
        readout = `OBV: ${v !== null ? formatCompactValue(v) : '--'}`;
      } else if (mode === 'mfi') {
        const v = mfiValues[dataIdx];
        readout = `MFI(${mfiPeriod}): ${v !== null ? v.toFixed(1) : '--'}`;
      } else if (mode === 'roc') {
        const v = rocValues[dataIdx];
        readout = `ROC(${rocPeriod}): ${v !== null ? `${v.toFixed(2)}%` : '--'}`;
      } else if (mode === 'mom') {
        const v = momValues[dataIdx];
        readout = `MOM(${momPeriod}): ${v !== null ? v.toFixed(2) : '--'}`;
      }

      if (readout) {
        ctx.save();
        ctx.font = '10px monospace';
        const textW = ctx.measureText(readout).width;
        const boxX = 6;
        const boxY = 4;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(boxX, boxY, textW + 10, 16);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1;
        ctx.strokeRect(boxX + 0.5, boxY + 0.5, textW + 9, 15);
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(readout, boxX + 5, boxY + 8);
        ctx.restore();
      }
    }
  }, [candles, visibleCount, mode, width, paneHeight, rsiValues, rsiMaValues, showRsiMa, macdData, stochData, atrValues, cciValues, willrValues, obvValues, mfiValues, rocValues, momValues, hoverState, showDivergence, rsiPeriod, atrPeriod, cciPeriod, willrPeriod, mfiPeriod, rocPeriod, momPeriod]);

  if (mode === 'off') return null;

  const latestRsi = getLastValid(rsiValues);
  const latestMacd = getLastValid(macdData.macd);
  const latestSignal = getLastValid(macdData.signal);
  const latestHist = getLastValid(macdData.histogram);
  const latestStochK = getLastValid(stochData.k);
  const latestStochD = getLastValid(stochData.d);
  const latestAtr = getLastValid(atrValues);
  const latestCci = getLastValid(cciValues);
  const latestWillr = getLastValid(willrValues);
  const latestObv = getLastValid(obvValues);
  const latestMfi = getLastValid(mfiValues);
  const latestRoc = getLastValid(rocValues);
  const latestMom = getLastValid(momValues);

  const statusBadge = (() => {
    let state: 'Overbought' | 'Oversold' | 'Neutral' | null = null;
    if (mode === 'rsi' && latestRsi !== null) {
      state = latestRsi >= 70 ? 'Overbought' : latestRsi <= 30 ? 'Oversold' : 'Neutral';
    } else if (mode === 'stoch' && latestStochK !== null) {
      state = latestStochK >= 80 ? 'Overbought' : latestStochK <= 20 ? 'Oversold' : 'Neutral';
    } else if (mode === 'cci' && latestCci !== null) {
      state = latestCci >= 100 ? 'Overbought' : latestCci <= -100 ? 'Oversold' : 'Neutral';
    } else if (mode === 'willr' && latestWillr !== null) {
      state = latestWillr >= -20 ? 'Overbought' : latestWillr <= -80 ? 'Oversold' : 'Neutral';
    } else if (mode === 'mfi' && latestMfi !== null) {
      state = latestMfi >= 80 ? 'Overbought' : latestMfi <= 20 ? 'Oversold' : 'Neutral';
    }
    if (!state) return null;
    const color = state === 'Overbought' ? '#ef4444' : state === 'Oversold' ? '#22c55e' : '#94a3b8';
    const bg =
      state === 'Overbought'
        ? 'rgba(239, 68, 68, 0.15)'
        : state === 'Oversold'
          ? 'rgba(34, 197, 94, 0.15)'
          : 'rgba(148, 163, 184, 0.15)';
    return { label: state, color, bg };
  })();

  return (
    <div
      ref={containerRef}
      className="tv-oscillator-subpane"
      style={{
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        background: '#131722',
        borderTop: '1px solid rgba(148, 163, 184, 0.18)',
        userSelect: 'none',
      }}
    >
      <div
        onMouseEnter={() => setIsHandleHovered(true)}
        onMouseLeave={() => setIsHandleHovered(false)}
        onMouseDown={(e) => {
          e.preventDefault();
          const startY = e.clientY;
          const startHeight = paneHeight;
          setIsResizing(true);

          const handleMouseMove = (moveEvent: MouseEvent) => {
            const delta = startY - moveEvent.clientY;
            const next = Math.max(MIN_PANE_HEIGHT, Math.min(MAX_PANE_HEIGHT, Math.round(startHeight + delta)));
            setPaneHeight(next);
          };

          const handleMouseUp = () => {
            setIsResizing(false);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
          };

          window.addEventListener('mousemove', handleMouseMove);
          window.addEventListener('mouseup', handleMouseUp);
        }}
        title="Drag to resize oscillator height"
        style={{
          height: '4px',
          width: '100%',
          cursor: 'ns-resize',
          background: isResizing || isHandleHovered ? '#2962ff' : 'transparent',
          transition: 'background 120ms ease',
        }}
      />
      <div
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '3px 8px',
          fontSize: '11px',
          color: '#cbd5e1',
          background: '#181c27',
          borderBottom: '1px solid rgba(148, 163, 184, 0.12)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {mode === 'rsi' ? (
            <span>
              RSI ({rsiPeriod}):{' '}
              <strong
                style={{
                  color:
                    latestRsi === null
                      ? '#94a3b8'
                      : latestRsi >= 70
                        ? '#ef4444'
                        : latestRsi <= 30
                          ? '#22c55e'
                          : '#a855f7',
                }}
              >
                {latestRsi !== null ? latestRsi.toFixed(2) : '—'}
              </strong>
            </span>
          ) : mode === 'macd' ? (
            <span style={{ display: 'inline-flex', gap: '8px' }}>
              <span>
                MACD:{' '}
                <strong style={{ color: '#3b82f6' }}>
                  {latestMacd !== null ? latestMacd.toFixed(2) : '—'}
                </strong>
              </span>
              <span>
                Sig:{' '}
                <strong style={{ color: '#f59e0b' }}>
                  {latestSignal !== null ? latestSignal.toFixed(2) : '—'}
                </strong>
              </span>
              <span>
                Hist:{' '}
                <strong
                  style={{
                    color:
                      latestHist === null
                        ? '#94a3b8'
                        : latestHist >= 0
                          ? '#22c55e'
                          : '#ef4444',
                  }}
                >
                  {latestHist !== null ? latestHist.toFixed(2) : '—'}
                </strong>
              </span>
            </span>
          ) : mode === 'stoch' ? (
            <span style={{ display: 'inline-flex', gap: '8px' }}>
              <span>
                %K:{' '}
                <strong style={{ color: '#3b82f6' }}>
                  {latestStochK !== null ? latestStochK.toFixed(2) : '—'}
                </strong>
              </span>
              <span>
                %D:{' '}
                <strong style={{ color: '#f59e0b' }}>
                  {latestStochD !== null ? latestStochD.toFixed(2) : '—'}
                </strong>
              </span>
            </span>
          ) : mode === 'atr' ? (
            <span>
              ATR ({atrPeriod}):{' '}
              <strong style={{ color: '#06b6d4' }}>
                {latestAtr !== null ? latestAtr.toFixed(2) : '—'}
              </strong>
            </span>
          ) : mode === 'cci' ? (
            <span>
              CCI ({cciPeriod}):{' '}
              <strong
                style={{
                  color:
                    latestCci === null
                      ? '#94a3b8'
                      : latestCci >= 100
                        ? '#ef4444'
                        : latestCci <= -100
                          ? '#22c55e'
                          : '#eab308',
                }}
              >
                {latestCci !== null ? latestCci.toFixed(2) : '—'}
              </strong>
            </span>
          ) : mode === 'willr' ? (
            <span>
              W%R ({willrPeriod}):{' '}
              <strong
                style={{
                  color:
                    latestWillr === null
                      ? '#94a3b8'
                      : latestWillr >= -20
                        ? '#ef4444'
                        : latestWillr <= -80
                          ? '#22c55e'
                          : '#ec4899',
                }}
              >
                {latestWillr !== null ? latestWillr.toFixed(2) : '—'}
              </strong>
            </span>
          ) : mode === 'obv' ? (
            <span>
              OBV:{' '}
              <strong style={{ color: '#06b6d4' }}>
                {latestObv !== null ? formatCompactValue(latestObv) : '—'}
              </strong>
            </span>
          ) : mode === 'roc' ? (
            <span>
              ROC ({rocPeriod}):{' '}
              <strong style={{ color: latestRoc === null ? '#94a3b8' : latestRoc >= 0 ? '#22c55e' : '#ef4444' }}>
                {latestRoc !== null ? `${latestRoc.toFixed(2)}%` : '—'}
              </strong>
            </span>
          ) : mode === 'mom' ? (
            <span>
              MOM ({momPeriod}):{' '}
              <strong style={{ color: latestMom === null ? '#94a3b8' : latestMom >= 0 ? '#22c55e' : '#ef4444' }}>
                {latestMom !== null ? latestMom.toFixed(2) : '—'}
              </strong>
            </span>
          ) : mode === 'technicals' ? (
            <span>
              Technicals:{' '}
              <strong style={{ color: technicalsSummary?.color ?? '#94a3b8' }}>
                {technicalsSummary?.rating ?? 'Neutral'}
              </strong>
            </span>
          ) : (
            <span>
              MFI ({mfiPeriod}):{' '}
              <strong
                style={{
                  color:
                    latestMfi === null
                      ? '#94a3b8'
                      : latestMfi >= 80
                        ? '#ef4444'
                        : latestMfi <= 20
                          ? '#22c55e'
                          : '#14b8a6',
                }}
              >
                {latestMfi !== null ? latestMfi.toFixed(2) : '—'}
              </strong>
            </span>
          )}
          {statusBadge && (
            <span
              style={{
                padding: '1px 6px',
                fontSize: '10px',
                fontWeight: 600,
                borderRadius: '3px',
                color: statusBadge.color,
                background: statusBadge.bg,
                border: `1px solid ${statusBadge.color}33`,
              }}
            >
              {statusBadge.label}
            </span>
          )}
        </div>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          {mode === 'rsi' && (
            <button
              type="button"
              title="Toggle RSI Moving Average (SMA 14)"
              onClick={() => setShowRsiMa((prev) => !prev)}
              style={{
                padding: '1px 5px',
                fontSize: '10px',
                borderRadius: '3px',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                background: showRsiMa ? '#2962ff' : 'transparent',
                color: showRsiMa ? '#ffffff' : '#94a3b8',
                cursor: 'pointer',
              }}
            >
              MA
            </button>
          )}
          <button
            type="button"
            title="Toggle divergence overlay"
            onClick={() => setShowDivergence((prev) => !prev)}
            style={{
              padding: '1px 5px',
              fontSize: '10px',
              borderRadius: '3px',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              background: showDivergence ? '#2962ff' : 'transparent',
              color: showDivergence ? '#ffffff' : '#94a3b8',
              cursor: 'pointer',
            }}
          >
            Div
          </button>
          <button
            type="button"
            title="Oscillator settings"
            onClick={() => setSettingsOpen((prev) => !prev)}
            style={{
              padding: '1px 5px',
              fontSize: '10px',
              borderRadius: '3px',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              background: settingsOpen ? '#2962ff' : 'transparent',
              color: settingsOpen ? '#ffffff' : '#94a3b8',
              cursor: 'pointer',
            }}
          >
            ⚙
          </button>
          {(['rsi', 'macd', 'stoch', 'atr', 'cci', 'willr', 'obv', 'mfi', 'roc', 'mom', 'technicals', 'off'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              style={{
                padding: '1px 6px',
                fontSize: '10px',
                borderRadius: '3px',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                background: mode === m ? '#2962ff' : 'transparent',
                color: mode === m ? '#ffffff' : '#94a3b8',
                cursor: 'pointer',
                textTransform: 'uppercase',
              }}
            >
              {m === 'willr' ? 'W%R' : m === 'technicals' ? 'TECH' : m}
            </button>
          ))}
        </div>

        {settingsOpen && (
          <div
            style={{
              position: 'absolute',
              top: '100%',
              right: 8,
              marginTop: '4px',
              zIndex: 20,
              background: '#1e222d',
              border: '1px solid rgba(148, 163, 184, 0.28)',
              borderRadius: '4px',
              padding: '8px 10px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.45)',
              fontSize: '11px',
              color: '#cbd5e1',
            }}
          >
            {mode === 'mfi' && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span>Period</span>
                <input
                  type="number"
                  min={2}
                  max={200}
                  value={mfiPeriod}
                  onChange={(e) => setMfiPeriod(Math.max(2, Math.min(200, Number(e.target.value) || 2)))}
                  style={{
                    width: '48px',
                    background: '#131722',
                    color: '#e2e8f0',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    borderRadius: '3px',
                    padding: '2px 4px',
                    fontSize: '11px',
                  }}
                />
              </label>
            )}
            {mode === 'rsi' && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span>Period</span>
                <input
                  type="number"
                  min={2}
                  max={200}
                  value={rsiPeriod}
                  onChange={(e) => setRsiPeriod(Math.max(2, Math.min(200, Number(e.target.value) || 2)))}
                  style={{
                    width: '48px',
                    padding: '2px 4px',
                    background: '#131722',
                    color: '#e2e8f0',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    borderRadius: '3px',
                    fontSize: '11px',
                  }}
                />
              </label>
            )}
            {mode === 'stoch' && (
              <>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <span>%K</span>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={stochK}
                    onChange={(e) => setStochK(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
                    style={{
                      width: '44px',
                      padding: '2px 4px',
                      background: '#131722',
                      color: '#e2e8f0',
                      border: '1px solid rgba(148, 163, 184, 0.3)',
                      borderRadius: '3px',
                      fontSize: '11px',
                    }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <span>Smooth</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={stochSmoothK}
                    onChange={(e) =>
                      setStochSmoothK(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                    }
                    style={{
                      width: '44px',
                      padding: '2px 4px',
                      background: '#131722',
                      color: '#e2e8f0',
                      border: '1px solid rgba(148, 163, 184, 0.3)',
                      borderRadius: '3px',
                      fontSize: '11px',
                    }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <span>%D</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={stochD}
                    onChange={(e) => setStochD(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                    style={{
                      width: '44px',
                      padding: '2px 4px',
                      background: '#131722',
                      color: '#e2e8f0',
                      border: '1px solid rgba(148, 163, 184, 0.3)',
                      borderRadius: '3px',
                      fontSize: '11px',
                    }}
                  />
                </label>
              </>
            )}
            {mode === 'macd' && (
              <>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <span>Fast</span>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={macdFast}
                    onChange={(e) => setMacdFast(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
                    style={{
                      width: '44px',
                      padding: '2px 4px',
                      background: '#131722',
                      color: '#e2e8f0',
                      border: '1px solid rgba(148, 163, 184, 0.3)',
                      borderRadius: '3px',
                      fontSize: '11px',
                    }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <span>Slow</span>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={macdSlow}
                    onChange={(e) => setMacdSlow(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
                    style={{
                      width: '44px',
                      padding: '2px 4px',
                      background: '#131722',
                      color: '#e2e8f0',
                      border: '1px solid rgba(148, 163, 184, 0.3)',
                      borderRadius: '3px',
                      fontSize: '11px',
                    }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <span>Sig</span>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={macdSignal}
                    onChange={(e) =>
                      setMacdSignal(Math.max(1, Math.min(200, Number(e.target.value) || 1)))
                    }
                    style={{
                      width: '44px',
                      padding: '2px 4px',
                      background: '#131722',
                      color: '#e2e8f0',
                      border: '1px solid rgba(148, 163, 184, 0.3)',
                      borderRadius: '3px',
                      fontSize: '11px',
                    }}
                  />
                </label>
              </>
            )}
            {mode === 'atr' && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span>Period</span>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={atrPeriod}
                  onChange={(e) => setAtrPeriod(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
                  style={{
                    width: '48px',
                    padding: '2px 4px',
                    background: '#131722',
                    color: '#e2e8f0',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    borderRadius: '3px',
                    fontSize: '11px',
                  }}
                />
              </label>
            )}
            {mode === 'cci' && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span>Period</span>
                <input
                  type="number"
                  min={2}
                  max={200}
                  value={cciPeriod}
                  onChange={(e) => setCciPeriod(Math.max(2, Math.min(200, Number(e.target.value) || 2)))}
                  style={{
                    width: '48px',
                    padding: '2px 4px',
                    background: '#131722',
                    color: '#e2e8f0',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    borderRadius: '3px',
                    fontSize: '11px',
                  }}
                />
              </label>
            )}
            {mode === 'willr' && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span>Period</span>
                <input
                  type="number"
                  min={2}
                  max={200}
                  value={willrPeriod}
                  onChange={(e) => setWillrPeriod(Math.max(2, Math.min(200, Number(e.target.value) || 2)))}
                  style={{
                    width: '48px',
                    padding: '2px 4px',
                    background: '#131722',
                    color: '#e2e8f0',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    borderRadius: '3px',
                    fontSize: '11px',
                  }}
                />
              </label>
            )}
            {(mode === 'roc' || mode === 'mom') && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span>Period</span>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={mode === 'roc' ? rocPeriod : momPeriod}
                  onChange={(e) => {
                    const next = Math.max(1, Math.min(200, Number(e.target.value) || 1));
                    if (mode === 'roc') setRocPeriod(next);
                    else setMomPeriod(next);
                  }}
                  style={{
                    width: '48px',
                    padding: '2px 4px',
                    background: '#131722',
                    color: '#e2e8f0',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    borderRadius: '3px',
                    fontSize: '11px',
                  }}
                />
              </label>
            )}
          </div>
        )}
      </div>

      {mode === 'technicals' && technicalsSummary ? (
        <div
          style={{
            height: `${paneHeight}px`,
            background: '#131722',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '28px',
            padding: '4px 16px',
            boxSizing: 'border-box',
            overflow: 'hidden',
          }}
        >
          {/* Semi-circular arc gauge */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
            <svg
              viewBox="0 0 200 112"
              style={{ height: `${Math.max(66, paneHeight - 10)}px`, width: 'auto', display: 'block' }}
              aria-label={`Technicals gauge: ${technicalsSummary.rating}`}
            >
              {/* 5 arc segments from -180deg (left) to 0deg (right), radius 76, center (100, 92) */}
              {[
                { start: 180, end: 144, color: '#ef4444' }, // Strong Sell
                { start: 144, end: 108, color: '#f97316' }, // Sell
                { start: 108, end: 72, color: '#64748b' },  // Neutral
                { start: 72, end: 36, color: '#10b981' },   // Buy
                { start: 36, end: 0, color: '#22c55e' },    // Strong Buy
              ].map((seg, idx) => {
                const r = 74;
                const cx = 100;
                const cy = 90;
                const rad = (deg: number) => (deg * Math.PI) / 180;
                const x1 = cx + r * Math.cos(rad(seg.start));
                const y1 = cy - r * Math.sin(rad(seg.start));
                const x2 = cx + r * Math.cos(rad(seg.end));
                const y2 = cy - r * Math.sin(rad(seg.end));
                return (
                  <path
                    key={idx}
                    d={`M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={10}
                    strokeLinecap="butt"
                    opacity={0.85}
                  />
                );
              })}

              {/* Gauge scale labels */}
              <text x="16" y="102" fill="#ef4444" fontSize="8" fontWeight="600" textAnchor="start">
                Strong Sell
              </text>
              <text x="100" y="10" fill="#94a3b8" fontSize="8" fontWeight="600" textAnchor="middle">
                Neutral
              </text>
              <text x="184" y="102" fill="#22c55e" fontSize="8" fontWeight="600" textAnchor="end">
                Strong Buy
              </text>

              {/* Needle: score -1 => -90deg, 0 => 0deg, +1 => +90deg */}
              <g transform={`translate(100, 90) rotate(${(technicalsSummary.score * 90).toFixed(1)})`}>
                <line x1="0" y1="0" x2="0" y2="-62" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="0" cy="0" r="4.5" fill={technicalsSummary.color} stroke="#e2e8f0" strokeWidth="1.5" />
              </g>

              {/* Rating text */}
              <text
                x="100"
                y="108"
                fill={technicalsSummary.color}
                fontSize="11"
                fontWeight="700"
                textAnchor="middle"
              >
                {technicalsSummary.rating}
              </text>
            </svg>
          </div>

          {/* Compact breakdown: Oscillators vs Moving Averages + MTF Confluence Strip */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                gap: '20px',
                fontSize: '11px',
                color: '#cbd5e1',
                flexWrap: 'wrap',
              }}
            >
              {[
                { title: 'Oscillators', counts: technicalsSummary.oscillators },
                { title: 'Moving Averages', counts: technicalsSummary.movingAverages },
              ].map((group) => (
                <div
                  key={group.title}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    minWidth: '126px',
                    padding: '6px 10px',
                    background: 'rgba(30, 34, 45, 0.7)',
                    border: '1px solid rgba(148, 163, 184, 0.16)',
                    borderRadius: '4px',
                  }}
                >
                  <div style={{ fontSize: '10px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase' }}>
                    {group.title}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', fontSize: '11px' }}>
                    <span style={{ color: '#ef4444' }}>
                      Sell <strong>{group.counts.sell}</strong>
                    </span>
                    <span style={{ color: '#94a3b8' }}>
                      Neutral <strong>{group.counts.neutral}</strong>
                    </span>
                    <span style={{ color: '#22c55e' }}>
                      Buy <strong>{group.counts.buy}</strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* MTF Confluence Strip */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 600,
                  color: '#94a3b8',
                  textTransform: 'uppercase',
                  marginRight: '2px',
                }}
              >
                MTF
              </span>
              {mtfConfluence.map((item) => {
                const color =
                  item.bias === 'Bull' ? '#22c55e' : item.bias === 'Bear' ? '#ef4444' : '#94a3b8';
                const bg =
                  item.bias === 'Bull'
                    ? 'rgba(34, 197, 94, 0.12)'
                    : item.bias === 'Bear'
                      ? 'rgba(239, 68, 68, 0.12)'
                      : 'rgba(148, 163, 184, 0.12)';
                const border =
                  item.bias === 'Bull'
                    ? 'rgba(34, 197, 94, 0.35)'
                    : item.bias === 'Bear'
                      ? 'rgba(239, 68, 68, 0.35)'
                      : 'rgba(148, 163, 184, 0.28)';
                return (
                  <span
                    key={item.tf}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 7px',
                      borderRadius: '4px',
                      fontSize: '10px',
                      fontWeight: 600,
                      background: bg,
                      border: `1px solid ${border}`,
                      color: '#cbd5e1',
                    }}
                  >
                    <span>{item.tf}</span>
                    <span style={{ color }}>{item.bias}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
        onMouseMove={(e) => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const rect = canvas.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          const plotW = Math.max(20, width - AXIS_WIDTH);
          const count = Math.min(candles.length, Math.max(10, visibleCount));
          const startIdx = Math.max(0, candles.length - count);
          const sliceLen = candles.length - startIdx;
          if (sliceLen <= 0 || x < 0 || x >= plotW) {
            setHoverState(null);
            return;
          }
          const stepX = plotW / sliceLen;
          const localIdx = Math.max(0, Math.min(sliceLen - 1, Math.floor(x / stepX)));
          const clampedY = Math.max(PAD_TOP, Math.min(paneHeight - PAD_BOTTOM, y));
          setHoverState({ localIdx, y: clampedY });
        }}
        onMouseLeave={() => setHoverState(null)}
        style={{
          width: '100%',
          height: `${paneHeight}px`,
          display: 'block',
          cursor: 'crosshair',
        }}
      />
      )}
    </div>
  );
};
