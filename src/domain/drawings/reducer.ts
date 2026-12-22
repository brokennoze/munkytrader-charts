import type { Hit } from './hitTest';
import { DEFAULT_STYLE, type Anchor, type Drawing, type DrawingKind, type DrawingStyle } from './types';
import { getTool } from './tools';

export type Mode =
  | { type: 'idle' }
  | { type: 'hover'; hit: Hit }
  | { type: 'armed'; tool: DrawingKind; sticky: boolean }
  | {
      type: 'placing';
      tool: DrawingKind;
      sticky: boolean;
      anchors: Anchor[];
      preview: Anchor | null;
      down: boolean;
    }
  | { type: 'selected'; id: string; hover: Hit | null }
  | {
      type: 'dragging';
      id: string;
      part: Hit['part'];
      index: number;
      start: Anchor;
      before: Drawing[];
      moved: boolean;
    };

export interface DrawingState {
  mode: Mode;
  drawings: Drawing[];
  past: Drawing[][];
  future: Drawing[][];
  symbol: string;
  nextId: number;
  defaultStyle: DrawingStyle;
}

export type DrawingPatch = Partial<
  Pick<
    Drawing,
    'anchors' | 'style' | 'text' | 'extendLeft' | 'extendRight' | 'locked' | 'visible' | 'zIndex'
  >
>;

export type DrawingEvent =
  | { type: 'arm'; tool: DrawingKind; sticky?: boolean }
  | { type: 'move'; anchor: Anchor; hit: Hit | null }
  | { type: 'down'; anchor: Anchor; hit: Hit | null; now: number }
  | { type: 'up'; anchor: Anchor; now: number }
  | { type: 'key'; key: 'Escape' | 'Delete' | 'Enter' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'update'; id: string; patch: DrawingPatch }
  | { type: 'load'; drawings: Drawing[]; symbol: string };

const HISTORY_LIMIT = 200;

export function createDrawingState(symbol: string, drawings: Drawing[] = []): DrawingState {
  return {
    mode: { type: 'idle' },
    drawings,
    past: [],
    future: [],
    symbol,
    nextId: drawings.length + 1,
    defaultStyle: DEFAULT_STYLE,
  };
}

function commitHistory(s: DrawingState, before: Drawing[], drawings: Drawing[]): DrawingState {
  return {
    ...s,
    drawings,
    past: [...s.past, before].slice(-HISTORY_LIMIT),
    future: [],
  };
}

function sameAnchor(a: Anchor, b: Anchor): boolean {
  return a.time === b.time && a.price === b.price;
}

function commitNew(
  s: DrawingState,
  tool: DrawingKind,
  sticky: boolean,
  anchors: Anchor[],
  now: number,
): DrawingState {
  const top = s.drawings.reduce((m, d) => Math.max(m, d.zIndex), 0);
  let id = `d${s.nextId}`;
  let n = s.nextId;
  while (s.drawings.some((d) => d.id === id)) id = `d${++n}`;
  const drawing: Drawing = {
    id,
    kind: tool,
    anchors,
    style: { ...s.defaultStyle },
    ...(tool === 'text' ? { text: 'Text' } : {}),
    locked: false,
    visible: true,
    zIndex: top + 1,
    symbol: s.symbol,
    createdAt: now,
  };
  const next = commitHistory(s, s.drawings, [...s.drawings, drawing]);
  return {
    ...next,
    nextId: n + 1,
    mode: sticky ? { type: 'armed', tool, sticky } : { type: 'selected', id, hover: null },
  };
}

function afterHistoryJump(s: DrawingState): Mode {
  const m = s.mode;
  if (m.type === 'armed') return m;
  if (m.type === 'selected' && s.drawings.some((d) => d.id === m.id)) return { ...m, hover: null };
  return { type: 'idle' };
}

function idleLike(s: DrawingState, anchor: Anchor, hit: Hit | null): DrawingState {
  void anchor;
  const m = s.mode;
  if (m.type === 'selected') return { ...s, mode: { ...m, hover: hit } };
  return { ...s, mode: hit ? { type: 'hover', hit } : { type: 'idle' } };
}

function applyDrag(s: DrawingState, m: Extract<Mode, { type: 'dragging' }>, anchor: Anchor): DrawingState {
  const orig = m.before.find((d) => d.id === m.id);
  if (!orig) return s;
  const dt = anchor.time - m.start.time;
  const dp = anchor.price - m.start.price;
  const anchors =
    m.part === 'handle'
      ? orig.anchors.map((a, i) => (i === m.index ? anchor : a))
      : orig.anchors.map((a) => ({ time: a.time + dt, price: a.price + dp }));
  const drawings = s.drawings.map((d) => (d.id === m.id ? { ...d, anchors } : d));
  const moved = m.moved || dt !== 0 || dp !== 0;
  return { ...s, drawings, mode: { ...m, moved } };
}

