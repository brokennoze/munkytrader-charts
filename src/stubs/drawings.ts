export type DrawingToolType =
  | 'cursor'
  | 'trendline'
  | 'ray'
  | 'hline'
  | 'vline'
  | 'channel'
  | 'fib'
  | 'rect'
  | 'circle'
  | 'arrow'
  | 'brush'
  | 'text'
  | 'measure'
  | 'longpos'
  | 'shortpos';

export interface DrawingPoint {
  time: number;
  price: number;
}

export interface DrawingObject {
  id: string;
  type: Exclude<DrawingToolType, 'cursor'>;
  points: DrawingPoint[];
  color: string;
  lineWidth?: number;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  opacity?: number;
  fontSize?: number;
  label?: string;
  alertOnTouch?: boolean;
  alertCondition?: 'crossing' | 'crossing_up' | 'crossing_down' | 'entering' | 'exiting';
  alertFrequency?: 'once' | 'every_time';
  alertMessage?: string;
  locked?: boolean;
  visible?: boolean;
}

export interface DrawingViewport {
  timeToX: (time: number) => number;
  priceToY: (price: number) => number;
  formatPrice: (price: number) => string;
  chartLeft: number;
  chartRight: number;
  chartTop: number;
  chartBottom: number;
}

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

export type DrawingToolGroup =
  | 'cursors'
  | 'lines'
  | 'fib'
  | 'shapes'
  | 'annotations'
  | 'measurement'
  | 'trading';

export interface DrawingToolDefinition {
  id: DrawingToolType;
  label: string;
  shortLabel: string;
  group: DrawingToolGroup;
  shortcut?: string;
  description: string;
  defaultColor?: string;
}

export const DRAWING_TOOL_GROUPS: { id: DrawingToolGroup; label: string }[] = [
  { id: 'cursors', label: 'Cursors' },
  { id: 'lines', label: 'Trend Line Tools' },
  { id: 'fib', label: 'Gann & Fibonacci Tools' },
  { id: 'shapes', label: 'Geometric Shapes' },
  { id: 'annotations', label: 'Annotation Tools' },
  { id: 'measurement', label: 'Measurement' },
  { id: 'trading', label: 'Prediction & Position' },
];

export const DRAWING_TOOL_DEFINITIONS: DrawingToolDefinition[] = [
  {
    id: 'cursor',
    label: 'Crosshair / Cursor',
    shortLabel: 'Crosshair',
    group: 'cursors',
    shortcut: 'Esc',
    description: 'Select, inspect, and pan chart',
  },
  {
    id: 'trendline',
    label: 'Trend Line',
    shortLabel: 'Trend Line',
    group: 'lines',
    shortcut: 'Alt+T',
    description: 'Draw a trend line between two points',
    defaultColor: '#2962ff',
  },
  {
    id: 'ray',
    label: 'Ray',
    shortLabel: 'Ray',
    group: 'lines',
    description: 'Extend a line infinitely from the second point',
    defaultColor: '#2962ff',
  },
  {
    id: 'hline',
    label: 'Horizontal Line',
    shortLabel: 'Horiz. Line',
    group: 'lines',
    shortcut: 'Alt+H',
    description: 'Mark a horizontal price level',
    defaultColor: '#2962ff',
  },
  {
    id: 'vline',
    label: 'Vertical Line',
    shortLabel: 'Vert. Line',
    group: 'lines',
    shortcut: 'Alt+V',
    description: 'Mark a vertical time point',
    defaultColor: '#2962ff',
  },
  {
    id: 'channel',
    label: 'Parallel Channel',
    shortLabel: 'Channel',
    group: 'lines',
    description: 'Draw two parallel trend lines',
    defaultColor: '#2962ff',
  },
  {
    id: 'fib',
    label: 'Fib Retracement',
    shortLabel: 'Fib Retracement',
    group: 'fib',
    shortcut: 'Alt+F',
    description: 'Fibonacci retracement levels (0, 0.236, 0.382, 0.5, 0.618, 0.786, 1.0)',
    defaultColor: '#f59e0b',
  },
  {
    id: 'rect',
    label: 'Rectangle',
    shortLabel: 'Rectangle',
    group: 'shapes',
    description: 'Highlight a price/time zone',
    defaultColor: '#2962ff',
  },
  {
    id: 'circle',
    label: 'Circle',
    shortLabel: 'Circle',
    group: 'shapes',
    description: 'Highlight a circular region',
    defaultColor: '#2962ff',
  },
  {
    id: 'arrow',
    label: 'Arrow',
    shortLabel: 'Arrow',
    group: 'annotations',
    description: 'Point to a chart feature',
    defaultColor: '#2962ff',
  },
  {
    id: 'brush',
    label: 'Brush',
    shortLabel: 'Brush',
    group: 'annotations',
    description: 'Freehand drawing on the chart',
    defaultColor: '#2962ff',
  },
  {
    id: 'text',
    label: 'Text Note',
    shortLabel: 'Text',
    group: 'annotations',
    description: 'Add a text annotation',
    defaultColor: '#d1d4dc',
  },
  {
    id: 'measure',
    label: 'Measure / Ruler',
    shortLabel: 'Measure',
    group: 'measurement',
    shortcut: 'Shift+Click',
    description: 'Measure price change, percentage, and bars',
    defaultColor: '#2962ff',
  },
  {
    id: 'longpos',
    label: 'Long Position',
    shortLabel: 'Long',
    group: 'trading',
    description: 'Plan a long trade with target and stop',
    defaultColor: '#26a69a',
  },
  {
    id: 'shortpos',
    label: 'Short Position',
    shortLabel: 'Short',
    group: 'trading',
    description: 'Plan a short trade with target and stop',
    defaultColor: '#ef5350',
  },
];

