export const SCRIPT_API_DTS_URI = 'file:///munkycharts-script-api.d.ts';

/**
 * TypeScript ambient declaration fed to Monaco via
 * `monaco.languages.typescript.typescriptDefaults.addExtraLib(...)`.
 */
export const SCRIPT_API_DTS = `
/** Single OHLCV candle bar. */
interface Candle {
  /** Unix timestamp in seconds (UTC). */
  readonly time: number;
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
  readonly volume: number;
}

/** Configuration options for \`plot()\`. */
interface PlotOptions {
  /** Display name shown in the legend. */
  title?: string;
  /** CSS color string (e.g. '#2962ff'). */
  color?: string;
  /** Stroke width in pixels (default 2). */
  lineWidth?: number;
  /** Visual series style (default 'line'). */
  style?: 'line' | 'histogram' | 'area' | 'dashed';
  /** Render on the main price chart (true) or in a separate pane (false). */
  overlay?: boolean;
}

/** Configuration options for \`plotShape()\`. */
interface PlotShapeOptions {
  /** Vertical placement relative to the candle (default 'aboveBar'). */
  position?: 'aboveBar' | 'belowBar' | 'inBar';
  /** Marker geometry (default 'circle'). */
  shape?: 'circle' | 'arrowUp' | 'arrowDown' | 'square' | 'diamond';
  /** Marker color (default '#2962ff'). */
  color?: string;
  /** Optional short label rendered next to the shape. */
  text?: string;
}

/** Return type of \`ta.macd()\`. */
interface MacdResult {
  readonly macd: readonly (number | null)[];
  readonly signal: readonly (number | null)[];
  readonly histogram: readonly (number | null)[];
}

/** Return type of \`ta.bollinger()\`. */
interface BollingerResult {
  readonly upper: readonly (number | null)[];
  readonly middle: readonly (number | null)[];
  readonly lower: readonly (number | null)[];
}

/** Numeric input metadata. */
interface NumberInputOptions {
  min?: number;
  max?: number;
  step?: number;
  label?: string;
}

/** Boolean input metadata. */
interface BooleanInputOptions {
  label?: string;
}

/** String input metadata. */
interface StringInputOptions {
  options?: readonly string[];
  label?: string;
}

/** Technical analysis helper library. */
declare const ta: {
  /** Simple Moving Average over \`length\` bars. */
  sma(src: readonly (number | null)[], length: number): (number | null)[];
  /** Exponential Moving Average over \`length\` bars. */
  ema(src: readonly (number | null)[], length: number): (number | null)[];
  /** Relative Strength Index (Wilder smoothing, default length 14). */
  rsi(src: readonly (number | null)[], length?: number): (number | null)[];
  /** Moving Average Convergence Divergence (default 12, 26, 9). */
  macd(
    src: readonly (number | null)[],
    fast?: number,
    slow?: number,
    signal?: number,
  ): MacdResult;
  /** Bollinger Bands (default length 20, multiplier 2). */
  bollinger(
    src: readonly (number | null)[],
    length?: number,
    mult?: number,
  ): BollingerResult;
  /** Average True Range (Wilder smoothing, default length 14). */
  atr(bars: readonly Candle[], length?: number): (number | null)[];
  /** Rolling highest value over \`length\` bars. */
  highest(src: readonly (number | null)[], length: number): (number | null)[];
  /** Rolling lowest value over \`length\` bars. */
  lowest(src: readonly (number | null)[], length: number): (number | null)[];
  /** True on bars where series \`a\` crosses above series \`b\`. */
  crossover(
    a: readonly (number | null)[],
    b: readonly (number | null)[],
  ): boolean[];
  /** True on bars where series \`a\` crosses below series \`b\`. */
  crossunder(
    a: readonly (number | null)[],
    b: readonly (number | null)[],
  ): boolean[];
};

/** Read-only chart context for the active symbol and timeframe. */
declare const ctx: {
  readonly bars: readonly Candle[];
  readonly close: readonly number[];
  readonly open: readonly number[];
  readonly high: readonly number[];
  readonly low: readonly number[];
  readonly volume: readonly number[];
  readonly time: readonly number[];
  readonly symbol: string;
  readonly timeframe: string;
};

/** Declare tunable script inputs and read their current values. */
declare const input: {
  number(name: string, defaultValue: number, opts?: NumberInputOptions): number;
  boolean(name: string, defaultValue: boolean, opts?: BooleanInputOptions): boolean;
  string(name: string, defaultValue: string, opts?: StringInputOptions): string;
};

/** Plot a numeric series aligned with \`ctx.bars\`. */
declare function plot(values: readonly (number | null)[], options?: PlotOptions): void;

/** Plot marker shapes on bars where \`condition[i]\` is true. */
declare function plotShape(
  condition: readonly boolean[],
  options?: PlotShapeOptions,
): void;

/**
 * Emit an alert event. Pass a boolean (evaluated on the latest bar)
 * or a boolean[] aligned with \`ctx.bars\`.
 */
declare function alert(
  condition: boolean | readonly boolean[],
  message: string,
  title?: string,
): void;

/** Write a message to the script console output. */
declare function log(...args: unknown[]): void;
`;
