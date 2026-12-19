import { describe, expect, it } from 'vitest';
import {
  MAX_SCRIPT_BYTES,
  SCRIPT_API_DTS,
  SCRIPT_PRESETS,
  SavedScriptSchema,
  ScriptRunResultSchema,
  atr,
  bollinger,
  createScriptFromPreset,
  crossover,
  crossunder,
  ema,
  highest,
  lowest,
  macd,
  parseSavedScripts,
  rsi,
  sma,
  transpileScript,
  type ScriptCandle,
} from './index';
import { runScriptSync } from '../../features/scripting/ScriptRunner';

function makeBars(closes: number[], startTime = 1_700_000_000): ScriptCandle[] {
  return closes.map((close, idx) => ({
    time: startTime + idx * 3600,
    open: idx === 0 ? close : closes[idx - 1],
    high: close + 2,
    low: Math.max(0.5, close - 2),
    close,
    volume: 100 + idx * 10,
  }));
}

describe('transpileScript', () => {
  it('strips TypeScript annotations and interfaces cleanly', () => {
    const code = `
      interface Config { length: number; }
      const cfg: Config = { length: 5 };
      const vals: (number | null)[] = ta.sma(ctx.close, cfg.length);
      plot(vals, { title: 'SMA' });
    `;
    const res = transpileScript(code);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.js).not.toContain('interface Config');
      expect(res.js).toContain('ta.sma(ctx.close, cfg.length)');
    }
  });

  it('reports syntax errors with line information', () => {
    const res = transpileScript('const x = 1;\nconst y = ;\n');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.length).toBeGreaterThan(0);
      expect(res.line).toBe(2);
    }
  });

  it('rejects import statements', () => {
    const res = transpileScript("import fs from 'fs';\nlog(fs);");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toMatch(/Import statements are not allowed/i);
      expect(res.line).toBe(1);
    }
  });

  it('rejects scripts exceeding the maximum size', () => {
    const res = transpileScript('a'.repeat(MAX_SCRIPT_BYTES + 1));
    expect(res.ok).toBe(false);
  });
});

describe('taRuntime accuracy', () => {
  it('computes SMA accurately', () => {
    const out = sma([10, 20, 30, 40, 50], 3);
    expect(out).toEqual([null, null, 20, 30, 40]);
    expect(sma([], 3)).toEqual([]);
    expect(sma([1, 2, 3], 0)).toEqual([null, null, null]);
  });

  it('computes EMA seeded with initial SMA', () => {
    const out = ema([10, 20, 30, 40, 50], 3);
    // SMA(3) at idx 2 = 20; mult = 2/(3+1) = 0.5
    // idx 3: (40 - 20)*0.5 + 20 = 30
    // idx 4: (50 - 30)*0.5 + 30 = 40
    expect(out[0]).toBeNull();
    expect(out[1]).toBeNull();
    expect(out[2]).toBeCloseTo(20, 6);
    expect(out[3]).toBeCloseTo(30, 6);
    expect(out[4]).toBeCloseTo(40, 6);
  });

  it('computes RSI within [0, 100] and matches reference values', () => {
    const rising = [10, 11, 12, 13, 14, 15];
    const risingRsi = rsi(rising, 3);
    expect(risingRsi[2]).toBeNull();
    expect(risingRsi[3]).toBeCloseTo(100, 6);
    expect(risingRsi[5]).toBeCloseTo(100, 6);

    const mixed = [10, 12, 11, 13, 12];
    const mixedRsi = rsi(mixed, 3);
    // diffs: +2, -1, +2 => avgGain = 4/3, avgLoss = 1/3 => RS = 4 => RSI = 80
    expect(mixedRsi[3]).toBeCloseTo(80, 6);
  });

  it('computes MACD line, signal, and histogram', () => {
    const series = Array.from({ length: 40 }, (_, i) => 100 + i * 2);
    const res = macd(series, 3, 6, 3);
    expect(res.macd.length).toBe(40);
    expect(res.signal.length).toBe(40);
    expect(res.histogram.length).toBe(40);
    const lastIdx = 39;
    expect(res.macd[lastIdx]).not.toBeNull();
    expect(res.signal[lastIdx]).not.toBeNull();
    expect(res.histogram[lastIdx]).toBeCloseTo(
      (res.macd[lastIdx] ?? 0) - (res.signal[lastIdx] ?? 0),
      6,
    );
  });

  it('computes Bollinger Bands with population standard deviation', () => {
    const res = bollinger([10, 10, 10, 20, 10], 3, 2);
    expect(res.middle[2]).toBeCloseTo(10, 6);
    expect(res.upper[2]).toBeCloseTo(10, 6);
    expect(res.lower[2]).toBeCloseTo(10, 6);

    // Window [10, 10, 20]: mean = 40/3, std = sqrt(((10-40/3)^2*2 + (20-40/3)^2)/3) = sqrt(200/9)
    const expectedMean = 40 / 3;
    const expectedStd = Math.sqrt(200 / 9);
    expect(res.middle[3]).toBeCloseTo(expectedMean, 6);
    expect(res.upper[3]).toBeCloseTo(expectedMean + 2 * expectedStd, 6);
    expect(res.lower[3]).toBeCloseTo(expectedMean - 2 * expectedStd, 6);
  });

  it('computes ATR accurately', () => {
    const bars: ScriptCandle[] = [
      { time: 1, open: 10, high: 12, low: 8, close: 11, volume: 10 }, // TR = 4
      { time: 2, open: 11, high: 15, low: 10, close: 14, volume: 10 }, // TR = 5
      { time: 3, open: 14, high: 16, low: 12, close: 13, volume: 10 }, // TR = 4
      { time: 4, open: 13, high: 20, low: 12, close: 19, volume: 10 }, // TR = 8
    ];
    const out = atr(bars, 3);
    expect(out[1]).toBeNull();
    expect(out[2]).toBeCloseTo((4 + 5 + 4) / 3, 6);
    // Wilder: (13/3 * 2 + 8) / 3 = (26/3 + 24/3) / 3 = 50/9
    expect(out[3]).toBeCloseTo(50 / 9, 6);
  });

  it('computes highest, lowest, crossover, and crossunder', () => {
    expect(highest([3, 1, 5, 2, 4], 3)).toEqual([null, null, 5, 5, 5]);
    expect(lowest([3, 1, 5, 2, 4], 3)).toEqual([null, null, 1, 1, 2]);

    const a = [1, 2, 3, 2, 1];
    const b = [2, 2, 2, 2, 2];
    expect(crossover(a, b)).toEqual([false, false, true, false, false]);
    expect(crossunder(a, b)).toEqual([false, false, false, false, true]);
  });
});

