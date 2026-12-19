import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
} from 'lightweight-charts';
import {
  getTool,
  type Bounds,
  type Drawing,
  type Point,
  type Projector,
  type Shape,
  type ToolCtx,
} from '../../domain/drawings';

export interface DrawingScene {
  drawings: readonly Drawing[];
  selectedId: string | null;
  hoveredId: string | null;
}

type DrawTarget = Parameters<IPrimitivePaneRenderer['draw']>[0];

const DASH: Record<Drawing['style']['dash'], number[]> = {
  solid: [],
  dashed: [8, 6],
  dotted: [2, 4],
};

function finite(p: Point): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y);
}

function shapeFinite(s: Shape): boolean {
  switch (s.t) {
    case 'seg':
    case 'rect':
      return finite(s.a) && finite(s.b);
    default:
      return finite(s.at);
  }
}

function drawShape(c: CanvasRenderingContext2D, s: Shape, d: Drawing): void {
  switch (s.t) {
    case 'seg':
      c.beginPath();
      c.moveTo(s.a.x, s.a.y);
      c.lineTo(s.b.x, s.b.y);
      c.stroke();
      return;
    case 'rect': {
      const x = Math.min(s.a.x, s.b.x);
      const y = Math.min(s.a.y, s.b.y);
      const w = Math.abs(s.a.x - s.b.x);
      const h = Math.abs(s.a.y - s.b.y);
      c.save();
      c.globalAlpha = d.style.opacity * 0.15;
      c.fillStyle = d.style.fill ?? d.style.color;
      c.fillRect(x, y, w, h);
      c.restore();
      c.strokeRect(x, y, w, h);
      return;
    }
    case 'text':
    case 'label':
      c.fillStyle = d.style.color;
      c.font = '12px sans-serif';
      c.fillText(s.text, s.t === 'text' ? s.at.x : s.at.x + 4, s.at.y - 3);
      return;
  }
}

class DrawingsRenderer implements IPrimitivePaneRenderer {
  private readonly owner: DrawingsPrimitive;
  constructor(owner: DrawingsPrimitive) {
    this.owner = owner;
  }

  draw(target: DrawTarget): void {
    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      const { scene, proj } = this.owner;
      if (!proj) return;
      const bounds: Bounds = { width: mediaSize.width, height: mediaSize.height };
      const ctx: ToolCtx = { proj, bounds };
      const ordered = [...scene.drawings].filter((d) => d.visible).sort((a, b) => a.zIndex - b.zIndex);
      for (const d of ordered) {
        const tool = getTool(d.kind);
        const active = d.id === scene.selectedId || d.id === scene.hoveredId;
        context.save();
        context.strokeStyle = d.style.color;
        context.globalAlpha = d.style.opacity;
        context.lineWidth = d.style.width + (active ? 1 : 0);
        context.setLineDash(DASH[d.style.dash]);
        for (const s of tool.geometry(d, ctx)) if (shapeFinite(s)) drawShape(context, s, d);
        context.restore();
        if (d.id === scene.selectedId && !d.locked) {
          context.save();
          context.fillStyle = '#ffffff';
          context.strokeStyle = d.style.color;
          context.lineWidth = 2;
          for (const h of tool.handles(d, ctx)) {
            if (!finite(h)) continue;
            context.beginPath();
            context.arc(h.x, h.y, 5, 0, Math.PI * 2);
            context.fill();
            context.stroke();
          }
          context.restore();
        }
      }
    });
  }
}

class DrawingsView implements IPrimitivePaneView {
  private readonly rend: DrawingsRenderer;
  constructor(owner: DrawingsPrimitive) {
    this.rend = new DrawingsRenderer(owner);
  }
  zOrder(): 'top' {
    return 'top';
  }
  renderer(): IPrimitivePaneRenderer {
    return this.rend;
  }
}

/** Series primitive that renders all drawings using the adapter's coordinate converters. */
export class DrawingsPrimitive implements ISeriesPrimitive<Time> {
  scene: DrawingScene = { drawings: [], selectedId: null, hoveredId: null };
  proj: Projector | null;
  private requestUpdate: (() => void) | null = null;
  private readonly views: IPrimitivePaneView[];

  constructor(proj: Projector) {
    this.proj = proj;
    this.views = [new DrawingsView(this)];
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.requestUpdate = param.requestUpdate;
  }
  detached(): void {
    this.requestUpdate = null;
  }
  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }
  setScene(scene: DrawingScene): void {
    this.scene = scene;
    this.requestUpdate?.();
  }
}
