import {
  taRuntime,
  type ScriptAlertEvent,
  type ScriptCandle,
  type ScriptInputDef,
  type ScriptInputValues,
  type ScriptLogEntry,
  type ScriptPlotSeries,
  type ScriptPlotShape,
  type ScriptPlotStyle,
  type ScriptRunResult,
  type ScriptShapeKind,
  type ScriptShapePosition,
} from '../../domain/scripting';

export interface ScriptExecutionRequest {
  readonly js: string;
  readonly bars: readonly ScriptCandle[];
  readonly symbol: string;
  readonly timeframe: string;
  readonly inputOverrides?: ScriptInputValues;
}

const MAX_PLOTS = 50;
const MAX_SHAPES = 2000;
const MAX_ALERTS = 500;
const MAX_LOGS = 500;

const SHADOWED_GLOBALS = [
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'importScripts',
  'navigator',
  'indexedDB',
  'localStorage',
  'sessionStorage',
  'caches',
  'BroadcastChannel',
  'EventSource',
  'Worker',
  'SharedWorker',
  'postMessage',
  'onmessage',
  'close',
  'self',
  'window',
  'globalThis',
  'global',
  'process',
  'Function',
  'setTimeout',
  'setInterval',
  'queueMicrotask',
  'WebAssembly',
] as const;

interface PlotOptionsInput {
  title?: unknown;
  color?: unknown;
  lineWidth?: unknown;
  style?: unknown;
  overlay?: unknown;
}

interface PlotShapeOptionsInput {
  position?: unknown;
  shape?: unknown;
  color?: unknown;
  text?: unknown;
}

interface NumberInputOpts {
  min?: unknown;
  max?: unknown;
  step?: unknown;
  label?: unknown;
}

interface BooleanInputOpts {
  label?: unknown;
}

interface StringInputOpts {
  options?: unknown;
  label?: unknown;
}

const VALID_STYLES = new Set<ScriptPlotStyle>(['line', 'histogram', 'area', 'dashed']);
const VALID_POSITIONS = new Set<ScriptShapePosition>(['aboveBar', 'belowBar', 'inBar']);
const VALID_SHAPES = new Set<ScriptShapeKind>([
  'circle',
  'arrowUp',
  'arrowDown',
  'square',
  'diamond',
]);

