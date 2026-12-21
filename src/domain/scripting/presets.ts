import type { SavedScript } from './types';

export interface ScriptPreset {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly code: string;
}

export const SCRIPT_PRESETS: readonly ScriptPreset[] = [
  {
    id: 'simple-ema',
    name: 'Simple EMA (Starter)',
    description: 'Minimal, heavily commented template that plots a single EMA on the chart.',
    code: `/**
 * Simple EMA — Starter Template
 * -----------------------------------------------------------------------------
 * Use this template as a starting point for custom indicators.
 *
 * Available globals:
 *   ctx   - Market data & metadata:
 *           ctx.close, ctx.open, ctx.high, ctx.low, ctx.volume (number[])
 *           ctx.time (number[]), ctx.symbol (string), ctx.timeframe (string)
 *   ta    - Built-in technical analysis helpers:
 *           ta.ema, ta.sma, ta.rsi, ta.macd, ta.bollinger, ta.atr,
 *           ta.crossover, ta.crossunder, ...
 *   input - Exposes editable settings:
 *           input.number(id, defaultVal, { min, max, step, label })
 *   plot  - Draws a line on the chart (overlay: true) or in a sub-pane (false).
 *   log   - Writes messages to the Console tab below.
 */

// 1. Define a user-editable input parameter.
//    Change the default value (20) or adjust min/max limits as needed.
const length = input.number('length', 20, {
  min: 1,
  max: 500,
  step: 1,
  label: 'EMA Length',
});

// 2. Calculate the Exponential Moving Average (EMA) on closing prices.
//    Tip: Swap ctx.close for ctx.open, ctx.high, or ctx.low to change the source.
//    Tip: Swap ta.ema for ta.sma to plot a Simple Moving Average instead.
const emaValues = ta.ema(ctx.close, length);

// 3. Plot the series directly on top of the price chart (overlay: true).
//    Available styles: 'solid' | 'dashed' | 'dotted'
plot(emaValues, {
  title: \`EMA \${length}\`,
  color: '#2962ff',
  lineWidth: 2,
  style: 'solid',
  overlay: true,
});

// 4. (Optional) Log the most recent value to the Console tab for quick debugging.
const latest = emaValues[emaValues.length - 1];
log(
  \`\${ctx.symbol} [\${ctx.timeframe}] EMA(\${length}) = \${
    latest !== null && latest !== undefined ? latest.toFixed(2) : 'n/a'
  }\`,
);
`,
  },
  {
    id: 'ema-ribbon',
    name: 'EMA Ribbon (Multi-Line)',
    description: 'Commented example plotting multiple EMAs in a loop.',
    code: `/**
 * EMA Ribbon — Multi-Plot Example
 * -----------------------------------------------------------------------------
 * Demonstrates how to loop over a list of periods and plot several EMAs at once.
 * Customize the periods array or colors below to build your own ribbon.
 */

// 1. Define the EMA periods and matching colors (one color per period).
const periods = [8, 13, 21, 34, 55, 89, 144];
const colors = [
  '#26a69a',
  '#4db6ac',
  '#29b6f6',
  '#2962ff',
  '#ab47bc',
  '#ff9800',
  '#ef5350',
];

// 2. Allow scaling all ribbon lengths from a single input multiplier.
const scale = input.number('scale', 1, {
  min: 0.5,
  max: 5,
  step: 0.5,
  label: 'Length Scale',
});

// 3. Loop through each period, compute its EMA, and plot it on the price chart.
periods.forEach((baseLen, i) => {
  const len = Math.max(1, Math.round(baseLen * scale));
  const series = ta.ema(ctx.close, len);

  plot(series, {
    title: \`EMA \${len}\`,
    color: colors[i] ?? '#2962ff',
    lineWidth: 1,
    style: 'solid',
    overlay: true,
  });
});

log(\`Plotted \${periods.length} EMAs on \${ctx.symbol} [\${ctx.timeframe}] (scale \${scale}x)\`);
`,
  },
  {
    id: 'ema-crossover',
    name: 'EMA Crossover',
    description: 'Fast/slow EMA crossover with buy/sell markers and alerts.',
    code: `// EMA Crossover Strategy Indicator
const fastLen = input.number('fastLength', 9, { min: 2, max: 100, label: 'Fast EMA' });
const slowLen = input.number('slowLength', 21, { min: 5, max: 200, label: 'Slow EMA' });

const fast = ta.ema(ctx.close, fastLen);
const slow = ta.ema(ctx.close, slowLen);

plot(fast, { title: \`EMA \${fastLen}\`, color: '#2962ff', lineWidth: 2, overlay: true });
plot(slow, { title: \`EMA \${slowLen}\`, color: '#ff6d00', lineWidth: 2, overlay: true });

const bullCross = ta.crossover(fast, slow);
const bearCross = ta.crossunder(fast, slow);

plotShape(bullCross, {
  position: 'belowBar',
  shape: 'arrowUp',
  color: '#26a69a',
  text: 'BUY',
});

plotShape(bearCross, {
  position: 'aboveBar',
  shape: 'arrowDown',
  color: '#ef5350',
  text: 'SELL',
});

alert(bullCross, \`\${ctx.symbol} bullish EMA(\${fastLen}/\${slowLen}) crossover\`, 'EMA Bull Cross');
alert(bearCross, \`\${ctx.symbol} bearish EMA(\${fastLen}/\${slowLen}) crossunder\`, 'EMA Bear Cross');

const bullCount = bullCross.filter(Boolean).length;
const bearCount = bearCross.filter(Boolean).length;
log(\`EMA(\${fastLen}/\${slowLen}) on \${ctx.symbol} [\${ctx.timeframe}]: \${bullCount} buy, \${bearCount} sell signals\`);
`,
  },
  {
    id: 'rsi-extremes',
    name: 'RSI Oversold / Overbought',
    description: '14-period RSI pane with overbought/oversold markers and alerts.',
    code: `// RSI Oversold / Overbought Monitor
const length = input.number('rsiLength', 14, { min: 2, max: 100, label: 'RSI Period' });
const overbought = input.number('overbought', 70, { min: 50, max: 95, label: 'Overbought' });
const oversold = input.number('oversold', 30, { min: 5, max: 50, label: 'Oversold' });

const rsiValues = ta.rsi(ctx.close, length);
const obLine = ctx.close.map(() => overbought);
const osLine = ctx.close.map(() => oversold);

plot(rsiValues, { title: \`RSI(\${length})\`, color: '#ab47bc', lineWidth: 2, overlay: false });
plot(obLine, { title: 'Overbought', color: '#ef5350', lineWidth: 1, style: 'dashed', overlay: false });
plot(osLine, { title: 'Oversold', color: '#26a69a', lineWidth: 1, style: 'dashed', overlay: false });

const enteredOversold = ta.crossunder(rsiValues, osLine);
const enteredOverbought = ta.crossover(rsiValues, obLine);

plotShape(enteredOversold, {
  position: 'belowBar',
  shape: 'circle',
  color: '#26a69a',
  text: 'OS',
});

plotShape(enteredOverbought, {
  position: 'aboveBar',
  shape: 'circle',
  color: '#ef5350',
  text: 'OB',
});

alert(enteredOversold, \`\${ctx.symbol} RSI(\${length}) dropped below \${oversold}\`, 'RSI Oversold');
alert(enteredOverbought, \`\${ctx.symbol} RSI(\${length}) rose above \${overbought}\`, 'RSI Overbought');

const latest = rsiValues[rsiValues.length - 1];
log(\`Latest RSI(\${length}): \${latest !== null && latest !== undefined ? latest.toFixed(2) : 'n/a'}\`);
`,
  },
  {
    id: 'bollinger-breakout',
    name: 'Bollinger Breakout',
    description: 'Bollinger Bands overlay with upper/lower band breakout markers.',
    code: `// Bollinger Bands Breakout
const length = input.number('bbLength', 20, { min: 5, max: 100, label: 'Length' });
const mult = input.number('bbMult', 2, { min: 0.5, max: 5, step: 0.1, label: 'StdDev Mult' });

const bb = ta.bollinger(ctx.close, length, mult);

plot(bb.upper, { title: 'BB Upper', color: '#2962ff', lineWidth: 1, overlay: true });
plot(bb.middle, { title: 'BB Basis', color: '#787b86', lineWidth: 1, style: 'dashed', overlay: true });
plot(bb.lower, { title: 'BB Lower', color: '#2962ff', lineWidth: 1, overlay: true });

const upperBreak = ta.crossover(ctx.close, bb.upper);
const lowerBreak = ta.crossunder(ctx.close, bb.lower);

plotShape(upperBreak, {
  position: 'aboveBar',
  shape: 'diamond',
  color: '#26a69a',
  text: 'UP',
});

plotShape(lowerBreak, {
  position: 'belowBar',
  shape: 'diamond',
  color: '#ef5350',
  text: 'DN',
});

alert(upperBreak, \`\${ctx.symbol} closed above upper Bollinger Band\`, 'BB Upper Breakout');
alert(lowerBreak, \`\${ctx.symbol} closed below lower Bollinger Band\`, 'BB Lower Breakout');

const upCount = upperBreak.filter(Boolean).length;
const dnCount = lowerBreak.filter(Boolean).length;
log(\`Bollinger(\${length}, \${mult}) breakouts: \${upCount} upper, \${dnCount} lower\`);
`,
  },
];

export function createScriptFromPreset(
  presetId: string,
  id = `script_${Date.now()}`,
): SavedScript {
  const preset = SCRIPT_PRESETS.find((p) => p.id === presetId) ?? SCRIPT_PRESETS[0];
  return {
    id,
    name: preset.name,
    code: preset.code,
    apiVersion: 1,
    enabled: true,
    updatedAt: Date.now(),
  };
}