describe('presets, execution, and sandboxing', () => {
  const oscillatingCloses = Array.from({ length: 80 }, (_, i) => {
    return 100 + Math.sin(i / 4) * 20 + (i % 10 === 0 ? 12 : 0);
  });
  const sampleBars = makeBars(oscillatingCloses);

  it('transpiles and executes all 3 built-in presets cleanly', () => {
    expect(SCRIPT_PRESETS).toHaveLength(3);

    for (const preset of SCRIPT_PRESETS) {
      const transpiled = transpileScript(preset.code);
      expect(transpiled.ok).toBe(true);

      const result = runScriptSync({
        code: preset.code,
        bars: sampleBars,
        symbol: 'BTCUSD',
        timeframe: '1h',
      });

      expect(result.ok).toBe(true);
      expect(result.plots.length).toBeGreaterThanOrEqual(2);
      expect(result.inputs.length).toBeGreaterThanOrEqual(2);
      expect(result.logs.length).toBeGreaterThanOrEqual(1);
      expect(ScriptRunResultSchema.safeParse(result).success).toBe(true);
    }
  });

  it('shadows dangerous globals inside the execution scope', () => {
    const code = `
      const globals = {
        fetch: typeof fetch,
        xhr: typeof XMLHttpRequest,
        ws: typeof WebSocket,
        importScripts: typeof importScripts,
        navigator: typeof navigator,
        indexedDB: typeof indexedDB,
        globalThis: typeof globalThis,
      };
      log(JSON.stringify(globals));
    `;
    const result = runScriptSync({
      code,
      bars: sampleBars.slice(0, 5),
      symbol: 'ETHUSD',
      timeframe: '15m',
    });

    expect(result.ok).toBe(true);
    const parsed = JSON.parse(result.logs[0].message) as Record<string, string>;
    for (const key of Object.keys(parsed)) {
      expect(parsed[key]).toBe('undefined');
    }
  });

  it('reports runtime errors cleanly without throwing', () => {
    const result = runScriptSync({
      code: 'throw new Error("boom");',
      bars: sampleBars.slice(0, 5),
      symbol: 'BTCUSD',
      timeframe: '1h',
    });

    expect(result.ok).toBe(false);
    expect(result.error?.phase).toBe('runtime');
    expect(result.error?.message).toContain('boom');
  });

  it('applies and clamps input overrides', () => {
    const result = runScriptSync({
      code: `
        const len = input.number('len', 10, { min: 5, max: 20 });
        const flag = input.boolean('flag', false);
        const mode = input.string('mode', 'ema', { options: ['sma', 'ema'] });
        log(len, flag, mode);
      `,
      bars: sampleBars.slice(0, 5),
      symbol: 'BTCUSD',
      timeframe: '1h',
      inputOverrides: { len: 99, flag: true, mode: 'sma' },
    });

    expect(result.ok).toBe(true);
    expect(result.logs[0]?.message).toBe('20 true sma');
  });

  it('validates SavedScript schema and exports SCRIPT_API_DTS', () => {
    const valid = createScriptFromPreset('ema-crossover', 's1');
    expect(SavedScriptSchema.safeParse(valid).success).toBe(true);

    const parsed = parseSavedScripts([valid, { id: '', bad: true }, null]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe('s1');

    expect(SCRIPT_API_DTS).toContain('interface Candle');
    expect(SCRIPT_API_DTS).toContain('declare const ta:');
    expect(SCRIPT_API_DTS).toContain('declare const ctx:');
    expect(SCRIPT_API_DTS).toContain('declare function plot(');
  });
});
