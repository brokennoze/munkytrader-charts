import { z } from 'zod';
import type { Candle } from '../../data/timeframes';
import {
  computeBollinger,
  computeEMA,
  computeMACD,
  computeRSI,
  computeSMA,
  computeVolume,
  computeVWAP,
  getSourcePrice,
} from './math';
import {
  PriceSourceSchema,
  type IndicatorDefinition,
  type IndicatorId,
  type IndicatorInstance,
  type IndicatorOutputSeries,
  type IndicatorPoint,
  type IndicatorStyle,
} from './types';

const SmaInputsSchema = z.object({
  period: z.number().int().min(1).max(500).default(20),
  source: PriceSourceSchema.default('close'),
});
type SmaInputs = z.infer<typeof SmaInputsSchema>;

const EmaInputsSchema = z.object({
  period: z.number().int().min(1).max(500).default(20),
  source: PriceSourceSchema.default('close'),
});
type EmaInputs = z.infer<typeof EmaInputsSchema>;

const BollingerInputsSchema = z.object({
  period: z.number().int().min(2).max(500).default(20),
  stdDev: z.number().min(0.1).max(10).default(2),
  source: PriceSourceSchema.default('close'),
});
type BollingerInputs = z.infer<typeof BollingerInputsSchema>;

const VwapInputsSchema = z.object({});
type VwapInputs = z.infer<typeof VwapInputsSchema>;

const RsiInputsSchema = z.object({
  period: z.number().int().min(2).max(200).default(14),
  source: PriceSourceSchema.default('close'),
});
type RsiInputs = z.infer<typeof RsiInputsSchema>;

const MacdInputsSchema = z.object({
  fastPeriod: z.number().int().min(1).max(200).default(12),
  slowPeriod: z.number().int().min(2).max(400).default(26),
  signalPeriod: z.number().int().min(1).max(200).default(9),
  source: PriceSourceSchema.default('close'),
});
type MacdInputs = z.infer<typeof MacdInputsSchema>;

const VolumeInputsSchema = z.object({});
type VolumeInputs = z.infer<typeof VolumeInputsSchema>;

function mergeStyle(base: IndicatorStyle, override?: Partial<IndicatorStyle>): IndicatorStyle {
  return {
    color: override?.color ?? base.color,
    lineWidth: override?.lineWidth ?? base.lineWidth,
    secondaryColor: override?.secondaryColor ?? base.secondaryColor,
    tertiaryColor: override?.tertiaryColor ?? base.tertiaryColor,
  };
}

function upsertLastPoint(
  prevData: readonly IndicatorPoint[],
  nextPoint: IndicatorPoint,
): IndicatorPoint[] {
  if (prevData.length === 0) return [nextPoint];
  const last = prevData[prevData.length - 1]!;
  if (last.time === nextPoint.time) {
    return [...prevData.slice(0, -1), nextPoint];
  }
  if (nextPoint.time > last.time) {
    return [...prevData, nextPoint];
  }
  return [...prevData];
}

const smaDef: IndicatorDefinition<SmaInputs> = {
  id: 'sma',
  name: 'Simple Moving Average',
  shortName: 'SMA',
  description: 'Arithmetic mean of price over a rolling window.',
  placement: 'overlay',
  inputsSchema: SmaInputsSchema,
  defaultInputs: { period: 20, source: 'close' },
  defaultStyle: { color: '#2962ff', lineWidth: 2 },
  inputFields: [
    { key: 'period', label: 'Period', kind: 'number', min: 1, max: 500, step: 1 },
    { key: 'source', label: 'Source', kind: 'source' },
  ],
  compute(candles, inputs, style) {
    const s = mergeStyle(this.defaultStyle, style);
    return [
      {
        key: 'sma',
        label: `SMA (${inputs.period})`,
        type: 'line',
        color: s.color,
        lineWidth: s.lineWidth,
        data: computeSMA(candles, inputs.period, inputs.source),
      },
    ];
  },
  updateLastBar(candles, previous, inputs, style) {
    const prevSeries = previous[0];
    if (!prevSeries || prevSeries.data.length === 0 || candles.length < inputs.period) {
      return this.compute(candles, inputs, style);
    }
    const tail = candles.slice(candles.length - inputs.period);
    const tailPt = computeSMA(tail, inputs.period, inputs.source)[0];
    if (!tailPt) return this.compute(candles, inputs, style);
    const s = mergeStyle(this.defaultStyle, style);
    return [
      {
        ...prevSeries,
        color: s.color,
        lineWidth: s.lineWidth,
        data: upsertLastPoint(prevSeries.data, tailPt),
      },
    ];
  },
};

