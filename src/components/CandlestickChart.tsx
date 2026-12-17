import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import type { Candle } from '../types/market';
import { renderDrawingsStub, type DrawingObject, type DrawingToolType } from '../stubs/drawings';

export type ChartType = 'candlestick' | 'hollow' | 'line' | 'area' | 'heikin-ashi' | 'baseline';
type PriceScaleMode = 'linear' | 'log' | 'percent';

interface MeasureRange {
  startBarIdx: number;
  startPrice: number;
  endBarIdx: number;
  endPrice: number;
}

interface CandlestickChartProps {
  symbol: string;
  candles: Candle[];
  chartType?: ChartType;
  activeTool: DrawingToolType;
  drawings?: DrawingObject[];
  indicators?: unknown[];
  alerts?: unknown[];
  scriptPlot?: unknown;
  selectedDrawingId?: string | null;
  onAddDrawing?: (drawing: DrawingObject) => void;
  onUpdateDrawing?: (drawing: DrawingObject) => void;
  onSelectDrawing?: (id: string | null) => void;
  onContextMenu?: (x: number, y: number, drawingId: string | null) => void;
  onContextMenuDrawing?: (id: string, clientX: number, clientY: number) => void;
  visibleCount: number;
  onVisibleCountChange: (count: number) => void;
}

const PADDING = { top: 20, right: 72, bottom: 28, left: 12 };
const MIN_VISIBLE = 15;
const MAX_VISIBLE = 200;

interface ChartSettings {
  bullColor: string;
  bearColor: string;
  showGridlines: boolean;
}