export function getDrawingToolDefinition(id: DrawingToolType): DrawingToolDefinition | undefined {
  return DRAWING_TOOL_DEFINITIONS.find((tool) => tool.id === id);
}

export function getDrawingToolsByGroup(group: DrawingToolGroup): DrawingToolDefinition[] {
  return DRAWING_TOOL_DEFINITIONS.filter((tool) => tool.group === group);
}

function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

const TWO_POINT_TYPES = new Set<DrawingToolType>([
  'trendline',
  'ray',
  'channel',
  'fib',
  'rect',
  'circle',
  'arrow',
  'measure',
  'longpos',
  'shortpos',
]);

export function hitTestHandle(
  d: DrawingObject,
  px: number,
  py: number,
  vp: Pick<DrawingViewport, 'timeToX' | 'priceToY'>
): number | null {
  if (!TWO_POINT_TYPES.has(d.type)) {
    return null;
  }
  const threshold = 10;
  const maxHandles = d.type === 'channel' ? Math.min(3, d.points.length) : Math.min(2, d.points.length);
  for (let i = 0; i < maxHandles; i++) {
    const hx = vp.timeToX(d.points[i].time);
    const hy = vp.priceToY(d.points[i].price);
    if (Math.hypot(px - hx, py - hy) <= threshold) {
      return i;
    }
  }
  return null;
}

export function hitTestDrawing(
  d: DrawingObject,
  px: number,
  py: number,
  vp: Pick<DrawingViewport, 'timeToX' | 'priceToY'>
): boolean {
  if (d.points.length === 0) return false;
  const threshold = 8;

  if (d.type === 'hline') {
    const y = vp.priceToY(d.points[0].price);
    return Math.abs(py - y) <= threshold;
  }

  if (d.type === 'vline') {
    const x = vp.timeToX(d.points[0].time);
    return Math.abs(px - x) <= threshold;
  }

  if (
    (d.type === 'trendline' || d.type === 'ray' || d.type === 'arrow' || d.type === 'channel') &&
    d.points.length >= 2
  ) {
    const [p1, p2] = d.points;
    return (
      distToSegment(
        px,
        py,
        vp.timeToX(p1.time),
        vp.priceToY(p1.price),
        vp.timeToX(p2.time),
        vp.priceToY(p2.price)
      ) <= threshold
    );
  }

  if (d.type === 'brush' && d.points.length >= 2) {
    for (let i = 0; i < d.points.length - 1; i++) {
      const a = d.points[i];
      const b = d.points[i + 1];
      if (
        distToSegment(
          px,
          py,
          vp.timeToX(a.time),
          vp.priceToY(a.price),
          vp.timeToX(b.time),
          vp.priceToY(b.price)
        ) <= threshold
      ) {
        return true;
      }
    }
    return false;
  }

  if (
    (d.type === 'fib' ||
      d.type === 'measure' ||
      d.type === 'rect' ||
      d.type === 'circle' ||
      d.type === 'longpos' ||
      d.type === 'shortpos') &&
    d.points.length >= 2
  ) {
    const [p1, p2] = d.points;
    const x1 = vp.timeToX(p1.time);
    const x2 = vp.timeToX(p2.time);
    const y1 = vp.priceToY(p1.price);
    const y2 = vp.priceToY(p2.price);
    const minX = Math.min(x1, x2) - threshold;
    const maxX = Math.max(x1, x2, Math.min(x1, x2) + 60) + threshold;
    const minY = Math.min(y1, y2) - threshold;
    const maxY = Math.max(y1, y2) + threshold;
    return px >= minX && px <= maxX && py >= minY && py <= maxY;
  }

  if (d.type === 'text') {
    const p = d.points[0];
    const x = vp.timeToX(p.time);
    const y = vp.priceToY(p.price);
    const w = Math.max(40, (d.label?.length ?? 4) * 7 + 12);
    return px >= x - 4 && px <= x + w && py >= y - 20 && py <= y + 8;
  }

  return false;
}

