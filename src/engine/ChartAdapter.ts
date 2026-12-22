import type { ISeriesPrimitive, Time } from 'lightweight-charts';
import type { Bar } from '../domain/drawings';
import type { Candle } from '../types/market';

export type ChartType = 'candles' | 'line' | 'area';

export interface ChartAppearance {
  backgroundColor?: string;
  textColor?: string;
  upColor?: string;
  downColor?: string;
  showGrid?: boolean;
}

export interface CrosshairInfo {
  /** Unix seconds (extrapolated for future positions), null if outside */
  time: number | null;
  price: number | null;
  x: number;
  y: number;
}

export interface ChartAdapter {
  setCandles(candles: readonly Candle[], opts?: { fit?: boolean }): void;
  getVisibleLogicalRange?(): { from: number; to: number } | null;
  setVisibleLogicalRange?(range: { from: number; to: number }): void;
  /** Update or append the last bar (live tick). Older bars are ignored. */
  updateLast(candle: Candle): void;
  setChartType(type: ChartType): void;
  setAppearance?(appearance: ChartAppearance): void;
  setVolumeVisible(visible: boolean): void;
  getBars(): readonly Bar[];
  fitContent(): void;
  scrollToRealTime(): void;
  getSize(): { width: number; height: number };

  /** Coordinate converters (extrapolate beyond data; pixels relative to pane). */
  timeToX(time: number): number;
  priceToY(price: number): number;
  xToTime(x: number): number;
  yToPrice(y: number): number;

  onCrosshairMove(cb: (info: CrosshairInfo | null) => void): () => void;
  onViewportChange(cb: () => void): () => void;
  /** Attach a series primitive; returns a detach function. Survives chart-type switches. */
  attachPrimitive(primitive: ISeriesPrimitive<Time>): () => void;
  /** Underlying DOM element that receives pointer events. */
  getElement(): HTMLElement;
  setCursor(cursor: string): void;
  /** Enable/disable built-in pan/zoom (disable while dragging drawings). */
  setInteractive(enabled: boolean): void;
  destroy(): void;
}
