import type { ChartAdapter } from '../../engine/ChartAdapter';
import {
  createDrawingState,
  drawingReducer,
  hitTestAll,
  snapToAnchors,
  snapToOHLC,
  type Anchor,
  type Drawing,
  type DrawingEvent,
  type DrawingKind,
  type DrawingState,
  type Hit,
  type MagnetMode,
  type ToolCtx,
} from '../../domain/drawings';
import { DrawingsPrimitive, type DrawingScene } from './DrawingsPrimitive';

/** Wires DOM pointer/keyboard events -> pure reducer -> primitive scene. */
export class DrawingsController {
  state: DrawingState;
  magnet: MagnetMode = 'weak';
  private readonly primitive: DrawingsPrimitive;
  private readonly detach: () => void;
  private readonly cleanups: Array<() => void> = [];
  private readonly listeners = new Set<(s: DrawingState) => void>();
  private lastAnchor: Anchor | null = null;

  private readonly adapter: ChartAdapter;
  private readonly readOnly: boolean;

  constructor(adapter: ChartAdapter, symbol: string, drawings: Drawing[] = [], readOnly = false) {
    this.adapter = adapter;
    this.readOnly = readOnly;
    this.state = createDrawingState(symbol, drawings);
    this.primitive = new DrawingsPrimitive(adapter);
    this.detach = adapter.attachPrimitive(this.primitive);
    if (!this.readOnly) {
      this.bind();
    } else {
      this.cleanups.push(this.adapter.onViewportChange(() => this.render()));
    }
    this.render();
  }

