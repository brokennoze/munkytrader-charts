import { useMemo } from 'react';
import { ErrorBoundary } from '../../app/ErrorBoundary';
import type { Candle, Timeframe } from '../../data/timeframes';
import type { DrawingState, MagnetMode } from '../../domain/drawings';
import type { IndicatorInstance } from '../../domain/indicators';
import type { ChartType, PaneConfig } from '../../storage/schemas';
import { selectActiveLayout, useLayoutStore } from '../../store';
import { ChartPane } from '../chart/ChartPane';
import type { DrawingsController } from '../drawings/DrawingsController';
import { gridPaneCount, gridTemplate, toIndicatorInstances } from './layoutHelpers';

export interface MultiChartGridProps {
  magnetMode: MagnetMode;
  onActiveDrawingsController: (controller: DrawingsController | null, state: DrawingState | null) => void;
  onActiveCandlesChange?: (candles: readonly Candle[]) => void;
  onPriceUpdate?: (symbol: string, price: number) => void;
  onOpenIndicatorSettings: (paneId: string, instance: IndicatorInstance) => void;
}

interface PaneCellProps {
  pane: PaneConfig;
  isActive: boolean;
  showBorder: boolean;
  magnetMode: MagnetMode;
  onFocus: () => void;
  onUpdatePane: (patch: Partial<Omit<PaneConfig, 'id'>>) => void;
  onActiveDrawingsController: (controller: DrawingsController | null, state: DrawingState | null) => void;
  onActiveCandlesChange?: (candles: readonly Candle[]) => void;
  onPriceUpdate?: (symbol: string, price: number) => void;
  onOpenIndicatorSettings: (instance: IndicatorInstance) => void;
}

function PaneCell({
  pane,
  isActive,
  showBorder,
  magnetMode,
  onFocus,
  onUpdatePane,
  onActiveDrawingsController,
  onActiveCandlesChange,
  onPriceUpdate,
  onOpenIndicatorSettings,
}: PaneCellProps) {
  const indicatorInstances = useMemo(() => toIndicatorInstances(pane.indicators), [pane.indicators]);

  const handleToggleIndicator = (id: string) => {
    const next = pane.indicators.map((ind) =>
      ind.id === id ? { ...ind, enabled: !ind.enabled } : ind,
    );
    onUpdatePane({ indicators: next });
  };

  const handleRemoveIndicator = (id: string) => {
    const next = pane.indicators.filter((ind) => ind.id !== id);
    onUpdatePane({ indicators: next });
  };

  return (
    <div
      onMouseDown={onFocus}
      style={{
        position: 'relative',
        minWidth: 0,
        minHeight: 0,
        overflow: 'hidden',
        border: showBorder
          ? isActive
            ? '1px solid #2962ff'
            : '1px solid #2a2e39'
          : 'none',
      }}
    >
      <ErrorBoundary title={`Chart Pane (${pane.symbol})`}>
        <ChartPane
          symbol={pane.symbol}
          timeframe={pane.timeframe}
          chartType={pane.chartType}
          indicators={indicatorInstances}
          magnetMode={magnetMode}
          onTimeframeChange={(tf: Timeframe) => onUpdatePane({ timeframe: tf })}
          onChartTypeChange={(ct: ChartType) => onUpdatePane({ chartType: ct })}
          onToggleIndicatorVisibility={handleToggleIndicator}
          onOpenIndicatorSettings={onOpenIndicatorSettings}
          onRemoveIndicator={handleRemoveIndicator}
          onDrawingsController={isActive ? onActiveDrawingsController : undefined}
          onCandlesChange={isActive ? onActiveCandlesChange : undefined}
          onPriceUpdate={onPriceUpdate}
        />
      </ErrorBoundary>
    </div>
  );
}

/** Responsive multi-chart CSS grid rendering 1..4 panes from `useLayoutStore`. */
export function MultiChartGrid({
  magnetMode,
  onActiveDrawingsController,
  onActiveCandlesChange,
  onPriceUpdate,
  onOpenIndicatorSettings,
}: MultiChartGridProps) {
  const layout = useLayoutStore(selectActiveLayout);
  const setActivePane = useLayoutStore((s) => s.setActivePane);
  const updatePane = useLayoutStore((s) => s.updatePane);

  if (!layout) return null;

  const maxPanes = gridPaneCount(layout.grid);
  const visiblePanes = layout.panes.slice(0, maxPanes);
  const { columns, rows } = gridTemplate(layout.grid);
  const showBorders = visiblePanes.length > 1;

  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        display: 'grid',
        gridTemplateColumns: columns,
        gridTemplateRows: rows,
        gap: showBorders ? 2 : 0,
        background: '#0b0e14',
      }}
    >
      {visiblePanes.map((pane) => (
        <PaneCell
          key={pane.id}
          pane={pane}
          isActive={pane.id === layout.activePaneId}
          showBorder={showBorders}
          magnetMode={magnetMode}
          onFocus={() => {
            if (pane.id !== layout.activePaneId) void setActivePane(pane.id);
          }}
          onUpdatePane={(patch) => void updatePane(pane.id, patch)}
          onActiveDrawingsController={onActiveDrawingsController}
          onActiveCandlesChange={onActiveCandlesChange}
          onPriceUpdate={onPriceUpdate}
          onOpenIndicatorSettings={(inst) => onOpenIndicatorSettings(pane.id, inst)}
        />
      ))}
    </div>
  );
}
