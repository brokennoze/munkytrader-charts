import { z } from 'zod';
import type { Candle } from '../../data/timeframes';

export const INDICATOR_IDS = [
  'sma',
  'ema',
  'bollinger',
  'vwap',
  'rsi',
  'macd',
  'volume',
] as const;

export const IndicatorIdSchema = z.enum(INDICATOR_IDS);
export type IndicatorId = z.infer<typeof IndicatorIdSchema>;

export const INDICATOR_PLACEMENTS = ['overlay', 'pane'] as const;
export const IndicatorPlacementSchema = z.enum(INDICATOR_PLACEMENTS);
export type IndicatorPlacement = z.infer<typeof IndicatorPlacementSchema>;

export const PRICE_SOURCES = [
  'close',
  'open',
  'high',
  'low',
  'hl2',
  'hlc3',
  'ohlc4',
] as const;
export const PriceSourceSchema = z.enum(PRICE_SOURCES);
export type PriceSource = z.infer<typeof PriceSourceSchema>;

export interface IndicatorPoint {
  time: number;
  value: number;
  color?: string;
}

export type IndicatorSeriesType = 'line' | 'histogram' | 'area';

export interface IndicatorOutputSeries {
  key: string;
  label: string;
  type: IndicatorSeriesType;
  color: string;
  lineWidth?: number;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  data: IndicatorPoint[];
}

export const IndicatorStyleSchema = z.object({
  color: z.string().min(1),
  lineWidth: z.number().int().min(1).max(6).default(2),
  secondaryColor: z.string().min(1).optional(),
  tertiaryColor: z.string().min(1).optional(),
});
export type IndicatorStyle = z.infer<typeof IndicatorStyleSchema>;

export const IndicatorInputValueSchema = z.union([
  z.number().finite(),
  z.string(),
  z.boolean(),
]);
export type IndicatorInputValue = z.infer<typeof IndicatorInputValueSchema>;

export const IndicatorInstanceSchema = z.object({
  id: z.string().min(1),
  indicatorId: IndicatorIdSchema,
  visible: z.boolean(),
  inputs: z.record(z.string(), IndicatorInputValueSchema),
  style: IndicatorStyleSchema,
});
export type IndicatorInstance = z.infer<typeof IndicatorInstanceSchema>;

export type IndicatorInputField =
  | {
      key: string;
      label: string;
      kind: 'number';
      min: number;
      max: number;
      step?: number;
    }
  | {
      key: string;
      label: string;
      kind: 'source';
    };

export interface IndicatorReferenceLine {
  value: number;
  color: string;
  label?: string;
}

export interface IndicatorDefinition<
  TInputs extends Record<string, IndicatorInputValue> = Record<string, IndicatorInputValue>,
> {
  readonly id: IndicatorId;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly placement: IndicatorPlacement;
  readonly inputsSchema: z.ZodType<TInputs>;
  readonly defaultInputs: TInputs;
  readonly defaultStyle: IndicatorStyle;
  readonly inputFields: readonly IndicatorInputField[];
  readonly referenceLines?: readonly IndicatorReferenceLine[];
  compute(
    candles: readonly Candle[],
    inputs: TInputs,
    style?: Partial<IndicatorStyle>,
  ): IndicatorOutputSeries[];
  updateLastBar(
    candles: readonly Candle[],
    previous: readonly IndicatorOutputSeries[],
    inputs: TInputs,
    style?: Partial<IndicatorStyle>,
  ): IndicatorOutputSeries[];
}

/** Parse untrusted persisted indicator instances; invalid entries are dropped. */
export function parseIndicatorInstances(raw: unknown): IndicatorInstance[] {
  if (!Array.isArray(raw)) return [];
  const out: IndicatorInstance[] = [];
  for (const item of raw) {
    const parsed = IndicatorInstanceSchema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}
