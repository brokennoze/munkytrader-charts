import React, { useEffect, useRef, useState, useCallback } from 'react';
import type { Candle } from '../types/market';
import { renderDrawingsStub, type DrawingObject, type DrawingToolType } from '../stubs/drawings';

interface CandlestickChartProps {
  symbol: string;
  candles: Candle[];
  activeTool: DrawingToolType;
  drawings?: DrawingObject[];
  visibleCount: number;
  onVisibleCountChange: (count: number) => void;
}

const PADDING = { top: 20, right: 72, bottom: 28, left: 12 };
const MIN_VISIBLE = 15;
const MAX_VISIBLE = 200;

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  symbol,
  candles,
  activeTool,
  drawings = [],
  visibleCount,
  onVisibleCountChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [size, setSize] = useState({ width: 800, height: 500 });
  const [panOffset, setPanOffset] = useState(0); // candles shifted from right edge
  const [crosshair, setCrosshair] = useState<{ x: number; y: number } | null>(null);
  const [hoveredCandle, setHoveredCandle] = useState<Candle | null>(null);

  const isDraggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartOffsetRef = useRef(0);

  // Reset pan when symbol changes
  useEffect(() => {
    setPanOffset(0);
  }, [symbol]);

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

  // Main canvas render
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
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
    const visible = candles.slice(startIdx, endIdx);
    if (visible.length === 0) return;

    let minPrice = Infinity;
    let maxPrice = -Infinity;
    for (const c of visible) {
      if (c.low < minPrice) minPrice = c.low;
      if (c.high > maxPrice) maxPrice = c.high;
    }
    const pricePad = (maxPrice - minPrice) * 0.08 || 1;
    minPrice -= pricePad;
    maxPrice += pricePad;
    const priceRange = maxPrice - minPrice;

    const priceToY = (p: number) =>
      PADDING.top + ((maxPrice - p) / priceRange) * chartH;

    // Horizontal grid & price axis
    ctx.strokeStyle = '#1e222d';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#787b86';
    ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';

    const gridRows = 6;
    for (let i = 0; i <= gridRows; i++) {
      const y = PADDING.top + (chartH / gridRows) * i;
      const price = maxPrice - (priceRange / gridRows) * i;
      ctx.beginPath();
      ctx.moveTo(PADDING.left, y);
      ctx.lineTo(PADDING.left + chartW, y);
      ctx.stroke();

      ctx.fillText(formatPrice(price), PADDING.left + chartW + 8, y + 4);
    }

    // Candles
    const step = chartW / visible.length;
    const bodyWidth = Math.max(2, Math.min(18, step * 0.65));

    visible.forEach((c, idx) => {
      const x = PADDING.left + idx * step + step / 2;
      const isUp = c.close >= c.open;
      const color = isUp ? '#26a69a' : '#ef5350';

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

    // Crosshair
    if (
      crosshair &&
      crosshair.x >= PADDING.left &&
      crosshair.x <= PADDING.left + chartW &&
      crosshair.y >= PADDING.top &&
      crosshair.y <= PADDING.top + chartH
    ) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#787b86';
      ctx.lineWidth = 1;

      ctx.beginPath();
      ctx.moveTo(crosshair.x, PADDING.top);
      ctx.lineTo(crosshair.x, PADDING.top + chartH);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(PADDING.left, crosshair.y);
      ctx.lineTo(PADDING.left + chartW, crosshair.y);
      ctx.stroke();
      ctx.restore();

      // Price badge on right axis
      const hoverPrice =
        maxPrice - ((crosshair.y - PADDING.top) / chartH) * priceRange;
      ctx.fillStyle = '#2a2e39';
      ctx.fillRect(PADDING.left + chartW + 2, crosshair.y - 10, 66, 20);
      ctx.fillStyle = '#d1d4dc';
      ctx.textAlign = 'left';
      ctx.fillText(formatPrice(hoverPrice), PADDING.left + chartW + 8, crosshair.y + 4);
    }
  }, [candles, size, visibleCount, panOffset, crosshair, drawings, formatPrice]);

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 6 : -6;
    const next = Math.min(MAX_VISIBLE, Math.max(MIN_VISIBLE, visibleCount + delta));
    onVisibleCountChange(next);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    isDraggingRef.current = true;
    dragStartXRef.current = e.clientX;
    dragStartOffsetRef.current = panOffset;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setCrosshair({ x, y });

    const chartW = size.width - PADDING.left - PADDING.right;
    const clampedCount = Math.min(Math.max(visibleCount, MIN_VISIBLE), candles.length);
    const maxOffset = Math.max(0, candles.length - clampedCount);
    const safeOffset = Math.min(Math.max(0, panOffset), maxOffset);
    const endIdx = candles.length - safeOffset;
    const startIdx = Math.max(0, endIdx - clampedCount);
    const visible = candles.slice(startIdx, endIdx);

    if (visible.length > 0 && chartW > 0) {
      const idx = Math.floor(((x - PADDING.left) / chartW) * visible.length);
      if (idx >= 0 && idx < visible.length) {
        setHoveredCandle(visible[idx]);
      }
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
  };

  const displayCandle = hoveredCandle ?? candles[candles.length - 1];

  return (
    <div ref={containerRef} className="chart-container">
      {displayCandle && (
        <div className="chart-ohlc-legend">
          <span className="legend-symbol">{symbol}</span>
          <span>O: {formatPrice(displayCandle.open)}</span>
          <span>H: {formatPrice(displayCandle.high)}</span>
          <span>L: {formatPrice(displayCandle.low)}</span>
          <span>C: {formatPrice(displayCandle.close)}</span>
          {activeTool !== 'cursor' && (
            <span className="legend-tool-badge">Tool: {activeTool} (stub)</span>
          )}
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="chart-canvas"
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          isDraggingRef.current = false;
          setCrosshair(null);
          setHoveredCandle(null);
        }}
      />
    </div>
  );
};
