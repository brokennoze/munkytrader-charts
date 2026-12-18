import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import type { Candle } from '../types/market';
import { renderDrawings, type DrawingObject, type DrawingToolType } from '../stubs/drawings';
import { computeRSI, computeMACD, computeSMA, computeEMA, computeBollinger, computeVWAP, type IndicatorConfig } from '../stubs/indicators';
import { useDraggableDialog } from '../hooks/useDraggableDialog';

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
  oscillatorMode?: string;
  activeOscillators?: Array<'rsi' | 'macd'>;
}

const PADDING = { top: 20, right: 72, bottom: 28, left: 12 };
const MIN_VISIBLE = 15;
const MAX_VISIBLE = 200;

interface ChartSettings {
  bullColor: string;
  bearColor: string;
  showGridlines: boolean;
  showPriceLabel: boolean;
  showCountdownLabel: boolean;
}

const CHART_SETTINGS_STORAGE_KEY = 'chartview_chart_settings_v1';
const MAIN_CHART_RATIO_STORAGE_KEY = 'chartview_main_chart_ratio_v1';
const DEFAULT_MAIN_CHART_RATIO = 0.70;
const MIN_MAIN_CHART_RATIO = 0.40;
const MAX_MAIN_CHART_RATIO = 0.85;

const clampMainChartRatio = (val: number): number =>
  Math.min(MAX_MAIN_CHART_RATIO, Math.max(MIN_MAIN_CHART_RATIO, val));

const DEFAULT_CHART_SETTINGS: ChartSettings = {
  bullColor: '#26a69a',
  bearColor: '#ef5350',
  showGridlines: true,
  showPriceLabel: true,
  showCountdownLabel: true,
};

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function hitTestDrawing(
  x: number,
  y: number,
  drawings: DrawingObject[],
  timeToX: (time: number) => number,
  priceToY: (price: number) => number,
  chartLeft: number,
  chartRight: number,
  chartTop: number,
  chartBottom: number,
): DrawingObject | null {
  const tol = 8;
  for (let i = drawings.length - 1; i >= 0; i--) {
    const d = drawings[i];
    if (!d.points || d.points.length === 0) continue;
    const p0 = d.points[0];
    if (d.type === 'hline') {
      const py = priceToY(p0.price);
      if (x >= chartLeft - tol && x <= chartRight + tol && Math.abs(y - py) <= tol) {
        return d;
      }
    } else if (d.type === 'vline') {
      const px = timeToX(p0.time);
      if (y >= chartTop - tol && y <= chartBottom + tol && Math.abs(x - px) <= tol) {
        return d;
      }
    } else if (d.type === 'text') {
      const px = timeToX(p0.time);
      const py = priceToY(p0.price);
      if (Math.abs(x - px) <= 40 && Math.abs(y - py) <= 16) {
        return d;
      }
    } else if (d.type === 'brush') {
      for (let j = 1; j < d.points.length; j++) {
        const x1 = timeToX(d.points[j - 1].time);
        const y1 = priceToY(d.points[j - 1].price);
        const x2 = timeToX(d.points[j].time);
        const y2 = priceToY(d.points[j].price);
        if (distToSegment(x, y, x1, y1, x2, y2) <= tol) {
          return d;
        }
      }
    } else if (d.points.length >= 2) {
      const p1 = d.points[1];
      const x1 = timeToX(p0.time);
      const y1 = priceToY(p0.price);
      const x2 = timeToX(p1.time);
      const y2 = priceToY(p1.price);
      if (
        d.type === 'trendline' ||
        d.type === 'ray' ||
        d.type === 'arrow' ||
        d.type === 'measure' ||
        d.type === 'channel'
      ) {
        if (distToSegment(x, y, x1, y1, x2, y2) <= tol) {
          return d;
        }
      } else if (d.type === 'rect' || d.type === 'fib' || d.type === 'longpos' || d.type === 'shortpos') {
        const minX = Math.min(x1, x2) - tol;
        const maxX = Math.max(x1, x2) + tol;
        const minY = Math.min(y1, y2) - tol;
        const maxY = Math.max(y1, y2) + tol;
        if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
          return d;
        }
      } else if (d.type === 'circle') {
        const r = Math.hypot(x2 - x1, y2 - y1);
        const dist = Math.hypot(x - x1, y - y1);
        if (dist <= r + tol) {
          return d;
        }
      }
    }
  }
  return null;
}