export interface TouchCandle {
  time?: number;
  high: number;
  low: number;
}

export function checkDrawingTouch(
  drawing: DrawingObject,
  candle: TouchCandle,
  candles: TouchCandle[]
): { touched: boolean; price?: number } {
  if (drawing.visible === false || drawing.points.length === 0) {
    return { touched: false };
  }

  const hits = (price: number): boolean =>
    candle.low <= price && candle.high >= price;

  if (drawing.type === 'hline') {
    const targetPrice = drawing.points[0].price;
    return hits(targetPrice)
      ? { touched: true, price: targetPrice }
      : { touched: false };
  }

  if (
    (drawing.type === 'trendline' || drawing.type === 'ray') &&
    drawing.points.length >= 2
  ) {
    if (candles.length === 0) return { touched: false };
    const [p1, p2] = drawing.points;
    const lastCandle = candles[candles.length - 1];
    const targetTime = candle.time ?? lastCandle?.time;
    if (targetTime === undefined) return { touched: false };

    if (p1.time === p2.time) {
      return hits(p1.price) ? { touched: true, price: p1.price } : { touched: false };
    }

    const t = (targetTime - p1.time) / (p2.time - p1.time);
    if (drawing.type === 'trendline' && (t < 0 || t > 1)) {
      return { touched: false };
    }
    if (drawing.type === 'ray' && t < 0) {
      return { touched: false };
    }

    const targetPrice = p1.price + t * (p2.price - p1.price);
    return hits(targetPrice)
      ? { touched: true, price: targetPrice }
      : { touched: false };
  }

  if (drawing.type === 'fib' && drawing.points.length >= 2) {
    const [p1, p2] = drawing.points;
    const diff = p2.price - p1.price;
    for (const lvl of FIB_LEVELS) {
      const targetPrice = p2.price - diff * lvl;
      if (hits(targetPrice)) {
        return { touched: true, price: targetPrice };
      }
    }
    return { touched: false };
  }

  return { touched: false };
}

function getLineDash(style?: 'solid' | 'dashed' | 'dotted'): number[] {
  if (style === 'dashed') return [6, 4];
  if (style === 'dotted') return [2, 3];
  return [];
}

