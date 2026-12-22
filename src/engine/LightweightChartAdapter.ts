import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type ISeriesPrimitive,
  type Logical,
  type SeriesType,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { Bar } from '../domain/drawings';
import type { Candle } from '../types/market';
import type { ChartAdapter, ChartAppearance, ChartType, CrosshairInfo } from './ChartAdapter';
import { logicalToTime, timeToLogical } from './timeMapping';

const UP = '#26a69a';
const DOWN = '#ef5350';

type PriceSeries = ISeriesApi<SeriesType>;

const ts = (t: number): UTCTimestamp => t as UTCTimestamp;

function priceData(type: ChartType, c: Candle) {
  return type === 'candles'
    ? { time: ts(c.time), open: c.open, high: c.high, low: c.low, close: c.close }
    : { time: ts(c.time), value: c.close };
}

export class LightweightChartAdapter implements ChartAdapter {
  private chart: IChartApi;
  private series: PriceSeries;
  private volume: ISeriesApi<'Histogram'>;
  private type: ChartType = 'candles';
  private appearance: ChartAppearance = {};
  private candles: Candle[] = [];
  private times: number[] = [];
  private primitives = new Set<ISeriesPrimitive<Time>>();

  private readonly container: HTMLElement;

  constructor(container: HTMLElement) {
    this.container = container;
    this.chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: '#0f1115' },
        textColor: '#b2b5be',
        attributionLogo: true,
      },
      grid: { vertLines: { color: '#1c2030' }, horzLines: { color: '#1c2030' } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: '#2a2e39' },
      timeScale: { borderColor: '#2a2e39', timeVisible: true, rightOffset: 10 },
    });
    this.series = this.createSeries('candles');
    this.volume = this.chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
      lastValueVisible: false,
      priceLineVisible: false,
    });
    this.chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
  }

  private createSeries(type: ChartType): PriceSeries {
    if (type === 'candles') {
      const up = this.appearance.upColor ?? UP;
      const down = this.appearance.downColor ?? DOWN;
      return this.chart.addSeries(CandlestickSeries, {
        upColor: up, downColor: down, borderVisible: false, wickUpColor: up, wickDownColor: down,
      });
    }
    if (type === 'line') return this.chart.addSeries(LineSeries, { color: '#2962ff', lineWidth: 2 });
    return this.chart.addSeries(AreaSeries, {
      lineColor: '#2962ff', topColor: 'rgba(41,98,255,0.4)', bottomColor: 'rgba(41,98,255,0)',
    });
  }

  private pushData(): void {
    this.series.setData(this.candles.map((c) => priceData(this.type, c)) as never);
    this.volume.setData(
      this.candles.map((c) => ({
        time: ts(c.time),
        value: c.volume,
        color: c.close >= c.open ? 'rgba(38,166,154,0.5)' : 'rgba(239,83,80,0.5)',
      })),
    );
  }

  private resetPriceScales(): void {
    this.series.priceScale().applyOptions({ autoScale: true });
    this.chart.priceScale('right').applyOptions({ autoScale: true });
    this.volume.priceScale().applyOptions({ autoScale: true });
  }

  setCandles(candles: readonly Candle[], opts?: { fit?: boolean }): void {
    this.candles = [...candles].sort((a, b) => a.time - b.time);
    this.times = this.candles.map((c) => c.time);
    this.pushData();
    if (opts?.fit !== false) {
      this.resetPriceScales();
      this.chart.timeScale().fitContent();
    }
  }

  getVisibleLogicalRange(): { from: number; to: number } | null {
    const r = this.chart.timeScale().getVisibleLogicalRange();
    return r ? { from: r.from, to: r.to } : null;
  }

  setVisibleLogicalRange(range: { from: number; to: number }): void {
    this.chart.timeScale().setVisibleLogicalRange(range as never);
  }

  updateLast(candle: Candle): void {
    const last = this.candles[this.candles.length - 1];
    if (last && candle.time < last.time) return;
    if (last && candle.time === last.time) this.candles[this.candles.length - 1] = candle;
    else {
      this.candles.push(candle);
      this.times.push(candle.time);
    }
    this.series.update(priceData(this.type, candle) as never);
    this.volume.update({
      time: ts(candle.time),
      value: candle.volume,
      color: candle.close >= candle.open ? 'rgba(38,166,154,0.5)' : 'rgba(239,83,80,0.5)',
    });
  }

  setChartType(type: ChartType): void {
    if (type === this.type) return;
    this.chart.removeSeries(this.series);
    this.type = type;
    this.series = this.createSeries(type);
    this.primitives.forEach((p) => this.series.attachPrimitive(p));
    this.pushData();
  }

  setAppearance(appearance: ChartAppearance): void {
    this.appearance = { ...appearance };
    const bg = appearance.backgroundColor ?? '#0f1115';
    const text = appearance.textColor ?? '#b2b5be';
    const gridColor = appearance.showGrid === false ? 'transparent' : '#1c2030';
    this.chart.applyOptions({
      layout: { background: { type: ColorType.Solid, color: bg }, textColor: text },
      grid: { vertLines: { color: gridColor }, horzLines: { color: gridColor } },
    });
    if (this.type === 'candles') {
      const up = appearance.upColor ?? UP;
      const down = appearance.downColor ?? DOWN;
      this.series.applyOptions({
        upColor: up, downColor: down, wickUpColor: up, wickDownColor: down,
      } as never);
    }
  }

  setVolumeVisible(visible: boolean): void {
    this.volume.applyOptions({ visible });
  }

  getBars(): readonly Bar[] {
    return this.candles;
  }
  fitContent(): void {
    this.resetPriceScales();
    this.chart.timeScale().fitContent();
  }
  scrollToRealTime(): void {
    this.chart.timeScale().scrollToRealTime();
  }
  getSize(): { width: number; height: number } {
    const w = this.chart.timeScale().width();
    return { width: w, height: this.container.clientHeight };
  }

  timeToX(time: number): number {
    const x = this.chart.timeScale().logicalToCoordinate(timeToLogical(this.times, time) as Logical);
    return x ?? Number.NaN;
  }
  priceToY(price: number): number {
    return this.series.priceToCoordinate(price) ?? Number.NaN;
  }
  xToTime(x: number): number {
    const l = this.chart.timeScale().coordinateToLogical(x);
    return l === null ? Number.NaN : logicalToTime(this.times, l);
  }
  yToPrice(y: number): number {
    return this.series.coordinateToPrice(y) ?? Number.NaN;
  }

  onCrosshairMove(cb: (info: CrosshairInfo | null) => void): () => void {
    const handler = (p: { point?: { x: number; y: number } }) => {
      if (!p.point) return cb(null);
      const time = this.xToTime(p.point.x);
      const price = this.yToPrice(p.point.y);
      cb({
        time: Number.isNaN(time) ? null : time,
        price: Number.isNaN(price) ? null : price,
        x: p.point.x,
        y: p.point.y,
      });
    };
    this.chart.subscribeCrosshairMove(handler);
    return () => this.chart.unsubscribeCrosshairMove(handler);
  }

  onViewportChange(cb: () => void): () => void {
    const range = this.chart.timeScale();
    range.subscribeVisibleLogicalRangeChange(cb);
    range.subscribeSizeChange(cb);
    return () => {
      range.unsubscribeVisibleLogicalRangeChange(cb);
      range.unsubscribeSizeChange(cb);
    };
  }

  attachPrimitive(primitive: ISeriesPrimitive<Time>): () => void {
    this.primitives.add(primitive);
    this.series.attachPrimitive(primitive);
    return () => {
      this.primitives.delete(primitive);
      this.series.detachPrimitive(primitive);
    };
  }

  getElement(): HTMLElement {
    return this.container;
  }
  setCursor(cursor: string): void {
    this.container.style.cursor = cursor;
  }
  setInteractive(enabled: boolean): void {
    this.chart.applyOptions({
      handleScroll: enabled,
      handleScale: enabled,
    });
  }
  destroy(): void {
    this.primitives.clear();
    this.chart.remove();
  }
}