const emaDef: IndicatorDefinition<EmaInputs> = {
  id: 'ema',
  name: 'Exponential Moving Average',
  shortName: 'EMA',
  description: 'Weighted moving average giving more weight to recent prices.',
  placement: 'overlay',
  inputsSchema: EmaInputsSchema,
  defaultInputs: { period: 20, source: 'close' },
  defaultStyle: { color: '#ff9800', lineWidth: 2 },
  inputFields: [
    { key: 'period', label: 'Period', kind: 'number', min: 1, max: 500, step: 1 },
    { key: 'source', label: 'Source', kind: 'source' },
  ],
  compute(candles, inputs, style) {
    const s = mergeStyle(this.defaultStyle, style);
    return [
      {
        key: 'ema',
        label: `EMA (${inputs.period})`,
        type: 'line',
        color: s.color,
        lineWidth: s.lineWidth,
        data: computeEMA(candles, inputs.period, inputs.source),
      },
    ];
  },
  updateLastBar(candles, previous, inputs, style) {
    const prevSeries = previous[0];
    const lastCandle = candles[candles.length - 1];
    if (!prevSeries || prevSeries.data.length < 2 || !lastCandle) {
      return this.compute(candles, inputs, style);
    }
    const lastPrice = getSourcePrice(lastCandle, inputs.source);
    if (!Number.isFinite(lastCandle.time) || !Number.isFinite(lastPrice)) {
      return this.compute(candles, inputs, style);
    }
    const prevLast = prevSeries.data[prevSeries.data.length - 1]!;
    const baseEma =
      prevLast.time === lastCandle.time
        ? prevSeries.data[prevSeries.data.length - 2]!.value
        : prevLast.value;
    const k = 2 / (inputs.period + 1);
    const nextPoint: IndicatorPoint = {
      time: lastCandle.time,
      value: lastPrice * k + baseEma * (1 - k),
    };
    const s = mergeStyle(this.defaultStyle, style);
    return [
      {
        ...prevSeries,
        color: s.color,
        lineWidth: s.lineWidth,
        data: upsertLastPoint(prevSeries.data, nextPoint),
      },
    ];
  },
};

const bollingerDef: IndicatorDefinition<BollingerInputs> = {
  id: 'bollinger',
  name: 'Bollinger Bands',
  shortName: 'BB',
  description: 'Volatility bands placed above and below a simple moving average.',
  placement: 'overlay',
  inputsSchema: BollingerInputsSchema,
  defaultInputs: { period: 20, stdDev: 2, source: 'close' },
  defaultStyle: {
    color: '#2196f3',
    lineWidth: 1,
    secondaryColor: '#f23645',
    tertiaryColor: '#089981',
  },
  inputFields: [
    { key: 'period', label: 'Period', kind: 'number', min: 2, max: 500, step: 1 },
    { key: 'stdDev', label: 'StdDev', kind: 'number', min: 0.1, max: 10, step: 0.1 },
    { key: 'source', label: 'Source', kind: 'source' },
  ],
  compute(candles, inputs, style) {
    const s = mergeStyle(this.defaultStyle, style);
    const res = computeBollinger(candles, inputs.period, inputs.stdDev, inputs.source);
    return [
      {
        key: 'upper',
        label: 'Upper',
        type: 'line',
        color: s.secondaryColor ?? '#f23645',
        lineWidth: s.lineWidth,
        data: res.upper,
      },
      {
        key: 'middle',
        label: 'Basis',
        type: 'line',
        color: s.color,
        lineWidth: s.lineWidth,
        lineStyle: 'dashed',
        data: res.middle,
      },
      {
        key: 'lower',
        label: 'Lower',
        type: 'line',
        color: s.tertiaryColor ?? '#089981',
        lineWidth: s.lineWidth,
        data: res.lower,
      },
    ];
  },
  updateLastBar(candles, previous, inputs, style) {
    if (previous.length !== 3 || candles.length < inputs.period) {
      return this.compute(candles, inputs, style);
    }
    const tail = candles.slice(candles.length - inputs.period);
    const res = computeBollinger(tail, inputs.period, inputs.stdDev, inputs.source);
    if (res.upper.length === 0 || res.middle.length === 0 || res.lower.length === 0) {
      return this.compute(candles, inputs, style);
    }
    const s = mergeStyle(this.defaultStyle, style);
    return [
      {
        ...previous[0]!,
        color: s.secondaryColor ?? '#f23645',
        lineWidth: s.lineWidth,
        data: upsertLastPoint(previous[0]!.data, res.upper[0]!),
      },
      {
        ...previous[1]!,
        color: s.color,
        lineWidth: s.lineWidth,
        data: upsertLastPoint(previous[1]!.data, res.middle[0]!),
      },
      {
        ...previous[2]!,
        color: s.tertiaryColor ?? '#089981',
        lineWidth: s.lineWidth,
        data: upsertLastPoint(previous[2]!.data, res.lower[0]!),
      },
    ];
  },
};

