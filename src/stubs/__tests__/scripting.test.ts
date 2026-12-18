import { describe, it, expect } from 'vitest';
import type { Candle } from '../../types/market';
import { BUILT_IN_SCRIPTS, evaluateScriptStub } from '../scripting';

function makeCandles(count: number): Candle[] {
  const candles: Candle[] = [];
  for (let i = 0; i < count; i++) {
    // Oscillating wave so crossovers, RSI, MACD, BB, etc. all trigger
    const wave = Math.sin(i / 4) * 10;
    const open = 100 + wave;
    const close = 100 + Math.sin((i + 1) / 4) * 10;
    const high = Math.max(open, close) + 2;
    const low = Math.min(open, close) - 2;
    candles.push({
      time: 1700000000 + i * 3600,
      open,
      high,
      low,
      close,
      volume: 1000 + i * 50,
    });
  }
  return candles;
}

describe('scripting', () => {
  const candles = makeCandles(80);

  it('respects overlay=true and overlay=false', () => {
    const resTrue = evaluateScriptStub(
      `//@version=5\nindicator("Test", overlay=true)\nplot(ta.sma(close, 5))`,
      candles
    );
    expect(resTrue.overlay).toBe(true);
    expect(resTrue.lines.length).toBeGreaterThan(0);

    const resFalse = evaluateScriptStub(
      `//@version=5\nindicator("Test", overlay=false)\nplot(ta.rsi(close, 14))`,
      candles
    );
    expect(resFalse.overlay).toBe(false);
    expect(resFalse.lines.length).toBeGreaterThan(0);
  });

  it('parses hline directives', () => {
    const res = evaluateScriptStub(
      `//@version=5\nindicator("RSI", overlay=false)\nplot(ta.rsi(close, 14))\nhline(70, "Overbought", color=color.red)\nhline(30, "Oversold", color=color.green)`,
      candles
    );
    expect(res.hlines).toBeDefined();
    expect(res.hlines!.length).toBe(2);
    expect(res.hlines!.map((h) => h.value)).toEqual([70, 30]);
  });

  it('evaluates ta.sma, ta.ema, ta.rsi, ta.bb, ta.macd, ta.atr, ta.vwap', () => {
    const src = `//@version=5
indicator("All TA", overlay=true)
s = ta.sma(close, 10)
e = ta.ema(close, 10)
r = ta.rsi(close, 14)
[bbMid, bbUp, bbLow] = ta.bb(close, 20, 2)
[macdLine, sigLine, hist] = ta.macd(close, 12, 26, 9)
a = ta.atr(14)
v = ta.vwap(hlc3)
plot(s, "SMA")
plot(e, "EMA")
plot(r, "RSI")
plot(bbUp, "BBUp")
plot(macdLine, "MACD")
plot(a, "ATR")
plot(v, "VWAP")`;
    const res = evaluateScriptStub(src, candles);
    expect(res.lines.length).toBeGreaterThanOrEqual(7);
    for (const line of res.lines) {
      expect(line.values.length).toBe(candles.length);
      expect(line.values.some((v) => v !== null)).toBe(true);
    }
  });

  it('detects ta.crossover and ta.crossunder signals', () => {
    const src = `//@version=5
strategy("Cross", overlay=true)
fast = ta.sma(close, 3)
slow = ta.sma(close, 10)
if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("Long")`;
    const res = evaluateScriptStub(src, candles);
    expect(res.signals.some((s) => s.type === 'buy')).toBe(true);
    expect(res.signals.some((s) => s.type === 'sell')).toBe(true);
    expect(res.markers.length).toBe(res.signals.length);
  });

  it('evaluates all 28 BUILT_IN_SCRIPTS cleanly', () => {
    expect(BUILT_IN_SCRIPTS.length).toBe(28);
    for (const script of BUILT_IN_SCRIPTS) {
      const res = evaluateScriptStub(script.source, candles);
      expect(res).toBeDefined();
      expect(typeof res.overlay).toBe('boolean');
      expect(Array.isArray(res.lines)).toBe(true);
      expect(Array.isArray(res.signals)).toBe(true);
      expect(Array.isArray(res.markers)).toBe(true);
      expect(res.stats).toBeDefined();
    }
  });

  it('every built-in script produces valid non-empty lines with finite numbers on 250 candles', () => {
    const longCandles: Candle[] = Array.from({ length: 250 }, (_, i) => {
      const base = 100 + Math.sin(i * 0.12) * 12 + i * 0.1;
      return {
        time: 1_700_000_000 + i * 3600,
        open: base - 0.5,
        high: base + 1.5,
        low: base - 1.5,
        close: base + 0.4,
        volume: 1000 + (i % 7) * 200,
      };
    });

    for (const script of BUILT_IN_SCRIPTS) {
      const res = evaluateScriptStub(script.source, longCandles);
      expect(res.lines.length, `${script.name} should produce at least 1 line`).toBeGreaterThanOrEqual(1);
      const hasFinite = res.lines.some((line) =>
        line.values.some((v) => v !== null && Number.isFinite(v))
      );
      expect(hasFinite, `${script.name} should have finite plotted values`).toBe(true);
      for (const line of res.lines) {
        for (const v of line.values) {
          if (v !== null) {
            expect(Number.isNaN(v), `${script.name} line ${line.name} has NaN`).toBe(false);
          }
        }
      }
    }
  });

  it('parses hline color and plot color/linewidth hints', () => {
    const src = `//@version=5
indicator("Styled", overlay=false)
plot(ta.rsi(close, 14), "RSI", color=color.purple, linewidth=2)
hline(70, "Overbought", color=color.red)
hline(30, "Oversold", color=#00ff00)`;
    const res = evaluateScriptStub(src, candles);
    expect(res.overlay).toBe(false);
    expect(res.lines.length).toBe(1);
    expect(res.lines[0].color).toBeDefined();
    expect(res.lines[0].lineWidth === undefined || typeof res.lines[0].lineWidth === 'number').toBe(true);
    expect(res.hlines).toBeDefined();
    expect(res.hlines!.length).toBe(2);
    expect(res.hlines![0].color).toBeDefined();
    expect(res.hlines![1].color).toBe('#00ff00');
  });

  it('computes BacktestStats fields on strategy scripts', () => {
    const src = `//@version=5
strategy("Stats Test", overlay=true)
fast = ta.sma(close, 3)
slow = ta.sma(close, 10)
if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("Long")`;
    const res = evaluateScriptStub(src, candles);
    expect(res.stats).toBeDefined();
    expect(typeof res.stats.totalTrades).toBe('number');
    expect(res.stats.totalTrades).toBeGreaterThan(0);
    expect(typeof res.stats.winRate).toBe('number');
    expect(res.stats.winRate).toBeGreaterThanOrEqual(0);
    expect(res.stats.winRate).toBeLessThanOrEqual(100);
    expect(typeof res.stats.profitFactor).toBe('number');
    expect(res.stats.profitFactor).toBeGreaterThanOrEqual(0);
    expect(typeof res.stats.maxDrawdownPct).toBe('number');
    expect(res.stats.maxDrawdownPct).toBeGreaterThanOrEqual(0);
  });
});
