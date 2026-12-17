export type DrawingToolType =
  | 'cursor'
  | 'trendline'
  | 'fib'
  | 'brush'
  | 'text'
  | 'measure';

export interface DrawingPoint {
  time: number;
  price: number;
}

export interface DrawingObject {
  id: string;
  type: Exclude<DrawingToolType, 'cursor'>;
  points: DrawingPoint[];
  color: string;
  label?: string;
}

/**
 * Stub renderer for future drawing tools (trendlines, fibs, annotations).
 * Plug into CandlestickChart's overlay render pass.
 */
export function renderDrawingsStub(
  _ctx: CanvasRenderingContext2D,
  _drawings: DrawingObject[]
): void {
  // Future implementation: map (time, price) -> (x, y) and draw shapes.
}