const vwapDef: IndicatorDefinition<VwapInputs> = {
  id: 'vwap',
  name: 'Volume Weighted Average Price',
  shortName: 'VWAP',
  description: 'Session-anchored (UTC day) volume weighted average price.',
  placement: 'overlay',
  inputsSchema: VwapInputsSchema,
  defaultInputs: {},
  defaultStyle: { color: '#ab47bc', lineWidth: 2 },
  inputFields: [],
  compute(candles, _inputs, style) {
    const s = mergeStyle(this.defaultStyle, style);
    return [
      {
        key: 'vwap',
        label: 'VWAP',
        type: 'line',
        color: s.color,
        lineWidth: s.lineWidth,
        data: computeVWAP(candles),
      },
    ];
  },
  updateLastBar(candles, _previous, inputs, style) {
    return this.compute(candles, inputs, style);
  },
};

const rsiDef: IndicatorDefinition<RsiInputs> = {
  id: 'rsi',
  name: 'Relative Strength Index',
  shortName: 'RSI',
  description: 'Momentum oscillator measuring speed and change of price movements.',
  placement: 'pane',
  inputsSchema: RsiInputsSchema,
  defaultInputs: { period: 14, source: 'close' },
  defaultStyle: { color: '#7e57c2', lineWidth: 2 },
  inputFields: [
    { key: 'period', label: 'Period', kind: 'number', min: 2, max: 200, step: 1 },
    { key: 'source', label: 'Source', kind: 'source' },
  ],
  referenceLines: [
    { value: 70, color: 'rgba(239, 83, 80, 0.5)', label: 'Overbought' },
    { value: 30, color: 'rgba(38, 166, 154, 0.5)', label: 'Oversold' },
  ],
  compute(candles, inputs, style) {
    const s = mergeStyle(this.defaultStyle, style);
    return [
      {
        key: 'rsi',
        label: `RSI (${inputs.period})`,
        type: 'line',
        color: s.color,
        lineWidth: s.lineWidth,
        data: computeRSI(candles, inputs.period, inputs.source),
      },
    ];
  },
  updateLastBar(candles, _previous, inputs, style) {
    return this.compute(candles, inputs, style);
  },
};

const macdDef: IndicatorDefinition<MacdInputs> = {
  id: 'macd',
  name: 'MACD',
  shortName: 'MACD',
  description: 'Trend-following momentum indicator showing relationship between two EMAs.',
  placement: 'pane',
  inputsSchema: MacdInputsSchema,
  defaultInputs: { fastPeriod: 12, slowPeriod: 26, signalPeriod: 9, source: 'close' },
  defaultStyle: {
    color: '#2962ff',
    lineWidth: 2,
    secondaryColor: '#ff6d00',
    tertiaryColor: '#26a69a',
  },
  inputFields: [
    { key: 'fastPeriod', label: 'Fast Length', kind: 'number', min: 1, max: 200, step: 1 },
    { key: 'slowPeriod', label: 'Slow Length', kind: 'number', min: 2, max: 400, step: 1 },
    { key: 'signalPeriod', label: 'Signal Smoothing', kind: 'number', min: 1, max: 200, step: 1 },
    { key: 'source', label: 'Source', kind: 'source' },
  ],
  referenceLines: [{ value: 0, color: 'rgba(134, 141, 157, 0.35)' }],
  compute(candles, inputs, style) {
    const s = mergeStyle(this.defaultStyle, style);
    const res = computeMACD(
      candles,
      inputs.fastPeriod,
      inputs.slowPeriod,
      inputs.signalPeriod,
      inputs.source,
      s.tertiaryColor ?? '#26a69a',
      '#ef5350',
    );
    return [
      {
        key: 'histogram',
        label: 'Histogram',
        type: 'histogram',
        color: s.tertiaryColor ?? '#26a69a',
        data: res.histogram,
      },
      {
        key: 'macd',
        label: 'MACD',
        type: 'line',
        color: s.color,
        lineWidth: s.lineWidth,
        data: res.macd,
      },
      {
        key: 'signal',
        label: 'Signal',
        type: 'line',
        color: s.secondaryColor ?? '#ff6d00',
        lineWidth: s.lineWidth,
        data: res.signal,
      },
    ];
  },
  updateLastBar(candles, _previous, inputs, style) {
    return this.compute(candles, inputs, style);
  },
};