function onDown(s: DrawingState, e: Extract<DrawingEvent, { type: 'down' }>): DrawingState {
  const m = s.mode;
  if (m.type === 'armed' || m.type === 'placing') {
    const anchors = m.type === 'placing' ? [...m.anchors, e.anchor] : [e.anchor];
    const def = getTool(m.tool);
    if (anchors.length >= def.anchorsRequired) return commitNew(s, m.tool, m.sticky, anchors, e.now);
    return {
      ...s,
      mode: { type: 'placing', tool: m.tool, sticky: m.sticky, anchors, preview: e.anchor, down: true },
    };
  }
  if (m.type === 'dragging') return s;
  if (!e.hit) return { ...s, mode: { type: 'idle' } };
  const target = s.drawings.find((d) => d.id === e.hit?.id);
  if (!target) return { ...s, mode: { type: 'idle' } };
  if (target.locked) return { ...s, mode: { type: 'selected', id: target.id, hover: null } };
  return {
    ...s,
    mode: {
      type: 'dragging',
      id: target.id,
      part: e.hit.part,
      index: e.hit.part === 'handle' ? e.hit.index : -1,
      start: e.anchor,
      before: s.drawings,
      moved: false,
    },
  };
}

function onUp(s: DrawingState, e: Extract<DrawingEvent, { type: 'up' }>): DrawingState {
  const m = s.mode;
  if (m.type === 'dragging') {
    const next: DrawingState = { ...s, mode: { type: 'selected', id: m.id, hover: null } };
    return m.moved ? commitHistory(next, m.before, s.drawings) : next;
  }
  if (m.type === 'placing' && m.down) {
    const first = m.anchors[0];
    const def = getTool(m.tool);
    if (first && m.anchors.length === 1 && def.anchorsRequired === 2 && !sameAnchor(first, e.anchor)) {
      return commitNew(s, m.tool, m.sticky, [first, e.anchor], e.now);
    }
    return { ...s, mode: { ...m, down: false } };
  }
  return s;
}

function onKey(s: DrawingState, key: 'Escape' | 'Delete' | 'Enter'): DrawingState {
  const m = s.mode;
  if (key === 'Escape') {
    if (m.type === 'dragging') return { ...s, drawings: m.before, mode: { type: 'selected', id: m.id, hover: null } };
    return { ...s, mode: { type: 'idle' } };
  }
  if (key === 'Delete' && m.type === 'selected') {
    const target = s.drawings.find((d) => d.id === m.id);
    if (!target || target.locked) return s;
    const next = commitHistory(s, s.drawings, s.drawings.filter((d) => d.id !== m.id));
    return { ...next, mode: { type: 'idle' } };
  }
  return s;
}

export function drawingReducer(s: DrawingState, e: DrawingEvent): DrawingState {
  switch (e.type) {
    case 'arm':
      return { ...s, mode: { type: 'armed', tool: e.tool, sticky: e.sticky ?? false } };
    case 'move': {
      const m = s.mode;
      if (m.type === 'placing') return { ...s, mode: { ...m, preview: e.anchor } };
      if (m.type === 'dragging') return applyDrag(s, m, e.anchor);
      if (m.type === 'armed') return s;
      return idleLike(s, e.anchor, e.hit);
    }
    case 'down':
      return onDown(s, e);
    case 'up':
      return onUp(s, e);
    case 'key':
      return onKey(s, e.key);
    case 'undo': {
      const m = s.mode;
      if (m.type === 'placing' || m.type === 'dragging') return s;
      const prev = s.past[s.past.length - 1];
      if (!prev) return s;
      const next = { ...s, drawings: prev, past: s.past.slice(0, -1), future: [...s.future, s.drawings] };
      return { ...next, mode: afterHistoryJump(next) };
    }
    case 'redo': {
      const m = s.mode;
      if (m.type === 'placing' || m.type === 'dragging') return s;
      const nxt = s.future[s.future.length - 1];
      if (!nxt) return s;
      const next = { ...s, drawings: nxt, future: s.future.slice(0, -1), past: [...s.past, s.drawings] };
      return { ...next, mode: afterHistoryJump(next) };
    }
    case 'update': {
      if (!s.drawings.some((d) => d.id === e.id)) return s;
      const drawings = s.drawings.map((d) => (d.id === e.id ? { ...d, ...e.patch } : d));
      return commitHistory(s, s.drawings, drawings);
    }
    case 'load':
      return { ...createDrawingState(e.symbol, e.drawings) };
  }
}
