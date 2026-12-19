import { useEffect, useRef } from 'react';
import {
  ColorType,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type LineWidth,
  type SeriesType,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  formatIndicatorTitle,
  getIndicatorDefinition,
  type IndicatorInstance,
  type IndicatorOutputSeries,
} from '../../domain/indicators';

export interface IndicatorSubPaneProps {
  instance: IndicatorInstance;
  series: readonly IndicatorOutputSeries[];
}

function toLineWidth(w?: number): LineWidth {
  if (w === 1 || w === 2 || w === 3 || w === 4) return w;
  return 2;
}

/** Compact Lightweight Charts sub-pane for pane-placed indicators (RSI, MACD, Volume). */
export function IndicatorSubPane({ instance, series }: IndicatorSubPaneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const createdSeriesRef = useRef<ISeriesApi<SeriesType>[]>([]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const chart = createChart(host, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: '#0f1115' },
        textColor: '#868d9d',
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: '#1c2030' },
        horzLines: { color: '#1c2030' },
      },
      rightPriceScale: { borderColor: '#2a2e39' },
      timeScale: { borderColor: '#2a2e39', visible: false },
    });
    chartRef.current = chart;
    return () => {
      createdSeriesRef.current = [];
      chart.remove();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    for (const s of createdSeriesRef.current) {
      chart.removeSeries(s);
    }
    createdSeriesRef.current = [];

    const def = getIndicatorDefinition(instance.indicatorId);
    let primarySeries: ISeriesApi<SeriesType> | null = null;

    for (const output of series) {
      if (output.type === 'histogram') {
        const hist = chart.addSeries(HistogramSeries, {
          color: output.color,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        hist.setData(
          output.data.map((pt) => ({
            time: pt.time as UTCTimestamp,
            value: pt.value,
            ...(pt.color ? { color: pt.color } : {}),
          })),
        );
        createdSeriesRef.current.push(hist);
        if (!primarySeries) primarySeries = hist;
      } else {
        const line = chart.addSeries(LineSeries, {
          color: output.color,
          lineWidth: toLineWidth(output.lineWidth),
          priceLineVisible: false,
          lastValueVisible: true,
        });
        line.setData(
          output.data.map((pt) => ({
            time: pt.time as UTCTimestamp,
            value: pt.value,
          })),
        );
        createdSeriesRef.current.push(line);
        if (!primarySeries) primarySeries = line;
      }
    }

    if (primarySeries && def.referenceLines) {
      for (const refLine of def.referenceLines) {
        primarySeries.createPriceLine({
          price: refLine.value,
          color: refLine.color,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: false,
          title: refLine.label ?? '',
        });
      }
    }

    chart.timeScale().fitContent();
  }, [instance.indicatorId, series]);

  return (
    <div
      style={{
        position: 'relative',
        height: 112,
        borderTop: '1px solid #2a2e39',
        flexShrink: 0,
      }}
    >
      <div ref={hostRef} style={{ width: '100%', height: '100%' }} />
      <div
        style={{
          position: 'absolute',
          top: 4,
          left: 8,
          fontSize: 11,
          color: '#b2b5be',
          pointerEvents: 'none',
          background: 'rgba(15, 17, 21, 0.72)',
          padding: '1px 5px',
          borderRadius: 3,
        }}
      >
        {formatIndicatorTitle(instance)}
      </div>
    </div>
  );
}
