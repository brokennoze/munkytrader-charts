import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
} from 'lightweight-charts';
import type { Projector } from '../../domain/drawings';
import type { IndicatorOutputSeries } from '../../domain/indicators';

type DrawTarget = Parameters<IPrimitivePaneRenderer['draw']>[0];

const DASH_PATTERN: Record<'solid' | 'dashed' | 'dotted', number[]> = {
  solid: [],
  dashed: [6, 4],
  dotted: [2, 3],
};

class OverlayIndicatorsRenderer implements IPrimitivePaneRenderer {
  private readonly owner: OverlayIndicatorsPrimitive;

  constructor(owner: OverlayIndicatorsPrimitive) {
    this.owner = owner;
  }

  draw(target: DrawTarget): void {
    target.useMediaCoordinateSpace(({ context }) => {
      const { proj, seriesList } = this.owner;
      if (!proj || seriesList.length === 0) return;

      for (const s of seriesList) {
        if (s.data.length === 0) continue;
        context.save();
        context.strokeStyle = s.color;
        context.lineWidth = s.lineWidth ?? 2;
        context.setLineDash(DASH_PATTERN[s.lineStyle ?? 'solid']);
        context.beginPath();
        let started = false;
        for (const pt of s.data) {
          const x = proj.timeToX(pt.time);
          const y = proj.priceToY(pt.value);
          if (!Number.isFinite(x) || !Number.isFinite(y)) {
            started = false;
            continue;
          }
          if (!started) {
            context.moveTo(x, y);
            started = true;
          } else {
            context.lineTo(x, y);
          }
        }
        context.stroke();
        context.restore();
      }
    });
  }
}

class OverlayIndicatorsView implements IPrimitivePaneView {
  private readonly rend: OverlayIndicatorsRenderer;

  constructor(owner: OverlayIndicatorsPrimitive) {
    this.rend = new OverlayIndicatorsRenderer(owner);
  }

  zOrder(): 'normal' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this.rend;
  }
}

/** Lightweight Charts series primitive that draws overlay indicators (SMA, EMA, BB, VWAP). */
export class OverlayIndicatorsPrimitive implements ISeriesPrimitive<Time> {
  seriesList: readonly IndicatorOutputSeries[] = [];
  proj: Projector | null;
  private requestUpdate: (() => void) | null = null;
  private readonly views: IPrimitivePaneView[];

  constructor(proj: Projector) {
    this.proj = proj;
    this.views = [new OverlayIndicatorsView(this)];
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

  setSeries(seriesList: readonly IndicatorOutputSeries[]): void {
    this.seriesList = seriesList;
    this.requestUpdate?.();
  }
}
