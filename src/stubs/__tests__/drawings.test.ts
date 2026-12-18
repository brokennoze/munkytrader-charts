import { describe, it, expect, vi } from 'vitest';
import {
  DRAWING_TOOL_DEFINITIONS,
  FIB_LEVELS,
  getDrawingToolDefinition,
  getDrawingToolsByGroup,
  getDrawingToolByShortcut,
  checkDrawingTouch,
  renderDrawings,
  type DrawingObject,
  type DrawingToolType,
  type DrawingViewport,
} from '../drawings';
import type { Candle } from '../../types/market';

describe('drawings', () => {
  it('defines FIB_LEVELS in ascending order from 0 to 1', () => {
    expect(FIB_LEVELS).toEqual([0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]);
  });

  it('has unique IDs in DRAWING_TOOL_DEFINITIONS', () => {
    expect(DRAWING_TOOL_DEFINITIONS.length).toBeGreaterThan(0);
    const ids = DRAWING_TOOL_DEFINITIONS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('resolves shortcuts with getDrawingToolByShortcut', () => {
    expect(typeof getDrawingToolByShortcut).toBe('function');
    expect(getDrawingToolByShortcut({ key: 't', altKey: true } as KeyboardEvent)).toBe('trendline');
    expect(getDrawingToolByShortcut({ key: 'h', altKey: true } as KeyboardEvent)).toBe('hline');
    expect(getDrawingToolByShortcut({ key: 'v', altKey: true } as KeyboardEvent)).toBe('vline');
    expect(getDrawingToolByShortcut({ key: 'f', altKey: true } as KeyboardEvent)).toBe('fib');
    expect(getDrawingToolByShortcut({ key: 'Escape', altKey: false } as KeyboardEvent)).toBe('cursor');
    expect(getDrawingToolByShortcut({ key: 'z', altKey: false } as KeyboardEvent)).toBeNull();
  });

  it('looks up tool definitions and groups', () => {
    const trendDef = getDrawingToolDefinition('trendline');
    expect(trendDef).toBeDefined();
    expect(trendDef?.id).toBe('trendline');
    expect(getDrawingToolDefinition('nonexistent' as DrawingToolType)).toBeUndefined();

    const lineTools = getDrawingToolsByGroup('lines');
    expect(lineTools.length).toBeGreaterThan(0);
    expect(lineTools.every((t) => t.group === 'lines')).toBe(true);
  });

  describe('checkDrawingTouch', () => {
    const candle: Candle = {
      time: 1000,
      open: 100,
      high: 110,
      low: 90,
      close: 105,
      volume: 500,
    };

    it('detects touch on hline when price is within candle [low, high]', () => {
      const hlineHit: DrawingObject = {
        id: 'h1',
        type: 'hline',
        points: [{ time: 500, price: 102 }],
        color: '#fff',
        alertOnTouch: true,
      };
      expect(checkDrawingTouch(hlineHit, candle, [candle])).toEqual({ touched: true, price: 102 });

      const hlineMiss: DrawingObject = {
        id: 'h2',
        type: 'hline',
        points: [{ time: 500, price: 120 }],
        color: '#fff',
        alertOnTouch: true,
      };
      expect(checkDrawingTouch(hlineMiss, candle, [candle])).toEqual({ touched: false });
    });

    it('detects touch on trendline when interpolated price is within candle [low, high]', () => {
      const trendHit: DrawingObject = {
        id: 't1',
        type: 'trendline',
        points: [
          { time: 900, price: 95 },
          { time: 1100, price: 105 },
        ],
        color: '#fff',
        alertOnTouch: true,
      };
      // At time 1000, interpolated price is 100, which is in [90, 110]
      expect(checkDrawingTouch(trendHit, candle, [candle]).touched).toBe(true);

      const trendMiss: DrawingObject = {
        id: 't2',
        type: 'trendline',
        points: [
          { time: 900, price: 150 },
          { time: 1100, price: 160 },
        ],
        color: '#fff',
        alertOnTouch: true,
      };
      expect(checkDrawingTouch(trendMiss, candle, [candle]).touched).toBe(false);

      const trendOutOfRange: DrawingObject = {
        id: 't3',
        type: 'trendline',
        points: [
          { time: 1100, price: 95 },
          { time: 1200, price: 105 },
        ],
        color: '#fff',
      };
      expect(checkDrawingTouch(trendOutOfRange, candle, [candle])).toEqual({ touched: false });

      const trendSameTime: DrawingObject = {
        id: 't4',
        type: 'trendline',
        points: [
          { time: 1000, price: 100 },
          { time: 1000, price: 105 },
        ],
        color: '#fff',
      };
      expect(checkDrawingTouch(trendSameTime, candle, [candle])).toEqual({ touched: true, price: 100 });
    });

    it('detects touch on ray (extends past p2, ignores before p1)', () => {
      const rayHit: DrawingObject = {
        id: 'r1',
        type: 'ray',
        points: [
          { time: 800, price: 90 },
          { time: 900, price: 95 },
        ],
        color: '#fff',
      };
      // At time 1000, t = 2 -> price = 100 (within [90, 110])
      expect(checkDrawingTouch(rayHit, candle, [candle])).toEqual({ touched: true, price: 100 });

      const rayBeforeStart: DrawingObject = {
        id: 'r2',
        type: 'ray',
        points: [
          { time: 1100, price: 95 },
          { time: 1200, price: 105 },
        ],
        color: '#fff',
      };
      expect(checkDrawingTouch(rayBeforeStart, candle, [candle])).toEqual({ touched: false });
    });

    it('detects touch on fib levels and skips hidden drawings', () => {
      const fibHit: DrawingObject = {
        id: 'f1',
        type: 'fib',
        points: [
          { time: 800, price: 80 },
          { time: 900, price: 120 },
        ],
        color: '#fff',
      };
      // 0.5 level is 100, which is within [90, 110]
      const res = checkDrawingTouch(fibHit, candle, [candle]);
      expect(res.touched).toBe(true);
      expect(res.price).toBeDefined();

      const fibMiss: DrawingObject = {
        id: 'f2',
        type: 'fib',
        points: [
          { time: 800, price: 200 },
          { time: 900, price: 300 },
        ],
        color: '#fff',
      };
      expect(checkDrawingTouch(fibMiss, candle, [candle])).toEqual({ touched: false });

      const hidden: DrawingObject = {
        ...fibHit,
        id: 'f3',
        visible: false,
      };
      expect(checkDrawingTouch(hidden, candle, [candle])).toEqual({ touched: false });
    });
  });

  describe('renderDrawings', () => {
    it('invokes canvas drawing calls for hline, trendline, and fib drawings', () => {
      const beginPath = vi.fn();
      const moveTo = vi.fn();
      const lineTo = vi.fn();
      const stroke = vi.fn();

      const ctx = {
        save: vi.fn(),
        restore: vi.fn(),
        beginPath,
        rect: vi.fn(),
        clip: vi.fn(),
        moveTo,
        lineTo,
        stroke,
        fill: vi.fn(),
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        fillText: vi.fn(),
        arc: vi.fn(),
        ellipse: vi.fn(),
        closePath: vi.fn(),
        setLineDash: vi.fn(),
        measureText: vi.fn(() => ({ width: 40 })),
        strokeStyle: '',
        fillStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        globalAlpha: 1,
      } as unknown as CanvasRenderingContext2D;

      const vp: DrawingViewport = {
        timeToX: (t) => t,
        priceToY: (p) => 500 - p,
        formatPrice: (p) => p.toFixed(2),
        chartLeft: 0,
        chartRight: 1000,
        chartTop: 0,
        chartBottom: 500,
      };

      const drawings: DrawingObject[] = [
        {
          id: 'h1',
          type: 'hline',
          points: [{ time: 100, price: 200 }],
          color: '#2962ff',
        },
        {
          id: 't1',
          type: 'trendline',
          points: [
            { time: 100, price: 150 },
            { time: 300, price: 250 },
          ],
          color: '#26a69a',
        },
        {
          id: 'f1',
          type: 'fib',
          points: [
            { time: 200, price: 100 },
            { time: 400, price: 300 },
          ],
          color: '#ff9800',
        },
      ];

      renderDrawings(ctx, drawings, vp, 't1');

      expect(beginPath).toHaveBeenCalled();
      expect(moveTo).toHaveBeenCalled();
      expect(lineTo).toHaveBeenCalled();
      expect(stroke).toHaveBeenCalled();
    });

    it('renders rect, circle, text, ray, channel, longpos, shortpos and skips visible: false', () => {
      const beginPath = vi.fn();
      const fillRect = vi.fn();
      const strokeRect = vi.fn();
      const fillText = vi.fn();
      const ellipse = vi.fn();
      const arc = vi.fn();
      const moveTo = vi.fn();
      const lineTo = vi.fn();
      const stroke = vi.fn();

      const ctx = {
        save: vi.fn(),
        restore: vi.fn(),
        beginPath,
        rect: vi.fn(),
        clip: vi.fn(),
        moveTo,
        lineTo,
        stroke,
        fill: vi.fn(),
        fillRect,
        strokeRect,
        fillText,
        arc,
        ellipse,
        closePath: vi.fn(),
        setLineDash: vi.fn(),
        measureText: vi.fn(() => ({ width: 40 })),
        strokeStyle: '',
        fillStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        globalAlpha: 1,
      } as unknown as CanvasRenderingContext2D;

      const vp: DrawingViewport = {
        timeToX: (t) => t,
        priceToY: (p) => 500 - p,
        formatPrice: (p) => p.toFixed(2),
        chartLeft: 0,
        chartRight: 1000,
        chartTop: 0,
        chartBottom: 500,
      };

      const drawings: DrawingObject[] = [
        {
          id: 'rect1',
          type: 'rect',
          points: [
            { time: 100, price: 100 },
            { time: 200, price: 200 },
          ],
          color: '#2962ff',
        },
        {
          id: 'circle1',
          type: 'circle',
          points: [
            { time: 150, price: 150 },
            { time: 250, price: 250 },
          ],
          color: '#ab47bc',
        },
        {
          id: 'text1',
          type: 'text',
          points: [{ time: 300, price: 300 }],
          color: '#d1d4dc',
          label: 'Note',
        },
        {
          id: 'ray1',
          type: 'ray',
          points: [
            { time: 100, price: 120 },
            { time: 200, price: 180 },
          ],
          color: '#2962ff',
        },
        {
          id: 'chan1',
          type: 'channel',
          points: [
            { time: 100, price: 100 },
            { time: 300, price: 200 },
            { time: 100, price: 150 },
          ],
          color: '#2962ff',
        },
        {
          id: 'long1',
          type: 'longpos',
          points: [
            { time: 400, price: 200 },
            { time: 500, price: 250 },
          ],
          color: '#26a69a',
        },
        {
          id: 'short1',
          type: 'shortpos',
          points: [
            { time: 600, price: 200 },
            { time: 700, price: 150 },
          ],
          color: '#ef5350',
        },
      ];

      renderDrawings(ctx, drawings, vp, 'rect1');

      expect(fillRect).toHaveBeenCalled();
      expect(strokeRect).toHaveBeenCalled();
      expect(arc).toHaveBeenCalled();
      expect(fillText).toHaveBeenCalled();
      expect(moveTo).toHaveBeenCalled();
      expect(lineTo).toHaveBeenCalled();
      expect(stroke).toHaveBeenCalled();

      // Verify visible: false is skipped
      beginPath.mockClear();
      fillText.mockClear();
      renderDrawings(
        ctx,
        [
          {
            id: 'hidden1',
            type: 'text',
            points: [{ time: 100, price: 100 }],
            color: '#fff',
            label: 'Hidden',
            visible: false,
          },
        ],
        vp
      );
      // Only the clip rect calls beginPath once; no drawing calls for hidden1
      expect(beginPath).toHaveBeenCalledTimes(1);
      expect(fillText).not.toHaveBeenCalled();
    });
  });
});