const volumeDef: IndicatorDefinition<VolumeInputs> = {
  id: 'volume',
  name: 'Volume',
  shortName: 'Vol',
  description: 'Trading volume histogram coloured by candle direction.',
  placement: 'pane',
  inputsSchema: VolumeInputsSchema,
  defaultInputs: {},
  defaultStyle: {
    color: 'rgba(38, 166, 154, 0.55)',
    lineWidth: 1,
    secondaryColor: 'rgba(239, 83, 80, 0.55)',
  },
  inputFields: [],
  compute(candles, _inputs, style) {
    const s = mergeStyle(this.defaultStyle, style);
    return [
      {
        key: 'volume',
        label: 'Volume',
        type: 'histogram',
        color: s.color,
        data: computeVolume(candles, s.color, s.secondaryColor ?? 'rgba(239, 83, 80, 0.55)'),
      },
    ];
  },
  updateLastBar(candles, previous, inputs, style) {
    const prevSeries = previous[0];
    const lastCandle = candles[candles.length - 1];
    if (!prevSeries || !lastCandle) {
      return this.compute(candles, inputs, style);
    }
    const s = mergeStyle(this.defaultStyle, style);
    const pt = computeVolume([lastCandle], s.color, s.secondaryColor ?? 'rgba(239, 83, 80, 0.55)')[0];
    if (!pt) return previous.map((p) => ({ ...p }));
    return [
      {
        ...prevSeries,
        color: s.color,
        data: upsertLastPoint(prevSeries.data, pt),
      },
    ];
  },
};

// Typed registry map using `IndicatorDefinition` with erased input record type.
export const INDICATOR_REGISTRY: Readonly<Record<IndicatorId, IndicatorDefinition>> = {
  sma: smaDef as unknown as IndicatorDefinition,
  ema: emaDef as unknown as IndicatorDefinition,
  bollinger: bollingerDef as unknown as IndicatorDefinition,
  vwap: vwapDef as unknown as IndicatorDefinition,
  rsi: rsiDef as unknown as IndicatorDefinition,
  macd: macdDef as unknown as IndicatorDefinition,
  volume: volumeDef as unknown as IndicatorDefinition,
};

export function getIndicatorDefinition(id: IndicatorId): IndicatorDefinition {
  return INDICATOR_REGISTRY[id];
}

export function listIndicatorDefinitions(): readonly IndicatorDefinition[] {
  return Object.values(INDICATOR_REGISTRY);
}

export function createIndicatorInstance(
  indicatorId: IndicatorId,
  overrides?: {
    id?: string;
    inputs?: Record<string, number | string | boolean>;
    style?: Partial<IndicatorStyle>;
    visible?: boolean;
  },
): IndicatorInstance {
  const def = INDICATOR_REGISTRY[indicatorId];
  const parsedInputs = def.inputsSchema.parse({
    ...def.defaultInputs,
    ...(overrides?.inputs ?? {}),
  });
  return {
    id: overrides?.id ?? `${indicatorId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    indicatorId,
    visible: overrides?.visible ?? true,
    inputs: parsedInputs,
    style: mergeStyle(def.defaultStyle, overrides?.style),
  };
}

export function computeIndicator(
  instance: IndicatorInstance,
  candles: readonly Candle[],
): IndicatorOutputSeries[] {
  const def = INDICATOR_REGISTRY[instance.indicatorId];
  const validInputs = def.inputsSchema.parse(instance.inputs);
  return def.compute(candles, validInputs, instance.style);
}

export function updateIndicatorLastBar(
  instance: IndicatorInstance,
  candles: readonly Candle[],
  previous: readonly IndicatorOutputSeries[],
): IndicatorOutputSeries[] {
  const def = INDICATOR_REGISTRY[instance.indicatorId];
  const validInputs = def.inputsSchema.parse(instance.inputs);
  return def.updateLastBar(candles, previous, validInputs, instance.style);
}

export function formatIndicatorTitle(instance: IndicatorInstance): string {
  const def = INDICATOR_REGISTRY[instance.indicatorId];
  const vals = def.inputFields.map((f) => instance.inputs[f.key]).filter((v) => v !== undefined);
  return vals.length > 0 ? `${def.shortName} (${vals.join(', ')})` : def.shortName;
}
