import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STYLE,
  TOOL_REGISTRY,
  createDrawingState,
  distToSegment,
  drawingReducer,
  extendRay,
  fibLevelPrice,
  hitTestAll,
  nearestBarIndex,
  parseDrawings,
  snapToAnchors,
  snapToOHLC,
  type Anchor,
  type Bar,
  type Drawing,
  type DrawingEvent,
  type DrawingState,
  type Projector,
  type ToolCtx,
} from './index';

// 1 second = 1px, price 100 -> y 0, 1 price = 10px downward
const proj: Projector = { timeToX: (t) => t, priceToY: (p) => (100 - p) * 10 };
const ctx: ToolCtx = { proj, bounds: { width: 1000, height: 1000 } };
const A = (time: number, price: number): Anchor => ({ time, price });

function mk(over: Partial<Drawing> & Pick<Drawing, 'id' | 'kind' | 'anchors'>): Drawing {
  return {
    style: DEFAULT_STYLE,
    locked: false,
    visible: true,
    zIndex: 1,
    symbol: 'BTCUSD',
    createdAt: 0,
    ...over,
  };
}

function run(s: DrawingState, events: DrawingEvent[]): DrawingState {
  return events.reduce(drawingReducer, s);
}

describe('geometry', () => {
  it('distToSegment', () => {
    expect(distToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(3);
    expect(distToSegment({ x: -4, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
  });
  it('extendRay leaves bounds', () => {
    const end = extendRay({ x: 0, y: 0 }, { x: 10, y: 10 }, { width: 100, height: 100 });
    expect(end.x).toBeGreaterThan(100);
    expect(end.x).toBeCloseTo(end.y);
  });
  it('fib levels', () => {
    expect(fibLevelPrice(100, 200, 0)).toBe(200);
    expect(fibLevelPrice(100, 200, 1)).toBe(100);
    expect(fibLevelPrice(100, 200, 0.5)).toBe(150);
  });
});

describe('tools hit-test', () => {
  const tl = mk({ id: 'a', kind: 'trendline', anchors: [A(100, 90), A(200, 80)] });
  it('trendline within tolerance', () => {
    const t = TOOL_REGISTRY.trendline;
    expect(t.hitTest(tl, { x: 150, y: 150 + 5 }, 8, ctx)).toBe(true);
    expect(t.hitTest(tl, { x: 150, y: 150 + 20 }, 8, ctx)).toBe(false);
  });
  it('trendline does not extend, ray does', () => {
    const r = mk({ id: 'r', kind: 'ray', anchors: [A(100, 90), A(200, 80)] });
    expect(TOOL_REGISTRY.trendline.hitTest(tl, { x: 400, y: 400 }, 8, ctx)).toBe(false);
    expect(TOOL_REGISTRY.ray.hitTest(r, { x: 400, y: 400 }, 8, ctx)).toBe(true);
  });
  it('hline/vline span the pane', () => {
    const h = mk({ id: 'h', kind: 'hline', anchors: [A(0, 90)] });
    const v = mk({ id: 'v', kind: 'vline', anchors: [A(300, 0)] });
    expect(TOOL_REGISTRY.hline.hitTest(h, { x: 800, y: 103 }, 8, ctx)).toBe(true);
    expect(TOOL_REGISTRY.vline.hitTest(v, { x: 304, y: 900 }, 8, ctx)).toBe(true);
  });
  it('rect fill and fib lines', () => {
    const r = mk({ id: 'r', kind: 'rect', anchors: [A(100, 90), A(200, 80)] });
    expect(TOOL_REGISTRY.rect.hitTest(r, { x: 150, y: 150 }, 4, ctx)).toBe(true);
    expect(TOOL_REGISTRY.rect.hitTest(r, { x: 300, y: 150 }, 4, ctx)).toBe(false);
    const f = mk({ id: 'f', kind: 'fib', anchors: [A(100, 100), A(200, 90)] });
    expect(TOOL_REGISTRY.fib.geometry(f, ctx).filter((s) => s.t === 'seg')).toHaveLength(7);
    expect(TOOL_REGISTRY.fib.hitTest(f, { x: 150, y: 50 }, 4, ctx)).toBe(true); // 0.5 level
  });
  it('every tool exposes handles = anchors', () => {
    for (const def of Object.values(TOOL_REGISTRY)) {
      const anchors = Array.from({ length: def.anchorsRequired }, (_, i) => A(100 + i * 50, 90 - i * 5));
      expect(def.handles({ anchors }, ctx)).toHaveLength(def.anchorsRequired);
    }
  });
  it('hitTestAll: handle beats body; zIndex wins', () => {
    const lo = mk({ id: 'lo', kind: 'rect', anchors: [A(100, 90), A(300, 70)], zIndex: 1 });
    const hi = mk({ id: 'hi', kind: 'rect', anchors: [A(100, 90), A(300, 70)], zIndex: 5 });
    expect(hitTestAll([lo, hi], null, { x: 200, y: 200 }, ctx)).toEqual({ id: 'hi', part: 'body' });
    expect(hitTestAll([lo, hi], 'lo', { x: 102, y: 102 }, ctx)).toEqual({ id: 'lo', part: 'handle', index: 0 });
    const locked = { ...lo, locked: true };
    expect(hitTestAll([locked], 'lo', { x: 100, y: 100 }, ctx)).toEqual({ id: 'lo', part: 'body' });
    expect(hitTestAll([{ ...lo, visible: false }], null, { x: 200, y: 200 }, ctx)).toBeNull();
  });
});

describe('snapping', () => {
  const bars: Bar[] = [
    { time: 100, open: 95, high: 99, low: 90, close: 97 },
    { time: 160, open: 97, high: 98, low: 92, close: 93 },
    { time: 220, open: 93, high: 96, low: 88, close: 95 },
  ];
  it('nearestBarIndex', () => {
    expect(nearestBarIndex(bars, 0)).toBe(0);
    expect(nearestBarIndex(bars, 170)).toBe(1);
    expect(nearestBarIndex(bars, 999)).toBe(2);
    expect(nearestBarIndex([], 1)).toBe(-1);
  });
  it('strong snaps to nearest OHLC', () => {
    expect(snapToOHLC(A(165, 97.8), bars, proj, 'strong')).toEqual(A(160, 98));
  });
  it('weak snaps only within threshold', () => {
    expect(snapToOHLC(A(165, 98.1), bars, proj, 'weak', 12)).toEqual(A(160, 98));
    expect(snapToOHLC(A(165, 95), bars, proj, 'weak', 12)).toEqual(A(165, 95));
  });
  it('off and future are untouched', () => {
    expect(snapToOHLC(A(165, 97.4), bars, proj, 'off')).toEqual(A(165, 97.4));
    expect(snapToOHLC(A(500, 97.4), bars, proj, 'strong')).toEqual(A(500, 97.4));
  });
  it('snaps to other drawings anchors', () => {
    const d = mk({ id: 'x', kind: 'trendline', anchors: [A(100, 90), A(200, 80)] });
    expect(snapToAnchors(A(103, 90.1), [d], proj, null)).toEqual(A(100, 90));
    expect(snapToAnchors(A(103, 90.1), [d], proj, 'x')).toEqual(A(103, 90.1));
  });
});

describe('schema', () => {
  it('drops invalid persisted entries', () => {
    const good = mk({ id: 'g', kind: 'hline', anchors: [A(1, 2)] });
    const out = parseDrawings([good, { id: 'bad' }, null, { ...good, kind: 'nope' }]);
    expect(out).toEqual([good]);
    expect(parseDrawings('garbage')).toEqual([]);
  });
});

describe('state machine', () => {
  const fresh = () => createDrawingState('BTCUSD');
  const down = (a: Anchor, hit: Extract<DrawingEvent, { type: 'down' }>['hit'] = null): DrawingEvent => ({
    type: 'down', anchor: a, hit, now: 1,
  });
  const up = (a: Anchor): DrawingEvent => ({ type: 'up', anchor: a, now: 1 });
  const move = (a: Anchor, hit: Extract<DrawingEvent, { type: 'move' }>['hit'] = null): DrawingEvent => ({
    type: 'move', anchor: a, hit,
  });

  it('click-click trendline, then selected', () => {
    const s = run(fresh(), [
      { type: 'arm', tool: 'trendline' },
      down(A(1, 1)), up(A(1, 1)), move(A(5, 5)), down(A(9, 9)), up(A(9, 9)),
    ]);
    expect(s.drawings).toHaveLength(1);
    expect(s.drawings[0]?.anchors).toEqual([A(1, 1), A(9, 9)]);
    expect(s.drawings[0]?.symbol).toBe('BTCUSD');
    expect(s.mode).toEqual({ type: 'selected', id: 'd1', hover: null });
  });
  it('click-drag also commits', () => {
    const s = run(fresh(), [{ type: 'arm', tool: 'rect' }, down(A(1, 1)), move(A(5, 5)), up(A(9, 9))]);
    expect(s.drawings[0]?.anchors).toEqual([A(1, 1), A(9, 9)]);
  });
  it('single click tools commit on down; sticky stays armed', () => {
    const s = run(fresh(), [{ type: 'arm', tool: 'hline', sticky: true }, down(A(1, 5)), up(A(1, 5)), down(A(2, 6)), up(A(2, 6))]);
    expect(s.drawings).toHaveLength(2);
    expect(s.mode).toEqual({ type: 'armed', tool: 'hline', sticky: true });
    expect(s.drawings.map((d) => d.zIndex)).toEqual([1, 2]);
  });
  it('Esc cancels placing without creating', () => {
    const s = run(fresh(), [{ type: 'arm', tool: 'trendline' }, down(A(1, 1)), up(A(1, 1)), { type: 'key', key: 'Escape' }]);
    expect(s.drawings).toHaveLength(0);
    expect(s.mode.type).toBe('idle');
  });
  it('hover then select then drag body, undo restores', () => {
    const d = mk({ id: 'a', kind: 'trendline', anchors: [A(10, 10), A(20, 20)] });
    const base = createDrawingState('BTCUSD', [d]);
    const hit = { id: 'a', part: 'body' } as const;
    let s = run(base, [move(A(15, 15), hit)]);
    expect(s.mode).toEqual({ type: 'hover', hit });
    s = run(s, [down(A(15, 15), hit), move(A(16, 18)), up(A(16, 18))]);
    expect(s.drawings[0]?.anchors).toEqual([A(11, 13), A(21, 23)]);
    expect(s.mode.type).toBe('selected');
    s = run(s, [{ type: 'undo' }]);
    expect(s.drawings[0]?.anchors).toEqual([A(10, 10), A(20, 20)]);
    s = run(s, [{ type: 'redo' }]);
    expect(s.drawings[0]?.anchors).toEqual([A(11, 13), A(21, 23)]);
  });
  it('handle drag moves one anchor; Esc during drag reverts', () => {
    const d = mk({ id: 'a', kind: 'trendline', anchors: [A(10, 10), A(20, 20)] });
    const hit = { id: 'a', part: 'handle', index: 1 } as const;
    let s = run(createDrawingState('BTCUSD', [d]), [down(A(20, 20), hit), move(A(30, 5))]);
    expect(s.drawings[0]?.anchors).toEqual([A(10, 10), A(30, 5)]);
    s = run(s, [{ type: 'key', key: 'Escape' }]);
    expect(s.drawings[0]?.anchors).toEqual([A(10, 10), A(20, 20)]);
    expect(s.past).toHaveLength(0);
    expect(s.mode.type).toBe('selected');
  });
  it('click without move adds no history', () => {
    const d = mk({ id: 'a', kind: 'hline', anchors: [A(10, 10)] });
    const hit = { id: 'a', part: 'body' } as const;
    const s = run(createDrawingState('BTCUSD', [d]), [down(A(1, 10), hit), up(A(1, 10))]);
    expect(s.past).toHaveLength(0);
    expect(s.mode.type).toBe('selected');
  });
  it('locked drawing is selectable but not draggable or deletable', () => {
    const d = mk({ id: 'a', kind: 'hline', anchors: [A(10, 10)], locked: true });
    const hit = { id: 'a', part: 'body' } as const;
    let s = run(createDrawingState('BTCUSD', [d]), [down(A(1, 10), hit), move(A(1, 50)), up(A(1, 50))]);
    expect(s.drawings[0]?.anchors).toEqual([A(10, 10)]);
    s = run(s, [{ type: 'key', key: 'Delete' }]);
    expect(s.drawings).toHaveLength(1);
  });
  it('delete, undo brings it back, click empty deselects', () => {
    const d = mk({ id: 'a', kind: 'hline', anchors: [A(10, 10)] });
    const hit = { id: 'a', part: 'body' } as const;
    let s = run(createDrawingState('BTCUSD', [d]), [down(A(1, 10), hit), up(A(1, 10)), { type: 'key', key: 'Delete' }]);
    expect(s.drawings).toHaveLength(0);
    expect(s.mode.type).toBe('idle');
    s = run(s, [{ type: 'undo' }]);
    expect(s.drawings).toHaveLength(1);
    s = run(s, [down(A(1, 1)), up(A(1, 1))]);
    expect(s.mode.type).toBe('idle');
  });
  it('new action clears redo; update is undoable', () => {
    let s = run(fresh(), [{ type: 'arm', tool: 'hline' }, down(A(1, 1)), up(A(1, 1)), { type: 'undo' }]);
    expect(s.drawings).toHaveLength(0);
    expect(s.future).toHaveLength(1);
    s = run(s, [{ type: 'arm', tool: 'hline' }, down(A(2, 2)), up(A(2, 2))]);
    expect(s.future).toHaveLength(0);
    s = run(s, [{ type: 'update', id: 'd2', patch: { locked: true } }]);
    expect(s.drawings[0]?.locked).toBe(true);
    s = run(s, [{ type: 'undo' }]);
    expect(s.drawings[0]?.locked).toBe(false);
  });
  it('text tool gets default text', () => {
    const s = run(fresh(), [{ type: 'arm', tool: 'text' }, down(A(1, 1))]);
    expect(s.drawings[0]?.text).toBe('Text');
  });
});
