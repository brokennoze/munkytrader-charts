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
    case 'ellipse':
      return finite(s.a) && finite(s.b);
    default:
      return finite(s.at);
  }
}

function drawPillText(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  borderColor: string,
): void {
  c.save();
  c.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const metrics = c.measureText(text);
  const padX = 6;
  const h = 18;
  const w = metrics.width + padX * 2;
  const top = y - h - 2;
  c.setLineDash([]);
  c.fillStyle = 'rgba(19, 23, 34, 0.9)';
  c.strokeStyle = borderColor;
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(x, top, w, h, 4);
  c.fill();
  c.stroke();
  c.fillStyle = '#f0f3fa';
  c.textBaseline = 'middle';
  c.fillText(text, x + padX, top + h / 2);
  c.restore();
}

function crisp(v: number, lineWidth: number): number {
  return Math.round(lineWidth) % 2 === 1 ? Math.floor(v) + 0.5 : Math.round(v);
}

function drawShape(c: CanvasRenderingContext2D, s: Shape, d: Drawing): void {
  const lw = c.lineWidth;
  switch (s.t) {
    case 'seg': {
      const isHorz = Math.abs(s.a.y - s.b.y) < 0.01;
      const isVert = Math.abs(s.a.x - s.b.x) < 0.01;
      const x1 = isVert ? crisp(s.a.x, lw) : s.a.x;
      const y1 = isHorz ? crisp(s.a.y, lw) : s.a.y;
      const x2 = isVert ? crisp(s.b.x, lw) : s.b.x;
      const y2 = isHorz ? crisp(s.b.y, lw) : s.b.y;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
      return;
    }
    case 'rect': {
      const x = crisp(Math.min(s.a.x, s.b.x), lw);
      const y = crisp(Math.min(s.a.y, s.b.y), lw);
      const w = Math.round(Math.abs(s.a.x - s.b.x));
      const h = Math.round(Math.abs(s.a.y - s.b.y));
      c.save();
      c.globalAlpha = d.style.opacity * 0.15;
      c.fillStyle = d.style.fill ?? d.style.color;
      c.fillRect(x, y, w, h);
      c.restore();
      c.strokeRect(x, y, w, h);
      return;
    }
    case 'ellipse': {
      const cx = (s.a.x + s.b.x) / 2;
      const cy = (s.a.y + s.b.y) / 2;
      const rx = Math.max(1, Math.abs(s.b.x - s.a.x) / 2);
      const ry = Math.max(1, Math.abs(s.b.y - s.a.y) / 2);
      c.beginPath();
      c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      c.save();
      c.globalAlpha = d.style.opacity * 0.15;
      c.fillStyle = d.style.fill ?? d.style.color;
      c.fill();
      c.restore();
      c.stroke();
      return;
    }
    case 'text':
      if (d.kind === 'callout') {
        drawPillText(c, s.text, s.at.x, s.at.y, d.style.color);
      } else {
        c.fillStyle = d.style.color;
        c.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        c.fillText(s.text, s.at.x, s.at.y - 3);
      }
      return;
    case 'label':
      drawPillText(c, s.text, s.at.x + 6, s.at.y, d.style.color);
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
      const ordered = [...scene.drawings]
        .filter((d) => d.visible)
        .sort((a, b) => a.zIndex - b.zIndex);

      for (const d of ordered) {
        const tool = getTool(d.kind);
        const isSelected = d.id === scene.selectedId;
        const isHovered = d.id === scene.hoveredId;

        context.save();
        context.strokeStyle = d.style.color;
        context.globalAlpha = d.style.opacity;
        context.lineWidth = d.style.width;
        context.setLineDash(DASH[d.style.dash]);
        for (const s of tool.geometry(d, ctx)) if (shapeFinite(s)) drawShape(context, s, d);
        context.restore();

        // Show subtle handles on hover and prominent handles when selected so editing is effortless.
        if ((isSelected || isHovered) && !d.locked) {
          const radius = isSelected ? 6 : 4.5;
          context.save();
          context.globalAlpha = isSelected ? 1 : 0.75;
          for (const h of tool.handles(d, ctx)) {
            if (!finite(h)) continue;
            if (isSelected) {
              context.beginPath();
              context.arc(h.x, h.y, radius + 2, 0, Math.PI * 2);
              context.fillStyle = 'rgba(19, 23, 34, 0.65)';
              context.fill();
            }
            context.beginPath();
            context.arc(h.x, h.y, radius, 0, Math.PI * 2);
            context.fillStyle = '#ffffff';
            context.strokeStyle = d.style.color;
            context.lineWidth = 2;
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
