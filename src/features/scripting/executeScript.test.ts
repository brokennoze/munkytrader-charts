import { describe, expect, it } from 'vitest';
import type { ScriptCandle } from '../../domain/scripting';
import { executeTranspiledScript } from './executeScript';

const sampleBars: ScriptCandle[] = [
  { time: 1000, open: 100, high: 105, low: 98, close: 102, volume: 10 },
  { time: 1060, open: 102, high: 108, low: 101, close: 107, volume: 12 },
  { time: 1120, open: 107, high: 110, low: 104, close: 105, volume: 8 },
];

describe('executeTranspiledScript', () => {
  it('shadows dangerous globals as undefined', () => {
    const res = executeTranspiledScript({
      js: `
        const blocked = [
          typeof fetch,
          typeof XMLHttpRequest,
          typeof WebSocket,
          typeof Function,
          typeof setTimeout,
          typeof setInterval,
          typeof queueMicrotask,
          typeof WebAssembly,
          typeof globalThis,
          typeof window,
          typeof self,
          typeof process,
        ];
        log(blocked.join(','));
      `,
      bars: sampleBars,
      symbol: 'BTC-USD',
      timeframe: '1m',
    });

    expect(res.ok).toBe(true);
    expect(res.logs).toHaveLength(1);
    expect(res.logs[0].message).toBe(new Array(12).fill('undefined').join(','));
  });

  it('produces plots, shapes, alerts, and clamped numeric inputs', () => {
    const res = executeTranspiledScript({
      js: `
        const mult = input.number('mult', 2, { min: 1, max: 5, label: 'Multiplier' });
        const scaled = ctx.close.map((c) => c * mult);
        plot(scaled, { title: 'Scaled', color: '#00ff00', lineWidth: 99, overlay: true });
        plotShape([false, true, false], { position: 'belowBar', shape: 'arrowUp', text: 'BUY' });
        alert(true, 'Triggered', 'Test Alert');
      `,
      bars: sampleBars,
      symbol: 'ETH-USD',
      timeframe: '5m',
      inputOverrides: { mult: 99 },
    });

    expect(res.ok).toBe(true);
    expect(res.inputs[0]).toMatchObject({ type: 'number', name: 'mult', defaultValue: 2, min: 1, max: 5 });
    expect(res.plots).toHaveLength(1);
    expect(res.plots[0].lineWidth).toBe(10); // clamped max
    expect(res.plots[0].points.map((p) => p.value)).toEqual([510, 535, 525]); // mult clamped to 5
    expect(res.shapes).toEqual([
      { time: 1060, position: 'belowBar', shape: 'arrowUp', color: '#2962ff', text: 'BUY' },
    ]);
    expect(res.alerts).toEqual([{ time: 1120, message: 'Triggered', title: 'Test Alert' }]);
  });

  it('enforces maximum plot and log caps', () => {
    const res = executeTranspiledScript({
      js: `
        for (let i = 0; i < 80; i++) plot(ctx.close, { title: 'P' + i });
        for (let i = 0; i < 600; i++) log('msg ' + i);
      `,
      bars: sampleBars,
      symbol: 'BTC-USD',
      timeframe: '1h',
    });

    expect(res.ok).toBe(true);
    expect(res.plots.length).toBe(50);
    expect(res.logs.length).toBe(500);
  });

  it('captures runtime errors cleanly', () => {
    const res = executeTranspiledScript({
      js: `throw new Error('boom');`,
      bars: sampleBars,
      symbol: 'BTC-USD',
      timeframe: '1h',
    });

    expect(res.ok).toBe(false);
    expect(res.error?.phase).toBe('runtime');
    expect(res.error?.message).toBe('boom');
  });
});