export const CandlestickChart: React.FC<CandlestickChartProps> = React.memo(({
  symbol,
  candles,
  chartType: propChartType = 'candlestick',
  activeTool,
  drawings = [],
  selectedDrawingId,
  onAddDrawing,
  onUpdateDrawing,
  onSelectDrawing,
  indicators = [],
  alerts = [],
  scriptPlot,
  visibleCount,
  onVisibleCountChange,
  onContextMenu,
  oscillatorMode = 'rsi',
  activeOscillators = ['rsi'],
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
  const [draftDrawing, setDraftDrawing] = useState<DrawingObject | null>(null);
  const crosshairPriceRef = useRef<number | null>(null);
  const [hoveredCandle, setHoveredCandle] = useState<Candle | null>(null);
  const [scaleMode, setScaleMode] = useState<PriceScaleMode>('linear');
  const [yZoomFactor, setYZoomFactor] = useState(1);
  const [oscYZoom, setOscYZoom] = useState<Record<string, number>>({});
  const isOscYDraggingRef = useRef<string | null>(null);
  const [mainChartRatio, setMainChartRatio] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(MAIN_CHART_RATIO_STORAGE_KEY);
      if (saved !== null) {
        const parsed = parseFloat(saved);
        if (!Number.isNaN(parsed)) {
          return clampMainChartRatio(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_MAIN_CHART_RATIO;
  });
  useEffect(() => {
    try {
      localStorage.setItem(MAIN_CHART_RATIO_STORAGE_KEY, String(mainChartRatio));
    } catch {
      // ignore storage errors
    }
  }, [mainChartRatio]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { pos: settingsPos, onDragStart: onSettingsDragStart } = useDraggableDialog('chartview_chart_settings_pos_v1');
  const [chartSettings, setChartSettings] = useState<ChartSettings>(() => {
    try {
      const raw = localStorage.getItem(CHART_SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ChartSettings>;
        return {
          bullColor: typeof parsed.bullColor === 'string' ? parsed.bullColor : DEFAULT_CHART_SETTINGS.bullColor,
          bearColor: typeof parsed.bearColor === 'string' ? parsed.bearColor : DEFAULT_CHART_SETTINGS.bearColor,
          showGridlines: typeof parsed.showGridlines === 'boolean' ? parsed.showGridlines : DEFAULT_CHART_SETTINGS.showGridlines,
          showPriceLabel: typeof parsed.showPriceLabel === 'boolean' ? parsed.showPriceLabel : DEFAULT_CHART_SETTINGS.showPriceLabel,
          showCountdownLabel: typeof parsed.showCountdownLabel === 'boolean' ? parsed.showCountdownLabel : DEFAULT_CHART_SETTINGS.showCountdownLabel,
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
  const [showSessions, setShowSessions] = useState<boolean>(() => {
    try {
      return localStorage.getItem('chartview_show_sessions_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [localChartType, setLocalChartType] = useState<ChartType | null>(null);
  const activeChartType: ChartType = localChartType ?? propChartType;

  useEffect(() => {
    try {
      localStorage.setItem('chartview_show_vpvr_v1', String(showVpvr));
    } catch {
      // ignore storage errors
    }
  }, [showVpvr]);

  useEffect(() => {
    try {
      localStorage.setItem('chartview_show_sessions_v1', String(showSessions));
    } catch {
      // ignore storage errors
    }
  }, [showSessions]);

  const isMagnetActive = magnetEnabled || isCtrlHeld;

  const isDraggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartOffsetRef = useRef(0);
  const isYDraggingRef = useRef(false);
  const yDragStartYRef = useRef(0);
  const yDragStartZoomRef = useRef(1);
  const isMeasuringRef = useRef(false);
  const movingDrawingRef = useRef<{
    id: string;
    startPoint: { time: number; price: number };
    origPoints: Array<{ time: number; price: number }>;
  } | null>(null);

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
    const totalPlotH = size.height - PADDING.top - PADDING.bottom;
    if (chartW <= 0 || totalPlotH <= 0 || candles.length === 0) return;

    const typedScriptPlot = scriptPlot as
      | {
          overlay?: boolean;
          lines?: Array<{ id?: string; color?: string; values: (number | null)[] }>;
          markers?: Array<{ time: number; type: 'buy' | 'sell'; price: number; reason?: string }>;
          hlines?: Array<{ value: number; color?: string; label?: string }>;
        }
      | null
      | undefined;

    const showOsc = activeOscillators.length > 0 && oscillatorMode !== 'off';
    const hasScriptSubPane =
      typedScriptPlot?.overlay === false &&
      ((typedScriptPlot.lines?.length ?? 0) > 0 || (typedScriptPlot.hlines?.length ?? 0) > 0);
    const hasSubPane = showOsc || hasScriptSubPane;
    const chartH = hasSubPane ? Math.round(totalPlotH * mainChartRatio) : totalPlotH;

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

    // Background symbol watermark
    if (symbol) {
      ctx.save();
      ctx.font = 'bold 44px sans-serif';
      ctx.fillStyle = 'rgba(209, 212, 220, 0.045)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(symbol, PADDING.left + chartW / 2, PADDING.top + chartH / 2);
      ctx.restore();
    }

    // Volume histogram overlay (bottom 18% of plot area)
    const step = chartW / visible.length;
    const bodyWidth = Math.max(2, Math.min(18, step * 0.65));

    // Alternating UTC day session shading
    if (showSessions && visible.length > 0) {
      ctx.fillStyle = 'rgba(41, 98, 255, 0.04)';
      let prevDay = new Date(visible[0].time * 1000).getUTCDay();
      let isShaded = false;
      let runStartIdx = 0;
      for (let idx = 1; idx <= visible.length; idx++) {
        const day = idx < visible.length ? new Date(visible[idx].time * 1000).getUTCDay() : -1;
        if (day !== prevDay) {
          if (isShaded) {
            const xStart = PADDING.left + runStartIdx * step;
            const xWidth = (idx - runStartIdx) * step;
            ctx.fillRect(xStart, PADDING.top, xWidth, chartH);
          }
          isShaded = !isShaded;
          runStartIdx = idx;
          prevDay = day;
        }
      }
    }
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

      if (chartSettings.showPriceLabel) {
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
      }

      if (chartSettings.showCountdownLabel) {
        const barIntervalSec =
          sourceCandles.length >= 2
            ? Math.max(1, latestCandle.time - sourceCandles[sourceCandles.length - 2].time)
            : 60;
        const remainingSec = Math.max(0, latestCandle.time + barIntervalSec - Math.floor(Date.now() / 1000));
        const hrs = Math.floor(remainingSec / 3600);
        const mins = Math.floor((remainingSec % 3600) / 60);
        const secs = remainingSec % 60;
        const countdownText =
          hrs > 0
            ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
            : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        const countdownTop = chartSettings.showPriceLabel ? latestY + 11 : latestY - 10;

        ctx.fillStyle = latestColor;
        ctx.fillRect(PADDING.left + chartW + 2, countdownTop, PADDING.right - 4, 18);
        ctx.fillStyle = '#ffffff';
        ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(countdownText, PADDING.left + chartW + 6, countdownTop + 13);
      }
      ctx.restore();
    }

    // Overlay Indicators & Script Plots
    const activeIndicators = (indicators as IndicatorConfig[]).filter((ind) => ind.enabled);
    const isScriptOverlay = typedScriptPlot && typedScriptPlot.overlay !== false;

    if (
      activeIndicators.length > 0 ||
      (isScriptOverlay && ((typedScriptPlot.lines?.length ?? 0) > 0 || (typedScriptPlot.markers?.length ?? 0) > 0))
    ) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(PADDING.left, PADDING.top, chartW, chartH);
      ctx.clip();

      const drawSeries = (values: (number | null)[], offset = 0) => {
        ctx.beginPath();
        let started = false;
        for (let i = startIdx; i < endIdx; i++) {
          const srcIdx = i - offset;
          const val = srcIdx >= 0 && srcIdx < values.length ? values[srcIdx] : null;
          if (val === null || val === undefined || Number.isNaN(val)) {
            started = false;
            continue;
          }
          const x = PADDING.left + (i - startIdx) * step + step / 2;
          const y = priceToY(val);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      };

      for (const ind of activeIndicators) {
        const dash =
          ind.lineStyle === 'dashed' ? [6, 4] : ind.lineStyle === 'dotted' ? [2, 3] : [];
        const offset = ind.offset ?? 0;

        ctx.save();
        ctx.strokeStyle = ind.color;
        ctx.lineWidth = ind.lineWidth ?? 1.5;
        ctx.setLineDash(dash);
        ctx.globalAlpha = ind.opacity ?? 1;

        if (ind.id.startsWith('sma')) {
          drawSeries(computeSMA(candles, ind.period ?? 20, ind.source), offset);
        } else if (ind.id.startsWith('ema')) {
          drawSeries(computeEMA(candles, ind.period ?? 21, ind.source), offset);
        } else if (ind.id.startsWith('bb')) {
          const bb = computeBollinger(candles, ind.period ?? 20, ind.stdDev ?? 2, ind.source);
          drawSeries(bb.upper, offset);
          drawSeries(bb.mid, offset);
          drawSeries(bb.lower, offset);
        } else if (ind.id.startsWith('vwap')) {
          drawSeries(computeVWAP(candles), offset);
        }

        ctx.restore();
      }

      if (isScriptOverlay && typedScriptPlot?.lines) {
        for (const line of typedScriptPlot.lines) {
          if (!line.values || line.values.length === 0) continue;
          ctx.save();
          ctx.strokeStyle = line.color || '#2962ff';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([]);
          drawSeries(line.values, 0);
          ctx.restore();
        }
      }

      if (isScriptOverlay && typedScriptPlot?.markers && typedScriptPlot.markers.length > 0) {
        const timeToVisIdx = new Map<number, number>();
        visible.forEach((c, idx) => timeToVisIdx.set(c.time, idx));
        ctx.font = '700 10px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'center';

        for (const marker of typedScriptPlot.markers) {
          const visIdx = timeToVisIdx.get(marker.time);
          if (visIdx === undefined) continue;
          const x = PADDING.left + visIdx * step + step / 2;
          const y = priceToY(marker.price);
          const isBuy = marker.type === 'buy';
          ctx.fillStyle = isBuy ? '#26a69a' : '#ef5350';

          ctx.beginPath();
          if (isBuy) {
            ctx.moveTo(x, y + 4);
            ctx.lineTo(x - 5, y + 12);
            ctx.lineTo(x + 5, y + 12);
          } else {
            ctx.moveTo(x, y - 4);
            ctx.lineTo(x - 5, y - 12);
            ctx.lineTo(x + 5, y - 12);
          }
          ctx.closePath();
          ctx.fill();
          ctx.fillText(isBuy ? 'B' : 'S', x, isBuy ? y + 23 : y - 15);
        }
      }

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
      ctx.fillText(label, x, PADDING.top + totalPlotH + 18);
    });

    // Drawings overlay
    const timeToX = (time: number): number => {
      let lo = 0;
      let hi = candles.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (candles[mid].time === time) {
          return PADDING.left + (mid - startIdx) * step + step / 2;
        }
        if (candles[mid].time < time) lo = mid + 1;
        else hi = mid - 1;
      }
      if (candles.length >= 2) {
        if (lo === 0) {
          const dt = candles[1].time - candles[0].time || 1;
          const fracIdx = (time - candles[0].time) / dt;
          return PADDING.left + (fracIdx - startIdx) * step + step / 2;
        }
        if (lo >= candles.length) {
          const last = candles.length - 1;
          const dt = candles[last].time - candles[last - 1].time || 1;
          const fracIdx = last + (time - candles[last].time) / dt;
          return PADDING.left + (fracIdx - startIdx) * step + step / 2;
        }
        const t0 = candles[lo - 1].time;
        const t1 = candles[lo].time;
        const frac = t1 !== t0 ? (time - t0) / (t1 - t0) : 0;
        const fracIdx = lo - 1 + frac;
        return PADDING.left + (fracIdx - startIdx) * step + step / 2;
      }
      return PADDING.left + (0 - startIdx) * step + step / 2;
    };

    renderDrawings(
      ctx,
      [...drawings, ...(draftDrawing ? [draftDrawing] : [])],
      {
        timeToX,
        priceToY,
        formatPrice,
        chartLeft: PADDING.left,
        chartRight: PADDING.left + chartW,
        chartTop: PADDING.top,
        chartBottom: PADDING.top + chartH,
      },
      selectedDrawingId
    );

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
      crosshairPriceRef.current = hoverVal;
      ctx.fillStyle = '#2a2e39';
      ctx.fillRect(PADDING.left + chartW + 2, drawY - 10, 66, 20);
      ctx.fillStyle = '#d1d4dc';
      ctx.textAlign = 'left';
      ctx.fillText(formatAxisVal(hoverVal), PADDING.left + chartW + 8, drawY + 4);
    } else {
      crosshairPriceRef.current = null;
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

        // Compact H / L pill badge on right price axis
        ctx.setLineDash([]);
        const badgeX = PADDING.left + chartW + 2;
        const badgeY = ly - 9;
        const badgeW = PADDING.right - 4;
        const badgeH = 18;
        ctx.fillStyle = lvl.color;
        ctx.beginPath();
        ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 9);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(
          `${lvl.label} ${formatAxisVal(lvl.price)}`,
          badgeX + 6,
          ly + 3.5
        );
        ctx.restore();
      }
    }

    // Script Sub-Pane (overlay === false)
    if (hasScriptSubPane && typedScriptPlot) {
      const totalSubH = totalPlotH - chartH;
      const paneSlotH = totalSubH / ((showOsc ? activeOscillators.length : 0) + 1);
      const paneIdx = showOsc ? activeOscillators.length : 0;
      const subTop = PADDING.top + chartH + paneIdx * paneSlotH + 6;
      const subH = paneSlotH - 6;

      if (subH > 10) {
        ctx.save();
        // Crisp horizontal divider
        ctx.strokeStyle = '#2a2e39';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(PADDING.left, subTop - 3);
        ctx.lineTo(PADDING.left + chartW, subTop - 3);
        ctx.stroke();

        let sMin = Infinity;
        let sMax = -Infinity;
        if (typedScriptPlot.lines) {
          for (const line of typedScriptPlot.lines) {
            if (!line.values) continue;
            for (let i = startIdx; i < endIdx; i++) {
              const v = i >= 0 && i < line.values.length ? line.values[i] : null;
              if (v !== null && v !== undefined && Number.isFinite(v)) {
                if (v < sMin) sMin = v;
                if (v > sMax) sMax = v;
              }
            }
          }
        }
        if (typedScriptPlot.hlines) {
          for (const hline of typedScriptPlot.hlines) {
            if (Number.isFinite(hline.value)) {
              if (hline.value < sMin) sMin = hline.value;
              if (hline.value > sMax) sMax = hline.value;
            }
          }
        }
        if (!Number.isFinite(sMin) || !Number.isFinite(sMax)) {
          sMin = 0;
          sMax = 1;
        } else if (sMin === sMax) {
          sMin -= 1;
          sMax += 1;
        }
        const rawRange = sMax - sMin;
        const pad = rawRange * 0.05;
        const scaledMin = sMin - pad;
        const scaledMax = sMax + pad;
        const sRange = scaledMax - scaledMin || 1;
        const valToY = (v: number) => subTop + ((scaledMax - v) / sRange) * subH;

        ctx.save();
        ctx.beginPath();
        ctx.rect(PADDING.left, subTop, chartW, subH);
        ctx.clip();

        if (typedScriptPlot.hlines) {
          for (const hline of typedScriptPlot.hlines) {
            if (!Number.isFinite(hline.value)) continue;
            const y = valToY(hline.value);
            ctx.strokeStyle = hline.color || 'rgba(120, 123, 134, 0.5)';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(PADDING.left, y);
            ctx.lineTo(PADDING.left + chartW, y);
            ctx.stroke();
          }
          ctx.setLineDash([]);
        }

        if (typedScriptPlot.lines) {
          for (const line of typedScriptPlot.lines) {
            if (!line.values || line.values.length === 0) continue;
            ctx.strokeStyle = line.color || '#2962ff';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            let started = false;
            for (let i = startIdx; i < endIdx; i++) {
              const v = i >= 0 && i < line.values.length ? line.values[i] : null;
              if (v === null || v === undefined || !Number.isFinite(v)) {
                started = false;
                continue;
              }
              const x = PADDING.left + (i - startIdx) * step + step / 2;
              const y = valToY(v);
              if (!started) {
                ctx.moveTo(x, y);
                started = true;
              } else {
                ctx.lineTo(x, y);
              }
            }
            ctx.stroke();
          }
        }

        ctx.restore();

        // Right-axis labels
        ctx.fillStyle = '#787b86';
        ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(scaledMax.toFixed(2), PADDING.left + chartW + 8, subTop + 10);
        const midVal = (scaledMax + scaledMin) / 2;
        ctx.fillText(midVal.toFixed(2), PADDING.left + chartW + 8, subTop + subH / 2 + 3);
        ctx.fillText(scaledMin.toFixed(2), PADDING.left + chartW + 8, subTop + subH - 2);

        if (
          crosshair &&
          crosshair.x >= PADDING.left &&
          crosshair.x <= PADDING.left + chartW &&
          crosshair.y >= subTop &&
          crosshair.y <= subTop + subH
        ) {
          const hoverVal = scaledMax - ((crosshair.y - subTop) / subH) * sRange;
          ctx.fillStyle = '#2a2e39';
          ctx.fillRect(PADDING.left + chartW + 2, crosshair.y - 10, 66, 20);
          ctx.fillStyle = '#d1d4dc';
          ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(hoverVal.toFixed(2), PADDING.left + chartW + 8, crosshair.y + 4);
        }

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

    // Visual Alert Lines
    const typedAlerts = (Array.isArray(alerts) ? alerts : []) as Array<{
      id: string;
      symbol: string;
      price: number;
      condition: string;
      triggered?: boolean;
    }>;
    for (const alert of typedAlerts) {
      if (!alert || alert.triggered || alert.symbol !== symbol || typeof alert.price !== 'number') {
        continue;
      }
      const ay = priceToY(alert.price);
      if (ay < PADDING.top || ay > PADDING.top + chartH) continue;

      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(PADDING.left, ay);
      ctx.lineTo(PADDING.left + chartW, ay);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(PADDING.left + chartW + 2, ay - 10, PADDING.right - 4, 20);
      ctx.fillStyle = '#ffffff';
      ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        `🔔 ${formatAxisVal(alert.price)}`,
        PADDING.left + chartW + 6,
        ay + 4
      );
      ctx.restore();
    }

    // Oscillator Sub-Pane(s) (RSI / MACD)
    const subPaneCount = (showOsc ? activeOscillators.length : 0) + (hasScriptSubPane ? 1 : 0);
    if (showOsc) {
      const totalOscH = totalPlotH - chartH;
      const paneSlotH = totalOscH / subPaneCount;
      for (let paneIdx = 0; paneIdx < activeOscillators.length; paneIdx++) {
        const oscType = activeOscillators[paneIdx];
        const oscTop = PADDING.top + chartH + paneIdx * paneSlotH + 6;
        const oscH = paneSlotH - 6;
        if (oscH <= 10) continue;
        const zoom = oscYZoom[oscType] ?? 1;

        ctx.save();
        // Crisp horizontal divider
        ctx.strokeStyle = '#2a2e39';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(PADDING.left, oscTop - 3);
        ctx.lineTo(PADDING.left + chartW, oscTop - 3);
        ctx.stroke();

        if (oscType === 'macd') {
          const { macd, signal, histogram } = computeMACD(candles, 12, 26, 9);
          const visMacd = macd.slice(startIdx, endIdx);
          const visSignal = signal.slice(startIdx, endIdx);
          const visHist = histogram.slice(startIdx, endIdx);

          let oMin = 0;
          let oMax = 0;
          for (let i = 0; i < visMacd.length; i++) {
            const m = visMacd[i];
            const s = visSignal[i];
            const h = visHist[i];
            if (m !== null) {
              if (m < oMin) oMin = m;
              if (m > oMax) oMax = m;
            }
            if (s !== null) {
              if (s < oMin) oMin = s;
              if (s > oMax) oMax = s;
            }
            if (h !== null) {
              if (h < oMin) oMin = h;
              if (h > oMax) oMax = h;
            }
          }
          const scaledMax = oMax / zoom;
          const scaledMin = oMin / zoom;
          const oRange = scaledMax - scaledMin || 1;
          const macdToY = (v: number) => oscTop + ((scaledMax - v) / oRange) * oscH;

          ctx.save();
          ctx.beginPath();
          ctx.rect(PADDING.left, oscTop, chartW, oscH);
          ctx.clip();

          // Zero line
          const zeroY = macdToY(0);
          ctx.strokeStyle = 'rgba(120, 123, 134, 0.35)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(PADDING.left, zeroY);
          ctx.lineTo(PADDING.left + chartW, zeroY);
          ctx.stroke();
          ctx.setLineDash([]);

          // Histogram bars
          const barW = Math.max(1, step * 0.6);
          for (let i = 0; i < visHist.length; i++) {
            const h = visHist[i];
            if (h === null) continue;
            const x = PADDING.left + i * step + step / 2 - barW / 2;
            const y = macdToY(h);
            ctx.fillStyle = h >= 0 ? 'rgba(38, 166, 154, 0.6)' : 'rgba(239, 83, 80, 0.6)';
            ctx.fillRect(x, Math.min(y, zeroY), barW, Math.max(1, Math.abs(y - zeroY)));
          }

          // MACD line
          ctx.strokeStyle = '#2962ff';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          let started = false;
          for (let i = 0; i < visMacd.length; i++) {
            const m = visMacd[i];
            if (m === null) continue;
            const x = PADDING.left + i * step + step / 2;
            const y = macdToY(m);
            if (!started) {
              ctx.moveTo(x, y);
              started = true;
            } else {
              ctx.lineTo(x, y);
            }
          }
          ctx.stroke();

          // Signal line
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          started = false;
          for (let i = 0; i < visSignal.length; i++) {
            const s = visSignal[i];
            if (s === null) continue;
            const x = PADDING.left + i * step + step / 2;
            const y = macdToY(s);
            if (!started) {
              ctx.moveTo(x, y);
              started = true;
            } else {
              ctx.lineTo(x, y);
            }
          }
          ctx.stroke();
          ctx.restore();

          // Right-axis labels
          ctx.fillStyle = '#787b86';
          ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(scaledMax.toFixed(2), PADDING.left + chartW + 8, oscTop + 10);
          ctx.fillText('0.00', PADDING.left + chartW + 8, zeroY + 3);
          ctx.fillText(scaledMin.toFixed(2), PADDING.left + chartW + 8, oscTop + oscH - 2);
          ctx.fillText('MACD (12, 26, 9)', PADDING.left + 6, oscTop + 12);

          if (
            crosshair &&
            crosshair.x >= PADDING.left &&
            crosshair.x <= PADDING.left + chartW &&
            crosshair.y >= oscTop &&
            crosshair.y <= oscTop + oscH
          ) {
            const hoverOscVal = scaledMax - ((crosshair.y - oscTop) / oscH) * oRange;
            ctx.fillStyle = '#2a2e39';
            ctx.fillRect(PADDING.left + chartW + 2, crosshair.y - 10, 66, 20);
            ctx.fillStyle = '#d1d4dc';
            ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(hoverOscVal.toFixed(2), PADDING.left + chartW + 8, crosshair.y + 4);
          }
        } else {
          // RSI (default)
          const rsiValues = computeRSI(candles, 14);
          const rsiSma: (number | null)[] = new Array(candles.length).fill(null);
          for (let i = 0; i < rsiValues.length; i++) {
            if (i < 13) continue;
            let sum = 0;
            let count = 0;
            for (let j = i - 13; j <= i; j++) {
              if (rsiValues[j] !== null) {
                sum += rsiValues[j]!;
                count++;
              }
            }
            if (count === 14) {
              rsiSma[i] = sum / 14;
            }
          }

          const visRsi = rsiValues.slice(startIdx, endIdx);
          const visRsiSma = rsiSma.slice(startIdx, endIdx);
          const rsiHalf = 50 / zoom;
          const rsiMin = 50 - rsiHalf;
          const rsiMax = 50 + rsiHalf;
          const rsiRange = rsiMax - rsiMin;
          const rsiToY = (v: number) => oscTop + ((rsiMax - v) / rsiRange) * oscH;

          ctx.save();
          ctx.beginPath();
          ctx.rect(PADDING.left, oscTop, chartW, oscH);
          ctx.clip();

          const y70 = rsiToY(70);
          const y30 = rsiToY(30);

          // Shade 30-70 band
          ctx.fillStyle = 'rgba(126, 87, 194, 0.08)';
          ctx.fillRect(PADDING.left, y70, chartW, y30 - y70);

          // Dashed 70 and 30 reference lines
          ctx.strokeStyle = 'rgba(120, 123, 134, 0.4)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(PADDING.left, y70);
          ctx.lineTo(PADDING.left + chartW, y70);
          ctx.moveTo(PADDING.left, y30);
          ctx.lineTo(PADDING.left + chartW, y30);
          ctx.stroke();
          ctx.setLineDash([]);

          // Purple RSI line
          ctx.strokeStyle = '#7e57c2';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          let started = false;
          for (let i = 0; i < visRsi.length; i++) {
            const v = visRsi[i];
            if (v === null) continue;
            const x = PADDING.left + i * step + step / 2;
            const y = rsiToY(v);
            if (!started) {
              ctx.moveTo(x, y);
              started = true;
            } else {
              ctx.lineTo(x, y);
            }
          }
          ctx.stroke();

          // Yellow SMA(14) line
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          started = false;
          for (let i = 0; i < visRsiSma.length; i++) {
            const v = visRsiSma[i];
            if (v === null) continue;
            const x = PADDING.left + i * step + step / 2;
            const y = rsiToY(v);
            if (!started) {
              ctx.moveTo(x, y);
              started = true;
            } else {
              ctx.lineTo(x, y);
            }
          }
          ctx.stroke();
          ctx.restore();

          // Right-axis labels
          ctx.fillStyle = '#787b86';
          ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'left';
          for (const lvl of [80, 60, 40, 20]) {
            const ly = rsiToY(lvl);
            if (ly >= oscTop + 6 && ly <= oscTop + oscH - 2) {
              ctx.fillText(`${lvl}.00`, PADDING.left + chartW + 8, ly + 3);
            }
          }
          ctx.fillText('RSI (14)', PADDING.left + 6, oscTop + 12);

          if (
            crosshair &&
            crosshair.x >= PADDING.left &&
            crosshair.x <= PADDING.left + chartW &&
            crosshair.y >= oscTop &&
            crosshair.y <= oscTop + oscH
          ) {
            const hoverOscVal = rsiMax - ((crosshair.y - oscTop) / oscH) * rsiRange;
            ctx.fillStyle = '#2a2e39';
            ctx.fillRect(PADDING.left + chartW + 2, crosshair.y - 10, 66, 20);
            ctx.fillStyle = '#d1d4dc';
            ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(hoverOscVal.toFixed(2), PADDING.left + chartW + 8, crosshair.y + 4);
          }
        }
        ctx.restore();
      }
    }

    // Script Sub-Pane (overlay === false)
    if (hasScriptSubPane && typedScriptPlot) {
      const totalSubH = totalPlotH - chartH;
      const paneSlotH = totalSubH / ((showOsc ? activeOscillators.length : 0) + 1);
      const paneIdx = showOsc ? activeOscillators.length : 0;
      const subTop = PADDING.top + chartH + paneIdx * paneSlotH + 6;
      const subH = paneSlotH - 6;

      if (subH > 10) {
        ctx.save();
        // Crisp horizontal divider
        ctx.strokeStyle = '#2a2e39';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(PADDING.left, subTop - 3);
        ctx.lineTo(PADDING.left + chartW, subTop - 3);
        ctx.stroke();

        let sMin = Infinity;
        let sMax = -Infinity;
        if (typedScriptPlot.lines) {
          for (const line of typedScriptPlot.lines) {
            if (!line.values) continue;
            for (let i = startIdx; i < endIdx; i++) {
              const v = i >= 0 && i < line.values.length ? line.values[i] : null;
              if (v !== null && v !== undefined && Number.isFinite(v)) {
                if (v < sMin) sMin = v;
                if (v > sMax) sMax = v;
              }
            }
          }
        }
        if (typedScriptPlot.hlines) {
          for (const hline of typedScriptPlot.hlines) {
            if (Number.isFinite(hline.value)) {
              if (hline.value < sMin) sMin = hline.value;
              if (hline.value > sMax) sMax = hline.value;
            }
          }
        }
        if (!Number.isFinite(sMin) || !Number.isFinite(sMax)) {
          sMin = 0;
          sMax = 1;
        } else if (sMin === sMax) {
          sMin -= 1;
          sMax += 1;
        }
        const rawRange = sMax - sMin;
        const pad = rawRange * 0.05;
        const scaledMin = sMin - pad;
        const scaledMax = sMax + pad;
        const sRange = scaledMax - scaledMin || 1;
        const valToY = (v: number) => subTop + ((scaledMax - v) / sRange) * subH;

        ctx.save();
        ctx.beginPath();
        ctx.rect(PADDING.left, subTop, chartW, subH);
        ctx.clip();

        if (typedScriptPlot.hlines) {
          for (const hline of typedScriptPlot.hlines) {
            if (!Number.isFinite(hline.value)) continue;
            const y = valToY(hline.value);
            ctx.strokeStyle = hline.color || 'rgba(120, 123, 134, 0.5)';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(PADDING.left, y);
            ctx.lineTo(PADDING.left + chartW, y);
            ctx.stroke();
          }
          ctx.setLineDash([]);
        }

        if (typedScriptPlot.lines) {
          for (const line of typedScriptPlot.lines) {
            if (!line.values || line.values.length === 0) continue;
            ctx.strokeStyle = line.color || '#2962ff';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            let started = false;
            for (let i = startIdx; i < endIdx; i++) {
              const v = i >= 0 && i < line.values.length ? line.values[i] : null;
              if (v === null || v === undefined || !Number.isFinite(v)) {
                started = false;
                continue;
              }
              const x = PADDING.left + (i - startIdx) * step + step / 2;
              const y = valToY(v);
              if (!started) {
                ctx.moveTo(x, y);
                started = true;
              } else {
                ctx.lineTo(x, y);
              }
            }
            ctx.stroke();
          }
        }

        ctx.restore();

        // Right-axis labels
        ctx.fillStyle = '#787b86';
        ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(scaledMax.toFixed(2), PADDING.left + chartW + 8, subTop + 10);
        const midVal = (scaledMax + scaledMin) / 2;
        ctx.fillText(midVal.toFixed(2), PADDING.left + chartW + 8, subTop + subH / 2 + 3);
        ctx.fillText(scaledMin.toFixed(2), PADDING.left + chartW + 8, subTop + subH - 2);

        if (
          crosshair &&
          crosshair.x >= PADDING.left &&
          crosshair.x <= PADDING.left + chartW &&
          crosshair.y >= subTop &&
          crosshair.y <= subTop + subH
        ) {
          const hoverVal = scaledMax - ((crosshair.y - subTop) / subH) * sRange;
          ctx.fillStyle = '#2a2e39';
          ctx.fillRect(PADDING.left + chartW + 2, crosshair.y - 10, 66, 20);
          ctx.fillStyle = '#d1d4dc';
          ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(hoverVal.toFixed(2), PADDING.left + chartW + 8, crosshair.y + 4);
        }

        ctx.restore();
      }
    }
  }, [candles, heikinAshiCandles, size, visibleCount, panOffset, crosshair, drawings, selectedDrawingId, draftDrawing, indicators, alerts, scriptPlot, symbol, formatPrice, highlightedBarIdx, scaleMode, yZoomFactor, oscYZoom, isMagnetActive, measureRange, showVpvr, showPatterns, showSessionHL, showSessions, activeChartType, chartSettings, oscillatorMode, activeOscillators, mainChartRatio]);

  const getSubPaneAtY = useCallback(
    (y: number): { oscType: string; subTop: number; subH: number } | null => {
      const showOsc = activeOscillators.length > 0 && oscillatorMode !== 'off';
      if (!showOsc) return null;
      const totalPlotH = size.height - PADDING.top - PADDING.bottom;
      if (totalPlotH <= 0) return null;
      const chartH = Math.round(totalPlotH * mainChartRatio);
      const totalOscH = totalPlotH - chartH;
      const paneSlotH = totalOscH / activeOscillators.length;
      for (let paneIdx = 0; paneIdx < activeOscillators.length; paneIdx++) {
        const subTop = PADDING.top + chartH + paneIdx * paneSlotH + 6;
        const subH = paneSlotH - 6;
        if (subH > 10 && y >= subTop && y <= subTop + subH) {
          return { oscType: activeOscillators[paneIdx], subTop, subH };
        }
      }
      return null;
    },
    [activeOscillators, oscillatorMode, size.height, mainChartRatio]
  );

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x >= size.width - PADDING.right) {
      const subPane = getSubPaneAtY(y);
      if (subPane) {
        const factor = e.deltaY > 0 ? 0.9 : 1.1;
        setOscYZoom((prev) => {
          const cur = prev[subPane.oscType] ?? 1;
          return {
            ...prev,
            [subPane.oscType]: Math.min(4, Math.max(0.25, cur * factor)),
          };
        });
        return;
      }
    }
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

  const runDrawingHitTest = useCallback(
    (x: number, y: number): DrawingObject | null => {
      if (!drawings || drawings.length === 0 || candles.length === 0) return null;
      const chartW = size.width - PADDING.left - PADDING.right;
      const chartH = size.height - PADDING.top - PADDING.bottom;
      if (chartW <= 0 || chartH <= 0) return null;

      const clampedCount = Math.min(Math.max(visibleCount, MIN_VISIBLE), candles.length);
      const maxOffset = Math.max(0, candles.length - clampedCount);
      const safeOffset = Math.min(Math.max(0, panOffset), maxOffset);
      const endIdx = candles.length - safeOffset;
      const startIdx = Math.max(0, endIdx - clampedCount);
      const visible = heikinAshiCandles.slice(startIdx, endIdx);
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

      const priceToY = (p: number) =>
        PADDING.top + ((maxVal - toScaleValue(p)) / valRange) * chartH;

      const step = chartW / Math.max(visible.length, 1);
      const timeToX = (time: number): number => {
        let lo = 0;
        let hi = candles.length - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (candles[mid].time === time) {
            return PADDING.left + (mid - startIdx) * step + step / 2;
          }
          if (candles[mid].time < time) lo = mid + 1;
          else hi = mid - 1;
        }
        if (candles.length >= 2) {
          if (lo === 0) {
            const dt = candles[1].time - candles[0].time || 1;
            const fracIdx = (time - candles[0].time) / dt;
            return PADDING.left + (fracIdx - startIdx) * step + step / 2;
          }
          if (lo >= candles.length) {
            const last = candles.length - 1;
            const dt = candles[last].time - candles[last - 1].time || 1;
            const fracIdx = last + (time - candles[last].time) / dt;
            return PADDING.left + (fracIdx - startIdx) * step + step / 2;
          }
          const t0 = candles[lo - 1].time;
          const t1 = candles[lo].time;
          const frac = (time - t0) / (t1 - t0 || 1);
          return PADDING.left + (lo - 1 + frac - startIdx) * step + step / 2;
        }
        return PADDING.left;
      };

      return hitTestDrawing(
        x,
        y,
        drawings,
        timeToX,
        priceToY,
        PADDING.left,
        PADDING.left + chartW,
        PADDING.top,
        PADDING.top + chartH,
      );
    },
    [drawings, candles, heikinAshiCandles, size, visibleCount, panOffset, scaleMode, yZoomFactor],
  );

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    if (e.button === 1) {
      e.preventDefault();
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (e.button === 0 && x >= size.width - PADDING.right) {
      const subPane = getSubPaneAtY(y);
      if (subPane) {
        isOscYDraggingRef.current = subPane.oscType;
        yDragStartYRef.current = e.clientY;
        yDragStartZoomRef.current = oscYZoom[subPane.oscType] ?? 1;
        return;
      }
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
    const chartH = size.height - PADDING.top - PADDING.bottom;
    if (
      e.button === 0 &&
      activeTool !== 'cursor' &&
      x < size.width - PADDING.right &&
      y >= PADDING.top &&
      y <= PADDING.top + chartH
    ) {
      const pt = getChartPoint(x, y);
      const time = pt ? candles[pt.barIdx]?.time : undefined;
      if (pt && time !== undefined) {
        const id = `drw-${Date.now()}`;
        if (activeTool === 'hline' || activeTool === 'vline' || activeTool === 'text') {
          onAddDrawing?.({
            id,
            type: activeTool,
            points: [{ time, price: pt.price }],
            color: '#2962ff',
            lineWidth: 2,
            ...(activeTool === 'text' ? { label: 'Note' } : {}),
          });
          onSelectDrawing?.(id);
        } else {
          setDraftDrawing({
            id,
            type: activeTool,
            points: [
              { time, price: pt.price },
              { time, price: pt.price },
            ],
            color: '#2962ff',
            lineWidth: 2,
          });
        }
        return;
      }
    }
    if (e.button === 0 && activeTool === 'cursor') {
      const hit = runDrawingHitTest(x, y);
      if (hit) {
        onSelectDrawing?.(hit.id);
        if (!hit.locked) {
          const pt = getChartPoint(x, y);
          const time = pt ? candles[pt.barIdx]?.time : undefined;
          if (pt && time !== undefined) {
            movingDrawingRef.current = {
              id: hit.id,
              startPoint: { time, price: pt.price },
              origPoints: hit.points.map((p) => ({ ...p })),
            };
          }
        }
        return;
      }
      onSelectDrawing?.(null);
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

    if (isOscYDraggingRef.current) {
      const oscType = isOscYDraggingRef.current;
      const dy = e.clientY - yDragStartYRef.current;
      const factor = Math.exp(-dy * 0.008);
      const nextZoom = Math.min(4, Math.max(0.25, yDragStartZoomRef.current * factor));
      setOscYZoom((prev) => ({ ...prev, [oscType]: nextZoom }));
      return;
    }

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

    if (movingDrawingRef.current) {
      const pt = getChartPoint(x, y);
      const time = pt ? candles[pt.barIdx]?.time : undefined;
      if (pt && time !== undefined) {
        const { id, startPoint, origPoints } = movingDrawingRef.current;
        const targetDrawing = drawings.find((d) => d.id === id);
        if (targetDrawing) {
          const dTime = time - startPoint.time;
          const dPrice = pt.price - startPoint.price;
          onUpdateDrawing?.({
            ...targetDrawing,
            points: origPoints.map((p) => ({
              time: p.time + dTime,
              price: p.price + dPrice,
            })),
          });
        }
      }
      return;
    }

    if (draftDrawing) {
      const pt = getChartPoint(x, y);
      const time = pt ? candles[pt.barIdx]?.time : undefined;
      if (pt && time !== undefined) {
        setDraftDrawing((prev) => {
          if (!prev) return null;
          if (prev.type === 'brush') {
            return {
              ...prev,
              points: [...prev.points, { time, price: pt.price }],
            };
          }
          return {
            ...prev,
            points: [prev.points[0], { time, price: pt.price }],
          };
        });
      }
      return;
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

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (movingDrawingRef.current) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const pt = getChartPoint(x, y);
      const time = pt ? candles[pt.barIdx]?.time : undefined;
      if (pt && time !== undefined) {
        const { id, startPoint, origPoints } = movingDrawingRef.current;
        const targetDrawing = drawings.find((d) => d.id === id);
        if (targetDrawing) {
          const dTime = time - startPoint.time;
          const dPrice = pt.price - startPoint.price;
          onUpdateDrawing?.({
            ...targetDrawing,
            points: origPoints.map((p) => ({
              time: p.time + dTime,
              price: p.price + dPrice,
            })),
          });
        }
      }
      return;
    }

    if (draftDrawing) {
      onAddDrawing?.(draftDrawing);
      onSelectDrawing?.(draftDrawing.id);
      setDraftDrawing(null);
    }
    isDraggingRef.current = false;
    isYDraggingRef.current = false;
    isOscYDraggingRef.current = null;
    isMeasuringRef.current = false;
    movingDrawingRef.current = null;
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (y >= size.height - PADDING.bottom) {
      setPanOffset(0);
      onVisibleCountChange(60);
      return;
    }
    if (x >= size.width - PADDING.right) {
      const subPane = getSubPaneAtY(y);
      if (subPane) {
        setOscYZoom((prev) => ({ ...prev, [subPane.oscType]: 1 }));
        return;
      }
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
      } else if (e.altKey && e.key.toLowerCase() === 'c') {
        const price = crosshairPriceRef.current ?? candles[candles.length - 1]?.close;
        if (price !== undefined && price !== null) {
          e.preventDefault();
          navigator.clipboard?.writeText(String(price));
        }
      } else if (e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setShowSessions(v => !v);
      } else if (e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setShowVpvr(v => !v);
      } else if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setShowPatterns(v => !v);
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
  }, [openGoToDate, goToDateOpen, candles]);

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
  const latestClose = candles[candles.length - 1]?.close;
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
      {latestClose !== undefined && (
        <div
          style={{
            position: 'absolute',
            top: 28,
            left: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            zIndex: 5,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          }}
        >
          <button
            type="button"
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent('chartview:quick-order', {
                  detail: { symbol, side: 'SHORT', price: latestClose },
                })
              );
            }}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              padding: '3px 8px',
              background: 'rgba(239, 83, 80, 0.12)',
              border: '1px solid #ef5350',
              borderRadius: 4,
              color: '#ef5350',
              cursor: 'pointer',
              lineHeight: 1.15,
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 700 }}>{formatPrice(latestClose)}</span>
            <span style={{ fontSize: 9, fontWeight: 600, letterSpacing: '0.04em' }}>SELL</span>
          </button>
          <span style={{ fontSize: 10, color: '#787b86', fontWeight: 600 }}>0.00</span>
          <button
            type="button"
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent('chartview:quick-order', {
                  detail: { symbol, side: 'LONG', price: latestClose },
                })
              );
            }}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              padding: '3px 8px',
              background: 'rgba(41, 98, 255, 0.12)',
              border: '1px solid #2962ff',
              borderRadius: 4,
              color: '#2962ff',
              cursor: 'pointer',
              lineHeight: 1.15,
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 700 }}>{formatPrice(latestClose)}</span>
            <span style={{ fontSize: 9, fontWeight: 600, letterSpacing: '0.04em' }}>BUY</span>
          </button>
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="chart-canvas"
        style={{
          cursor:
            isHoveringPriceAxis || (crosshair !== null && crosshair.x >= size.width - PADDING.right)
              ? 'ns-resize'
              : crosshair !== null && crosshair.y >= size.height - PADDING.bottom && crosshair.x < size.width - PADDING.right
                ? 'ew-resize'
                : undefined,
        }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        onAuxClick={(e) => {
          if (e.button === 1) e.preventDefault();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          const hit = runDrawingHitTest(x, y);
          if (hit?.id) {
            onSelectDrawing?.(hit.id);
          }
          const hitId = hit?.id ?? selectedDrawingId ?? null;
          onContextMenu?.(e.clientX, e.clientY, hitId);
        }}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={(e) => {
          isDraggingRef.current = false;
          isYDraggingRef.current = false;
          isMeasuringRef.current = false;
          setIsHoveringPriceAxis(false);
          if ((e.relatedTarget as HTMLElement | null)?.dataset?.quickAlert !== 'true') {
            setCrosshair(null);
            setHoveredCandle(null);
          }
        }}
      />
      {activeOscillators.length > 0 && oscillatorMode !== 'off' && (
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const totalPlotH = size.height - PADDING.top - PADDING.bottom;
            if (totalPlotH <= 0) return;
            const handleMouseMove = (moveEvent: MouseEvent) => {
              const rect = containerRef.current?.getBoundingClientRect();
              if (!rect) return;
              const relY = moveEvent.clientY - rect.top - PADDING.top;
              setMainChartRatio(clampMainChartRatio(relY / totalPlotH));
            };
            const handleMouseUp = () => {
              window.removeEventListener('mousemove', handleMouseMove);
              window.removeEventListener('mouseup', handleMouseUp);
            };
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
          }}
          style={{
            position: 'absolute',
            top:
              PADDING.top +
              Math.round((size.height - PADDING.top - PADDING.bottom) * mainChartRatio) -
              3,
            left: PADDING.left,
            right: PADDING.right,
            height: 6,
            cursor: 'ns-resize',
            zIndex: 15,
          }}
        />
      )}
      {crosshair !== null &&
        crosshair.x >= PADDING.left &&
        crosshair.x <= size.width - PADDING.right &&
        crosshair.y >= PADDING.top &&
        crosshair.y <= size.height - PADDING.bottom && (
          <button
            type="button"
            data-quick-alert="true"
            title="Add price alert"
            onClick={(e) => {
              e.stopPropagation();
              const price = crosshairPriceRef.current;
              if (price !== null) {
                window.dispatchEvent(
                  new CustomEvent('chartview:quick-alert', { detail: { symbol, price } })
                );
              }
            }}
            onMouseLeave={(e) => {
              if ((e.relatedTarget as HTMLElement | null)?.tagName !== 'CANVAS') {
                setCrosshair(null);
                setHoveredCandle(null);
              }
            }}
            style={{
              position: 'absolute',
              top: crosshair.y - 10,
              right: PADDING.right + 2,
              width: 20,
              height: 20,
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#2962ff',
              color: '#ffffff',
              border: 'none',
              borderRadius: 3,
              fontSize: 14,
              fontWeight: 600,
              lineHeight: 1,
              cursor: 'pointer',
              zIndex: 15,
            }}
          >
            +
          </button>
        )}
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
        }}
      >
        {panOffset > 0 && (
          <button
            type="button"
            onClick={() => setPanOffset(0)}
            title="Jump to Latest"
            style={{
              height: 26,
              padding: '0 8px',
              fontSize: 11,
              fontWeight: 600,
              borderRadius: 4,
              border: '1px solid #2a2e39',
              backgroundColor: 'rgba(30, 34, 45, 0.92)',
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
        <button
          type="button"
          onClick={() => setSettingsOpen((prev) => !prev)}
          title="Chart Settings"
          style={{
            width: 26,
            height: 26,
            padding: 0,
            fontSize: 13,
            lineHeight: 1,
            borderRadius: 4,
            border: '1px solid #2a2e39',
            cursor: 'pointer',
            backgroundColor: settingsOpen ? '#2962ff' : 'rgba(30, 34, 45, 0.92)',
            color: settingsOpen ? '#ffffff' : '#787b86',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          ⚙
        </button>
      </div>
      {settingsOpen && (
        <div
          onClick={() => setSettingsOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.55)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(92vw, 440px)',
              maxHeight: '85vh',
              overflowY: 'auto',
              backgroundColor: '#1e222d',
              border: '1px solid #2a2e39',
              borderRadius: 8,
              boxShadow: '0 12px 32px rgba(0, 0, 0, 0.55)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              fontSize: 12,
              color: '#d1d4dc',
              ...(settingsPos ? { position: 'fixed' as const, left: settingsPos.x, top: settingsPos.y, margin: 0 } : {}),
            }}
          >
            <div
              onMouseDown={onSettingsDragStart}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid #2a2e39',
                paddingBottom: 10,
                cursor: 'grab',
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 600, color: '#ffffff' }}>
                Chart Settings
              </span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                title="Close"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#787b86',
                  fontSize: 16,
                  lineHeight: 1,
                  cursor: 'pointer',
                  padding: '2px 6px',
                }}
              >
                ×
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#787b86', textTransform: 'uppercase' }}>
                Chart Style
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {(
                  [
                    { key: null, label: 'Default' },
                    { key: 'heikin-ashi', label: 'Heikin-Ashi' },
                    { key: 'baseline', label: 'Baseline' },
                  ] as const
                ).map(({ key, label }) => {
                  const isActive =
                    key === null
                      ? activeChartType !== 'heikin-ashi' && activeChartType !== 'baseline'
                      : activeChartType === key;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setLocalChartType(key)}
                      style={{
                        padding: '6px 8px',
                        fontSize: 12,
                        fontWeight: 500,
                        borderRadius: 4,
                        border: '1px solid #2a2e39',
                        cursor: 'pointer',
                        backgroundColor: isActive ? '#2962ff' : '#131722',
                        color: isActive ? '#ffffff' : '#d1d4dc',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#787b86', textTransform: 'uppercase' }}>
                Overlays
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '4px 6px', borderRadius: 4, backgroundColor: '#131722', border: '1px solid #2a2e39' }}>
                  <span>Session High/Low</span>
                  <input
                    type="checkbox"
                    checked={showSessionHL}
                    onChange={() => setShowSessionHL((prev) => !prev)}
                    style={{ cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '4px 6px', borderRadius: 4, backgroundColor: '#131722', border: '1px solid #2a2e39' }}>
                  <span>Candlestick Patterns</span>
                  <input
                    type="checkbox"
                    checked={showPatterns}
                    onChange={() => setShowPatterns((prev) => !prev)}
                    style={{ cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '4px 6px', borderRadius: 4, backgroundColor: '#131722', border: '1px solid #2a2e39' }}>
                  <span>Volume Profile (VPVR)</span>
                  <input
                    type="checkbox"
                    checked={showVpvr}
                    onChange={() => setShowVpvr((prev) => !prev)}
                    style={{ cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '4px 6px', borderRadius: 4, backgroundColor: '#131722', border: '1px solid #2a2e39' }}>
                  <span>Session Shading</span>
                  <input
                    type="checkbox"
                    checked={showSessions}
                    onChange={() => setShowSessions((prev) => !prev)}
                    style={{ cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '4px 6px', borderRadius: 4, backgroundColor: '#131722', border: '1px solid #2a2e39' }}>
                  <span>OHLC Magnet</span>
                  <input
                    type="checkbox"
                    checked={isMagnetActive}
                    onChange={() => setMagnetEnabled((prev) => !prev)}
                    style={{ cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '4px 6px', borderRadius: 4, backgroundColor: '#131722', border: '1px solid #2a2e39' }}>
                  <span>Show Gridlines</span>
                  <input
                    type="checkbox"
                    checked={chartSettings.showGridlines}
                    onChange={(e) => setChartSettings((prev) => ({ ...prev, showGridlines: e.target.checked }))}
                    style={{ cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '4px 6px', borderRadius: 4, backgroundColor: '#131722', border: '1px solid #2a2e39' }}>
                  <span>Show Live Price Label</span>
                  <input
                    type="checkbox"
                    checked={chartSettings.showPriceLabel}
                    onChange={(e) => setChartSettings((prev) => ({ ...prev, showPriceLabel: e.target.checked }))}
                    style={{ cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '4px 6px', borderRadius: 4, backgroundColor: '#131722', border: '1px solid #2a2e39' }}>
                  <span>Show Candle Close Countdown</span>
                  <input
                    type="checkbox"
                    checked={chartSettings.showCountdownLabel}
                    onChange={(e) => setChartSettings((prev) => ({ ...prev, showCountdownLabel: e.target.checked }))}
                    style={{ cursor: 'pointer' }}
                  />
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#787b86', textTransform: 'uppercase' }}>
                Price Scale
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {(
                  [
                    { key: 'linear', label: 'Auto (Linear)' },
                    { key: 'log', label: 'Log' },
                    { key: 'percent', label: 'Percent (%)' },
                  ] as const
                ).map(({ key, label }) => {
                  const isActive = scaleMode === key && (key !== 'linear' || yZoomFactor === 1);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (key === 'linear') {
                          setScaleMode('linear');
                          setYZoomFactor(1);
                        } else {
                          setScaleMode((prev) => (prev === key ? 'linear' : key));
                        }
                      }}
                      style={{
                        padding: '6px 8px',
                        fontSize: 12,
                        fontWeight: 500,
                        borderRadius: 4,
                        border: '1px solid #2a2e39',
                        cursor: 'pointer',
                        backgroundColor: isActive ? '#2962ff' : '#131722',
                        color: isActive ? '#ffffff' : '#d1d4dc',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#787b86', textTransform: 'uppercase' }}>
                Appearance
              </span>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <span>Bull Color</span>
                  <input
                    type="color"
                    value={chartSettings.bullColor}
                    onChange={(e) => setChartSettings((prev) => ({ ...prev, bullColor: e.target.value }))}
                    style={{ width: 26, height: 22, padding: 0, border: '1px solid #2a2e39', borderRadius: 3, backgroundColor: 'transparent', cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <span>Bear Color</span>
                  <input
                    type="color"
                    value={chartSettings.bearColor}
                    onChange={(e) => setChartSettings((prev) => ({ ...prev, bearColor: e.target.value }))}
                    style={{ width: 26, height: 22, padding: 0, border: '1px solid #2a2e39', borderRadius: 3, backgroundColor: 'transparent', cursor: 'pointer' }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setChartSettings(DEFAULT_CHART_SETTINGS)}
                  style={{
                    padding: '5px 10px',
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
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#787b86', textTransform: 'uppercase' }}>
                Navigation
              </span>
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  openGoToDate();
                }}
                style={{
                  padding: '7px 12px',
                  fontSize: 12,
                  fontWeight: 500,
                  borderRadius: 4,
                  border: '1px solid #2a2e39',
                  backgroundColor: '#131722',
                  color: '#d1d4dc',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                Go to Date (Alt+G)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