export function renderDrawings(
  ctx: CanvasRenderingContext2D,
  drawings: DrawingObject[],
  vp: DrawingViewport,
  selectedId?: string | null
): void {
  if (drawings.length === 0) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(
    vp.chartLeft,
    vp.chartTop,
    vp.chartRight - vp.chartLeft,
    vp.chartBottom - vp.chartTop
  );
  ctx.clip();

  for (const d of drawings) {
    if (d.visible === false || d.points.length === 0) continue;
    const isSelected = d.id === selectedId;
    const lw = d.lineWidth ?? 1.5;
    const fs = d.fontSize ?? 12;

    ctx.save();
    if (d.opacity !== undefined) {
      ctx.globalAlpha = Math.max(0.1, Math.min(1, d.opacity));
    }

    if (d.type === 'trendline' && d.points.length >= 2) {
      const [p1, p2] = d.points;
      const x1 = vp.timeToX(p1.time);
      const y1 = vp.priceToY(p1.price);
      const x2 = vp.timeToX(p2.time);
      const y2 = vp.priceToY(p2.price);

      ctx.strokeStyle = d.color;
      ctx.lineWidth = isSelected ? lw + 1 : lw;
      ctx.setLineDash(getLineDash(d.lineStyle));
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = isSelected ? '#ffffff' : d.color;
      for (const [ax, ay] of [
        [x1, y1],
        [x2, y2],
      ]) {
        ctx.beginPath();
        ctx.arc(ax, ay, isSelected ? 4.5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (d.type === 'brush' && d.points.length >= 2) {
      ctx.strokeStyle = d.color;
      ctx.lineWidth = isSelected ? lw + 1 : lw;
      ctx.setLineDash(getLineDash(d.lineStyle));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(vp.timeToX(d.points[0].time), vp.priceToY(d.points[0].price));
      for (let i = 1; i < d.points.length; i++) {
        ctx.lineTo(vp.timeToX(d.points[i].time), vp.priceToY(d.points[i].price));
      }
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (d.type === 'fib' && d.points.length >= 2) {
      const [p1, p2] = d.points;
      const x1 = vp.timeToX(p1.time);
      const x2 = vp.timeToX(p2.time);
      const leftX = Math.min(x1, x2);
      const rightX = Math.max(x1, x2, leftX + 60);
      const diff = p2.price - p1.price;

      ctx.font = `${d.fontSize ?? 10}px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textAlign = 'left';

      for (const lvl of FIB_LEVELS) {
        const price = p2.price - diff * lvl;
        const y = vp.priceToY(price);

        ctx.strokeStyle = lvl === 0 || lvl === 1 ? d.color : 'rgba(41, 98, 255, 0.55)';
        ctx.lineWidth = lw;
        ctx.setLineDash(lvl === 0 || lvl === 1 ? [] : [4, 3]);
        ctx.beginPath();
        ctx.moveTo(leftX, y);
        ctx.lineTo(rightX, y);
        ctx.stroke();

        ctx.fillStyle = '#d1d4dc';
        ctx.fillText(
          `${(lvl * 100).toFixed(1)}% (${vp.formatPrice(price)})`,
          leftX + 4,
          y - 3
        );
      }
      ctx.setLineDash([]);
    } else if (d.type === 'measure' && d.points.length >= 2) {
      const [p1, p2] = d.points;
      const x1 = vp.timeToX(p1.time);
      const y1 = vp.priceToY(p1.price);
      const x2 = vp.timeToX(p2.time);
      const y2 = vp.priceToY(p2.price);

      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.abs(x2 - x1);
      const rh = Math.abs(y2 - y1);

      const isUp = p2.price >= p1.price;
      const fill = isUp ? 'rgba(38, 166, 154, 0.16)' : 'rgba(239, 83, 80, 0.16)';
      const stroke = isUp ? '#26a69a' : '#ef5350';

      ctx.fillStyle = fill;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.strokeRect(rx, ry, rw, rh);

      const delta = p2.price - p1.price;
      const pct = p1.price !== 0 ? (delta / p1.price) * 100 : 0;
      const sign = delta >= 0 ? '+' : '';
      const label = `${sign}${vp.formatPrice(delta)} (${sign}${pct.toFixed(2)}%)`;

      ctx.font = `bold ${d.fontSize ?? 11}px -apple-system, BlinkMacSystemFont, sans-serif`;
      const tw = ctx.measureText(label).width + 12;
      const bx = rx + rw / 2 - tw / 2;
      const by = ry + rh / 2 - 10;
      ctx.fillStyle = stroke;
      ctx.fillRect(bx, by, tw, 20);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(label, rx + rw / 2, by + 14);
    }

    // Draw resize handles for selected 2-point (and 3-point channel) drawings
    if (isSelected && TWO_POINT_TYPES.has(d.type) && d.points.length >= 2) {
      const handleCount = d.type === 'channel' ? Math.min(3, d.points.length) : 2;
      for (let i = 0; i < handleCount; i++) {
        const hx = vp.timeToX(d.points[i].time);
        const hy = vp.priceToY(d.points[i].price);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#2962ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hx, hy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (d.type === 'hline') {
      const y = vp.priceToY(d.points[0].price);
      ctx.strokeStyle = d.color;
      ctx.lineWidth = isSelected ? lw + 1 : lw;
      ctx.setLineDash(getLineDash(d.lineStyle));
      ctx.beginPath();
      ctx.moveTo(vp.chartLeft, y);
      ctx.lineTo(vp.chartRight, y);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (d.type === 'vline') {
      const x = vp.timeToX(d.points[0].time);
      ctx.strokeStyle = d.color;
      ctx.lineWidth = isSelected ? lw + 1 : lw;
      ctx.setLineDash(getLineDash(d.lineStyle));
      ctx.beginPath();
      ctx.moveTo(x, vp.chartTop);
      ctx.lineTo(x, vp.chartBottom);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (d.type === 'ray' && d.points.length >= 2) {
      const [p1, p2] = d.points;
      const x1 = vp.timeToX(p1.time);
      const y1 = vp.priceToY(p1.price);
      const x2 = vp.timeToX(p2.time);
      const y2 = vp.priceToY(p2.price);
      const dx = x2 - x1;
      const dy = y2 - y1;

      let endX = x1;
      let endY = y1;
      if (dx === 0 && dy === 0) {
        endX = vp.chartRight;
        endY = y1;
      } else if (dx === 0) {
        endX = x1;
        endY = dy > 0 ? vp.chartBottom : vp.chartTop;
      } else {
        endX = dx > 0 ? vp.chartRight : vp.chartLeft;
        const t = (endX - x1) / dx;
        endY = y1 + dy * t;
      }

      ctx.strokeStyle = d.color;
      ctx.lineWidth = isSelected ? lw + 1 : lw;
      ctx.setLineDash(getLineDash(d.lineStyle));
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (d.type === 'arrow' && d.points.length >= 2) {
      const [p1, p2] = d.points;
      const x1 = vp.timeToX(p1.time);
      const y1 = vp.priceToY(p1.price);
      const x2 = vp.timeToX(p2.time);
      const y2 = vp.priceToY(p2.price);

      ctx.strokeStyle = d.color;
      ctx.lineWidth = isSelected ? lw + 1 : lw;
      ctx.setLineDash(getLineDash(d.lineStyle));
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = 10;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    } else if (d.type === 'channel' && d.points.length >= 2) {
      const [p1, p2] = d.points;
      const x1 = vp.timeToX(p1.time);
      const y1 = vp.priceToY(p1.price);
      const x2 = vp.timeToX(p2.time);
      const y2 = vp.priceToY(p2.price);
      const offsetY =
        d.points.length >= 3
          ? vp.priceToY(d.points[2].price) - (y1 + y2) / 2
          : -36;

      ctx.fillStyle = 'rgba(41, 98, 255, 0.12)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2, y2 + offsetY);
      ctx.lineTo(x1, y1 + offsetY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = d.color;
      ctx.lineWidth = isSelected ? lw + 1 : lw;
      ctx.setLineDash(getLineDash(d.lineStyle));
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.moveTo(x1, y1 + offsetY);
      ctx.lineTo(x2, y2 + offsetY);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (d.type === 'rect' && d.points.length >= 2) {
      const [p1, p2] = d.points;
      const x1 = vp.timeToX(p1.time);
      const y1 = vp.priceToY(p1.price);
      const x2 = vp.timeToX(p2.time);
      const y2 = vp.priceToY(p2.price);
      ctx.fillStyle = 'rgba(41, 98, 255, 0.15)';
      ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      ctx.strokeStyle = d.color;
      ctx.lineWidth = isSelected ? lw + 1 : lw;
      ctx.setLineDash(getLineDash(d.lineStyle));
      ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      ctx.setLineDash([]);
    } else if (d.type === 'circle' && d.points.length >= 2) {
      const [p1, p2] = d.points;
      const x1 = vp.timeToX(p1.time);
      const y1 = vp.priceToY(p1.price);
      const x2 = vp.timeToX(p2.time);
      const y2 = vp.priceToY(p2.price);
      const r = Math.hypot(x2 - x1, y2 - y1);
      ctx.fillStyle = 'rgba(41, 98, 255, 0.12)';
      ctx.beginPath();
      ctx.arc(x1, y1, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = d.color;
      ctx.lineWidth = isSelected ? lw + 1 : lw;
      ctx.setLineDash(getLineDash(d.lineStyle));
      ctx.stroke();
      ctx.setLineDash([]);
    } else if ((d.type === 'longpos' || d.type === 'shortpos') && d.points.length >= 2) {
      const [p1, p2] = d.points;
      const x1 = vp.timeToX(p1.time);
      const yEntry = vp.priceToY(p1.price);
      const x2 = vp.timeToX(p2.time);
      const yTarget = vp.priceToY(p2.price);
      const left = Math.min(x1, x2);
      const width = Math.max(40, Math.abs(x2 - x1));
      const isLong = d.type === 'longpos';
      const targetH = yTarget - yEntry;
      const stopY = yEntry - targetH * 0.5;

      // Target zone
      ctx.fillStyle = isLong ? 'rgba(38, 166, 154, 0.22)' : 'rgba(239, 83, 80, 0.22)';
      ctx.fillRect(left, Math.min(yEntry, yTarget), width, Math.abs(targetH));
      // Stop zone
      ctx.fillStyle = isLong ? 'rgba(239, 83, 80, 0.22)' : 'rgba(38, 166, 154, 0.22)';
      ctx.fillRect(left, Math.min(yEntry, stopY), width, Math.abs(stopY - yEntry));

      ctx.strokeStyle = '#d1d4dc';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, yEntry);
      ctx.lineTo(left + width, yEntry);
      ctx.stroke();
    } else if (d.type === 'text') {
      const p = d.points[0];
      const x = vp.timeToX(p.time);
      const y = vp.priceToY(p.price);
      const text = d.label || 'Note';

      ctx.font = `${fs}px -apple-system, BlinkMacSystemFont, sans-serif`;
      const tw = ctx.measureText(text).width + 10;
      const boxH = fs + 8;
      ctx.fillStyle = 'rgba(30, 34, 45, 0.9)';
      ctx.fillRect(x, y - boxH + 4, tw, boxH);
      ctx.strokeStyle = '#2a2e39';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y - boxH + 4, tw, boxH);
      ctx.fillStyle = d.color;
      ctx.textAlign = 'left';
      ctx.fillText(text, x + 5, y - 2);
    }

    // Dashed selection bounding box for any selected element
    if (isSelected) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      if (d.type === 'text') {
        const p = d.points[0];
        const x = vp.timeToX(p.time);
        const y = vp.priceToY(p.price);
        ctx.font = `${fs}px -apple-system, BlinkMacSystemFont, sans-serif`;
        const tw = ctx.measureText(d.label || 'Note').width + 10;
        const boxH = fs + 8;
        minX = x;
        maxX = x + tw;
        minY = y - boxH + 4;
        maxY = y + 4;
      } else {
        for (const pt of d.points) {
          const px = vp.timeToX(pt.time);
          const py = vp.priceToY(pt.price);
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        if (d.type === 'fib') {
          maxX = Math.max(maxX, minX + 60);
        }
      }

      if (Number.isFinite(minX)) {
        const pad = 4;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.lineWidth = 1;
        ctx.strokeRect(
          minX - pad,
          minY - pad,
          Math.max(8, maxX - minX + pad * 2),
          Math.max(8, maxY - minY + pad * 2)
        );
        ctx.restore();
      }
    }

    if (d.label && d.type !== 'text') {
      const anchor = d.points[0];
      const lx = vp.timeToX(anchor.time) + 6;
      const ly = vp.priceToY(anchor.price) - 6;
      ctx.font = `11px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.fillStyle = d.color;
      ctx.textAlign = 'left';
      ctx.fillText(d.label, lx, ly);
    }

    if (d.alertOnTouch) {
      const anchor = d.points[0];
      const ax = vp.timeToX(anchor.time) - 8;
      const ay = vp.priceToY(anchor.price) - 8;
      ctx.beginPath();
      ctx.arc(ax, ay, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      ctx.strokeStyle = '#131722';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.restore();
  }

  ctx.restore();
}

export function renderDrawingsStub(
  _ctx: CanvasRenderingContext2D,
  _drawings: DrawingObject[]
): void {
  // Kept for backwards compatibility.
}

const ALT_SHORTCUT_MAP: Record<string, DrawingToolType> = {
  t: 'trendline',
  h: 'hline',
  v: 'vline',
  f: 'fib',
};

export function getDrawingToolByShortcut(e: KeyboardEvent): DrawingToolType | null {
  if (e.key === 'Escape') {
    return 'cursor';
  }
  if (e.altKey && !e.ctrlKey && !e.metaKey) {
    return ALT_SHORTCUT_MAP[e.key.toLowerCase()] ?? null;
  }
  return null;
}