const CHART_SETTINGS_STORAGE_KEY = 'chartview_chart_settings_v1';
const DEFAULT_CHART_SETTINGS: ChartSettings = {
  bullColor: '#26a69a',
  bearColor: '#ef5350',
  showGridlines: true,
};

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  symbol,
  candles,
  chartType: propChartType = 'candlestick',
  activeTool,
  drawings = [],
  visibleCount,
  onVisibleCountChange,
  onContextMenu,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [size, setSize] = useState({ width: 800, height: 500 });
  const [prevSymbol, setPrevSymbol] = useState(symbol);
  const [panOffset, setPanOffset] = useState(0); // candles shifted from right edge
  if (symbol !== prevSymbol) {
    setPrevSymbol(symbol);
    setPanOffset(0);
  }
  const [crosshair, setCrosshair] = useState<{ x: number; y: number } | null>(null);
  const [hoveredCandle, setHoveredCandle] = useState<Candle | null>(null);
  const [scaleMode, setScaleMode] = useState<PriceScaleMode>('linear');
  const [yZoomFactor, setYZoomFactor] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chartSettings, setChartSettings] = useState<ChartSettings>(() => {
    try {
      const raw = localStorage.getItem(CHART_SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ChartSettings>;
        return {
          bullColor: typeof parsed.bullColor === 'string' ? parsed.bullColor : DEFAULT_CHART_SETTINGS.bullColor,
          bearColor: typeof parsed.bearColor === 'string' ? parsed.bearColor : DEFAULT_CHART_SETTINGS.bearColor,
          showGridlines: typeof parsed.showGridlines === 'boolean' ? parsed.showGridlines : DEFAULT_CHART_SETTINGS.showGridlines,
        };
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_CHART_SETTINGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(CHART_SETTINGS_STORAGE_KEY, JSON.stringify(chartSettings));
    } catch {
      // Ignore storage errors
    }
  }, [chartSettings]);
  const [isHoveringPriceAxis, setIsHoveringPriceAxis] = useState(false);
  const [goToDateOpen, setGoToDateOpen] = useState(false);
  const [goToDateValue, setGoToDateValue] = useState('');
  const [highlightedBarIdx, setHighlightedBarIdx] = useState<number | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [magnetEnabled, setMagnetEnabled] = useState(false);
  const [isCtrlHeld, setIsCtrlHeld] = useState(false);
  const [measureRange, setMeasureRange] = useState<MeasureRange | null>(null);
  const [showVpvr, setShowVpvr] = useState<boolean>(() => {
    try {
      return localStorage.getItem('chartview_show_vpvr_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [showPatterns, setShowPatterns] = useState(false);
  const [showSessionHL, setShowSessionHL] = useState(false);
  const [localChartType, setLocalChartType] = useState<ChartType | null>(null);
  const activeChartType: ChartType = localChartType ?? propChartType;

  useEffect(() => {
    try {
      localStorage.setItem('chartview_show_vpvr_v1', String(showVpvr));
    } catch {
      // ignore storage errors
    }
  }, [showVpvr]);

  const isMagnetActive = magnetEnabled || isCtrlHeld;

  const isDraggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartOffsetRef = useRef(0);
  const isYDraggingRef = useRef(false);
  const yDragStartYRef = useRef(0);
  const yDragStartZoomRef = useRef(1);
  const isMeasuringRef = useRef(false);

  // Observe container size
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const formatPrice = useCallback(
    (price: number) => (price < 10 ? price.toFixed(4) : price.toFixed(2)),
    []
  );

  const formatVolume = useCallback((vol: number) => {
    if (vol >= 1e9) return `${(vol / 1e9).toFixed(2)}B`;
    if (vol >= 1e6) return `${(vol / 1e6).toFixed(2)}M`;
    if (vol >= 1e3) return `${(vol / 1e3).toFixed(1)}K`;
    return vol.toFixed(0);
  }, []);

  const heikinAshiCandles = useMemo(() => {
    if (activeChartType !== 'heikin-ashi' || candles.length === 0) return candles;
    const ha: Candle[] = [];
    let prevHaOpen = (candles[0].open + candles[0].close) / 2;
    let prevHaClose =
      (candles[0].open + candles[0].high + candles[0].low + candles[0].close) / 4;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const haClose = (c.open + c.high + c.low + c.close) / 4;
      const haOpen = i === 0 ? prevHaOpen : (prevHaOpen + prevHaClose) / 2;
      const haHigh = Math.max(c.high, haOpen, haClose);
      const haLow = Math.min(c.low, haOpen, haClose);
      ha.push({
        ...c,
        open: haOpen,
        high: haHigh,
        low: haLow,
        close: haClose,
      });
      prevHaOpen = haOpen;
      prevHaClose = haClose;
    }
    return ha;
  }, [candles, activeChartType]);

  // Resize canvas backing store only when dimensions change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
  }, [size.width, size.height]);

  // Main canvas render
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background
    ctx.fillStyle = '#131722';
    ctx.fillRect(0, 0, size.width, size.height);

    const chartW = size.width - PADDING.left - PADDING.right;
    const chartH = size.height - PADDING.top - PADDING.bottom;
    if (chartW <= 0 || chartH <= 0 || candles.length === 0) return;

    const clampedCount = Math.min(Math.max(visibleCount, MIN_VISIBLE), candles.length);
    const maxOffset = Math.max(0, candles.length - clampedCount);
    const safeOffset = Math.min(Math.max(0, panOffset), maxOffset);

    const endIdx = candles.length - safeOffset;
    const startIdx = Math.max(0, endIdx - clampedCount);
    const sourceCandles = heikinAshiCandles;

    const visible = sourceCandles.slice(startIdx, endIdx);
    if (visible.length === 0) return;

    const basePrice = visible[0].open > 0 ? visible[0].open : 1;
    const toScaleValue = (p: number): number => {
      if (scaleMode === 'log') return Math.log(Math.max(p, 1e-9));
      if (scaleMode === 'percent') return ((p - basePrice) / basePrice) * 100;
      return p;
    };

    let minVal = Infinity;
    let maxVal = -Infinity;
    for (const c of visible) {
      const lo = toScaleValue(c.low);
      const hi = toScaleValue(c.high);
      if (lo < minVal) minVal = lo;
      if (hi > maxVal) maxVal = hi;
    }
    const valPad = (maxVal - minVal) * 0.08 || (scaleMode === 'log' ? 0.01 : 1);
    minVal -= valPad;
    maxVal += valPad;

    const midVal = (minVal + maxVal) / 2;
    const halfRange = ((maxVal - minVal) / 2) / yZoomFactor;
    minVal = midVal - halfRange;
    maxVal = midVal + halfRange;
    const valRange = maxVal - minVal || 1;

    const priceToY = (p: number) =>
      PADDING.top + ((maxVal - toScaleValue(p)) / valRange) * chartH;

    const formatAxisVal = (val: number): string => {
      if (scaleMode === 'percent') {
        return `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`;
      }
      if (scaleMode === 'log') {
        return formatPrice(Math.exp(val));
      }
      return formatPrice(val);
    };

    // Horizontal grid & price axis
    ctx.strokeStyle = '#1e222d';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#787b86';
    ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';

    const gridRows = 6;
    for (let i = 0; i <= gridRows; i++) {
      const y = PADDING.top + (chartH / gridRows) * i;
      const val = maxVal - (valRange / gridRows) * i;
      if (chartSettings.showGridlines) {
        ctx.beginPath();
        ctx.moveTo(PADDING.left, y);
        ctx.lineTo(PADDING.left + chartW, y);
        ctx.stroke();
      }

      ctx.fillText(formatAxisVal(val), PADDING.left + chartW + 8, y + 4);
    }

    // Volume histogram overlay (bottom 18% of plot area)
    const step = chartW / visible.length;
    const bodyWidth = Math.max(2, Math.min(18, step * 0.65));
    let maxVolume = 1;
    for (const c of visible) {
      if ((c.volume || 0) > maxVolume) maxVolume = c.volume || 0;
    }
    const volMaxH = chartH * 0.18;
    const volBottom = PADDING.top + chartH;

    visible.forEach((c, idx) => {
      const x = PADDING.left + idx * step + step / 2;
      const barH = ((c.volume || 0) / maxVolume) * volMaxH;
      const isUp = c.close >= c.open;
      ctx.fillStyle = isUp ? 'rgba(38, 166, 154, 0.35)' : 'rgba(239, 83, 80, 0.35)';
      ctx.fillRect(x - bodyWidth / 2, volBottom - barH, bodyWidth, barH);
    });

    // Volume Profile Visible Range (VPVR)
    if (showVpvr) {
      let vpMin = Infinity;
      let vpMax = -Infinity;
      for (const c of visible) {
        if (c.low < vpMin) vpMin = c.low;
        if (c.high > vpMax) vpMax = c.high;
      }
      if (vpMax > vpMin) {
        const VPVR_BINS = 28;
        const binSize = (vpMax - vpMin) / VPVR_BINS;
        const upVol = new Array<number>(VPVR_BINS).fill(0);
        const downVol = new Array<number>(VPVR_BINS).fill(0);

        for (const c of visible) {
          const typical = (c.high + c.low + c.close) / 3;
          const bin = Math.min(
            VPVR_BINS - 1,
            Math.max(0, Math.floor((typical - vpMin) / binSize))
          );
          const vol = c.volume || 0;
          if (c.close >= c.open) {
            upVol[bin] += vol;
          } else {
            downVol[bin] += vol;
          }
        }

        let maxBinVol = 0;
        let pocBin = 0;
        let totalVol = 0;
        for (let i = 0; i < VPVR_BINS; i++) {
          const total = upVol[i] + downVol[i];
          totalVol += total;
          if (total > maxBinVol) {
            maxBinVol = total;
            pocBin = i;
          }
        }

        if (maxBinVol > 0) {
          // 70% Value Area (VAH / VAL) expanding outward from POC bin
          const targetVaVol = totalVol * 0.7;
          let valBin = pocBin;
          let vahBin = pocBin;
          let vaVol = upVol[pocBin] + downVol[pocBin];

          while (vaVol < targetVaVol && (valBin > 0 || vahBin < VPVR_BINS - 1)) {
            const lowVol = valBin > 0 ? upVol[valBin - 1] + downVol[valBin - 1] : -1;
            const highVol = vahBin < VPVR_BINS - 1 ? upVol[vahBin + 1] + downVol[vahBin + 1] : -1;
            if (highVol >= lowVol && vahBin < VPVR_BINS - 1) {
              vahBin++;
              vaVol += highVol;
            } else if (valBin > 0) {
              valBin--;
              vaVol += lowVol;
            } else {
              break;
            }
          }

          const vpvrMaxW = Math.min(chartW * 0.22, 140);
          const rightEdge = PADDING.left + chartW;

          ctx.save();
          ctx.beginPath();
          ctx.rect(PADDING.left, PADDING.top, chartW, chartH);
          ctx.clip();

          // Shaded 70% Value Area zone (VAH - VAL)
          const vahPrice = vpMin + (vahBin + 1) * binSize;
          const valPrice = vpMin + valBin * binSize;
          const vahY = priceToY(vahPrice);
          const valY = priceToY(valPrice);
          const vaTop = Math.min(vahY, valY);
          const vaHeight = Math.abs(valY - vahY);
          ctx.fillStyle = 'rgba(41, 98, 255, 0.06)';
          ctx.fillRect(PADDING.left, vaTop, chartW, vaHeight);

          // Dashed VAH & VAL boundary lines
          ctx.strokeStyle = 'rgba(41, 98, 255, 0.55)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(PADDING.left, vahY);
          ctx.lineTo(rightEdge, vahY);
          ctx.moveTo(PADDING.left, valY);
          ctx.lineTo(rightEdge, valY);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = 'rgba(41, 98, 255, 0.75)';
          ctx.font = '600 9px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText('VAH', rightEdge - 4, vahY - 3);
          ctx.fillText('VAL', rightEdge - 4, valY + 10);

          for (let i = 0; i < VPVR_BINS; i++) {
            const total = upVol[i] + downVol[i];
            if (total <= 0) continue;
            const binLow = vpMin + i * binSize;
            const binHigh = binLow + binSize;
            const yTop = priceToY(binHigh);
            const yBot = priceToY(binLow);
            const y = Math.min(yTop, yBot);
            const barH = Math.max(1, Math.abs(yBot - yTop) - 1);

            const totalW = (total / maxBinVol) * vpvrMaxW;
            const upW = (upVol[i] / total) * totalW;
            const downW = totalW - upW;
            const startX = rightEdge - totalW;

            if (upW > 0) {
              ctx.fillStyle = i === pocBin ? 'rgba(38, 166, 154, 0.5)' : 'rgba(38, 166, 154, 0.26)';
              ctx.fillRect(startX, y, upW, barH);
            }
            if (downW > 0) {
              ctx.fillStyle = i === pocBin ? 'rgba(239, 83, 80, 0.5)' : 'rgba(239, 83, 80, 0.26)';
              ctx.fillRect(startX + upW, y, downW, barH);
            }
          }

          // Point of Control (POC) dashed line & label
          const pocPrice = vpMin + (pocBin + 0.5) * binSize;
          const pocY = priceToY(pocPrice);
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(PADDING.left, pocY);
          ctx.lineTo(rightEdge, pocY);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = 'rgba(245, 158, 11, 0.92)';
          ctx.fillRect(rightEdge - 32, pocY - 14, 28, 13);
          ctx.fillStyle = '#131722';
          ctx.font = '700 9px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('POC', rightEdge - 18, pocY - 4);
          ctx.restore();
        }
      }
    }

    // Candles or Baseline
    if (activeChartType === 'baseline') {
      const baseClose = visible[0].close;
      const baseY = priceToY(baseClose);

      // Dashed baseline reference
      ctx.save();
      ctx.strokeStyle = 'rgba(120, 123, 134, 0.7)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(PADDING.left, baseY);
      ctx.lineTo(PADDING.left + chartW, baseY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      const drawBaselineHalf = (isAbove: boolean) => {
        ctx.save();
        ctx.beginPath();
        if (isAbove) {
          ctx.rect(PADDING.left, PADDING.top, chartW, Math.max(0, baseY - PADDING.top));
        } else {
          ctx.rect(
            PADDING.left,
            baseY,
            chartW,
            Math.max(0, PADDING.top + chartH - baseY),
          );
        }
        ctx.clip();

        // Fill area between line and baseline
        ctx.beginPath();
        visible.forEach((c, idx) => {
          const x = PADDING.left + idx * step + step / 2;
          const y = priceToY(c.close);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        const firstX = PADDING.left + step / 2;
        const lastX = PADDING.left + (visible.length - 1) * step + step / 2;
        ctx.lineTo(lastX, baseY);
        ctx.lineTo(firstX, baseY);
        ctx.closePath();
        ctx.fillStyle = isAbove ? 'rgba(38, 166, 154, 0.18)' : 'rgba(239, 83, 80, 0.18)';
        ctx.fill();

        // Stroke line
        ctx.beginPath();
        visible.forEach((c, idx) => {
          const x = PADDING.left + idx * step + step / 2;
          const y = priceToY(c.close);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = isAbove ? chartSettings.bullColor : chartSettings.bearColor;
        ctx.lineWidth = 1.75;
        ctx.stroke();
        ctx.restore();
      };

      drawBaselineHalf(true);
      drawBaselineHalf(false);
    } else {
      visible.forEach((c, idx) => {
        const x = PADDING.left + idx * step + step / 2;
        const isUp = c.close >= c.open;
        const color = isUp ? chartSettings.bullColor : chartSettings.bearColor;

        const yHigh = priceToY(c.high);
        const yLow = priceToY(c.low);
        const yOpen = priceToY(c.open);
        const yClose = priceToY(c.close);

        // Wick
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, yHigh);
        ctx.lineTo(x, yLow);
        ctx.stroke();

        // Body
        const bodyTop = Math.min(yOpen, yClose);
        const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
        ctx.fillStyle = color;
        ctx.fillRect(x - bodyWidth / 2, bodyTop, bodyWidth, bodyH);
      });
    }

    // Last-price level line and right-axis live-price badge
    const latestCandle = sourceCandles[sourceCandles.length - 1];
    if (latestCandle) {
      const latestY = priceToY(latestCandle.close);
      const latestColor = latestCandle.close >= latestCandle.open ? chartSettings.bullColor : chartSettings.bearColor;

      ctx.save();
      ctx.strokeStyle = latestColor;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(PADDING.left, latestY);
      ctx.lineTo(size.width - PADDING.right, latestY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = latestColor;
      ctx.fillRect(PADDING.left + chartW + 2, latestY - 10, PADDING.right - 4, 20);
      ctx.fillStyle = '#ffffff';
      ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        formatAxisVal(latestCandle.close),
        PADDING.left + chartW + 6,
        latestY + 4
      );
      ctx.restore();
    }

    // Auto Candlestick Pattern Recognition
    if (showPatterns) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(PADDING.left, PADDING.top, chartW, chartH);
      ctx.clip();
      ctx.font = '700 9px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';

      visible.forEach((c, idx) => {
        const range = c.high - c.low;
        const body = Math.abs(c.close - c.open);
        const upperWick = c.high - Math.max(c.open, c.close);
        const lowerWick = Math.min(c.open, c.close) - c.low;

        let badge: { label: string; color: string; bg: string; above: boolean } | null = null;

        if (idx > 0) {
          const prev = visible[idx - 1];
          const prevBody = Math.abs(prev.close - prev.open);
          if (
            prev.close < prev.open &&
            c.close > c.open &&
            c.open <= prev.close &&
            c.close >= prev.open &&
            body > prevBody
          ) {
            badge = { label: 'BE', color: '#26a69a', bg: 'rgba(38, 166, 154, 0.22)', above: false };
          } else if (
            prev.close > prev.open &&
            c.close < c.open &&
            c.open >= prev.close &&
            c.close <= prev.open &&
            body > prevBody
          ) {
            badge = { label: 'SE', color: '#ef5350', bg: 'rgba(239, 83, 80, 0.22)', above: true };
          }
        }

        if (!badge && range > 0) {
          if (body / range <= 0.1) {
            badge = { label: 'D', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.22)', above: true };
          } else if (
            body / range <= 0.35 &&
            lowerWick >= body * 2 &&
            upperWick <= body * 0.5
          ) {
            badge = { label: 'H', color: '#26a69a', bg: 'rgba(38, 166, 154, 0.22)', above: false };
          }
        }

        if (!badge) return;

        const x = PADDING.left + idx * step + step / 2;
        const rawY = badge.above ? priceToY(c.high) - 14 : priceToY(c.low) + 14;
        const y = Math.min(Math.max(PADDING.top + 9, rawY), PADDING.top + chartH - 9);
        const w = badge.label.length > 1 ? 18 : 14;
        const h = 13;

        ctx.fillStyle = badge.bg;
        ctx.fillRect(x - w / 2, y - h / 2, w, h);
        ctx.strokeStyle = badge.color;
        ctx.lineWidth = 1;
        ctx.strokeRect(x - w / 2, y - h / 2, w, h);
        ctx.fillStyle = badge.color;
        ctx.fillText(badge.label, x, y + 3);
      });

      ctx.restore();
    }

    // Time axis labels
    ctx.fillStyle = '#787b86';
    ctx.textAlign = 'center';
    const labelEvery = Math.max(1, Math.floor(visible.length / 6));
    visible.forEach((c, idx) => {
      if (idx % labelEvery !== 0) return;
      const x = PADDING.left + idx * step + step / 2;
      const d = new Date(c.time * 1000);
      const label = `${d.getHours().toString().padStart(2, '0')}:${d
        .getMinutes()
        .toString()
        .padStart(2, '0')}`;
      ctx.fillText(label, x, PADDING.top + chartH + 18);
    });

    // Future drawings overlay stub
    renderDrawingsStub(ctx, drawings);

    // Quick Measure Overlay
    if (measureRange) {
      const x1 = PADDING.left + (measureRange.startBarIdx - startIdx) * step + step / 2;
      const x2 = PADDING.left + (measureRange.endBarIdx - startIdx) * step + step / 2;
      const y1 = priceToY(measureRange.startPrice);
      const y2 = priceToY(measureRange.endPrice);

      const boxX = Math.min(x1, x2);
      const boxY = Math.min(y1, y2);
      const boxW = Math.max(1, Math.abs(x2 - x1));
      const boxH = Math.max(1, Math.abs(y2 - y1));

      const isMeasureUp = measureRange.endPrice >= measureRange.startPrice;
      const fill = isMeasureUp ? 'rgba(38, 166, 154, 0.18)' : 'rgba(239, 83, 80, 0.18)';
      const stroke = isMeasureUp ? '#26a69a' : '#ef5350';

      ctx.save();
      ctx.beginPath();
      ctx.rect(PADDING.left, PADDING.top, chartW, chartH);
      ctx.clip();

      ctx.fillStyle = fill;
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.strokeRect(boxX, boxY, boxW, boxH);

      const deltaPrice = measureRange.endPrice - measureRange.startPrice;
      const deltaPct =
        measureRange.startPrice !== 0 ? (deltaPrice / measureRange.startPrice) * 100 : 0;
      const barsCount = Math.abs(measureRange.endBarIdx - measureRange.startBarIdx);
      const sign = deltaPrice >= 0 ? '+' : '';
      const badgeText = `${sign}${formatPrice(deltaPrice)} (${sign}${deltaPct.toFixed(2)}%)  |  ${barsCount} ${barsCount === 1 ? 'bar' : 'bars'}`;

      ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
      const textW = ctx.measureText(badgeText).width;
      const badgeW = textW + 16;
      const badgeH = 22;
      const rawBadgeX = boxX + boxW / 2 - badgeW / 2;
      const badgeX = Math.min(
        Math.max(PADDING.left + 4, rawBadgeX),
        PADDING.left + chartW - badgeW - 4
      );
      const rawBadgeY = y2 >= y1 ? boxY + boxH + 6 : boxY - badgeH - 6;
      const badgeY = Math.min(
        Math.max(PADDING.top + 4, rawBadgeY),
        PADDING.top + chartH - badgeH - 4
      );

      ctx.fillStyle = 'rgba(30, 34, 45, 0.95)';
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);

      ctx.fillStyle = '#d1d4dc';
      ctx.textAlign = 'center';
      ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + 15);
      ctx.restore();
    }

    // Crosshair
    if (
      crosshair &&
      crosshair.x >= PADDING.left &&
      crosshair.x <= PADDING.left + chartW &&
      crosshair.y >= PADDING.top &&
      crosshair.y <= PADDING.top + chartH
    ) {
      let drawY = crosshair.y;
      let snappedDot: { x: number; y: number } | null = null;

      if (isMagnetActive && visible.length > 0) {
        const localIdx = Math.floor(((crosshair.x - PADDING.left) / chartW) * visible.length);
        if (localIdx >= 0 && localIdx < visible.length) {
          const c = visible[localIdx];
          const ohlc = [c.open, c.high, c.low, c.close];
          let bestY = priceToY(ohlc[0]);
          let bestDist = Math.abs(bestY - crosshair.y);
          for (let i = 1; i < ohlc.length; i++) {
            const candidateY = priceToY(ohlc[i]);
            const dist = Math.abs(candidateY - crosshair.y);
            if (dist < bestDist) {
              bestDist = dist;
              bestY = candidateY;
            }
          }
          drawY = bestY;
          snappedDot = {
            x: PADDING.left + localIdx * step + step / 2,
            y: bestY,
          };
        }
      }

      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#787b86';
      ctx.lineWidth = 1;

      ctx.beginPath();
      ctx.moveTo(crosshair.x, PADDING.top);
      ctx.lineTo(crosshair.x, PADDING.top + chartH);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(PADDING.left, drawY);
      ctx.lineTo(PADDING.left + chartW, drawY);
      ctx.stroke();
      ctx.restore();

      if (snappedDot) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(snappedDot.x, snappedDot.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#2962ff';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      // Price badge on right axis
      const hoverVal =
        maxVal - ((drawY - PADDING.top) / chartH) * valRange;
      ctx.fillStyle = '#2a2e39';
      ctx.fillRect(PADDING.left + chartW + 2, drawY - 10, 66, 20);
      ctx.fillStyle = '#d1d4dc';
      ctx.textAlign = 'left';
      ctx.fillText(formatAxisVal(hoverVal), PADDING.left + chartW + 8, drawY + 4);
    }

    // Session High/Low Overlay
    if (showSessionHL && visible.length > 0) {
      let sessionHigh = -Infinity;
      let sessionLow = Infinity;
      for (const c of visible) {
        if (c.high > sessionHigh) sessionHigh = c.high;
        if (c.low < sessionLow) sessionLow = c.low;
      }

      const levels = [
        { label: 'H', price: sessionHigh, color: '#26a69a' },
        { label: 'L', price: sessionLow, color: '#ef5350' },
      ];

      for (const lvl of levels) {
        const ly = priceToY(lvl.price);
        if (ly < PADDING.top || ly > PADDING.top + chartH) continue;

        ctx.save();
        ctx.strokeStyle = lvl.color;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(PADDING.left, ly);
        ctx.lineTo(PADDING.left + chartW, ly);
        ctx.stroke();

        // Price-axis badge
        ctx.setLineDash([]);
        ctx.fillStyle = lvl.color;
        ctx.fillRect(PADDING.left + chartW + 2, ly - 10, PADDING.right - 4, 20);
        ctx.fillStyle = '#ffffff';
        ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(
          `${lvl.label} ${formatAxisVal(lvl.price)}`,
          PADDING.left + chartW + 6,
          ly + 4
        );
        ctx.restore();
      }
    }

    // Highlighted bar (from Go to Date)
    if (highlightedBarIdx !== null && highlightedBarIdx >= startIdx && highlightedBarIdx < endIdx) {
      const localIdx = highlightedBarIdx - startIdx;
      const hx = PADDING.left + localIdx * step;
      const hCenter = hx + step / 2;
      ctx.save();
      ctx.fillStyle = 'rgba(41, 98, 255, 0.16)';
      ctx.fillRect(hx, PADDING.top, Math.max(step, 4), chartH);
      ctx.strokeStyle = 'rgba(41, 98, 255, 0.7)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(hCenter, PADDING.top);
      ctx.lineTo(hCenter, PADDING.top + chartH);
      ctx.stroke();
      ctx.restore();
    }
  }, [candles, heikinAshiCandles, size, visibleCount, panOffset, crosshair, drawings, formatPrice, highlightedBarIdx, scaleMode, yZoomFactor, isMagnetActive, measureRange, showVpvr, showPatterns, showSessionHL, activeChartType, chartSettings]);

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 6 : -6;
    const next = Math.min(MAX_VISIBLE, Math.max(MIN_VISIBLE, visibleCount + delta));
    onVisibleCountChange(next);
  };

  const getChartPoint = useCallback(
    (x: number, y: number): { barIdx: number; price: number } | null => {
      const chartW = size.width - PADDING.left - PADDING.right;
      const chartH = size.height - PADDING.top - PADDING.bottom;
      if (chartW <= 0 || chartH <= 0 || candles.length === 0) return null;

      const clampedCount = Math.min(Math.max(visibleCount, MIN_VISIBLE), candles.length);
      const maxOffset = Math.max(0, candles.length - clampedCount);
      const safeOffset = Math.min(Math.max(0, panOffset), maxOffset);
      const endIdx = candles.length - safeOffset;
      const startIdx = Math.max(0, endIdx - clampedCount);
      const sourceCandles = heikinAshiCandles;

    const visible = sourceCandles.slice(startIdx, endIdx);
      if (visible.length === 0) return null;

      const basePrice = visible[0].open > 0 ? visible[0].open : 1;
      const toScaleValue = (p: number): number => {
        if (scaleMode === 'log') return Math.log(Math.max(p, 1e-9));
        if (scaleMode === 'percent') return ((p - basePrice) / basePrice) * 100;
        return p;
      };

      let minVal = Infinity;
      let maxVal = -Infinity;
      for (const c of visible) {
        const lo = toScaleValue(c.low);
        const hi = toScaleValue(c.high);
        if (lo < minVal) minVal = lo;
        if (hi > maxVal) maxVal = hi;
      }
      const valPad = (maxVal - minVal) * 0.08 || (scaleMode === 'log' ? 0.01 : 1);
      minVal -= valPad;
      maxVal += valPad;

      const midVal = (minVal + maxVal) / 2;
      const halfRange = ((maxVal - minVal) / 2) / yZoomFactor;
      minVal = midVal - halfRange;
      maxVal = midVal + halfRange;
      const valRange = maxVal - minVal || 1;

      const localIdx = Math.max(
        0,
        Math.min(visible.length - 1, Math.floor(((x - PADDING.left) / chartW) * visible.length))
      );
      const barIdx = startIdx + localIdx;

      const clampedY = Math.min(Math.max(y, PADDING.top), PADDING.top + chartH);
      const val = maxVal - ((clampedY - PADDING.top) / chartH) * valRange;
      let price = val;
      if (scaleMode === 'log') {
        price = Math.exp(val);
      } else if (scaleMode === 'percent') {
        price = basePrice * (1 + val / 100);
      }

      if (isMagnetActive) {
        const c = visible[localIdx];
        const ohlc = [c.open, c.high, c.low, c.close];
        let bestPrice = ohlc[0];
        let bestDist = Math.abs(bestPrice - price);
        for (let i = 1; i < ohlc.length; i++) {
          const dist = Math.abs(ohlc[i] - price);
          if (dist < bestDist) {
            bestDist = dist;
            bestPrice = ohlc[i];
          }
        }
        price = bestPrice;
      }

      return { barIdx, price };
    },
    [candles, heikinAshiCandles, panOffset, scaleMode, size.height, size.width, visibleCount, yZoomFactor, isMagnetActive]
  );

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    if (e.button === 1) {
      e.preventDefault();
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (e.button === 0 && x > size.width - PADDING.right) {
      isYDraggingRef.current = true;
      yDragStartYRef.current = e.clientY;
      yDragStartZoomRef.current = yZoomFactor;
      return;
    }
    if (e.button === 0 && e.shiftKey && x >= PADDING.left && x <= size.width - PADDING.right) {
      const pt = getChartPoint(x, y);
      if (pt) {
        isMeasuringRef.current = true;
        setMeasureRange({
          startBarIdx: pt.barIdx,
          startPrice: pt.price,
          endBarIdx: pt.barIdx,
          endPrice: pt.price,
        });
      }
      return;
    }
    if (e.button === 0 && measureRange) {
      setMeasureRange(null);
    }
    isDraggingRef.current = true;
    dragStartXRef.current = e.clientX;
    dragStartOffsetRef.current = panOffset;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setCrosshair({ x, y });

    const chartH = size.height - PADDING.top - PADDING.bottom;
    setIsHoveringPriceAxis(
      x > size.width - PADDING.right && y >= PADDING.top && y <= PADDING.top + chartH
    );

    if (isYDraggingRef.current) {
      const dy = e.clientY - yDragStartYRef.current;
      const factor = Math.exp(-dy * 0.008);
      setYZoomFactor(Math.min(10, Math.max(0.1, yDragStartZoomRef.current * factor)));
      return;
    }

    const chartW = size.width - PADDING.left - PADDING.right;
    const clampedCount = Math.min(Math.max(visibleCount, MIN_VISIBLE), candles.length);
    const maxOffset = Math.max(0, candles.length - clampedCount);
    const safeOffset = Math.min(Math.max(0, panOffset), maxOffset);
    const endIdx = candles.length - safeOffset;
    const startIdx = Math.max(0, endIdx - clampedCount);
    const sourceCandles = heikinAshiCandles;

    const visible = sourceCandles.slice(startIdx, endIdx);

    if (visible.length > 0 && chartW > 0) {
      const idx = Math.floor(((x - PADDING.left) / chartW) * visible.length);
      if (idx >= 0 && idx < visible.length) {
        setHoveredCandle(visible[idx]);
      }
    }

    if (isMeasuringRef.current) {
      const pt = getChartPoint(x, y);
      if (pt) {
        setMeasureRange((prev) =>
          prev ? { ...prev, endBarIdx: pt.barIdx, endPrice: pt.price } : null
        );
      }
      return;
    }

    if (isDraggingRef.current && chartW > 0) {
      const dx = e.clientX - dragStartXRef.current;
      const candlesPerPx = clampedCount / chartW;
      const nextOffset = Math.round(dragStartOffsetRef.current + dx * candlesPerPx);
      setPanOffset(Math.min(Math.max(0, nextOffset), maxOffset));
    }
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
    isYDraggingRef.current = false;
    isMeasuringRef.current = false;
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x > size.width - PADDING.right) {
      setYZoomFactor(1);
    }
  };

  const formatLocalDatetimeInput = useCallback((epochSec: number) => {
    const d = new Date(epochSec * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }, []);

  const openGoToDate = useCallback(() => {
    setGoToDateOpen((prev) => {
      const next = !prev;
      if (next && candles.length > 0) {
        const lastCandle = candles[candles.length - 1];
        setGoToDateValue((cur) => cur || formatLocalDatetimeInput(lastCandle.time));
      }
      return next;
    });
  }, [candles, formatLocalDatetimeInput]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') {
        setIsCtrlHeld(true);
      }
      if (e.altKey && (e.key === 'g' || e.key === 'G')) {
        e.preventDefault();
        openGoToDate();
      } else if (e.key === 'Escape') {
        if (goToDateOpen) setGoToDateOpen(false);
        setMeasureRange(null);
        isMeasuringRef.current = false;
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') {
        setIsCtrlHeld(false);
      }
    };
    const handleBlur = () => {
      setIsCtrlHeld(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [openGoToDate, goToDateOpen]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

  const handleGoToDateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goToDateValue || candles.length === 0) return;
    const targetSec = Math.floor(new Date(goToDateValue).getTime() / 1000);
    if (Number.isNaN(targetSec)) return;

    let bestIdx = 0;
    let bestDiff = Math.abs(candles[0].time - targetSec);
    for (let i = 1; i < candles.length; i++) {
      const diff = Math.abs(candles[i].time - targetSec);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }

    const clampedCount = Math.min(Math.max(visibleCount, MIN_VISIBLE), candles.length);
    const maxOffset = Math.max(0, candles.length - clampedCount);
    const desiredEndIdx = bestIdx + Math.floor(clampedCount / 2) + 1;
    const nextOffset = Math.min(Math.max(0, candles.length - desiredEndIdx), maxOffset);

    setPanOffset(nextOffset);
    setHighlightedBarIdx(bestIdx);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedBarIdx(null);
    }, 2000);
    setGoToDateOpen(false);
  };

  const displayCandle = hoveredCandle ?? candles[candles.length - 1];
  const displayChangePct =
    displayCandle && displayCandle.open !== 0
      ? ((displayCandle.close - displayCandle.open) / displayCandle.open) * 100
      : 0;
  const displayIsUp = displayCandle ? displayCandle.close >= displayCandle.open : true;

  return (
    <div ref={containerRef} className="chart-container">
      {displayCandle && (
        <div
          className="chart-ohlc-legend"
          style={{
            position: 'absolute',
            top: 8,
            left: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 11,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            zIndex: 5,
            pointerEvents: 'none',
          }}
        >
          <span className="legend-symbol">{symbol}</span>
          <span>O: {formatPrice(displayCandle.open)}</span>
          <span>H: {formatPrice(displayCandle.high)}</span>
          <span>L: {formatPrice(displayCandle.low)}</span>
          <span>C: {formatPrice(displayCandle.close)}</span>
          <span>Vol: {formatVolume(displayCandle.volume)}</span>
          <span style={{ color: displayIsUp ? '#26a69a' : '#ef5350', fontWeight: 600 }}>
            {displayIsUp ? '+' : ''}
            {displayChangePct.toFixed(2)}%
          </span>
          {activeTool !== 'cursor' && (
            <span className="legend-tool-badge">Tool: {activeTool} (stub)</span>
          )}
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="chart-canvas"
        style={{ cursor: isHoveringPriceAxis ? 'ns-resize' : undefined }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        onAuxClick={(e) => {
          if (e.button === 1) e.preventDefault();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onContextMenu?.(e.clientX, e.clientY, null);
        }}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          isDraggingRef.current = false;
          isYDraggingRef.current = false;
          isMeasuringRef.current = false;
          setIsHoveringPriceAxis(false);
          setCrosshair(null);
          setHoveredCandle(null);
        }}
      />
      {goToDateOpen && (
        <form
          onSubmit={handleGoToDateSubmit}
          style={{
            position: 'absolute',
            right: 78,
            bottom: 68,
            padding: 10,
            borderRadius: 6,
            border: '1px solid #2a2e39',
            backgroundColor: 'rgba(30, 34, 45, 0.96)',
            zIndex: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.45)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#9ca3af' }}>
            <span style={{ fontWeight: 600, color: '#d1d4dc' }}>Go to Date</span>
            <span>Alt+G</span>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              type="datetime-local"
              value={goToDateValue}
              onChange={(e) => setGoToDateValue(e.target.value)}
              autoFocus
              style={{
                backgroundColor: '#131722',
                color: '#d1d4dc',
                border: '1px solid #2a2e39',
                borderRadius: 4,
                padding: '3px 6px',
                fontSize: 11,
                colorScheme: 'dark',
              }}
            />
            <button
              type="submit"
              style={{
                padding: '4px 10px',
                fontSize: 11,
                fontWeight: 600,
                borderRadius: 4,
                border: 'none',
                backgroundColor: '#2962ff',
                color: '#ffffff',
                cursor: 'pointer',
              }}
            >
              Go
            </button>
          </div>
        </form>
      )}
      <div
        style={{
          position: 'absolute',
          right: 78,
          bottom: 32,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          zIndex: 5,
          backgroundColor: 'rgba(30, 34, 45, 0.9)',
          border: '1px solid #2a2e39',
          borderRadius: 6,
          padding: '3px 6px',
        }}
      >
        {panOffset > 0 && (
          <button
            type="button"
            onClick={() => setPanOffset(0)}
            title="Jump to Latest"
            style={{
              padding: '3px 7px',
              fontSize: 11,
              fontWeight: 600,
              borderRadius: 4,
              border: 'none',
              backgroundColor: 'rgba(41, 98, 255, 0.18)',
              color: '#d1d4dc',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <span>&gt;&gt;</span>
            <span>Latest</span>
          </button>
        )}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            borderRadius: 4,
            overflow: 'hidden',
            border: '1px solid #2a2e39',
          }}
        >
          <button
            type="button"
            onClick={() =>
              setLocalChartType((prev) => (prev === 'heikin-ashi' ? null : 'heikin-ashi'))
            }
            title="Heikin-Ashi Candles"
            style={{
              padding: '3px 6px',
              fontSize: 11,
              fontWeight: 500,
              border: 'none',
              cursor: 'pointer',
              backgroundColor: activeChartType === 'heikin-ashi' ? '#2962ff' : 'transparent',
              color: activeChartType === 'heikin-ashi' ? '#ffffff' : '#787b86',
            }}
          >
            HA
          </button>
          <button
            type="button"
            onClick={() =>
              setLocalChartType((prev) => (prev === 'baseline' ? null : 'baseline'))
            }
            title="Baseline Chart"
            style={{
              padding: '3px 6px',
              fontSize: 11,
              fontWeight: 500,
              border: 'none',
              borderLeft: '1px solid #2a2e39',
              cursor: 'pointer',
              backgroundColor: activeChartType === 'baseline' ? '#2962ff' : 'transparent',
              color: activeChartType === 'baseline' ? '#ffffff' : '#787b86',
            }}
          >
            Base
          </button>
        </div>
        <button
          type="button"
          onClick={() => setShowSessionHL((prev) => !prev)}
          title="Session High/Low Reference Lines"
          style={{
            padding: '3px 6px',
            fontSize: 11,
            fontWeight: 500,
            borderRadius: 4,
            border: 'none',
            cursor: 'pointer',
            backgroundColor: showSessionHL ? '#2962ff' : 'transparent',
            color: showSessionHL ? '#ffffff' : '#787b86',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <span>H/L</span>
        </button>
        <button
          type="button"
          onClick={() => setShowPatterns((prev) => !prev)}
          title="Auto Candlestick Pattern Recognition"
          style={{
            padding: '3px 6px',
            fontSize: 11,
            fontWeight: 500,
            borderRadius: 4,
            border: 'none',
            cursor: 'pointer',
            backgroundColor: showPatterns ? '#2962ff' : 'transparent',
            color: showPatterns ? '#ffffff' : '#787b86',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <span>Patterns</span>
        </button>
        <button
          type="button"
          onClick={() => setShowVpvr((prev) => !prev)}
          title="Volume Profile Visible Range (VPVR)"
          style={{
            padding: '3px 6px',
            fontSize: 11,
            fontWeight: 500,
            borderRadius: 4,
            border: 'none',
            cursor: 'pointer',
            backgroundColor: showVpvr ? '#2962ff' : 'transparent',
            color: showVpvr ? '#ffffff' : '#787b86',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <span>VPVR</span>
        </button>
        <button
          type="button"
          onClick={() => setMagnetEnabled((prev) => !prev)}
          title="OHLC Magnet Mode (Hold Ctrl/Cmd)"
          style={{
            padding: '3px 6px',
            fontSize: 11,
            fontWeight: 500,
            borderRadius: 4,
            border: 'none',
            cursor: 'pointer',
            backgroundColor: isMagnetActive ? '#2962ff' : 'transparent',
            color: isMagnetActive ? '#ffffff' : '#787b86',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <span>Magnet</span>
        </button>
        <button
          type="button"
          onClick={openGoToDate}
          title="Go to Date (Alt+G)"
          style={{
            padding: '3px 5px',
            fontSize: 11,
            fontWeight: 500,
            borderRadius: 4,
            border: 'none',
            cursor: 'pointer',
            backgroundColor: goToDateOpen ? '#2962ff' : 'transparent',
            color: goToDateOpen ? '#ffffff' : '#787b86',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
        </button>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            paddingLeft: 4,
            borderLeft: '1px solid #2a2e39',
          }}
        >
          {(
            [
              { key: 'log', label: 'L', title: 'Logarithmic Scale' },
              { key: 'percent', label: '%', title: 'Percentage Scale' },
              { key: 'linear', label: 'A', title: 'Auto / Linear Scale' },
            ] as const
          ).map(({ key, label, title }) => {
            const isActive = scaleMode === key && (key !== 'linear' || yZoomFactor === 1);
            return (
              <button
                key={key}
                type="button"
                title={title}
                onClick={() => {
                  if (key === 'linear') {
                    setScaleMode('linear');
                    setYZoomFactor(1);
                  } else {
                    setScaleMode((prev) => (prev === key ? 'linear' : key));
                  }
                }}
                style={{
                  padding: '2px 5px',
                  fontSize: 10,
                  fontWeight: 600,
                  borderRadius: 3,
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: isActive ? '#2962ff' : 'transparent',
                  color: isActive ? '#ffffff' : '#787b86',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setSettingsOpen((prev) => !prev)}
          title="Chart Appearance Settings"
          style={{
            padding: '2px 6px',
            fontSize: 12,
            lineHeight: 1,
            borderRadius: 4,
            border: 'none',
            borderLeft: '1px solid #2a2e39',
            cursor: 'pointer',
            backgroundColor: settingsOpen ? '#2962ff' : 'transparent',
            color: settingsOpen ? '#ffffff' : '#787b86',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          ⚙
        </button>
        {settingsOpen && (
          <div
            style={{
              position: 'absolute',
              right: 0,
              bottom: 'calc(100% + 8px)',
              width: 220,
              padding: 10,
              borderRadius: 6,
              border: '1px solid #2a2e39',
              backgroundColor: 'rgba(30, 34, 45, 0.96)',
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.45)',
              zIndex: 25,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              fontSize: 11,
              color: '#d1d4dc',
            }}
          >
            <div style={{ fontWeight: 600, color: '#d1d4dc', borderBottom: '1px solid #2a2e39', paddingBottom: 6 }}>
              Chart Appearance
            </div>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
              <span>Bull Candle Color</span>
              <input
                type="color"
                value={chartSettings.bullColor}
                onChange={(e) => setChartSettings((prev) => ({ ...prev, bullColor: e.target.value }))}
                style={{ width: 24, height: 20, padding: 0, border: '1px solid #2a2e39', borderRadius: 3, backgroundColor: 'transparent', cursor: 'pointer' }}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
              <span>Bear Candle Color</span>
              <input
                type="color"
                value={chartSettings.bearColor}
                onChange={(e) => setChartSettings((prev) => ({ ...prev, bearColor: e.target.value }))}
                style={{ width: 24, height: 20, padding: 0, border: '1px solid #2a2e39', borderRadius: 3, backgroundColor: 'transparent', cursor: 'pointer' }}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
              <span>Show Gridlines</span>
              <input
                type="checkbox"
                checked={chartSettings.showGridlines}
                onChange={(e) => setChartSettings((prev) => ({ ...prev, showGridlines: e.target.checked }))}
                style={{ cursor: 'pointer' }}
              />
            </label>
            <button
              type="button"
              onClick={() => setChartSettings(DEFAULT_CHART_SETTINGS)}
              style={{
                marginTop: 2,
                padding: '4px 8px',
                fontSize: 11,
                fontWeight: 500,
                borderRadius: 4,
                border: '1px solid #2a2e39',
                backgroundColor: '#131722',
                color: '#d1d4dc',
                cursor: 'pointer',
              }}
            >
              Reset to Defaults
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
