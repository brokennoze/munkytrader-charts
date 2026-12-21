import { useMemo, useState } from 'react';
import { ErrorBoundary } from '../../app/ErrorBoundary';
import { ContextMenu } from '../../components/ui';
import type { Candle, Timeframe } from '../../data/timeframes';
import type { DrawingState, MagnetMode } from '../../domain/drawings';
import type { IndicatorInstance } from '../../domain/indicators';
import { CUSTOM_SCRIPT_TYPE, type ChartType, type PaneConfig } from '../../storage/schemas';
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
  totalPanes: number;
  hasLeftPane: boolean;
  hasRightPane: boolean;
  magnetMode: MagnetMode;
  onFocus: () => void;
  onUpdatePane: (patch: Partial<Omit<PaneConfig, 'id'>>) => void;
  onApplyIndicatorsToAll: () => void;
  onApplyTimeframeToAll: () => void;
  onApplySymbolToAll: () => void;
  onApplyAppearance: (scope: 'all' | 'left' | 'right') => void;
  onActiveDrawingsController: (controller: DrawingsController | null, state: DrawingState | null) => void;
  onActiveCandlesChange?: (candles: readonly Candle[]) => void;
  onPriceUpdate?: (symbol: string, price: number) => void;
  onOpenIndicatorSettings: (instance: IndicatorInstance) => void;
}

function PaneCell({
  pane,
  isActive,
  showBorder,
  totalPanes,
  hasLeftPane,
  hasRightPane,
  magnetMode,
  onFocus,
  onUpdatePane,
  onApplyIndicatorsToAll,
  onApplyTimeframeToAll,
  onApplySymbolToAll,
  onApplyAppearance,
  onActiveDrawingsController,
  onActiveCandlesChange,
  onPriceUpdate,
  onOpenIndicatorSettings,
}: PaneCellProps) {
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const indicatorInstances = useMemo(() => toIndicatorInstances(pane.indicators), [pane.indicators]);
  const scriptIndicators = useMemo(
    () => pane.indicators.filter((ind) => ind.type === CUSTOM_SCRIPT_TYPE),
    [pane.indicators],
  );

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
      onContextMenu={(e) => {
        e.preventDefault();
        setContextMenu({ x: e.clientX, y: e.clientY });
      }}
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
          appearance={pane.appearance}
          indicators={indicatorInstances}
          scriptIndicators={scriptIndicators}
          magnetMode={magnetMode}
          onTimeframeChange={(tf: Timeframe) => onUpdatePane({ timeframe: tf })}
          onChartTypeChange={(ct: ChartType) => onUpdatePane({ chartType: ct })}
          onAppearanceChange={(appearance) => onUpdatePane({ appearance })}
          onToggleIndicatorVisibility={handleToggleIndicator}
          onOpenIndicatorSettings={onOpenIndicatorSettings}
          onRemoveIndicator={handleRemoveIndicator}
          onDrawingsController={isActive ? onActiveDrawingsController : undefined}
          onCandlesChange={isActive ? onActiveCandlesChange : undefined}
          onPriceUpdate={onPriceUpdate}
        />
      </ErrorBoundary>

      <ContextMenu
        open={contextMenu !== null}
        x={contextMenu?.x ?? 0}
        y={contextMenu?.y ?? 0}
        ariaLabel="Chart actions"
        items={[
          {
            id: 'apply-indicators',
            label: 'Apply all indicators to all charts',
            disabled: totalPanes <= 1 || pane.indicators.length === 0,
          },
          {
            id: 'apply-timeframe',
            label: 'Apply interval to all charts',
            disabled: totalPanes <= 1,
          },
          {
            id: 'apply-symbol',
            label: 'Apply instrument to all charts',
            disabled: totalPanes <= 1,
          },
          {
            id: 'apply-style-all',
            label: 'Apply chart style to all charts',
            disabled: totalPanes <= 1,
          },
          {
            id: 'apply-style-left',
            label: 'Apply style to chart on left',
            disabled: !hasLeftPane,
          },
          {
            id: 'apply-style-right',
            label: 'Apply style to chart on right',
            disabled: !hasRightPane,
          },
          {
            id: 'remove-all',
            label: 'Remove all indicators',
            disabled: pane.indicators.length === 0,
          },
        ]}
        onSelect={(actionId) => {
          if (actionId === 'apply-indicators') onApplyIndicatorsToAll();
          else if (actionId === 'apply-timeframe') onApplyTimeframeToAll();
          else if (actionId === 'apply-symbol') onApplySymbolToAll();
          else if (actionId === 'apply-style-all') onApplyAppearance('all');
          else if (actionId === 'apply-style-left') onApplyAppearance('left');
          else if (actionId === 'apply-style-right') onApplyAppearance('right');
          else if (actionId === 'remove-all') onUpdatePane({ indicators: [] });
        }}
        onClose={() => setContextMenu(null)}
      />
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
  const applyIndicatorsToAllPanes = useLayoutStore((s) => s.applyIndicatorsToAllPanes);
  const applyTimeframeToAllPanes = useLayoutStore((s) => s.applyTimeframeToAllPanes);
  const applySymbolToAllPanes = useLayoutStore((s) => s.applySymbolToAllPanes);
  const applyAppearanceToPanes = useLayoutStore((s) => s.applyAppearanceToPanes);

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
      {visiblePanes.map((pane, idx) => (
        <PaneCell
          key={pane.id}
          pane={pane}
          isActive={pane.id === layout.activePaneId}
          showBorder={showBorders}
          totalPanes={visiblePanes.length}
          hasLeftPane={idx > 0}
          hasRightPane={idx < visiblePanes.length - 1}
          magnetMode={magnetMode}
          onFocus={() => {
            if (pane.id !== layout.activePaneId) void setActivePane(pane.id);
          }}
          onUpdatePane={(patch) => void updatePane(pane.id, patch)}
          onApplyIndicatorsToAll={() => void applyIndicatorsToAllPanes(pane.id)}
          onApplyTimeframeToAll={() => void applyTimeframeToAllPanes(pane.id)}
          onApplySymbolToAll={() => void applySymbolToAllPanes(pane.id)}
          onApplyAppearance={(scope) => void applyAppearanceToPanes(pane.id, scope)}
          onActiveDrawingsController={onActiveDrawingsController}
          onActiveCandlesChange={onActiveCandlesChange}
          onPriceUpdate={onPriceUpdate}
          onOpenIndicatorSettings={(inst) => onOpenIndicatorSettings(pane.id, inst)}
        />
      ))}
    </div>
  );
}