  subscribe(cb: (s: DrawingState) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  arm(tool: DrawingKind, sticky = false): void {
    if (this.readOnly) return;
    this.dispatch({ type: 'arm', tool, sticky });
  }

  cancelTool(): void {
    this.dispatch({ type: 'key', key: 'Escape' });
  }

  setMagnet(mode: MagnetMode): void {
    this.magnet = mode;
  }

  select(id: string | null): void {
    if (this.readOnly) return;
    if (id && !this.state.drawings.some((d) => d.id === id)) return;
    this.state = {
      ...this.state,
      mode: id ? { type: 'selected', id, hover: null } : { type: 'idle' },
    };
    this.render();
    this.listeners.forEach((l) => l(this.state));
  }

  deleteById(id: string): void {
    if (this.readOnly) return;
    const target = this.state.drawings.find((d) => d.id === id);
    if (!target || target.locked) return;
    const nextDrawings = this.state.drawings.filter((d) => d.id !== id);
    this.state = {
      ...this.state,
      drawings: nextDrawings,
      past: [...this.state.past, this.state.drawings].slice(-200),
      future: [],
      mode: this.selectedId() === id ? { type: 'idle' } : this.state.mode,
    };
    this.render();
    this.listeners.forEach((l) => l(this.state));
  }

  clearAll(): void {
    if (this.readOnly || this.state.drawings.length === 0) return;
    this.state = {
      ...this.state,
      drawings: [],
      past: [...this.state.past, this.state.drawings].slice(-200),
      future: [],
      mode: { type: 'idle' },
    };
    this.render();
    this.listeners.forEach((l) => l(this.state));
  }

  load(symbol: string, drawings: Drawing[]): void {
    this.dispatch({ type: 'load', symbol, drawings });
  }

  dispatch(e: DrawingEvent): void {
    this.state = drawingReducer(this.state, e);
    this.render();
    this.listeners.forEach((l) => l(this.state));
  }

  private ctx(): ToolCtx {
    return { proj: this.adapter, bounds: this.adapter.getSize() };
  }

  private selectedId(): string | null {
    const m = this.state.mode;
    return m.type === 'selected' || m.type === 'dragging' ? m.id : null;
  }

  private resolveCursor(): string {
    const m = this.state.mode;
    if (m.type === 'armed' || m.type === 'placing') return 'crosshair';
    if (m.type === 'dragging') return 'grabbing';

    const hit = m.type === 'hover' ? m.hit : m.type === 'selected' ? m.hover : null;
    if (!hit) return '';
    if (hit.part === 'handle') return 'move';

    const drawing = this.state.drawings.find((d) => d.id === hit.id);
    if (!drawing || drawing.locked) return 'pointer';
    if (drawing.kind === 'hline') return 'ns-resize';
    if (drawing.kind === 'vline') return 'ew-resize';
    return 'grab';
  }

  private render(): void {
    const m = this.state.mode;
    const drawings = [...this.state.drawings];
    if (m.type === 'placing' && m.preview) {
      drawings.push({
        id: '__preview',
        kind: m.tool,
        anchors: [...m.anchors, m.preview],
        style: this.state.defaultStyle,
        locked: false,
        visible: true,
        zIndex: 1e9,
        symbol: this.state.symbol,
        createdAt: 0,
      });
    }
    const hovered =
      m.type === 'hover' ? m.hit.id : m.type === 'selected' ? (m.hover?.id ?? null) : null;
    const scene: DrawingScene = { drawings, selectedId: this.selectedId(), hoveredId: hovered };
    this.primitive.setScene(scene);
    this.adapter.setCursor(this.resolveCursor());
  }

  private applyShiftConstrain(anchor: Anchor, ref: Anchor | undefined): Anchor {
    if (!ref) return anchor;
    const dx = Math.abs(this.adapter.timeToX(anchor.time) - this.adapter.timeToX(ref.time));
    const dy = Math.abs(this.adapter.priceToY(anchor.price) - this.adapter.priceToY(ref.price));
    if (dx >= dy) {
      return { time: anchor.time, price: ref.price };
    }
    return { time: ref.time, price: anchor.price };
  }

  private anchorAt(e: PointerEvent, ignoreMagnet = false): Anchor | null {
    const rect = this.adapter.getElement().getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const time = this.adapter.xToTime(x);
    const price = this.adapter.yToPrice(y);
    if (!Number.isFinite(time) || !Number.isFinite(price)) return null;
    let a: Anchor = { time, price };
    const mode: MagnetMode =
      e.ctrlKey || e.metaKey ? (this.magnet === 'off' ? 'weak' : 'off') : this.magnet;
    if (!ignoreMagnet && mode !== 'off') {
      a = snapToOHLC(a, this.adapter.getBars(), this.adapter, mode);
      a = snapToAnchors(a, this.state.drawings, this.adapter, this.selectedId());
    }
    if (e.shiftKey) {
      const m = this.state.mode;
      if (m.type === 'placing' && m.anchors.length > 0) {
        a = this.applyShiftConstrain(a, m.anchors[m.anchors.length - 1]);
      } else if (m.type === 'dragging' && m.part === 'handle') {
        const orig = m.before.find((d) => d.id === m.id);
        const otherIdx = m.index === 0 ? 1 : 0;
        a = this.applyShiftConstrain(a, orig?.anchors[otherIdx]);
      }
    }
    this.lastAnchor = a;
    return a;
  }

  private hitAt(e: PointerEvent): Hit | null {
    const rect = this.adapter.getElement().getBoundingClientRect();
    const p = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const isTouch = e.pointerType === 'touch';
    const tol = isTouch ? 12 : 9;
    const handleTol = isTouch ? 16 : 12;
    return hitTestAll(this.state.drawings, this.selectedId(), p, this.ctx(), { tol, handleTol });
  }

  private bind(): void {
    const el = this.adapter.getElement();
    const on = <K extends keyof HTMLElementEventMap>(
      type: K,
      fn: (e: HTMLElementEventMap[K]) => void,
      capture = false,
    ) => {
      el.addEventListener(type, fn, capture);
      this.cleanups.push(() => el.removeEventListener(type, fn, capture));
    };

    on(
      'pointerdown',
      (e) => {
        if (e.button !== 0) return;
        const m = this.state.mode;
        const hit = m.type === 'armed' || m.type === 'placing' ? null : this.hitAt(e);
        const movingBody = hit !== null && hit.part === 'body';
        const anchor = this.anchorAt(e, movingBody);
        if (!anchor) return;

        const capture = m.type === 'armed' || m.type === 'placing' || hit !== null;
        this.dispatch({ type: 'down', anchor, hit, now: Date.now() });
        if (capture) {
          e.preventDefault();
          e.stopPropagation();
          el.setPointerCapture(e.pointerId);
          this.adapter.setInteractive(false);
        }
      },
      true,
    );

    on('pointermove', (e) => {
      const m = this.state.mode;
      // Never snap while moving an entire drawing body — keeps dragging silky smooth 1:1.
      const ignoreMagnet = m.type === 'dragging' && m.part === 'body';
      const anchor = this.anchorAt(e, ignoreMagnet);
      if (anchor) {
        this.dispatch({ type: 'move', anchor, hit: e.buttons ? null : this.hitAt(e) });
      }
    });

    on('pointerup', (e) => {
      const m = this.state.mode;
      const ignoreMagnet = m.type === 'dragging' && m.part === 'body';
      const anchor = this.anchorAt(e, ignoreMagnet) ?? this.lastAnchor;
      if (anchor) this.dispatch({ type: 'up', anchor, now: Date.now() });
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      this.adapter.setInteractive(true);
    });

    on('pointercancel', () => {
      this.dispatch({ type: 'key', key: 'Escape' });
      this.adapter.setInteractive(true);
    });

    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape' || e.key === 'Enter') this.dispatch({ type: 'key', key: e.key });
      else if (e.key === 'Delete' || e.key === 'Backspace') this.dispatch({ type: 'key', key: 'Delete' });
      else if (mod && e.key.toLowerCase() === 'z') this.dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
      else if (mod && e.key.toLowerCase() === 'y') this.dispatch({ type: 'redo' });
    };
    window.addEventListener('keydown', onKey);
    this.cleanups.push(() => window.removeEventListener('keydown', onKey));
    this.cleanups.push(this.adapter.onViewportChange(() => this.render()));
  }

  destroy(): void {
    this.cleanups.forEach((c) => c());
    this.detach();
    this.listeners.clear();
  }
}