function formatLogArg(arg: unknown): string {
  if (typeof arg === 'string') return arg;
  if (typeof arg === 'number' || typeof arg === 'boolean' || arg === null || arg === undefined) {
    return String(arg);
  }
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

function finiteOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * Execute already-transpiled JavaScript inside a restricted function scope
 * with dangerous browser/worker globals shadowed as `undefined`.
 *
 * NOTE: Parameter shadowing inside a same-origin Web Worker is defense-in-depth
 * only (not a hard security boundary against deliberate escapes via constructor
 * chains). Truly untrusted multi-tenant scripts should run inside a sandboxed
 * iframe (`sandbox="allow-scripts"`, no `allow-same-origin`) or isolated VM.
 */
export function executeTranspiledScript(req: ScriptExecutionRequest): ScriptRunResult {
  const startMs = performance.now();
  const plots: ScriptPlotSeries[] = [];
  const shapes: ScriptPlotShape[] = [];
  const alerts: ScriptAlertEvent[] = [];
  const logs: ScriptLogEntry[] = [];
  const inputs: ScriptInputDef[] = [];
  const seenInputs = new Set<string>();

  const bars = req.bars;
  const overrides = req.inputOverrides ?? {};

  const ctx = Object.freeze({
    bars,
    close: bars.map((b) => b.close),
    open: bars.map((b) => b.open),
    high: bars.map((b) => b.high),
    low: bars.map((b) => b.low),
    volume: bars.map((b) => b.volume),
    time: bars.map((b) => b.time),
    symbol: req.symbol,
    timeframe: req.timeframe,
  });

  const input = Object.freeze({
    number(name: string, defaultValue: number, opts?: NumberInputOpts): number {
      const safeDefault = Number.isFinite(defaultValue) ? defaultValue : 0;
      const min = typeof opts?.min === 'number' && Number.isFinite(opts.min) ? opts.min : undefined;
      const max = typeof opts?.max === 'number' && Number.isFinite(opts.max) ? opts.max : undefined;
      const step =
        typeof opts?.step === 'number' && Number.isFinite(opts.step) && opts.step > 0
          ? opts.step
          : undefined;
      const label = typeof opts?.label === 'string' ? opts.label : undefined;

      if (!seenInputs.has(name)) {
        seenInputs.add(name);
        inputs.push({ type: 'number', name, label, defaultValue: safeDefault, min, max, step });
      }
      const raw = overrides[name];
      let val = typeof raw === 'number' && Number.isFinite(raw) ? raw : safeDefault;
      if (min !== undefined && val < min) val = min;
      if (max !== undefined && val > max) val = max;
      return val;
    },
    boolean(name: string, defaultValue: boolean, opts?: BooleanInputOpts): boolean {
      const safeDefault = Boolean(defaultValue);
      const label = typeof opts?.label === 'string' ? opts.label : undefined;
      if (!seenInputs.has(name)) {
        seenInputs.add(name);
        inputs.push({ type: 'boolean', name, label, defaultValue: safeDefault });
      }
      const raw = overrides[name];
      return typeof raw === 'boolean' ? raw : safeDefault;
    },
    string(name: string, defaultValue: string, opts?: StringInputOpts): string {
      const safeDefault = String(defaultValue);
      const label = typeof opts?.label === 'string' ? opts.label : undefined;
      const options = Array.isArray(opts?.options)
        ? opts.options.filter((v): v is string => typeof v === 'string')
        : undefined;
      if (!seenInputs.has(name)) {
        seenInputs.add(name);
        inputs.push({ type: 'string', name, label, defaultValue: safeDefault, options });
      }
      const raw = overrides[name];
      return typeof raw === 'string' ? raw : safeDefault;
    },
  });

  const plot = (values: readonly (number | null)[], options?: PlotOptionsInput): void => {
    if (!Array.isArray(values) || plots.length >= MAX_PLOTS) return;
    const idx = plots.length + 1;
    const title = typeof options?.title === 'string' && options.title.length > 0
      ? options.title
      : `Plot ${idx}`;
    const color = typeof options?.color === 'string' && options.color.length > 0
      ? options.color
      : '#2962ff';
    const rawWidth = typeof options?.lineWidth === 'number' ? options.lineWidth : 2;
    const lineWidth = Math.min(10, Math.max(1, Number.isFinite(rawWidth) ? rawWidth : 2));
    const style: ScriptPlotStyle =
      typeof options?.style === 'string' && VALID_STYLES.has(options.style as ScriptPlotStyle)
        ? (options.style as ScriptPlotStyle)
        : 'line';
    const overlay = typeof options?.overlay === 'boolean' ? options.overlay : true;

    const len = Math.min(bars.length, values.length);
    const points = new Array<{ time: number; value: number | null }>(len);
    for (let i = 0; i < len; i++) {
      points[i] = { time: bars[i].time, value: finiteOrNull(values[i]) };
    }

    plots.push({
      id: `plot_${idx}`,
      title,
      color,
      lineWidth,
      style,
      overlay,
      points,
    });
  };

  const plotShape = (condition: readonly boolean[], options?: PlotShapeOptionsInput): void => {
    if (!Array.isArray(condition)) return;
    const position: ScriptShapePosition =
      typeof options?.position === 'string' &&
      VALID_POSITIONS.has(options.position as ScriptShapePosition)
        ? (options.position as ScriptShapePosition)
        : 'aboveBar';
    const shape: ScriptShapeKind =
      typeof options?.shape === 'string' && VALID_SHAPES.has(options.shape as ScriptShapeKind)
        ? (options.shape as ScriptShapeKind)
        : 'circle';
    const color = typeof options?.color === 'string' && options.color.length > 0
      ? options.color
      : '#2962ff';
    const text = typeof options?.text === 'string' ? options.text : undefined;

    const len = Math.min(bars.length, condition.length);
    for (let i = 0; i < len; i++) {
      if (shapes.length >= MAX_SHAPES) break;
      if (condition[i]) {
        shapes.push({ time: bars[i].time, position, shape, color, text });
      }
    }
  };

  const alert = (condition: boolean | readonly boolean[], message: string, title?: string): void => {
    const safeMsg = String(message);
    const safeTitle = typeof title === 'string' ? title : undefined;
    if (typeof condition === 'boolean') {
      if (condition && bars.length > 0 && alerts.length < MAX_ALERTS) {
        alerts.push({ time: bars[bars.length - 1].time, message: safeMsg, title: safeTitle });
      }
      return;
    }
    if (Array.isArray(condition)) {
      const len = Math.min(bars.length, condition.length);
      for (let i = 0; i < len; i++) {
        if (alerts.length >= MAX_ALERTS) break;
        if (condition[i]) {
          alerts.push({ time: bars[i].time, message: safeMsg, title: safeTitle });
        }
      }
    }
  };

  const log = (...args: unknown[]): void => {
    if (logs.length >= MAX_LOGS) return;
    logs.push({
      level: 'info',
      message: args.map(formatLogArg).join(' '),
      timestamp: Date.now(),
    });
  };

  const apiNames = ['ctx', 'ta', 'input', 'plot', 'plotShape', 'alert', 'log'];
  const apiValues: unknown[] = [ctx, taRuntime, input, plot, plotShape, alert, log];
  const shadowValues: unknown[] = SHADOWED_GLOBALS.map(() => undefined);

  try {
    const runner = new Function(
      ...apiNames,
      ...SHADOWED_GLOBALS,
      `"use strict";\n${req.js}`,
    );
    runner(...apiValues, ...shadowValues);

    return {
      ok: true,
      plots,
      shapes,
      alerts,
      logs,
      inputs,
      durationMs: Math.max(0, performance.now() - startMs),
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      plots,
      shapes,
      alerts,
      logs,
      inputs,
      durationMs: Math.max(0, performance.now() - startMs),
      error: {
        message,
        phase: 'runtime',
      },
    };
  }
}
