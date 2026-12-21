import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AccountModal, AuthProvider, LoginModal } from '../auth';
import type { Candle } from '../data/timeframes';
import type { DrawingPatch, DrawingState, MagnetMode } from '../domain/drawings';
import type { IndicatorInstance } from '../domain/indicators';
import { AlertBanner, AlertsPanel } from '../features/alerts';
import type { DrawingsController } from '../features/drawings/DrawingsController';
import { DrawingPropertiesPanel } from '../features/drawings/DrawingPropertiesPanel';
import { DrawingToolbar } from '../features/drawings/DrawingToolbar';
import { ObjectTreePanel } from '../features/drawings/ObjectTreePanel';
import {
  IndicatorPickerModal,
  IndicatorPropertiesPanel,
  ScriptPropertiesPanel,
} from '../features/indicators';
import { toIndicatorInstances } from '../features/layouts/layoutHelpers';
import { MultiChartGrid } from '../features/layouts/MultiChartGrid';
import { MobileShell } from '../features/mobile/MobileShell';
import { ScriptEditorDrawer } from '../features/scripting';
import { WatchlistSidebar } from '../features/watchlist/WatchlistSidebar';
import { useViewport } from '../hooks/useViewport';
import { CUSTOM_SCRIPT_TYPE, type IndicatorConfig } from '../storage/schemas';
import {
  selectActiveLayout,
  useLayoutStore,
  useUiStore,
  type ActiveTool,
} from '../store';
import { ErrorBoundary } from './ErrorBoundary';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { StatusBar } from './StatusBar';
import { TopBar } from './TopBar';
import { useLiveAlerts } from './useLiveAlerts';

function toStorageIndicatorConfig(inst: IndicatorInstance): IndicatorConfig {
  return {
    id: inst.id,
    type: inst.indicatorId,
    enabled: inst.visible,
    inputs: { ...inst.inputs },
    color: inst.style.color,
    lineWidth: inst.style.lineWidth,
  };
}

function nextMagnetMode(current: MagnetMode): MagnetMode {
  if (current === 'off') return 'weak';
  if (current === 'weak') return 'strong';
  return 'off';
}

function V2Workspace() {
  const { isMobile } = useViewport();
  const layout = useLayoutStore(selectActiveLayout);
  const updatePane = useLayoutStore((s) => s.updatePane);
  const setActivePane = useLayoutStore((s) => s.setActivePane);
  const applyIndicatorsToAllPanes = useLayoutStore((s) => s.applyIndicatorsToAllPanes);

  const activeTool = useUiStore((s) => s.activeTool);
  const setActiveTool = useUiStore((s) => s.setActiveTool);
  const loginModalOpen = useUiStore((s) => s.loginModalOpen);
  const setLoginModalOpen = useUiStore((s) => s.setLoginModalOpen);
  const accountModalOpen = useUiStore((s) => s.accountModalOpen);
  const setAccountModalOpen = useUiStore((s) => s.setAccountModalOpen);
  const watchlistOpen = useUiStore((s) => s.watchlistOpen);
  const setWatchlistOpen = useUiStore((s) => s.setWatchlistOpen);
  const chartSettings = useUiStore((s) => s.chartSettings);
  const updateChartSettings = useUiStore((s) => s.updateChartSettings);

  const activePane = useMemo(() => {
    if (!layout) return undefined;
    return layout.panes.find((p) => p.id === layout.activePaneId) ?? layout.panes[0];
  }, [layout]);

  const activeSymbol = activePane?.symbol ?? 'BTC-USD';
  const activeTimeframe = activePane?.timeframe ?? '1h';

  const controllerRef = useRef<DrawingsController | null>(null);
  const [drawingState, setDrawingState] = useState<DrawingState | null>(null);
  const [objectTreeOpen, setObjectTreeOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [scriptDrawerOpen, setScriptDrawerOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [activeCandles, setActiveCandles] = useState<readonly Candle[]>([]);
  const [indicatorModalOpen, setIndicatorModalOpen] = useState(false);
  const [selectedIndicatorId, setSelectedIndicatorId] = useState<string | null>(null);

  const liveAlerts = useLiveAlerts();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleActiveController = useCallback(
    (controller: DrawingsController | null, state: DrawingState | null) => {
      controllerRef.current = controller;
      setDrawingState(state);
      if (state && state.mode.type !== 'armed' && state.mode.type !== 'placing') {
        useUiStore.getState().setActiveTool('cursor');
      }
    },
    [],
  );

  const handleSelectTool = useCallback(
    (tool: ActiveTool) => {
      setActiveTool(tool);
      const ctl = controllerRef.current;
      if (!ctl) return;
      if (tool === 'cursor') ctl.cancelTool();
      else ctl.arm(tool, chartSettings.stayInDrawingMode);
    },
    [setActiveTool, chartSettings.stayInDrawingMode],
  );

  const handleUpdateDrawing = useCallback((id: string, patch: DrawingPatch) => {
    controllerRef.current?.dispatch({ type: 'update', id, patch });
  }, []);

  const handleDeleteDrawing = useCallback((id: string) => {
    controllerRef.current?.deleteById(id);
  }, []);

  const handleApplyIndicator = useCallback(
    (instance: IndicatorInstance) => {
      if (!activePane) return;
      const cfg = toStorageIndicatorConfig(instance);
      const exists = activePane.indicators.some((i) => i.id === cfg.id);
      const next = exists
        ? activePane.indicators.map((i) => (i.id === cfg.id ? cfg : i))
        : [...activePane.indicators, cfg];
      void updatePane(activePane.id, { indicators: next });
    },
    [activePane, updatePane],
  );

  const handleToggleIndicatorVisibility = useCallback(
    (id: string) => {
      if (!activePane) return;
      const next = activePane.indicators.map((ind) =>
        ind.id === id ? { ...ind, enabled: !ind.enabled } : ind,
      );
      void updatePane(activePane.id, { indicators: next });
    },
    [activePane, updatePane],
  );

  const handleDeleteIndicator = useCallback(
    (id: string) => {
      if (!activePane) return;
      const next = activePane.indicators.filter((ind) => ind.id !== id);
      void updatePane(activePane.id, { indicators: next });
      setSelectedIndicatorId((curr) => (curr === id ? null : curr));
    },
    [activePane, updatePane],
  );

  const handleSelectIndicator = useCallback((id: string) => {
    controllerRef.current?.select(null);
    setSelectedIndicatorId(id);
  }, []);

  const handleSelectDrawing = useCallback((id: string) => {
    setSelectedIndicatorId(null);
    controllerRef.current?.select(id);
  }, []);

  const activeIndicators = useMemo(
    () => (activePane ? toIndicatorInstances(activePane.indicators) : []),
    [activePane],
  );
  const activeScriptIndicators = useMemo(
    () =>
      activePane ? activePane.indicators.filter((i) => i.type === CUSTOM_SCRIPT_TYPE) : [],
    [activePane],
  );
  const selectedIndicator = selectedIndicatorId
    ? activeIndicators.find((i) => i.id === selectedIndicatorId) ?? null
    : null;
  const selectedScriptIndicator = selectedIndicatorId
    ? activeScriptIndicators.find((i) => i.id === selectedIndicatorId) ?? null
    : null;

  const handleUpdateScriptIndicator = useCallback(
    (nextCfg: IndicatorConfig) => {
      if (!activePane) return;
      const exists = activePane.indicators.some((i) => i.id === nextCfg.id);
      const next = exists
        ? activePane.indicators.map((i) => (i.id === nextCfg.id ? nextCfg : i))
        : [...activePane.indicators, nextCfg];
      void updatePane(activePane.id, { indicators: next });
    },
    [activePane, updatePane],
  );

  const currentActivePrice = activeCandles[activeCandles.length - 1]?.close;

  if (isMobile) {
    return (
      <MobileShell
        alerts={liveAlerts.alerts}
        bannerAlerts={liveAlerts.bannerAlerts}
        currentPrice={currentActivePrice}
        onCreateAlert={liveAlerts.createAlert}
        onToggleAlert={liveAlerts.toggleAlert}
        onDeleteAlert={liveAlerts.deleteAlert}
        onDismissBanner={liveAlerts.dismissBanner}
        onSnoozeBanner={liveAlerts.snoozeBanner}
        onPriceUpdate={liveAlerts.handlePriceUpdate}
      />
    );
  }

  const selectedDrawingId =
    drawingState && (drawingState.mode.type === 'selected' || drawingState.mode.type === 'dragging')
      ? drawingState.mode.id
      : null;
  const selectedDrawing = selectedDrawingId
    ? drawingState?.drawings.find((d) => d.id === selectedDrawingId) ?? null
    : null;
  const activeDrawings = drawingState?.drawings ?? [];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100vw',
        height: '100vh',
        background: '#131722',
        color: '#d1d4dc',
        overflow: 'hidden',
      }}
    >
      <TopBar
        symbol={activeSymbol}
        timeframe={activeTimeframe}
        activeAlertCount={liveAlerts.alerts.filter((a) => a.active).length}
        alertsOpen={alertsOpen}
        scriptDrawerOpen={scriptDrawerOpen}
        watchlistOpen={watchlistOpen}
        onTimeframeChange={(tf) => {
          if (activePane) void updatePane(activePane.id, { timeframe: tf });
        }}
        onOpenIndicators={() => setIndicatorModalOpen(true)}
        onToggleAlerts={() => setAlertsOpen((v) => !v)}
        onToggleScriptDrawer={() => setScriptDrawerOpen((v) => !v)}
        onOpenWatchlist={() => setWatchlistOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenLogin={() => setLoginModalOpen(true)}
        onOpenAccount={() => setAccountModalOpen(true)}
      />

      <AlertBanner
        alerts={liveAlerts.bannerAlerts}
        onDismiss={liveAlerts.dismissBanner}
        onSnooze={liveAlerts.snoozeBanner}
      />

      <div style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
        <DrawingToolbar
          activeTool={activeTool}
          magnetMode={chartSettings.magnetMode}
          stayInDrawingMode={chartSettings.stayInDrawingMode}
          canUndo={(drawingState?.past.length ?? 0) > 0}
          canRedo={(drawingState?.future.length ?? 0) > 0}
          drawingCount={
            activeDrawings.length + activeIndicators.length + activeScriptIndicators.length
          }
          objectTreeOpen={objectTreeOpen}
          onSelectTool={handleSelectTool}
          onCycleMagnet={() =>
            void updateChartSettings({ magnetMode: nextMagnetMode(chartSettings.magnetMode) })
          }
          onToggleStayInDrawingMode={() =>
            void updateChartSettings({ stayInDrawingMode: !chartSettings.stayInDrawingMode })
          }
          onUndo={() => controllerRef.current?.dispatch({ type: 'undo' })}
          onRedo={() => controllerRef.current?.dispatch({ type: 'redo' })}
          onClearDrawings={() => controllerRef.current?.clearAll()}
          onToggleObjectTree={() => setObjectTreeOpen((v) => !v)}
        />

        {objectTreeOpen && (
          <ObjectTreePanel
            symbol={activeSymbol}
            indicators={activeIndicators}
            scriptIndicators={activeScriptIndicators}
            selectedIndicatorId={selectedIndicatorId}
            onSelectIndicator={handleSelectIndicator}
            onToggleIndicatorVisibility={handleToggleIndicatorVisibility}
            onDeleteIndicator={handleDeleteIndicator}
            drawings={activeDrawings}
            selectedId={selectedDrawingId}
            onSelect={handleSelectDrawing}
            onUpdate={handleUpdateDrawing}
            onDelete={handleDeleteDrawing}
            onClose={() => setObjectTreeOpen(false)}
          />
        )}

        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
          <MultiChartGrid
            magnetMode={chartSettings.magnetMode}
            onActiveDrawingsController={handleActiveController}
            onActiveCandlesChange={setActiveCandles}
            onPriceUpdate={liveAlerts.handlePriceUpdate}
            onOpenIndicatorSettings={(paneId, inst) => {
              void setActivePane(paneId);
              controllerRef.current?.select(null);
              setSelectedIndicatorId(inst.id);
              setObjectTreeOpen(true);
            }}
          />

          {selectedDrawing ? (
            <DrawingPropertiesPanel
              drawing={selectedDrawing}
              onUpdate={handleUpdateDrawing}
              onDelete={handleDeleteDrawing}
              onClose={() => controllerRef.current?.select(null)}
            />
          ) : selectedIndicator && activePane ? (
            <IndicatorPropertiesPanel
              instance={selectedIndicator}
              symbol={activeSymbol}
              onUpdate={handleApplyIndicator}
              onToggleVisibility={handleToggleIndicatorVisibility}
              onApplyToAll={
                layout && layout.panes.length > 1
                  ? () => void applyIndicatorsToAllPanes(activePane.id)
                  : undefined
              }
              onDelete={handleDeleteIndicator}
              onClose={() => setSelectedIndicatorId(null)}
            />
          ) : selectedScriptIndicator && activePane ? (
            <ScriptPropertiesPanel
              config={selectedScriptIndicator}
              symbol={activeSymbol}
              timeframe={activeTimeframe}
              candles={activeCandles}
              onUpdate={handleUpdateScriptIndicator}
              onToggleVisibility={handleToggleIndicatorVisibility}
              onApplyToAll={
                layout && layout.panes.length > 1
                  ? () => void applyIndicatorsToAllPanes(activePane.id)
                  : undefined
              }
              onDelete={handleDeleteIndicator}
              onClose={() => setSelectedIndicatorId(null)}
            />
          ) : null}

          <ScriptEditorDrawer
            open={scriptDrawerOpen}
            onClose={() => setScriptDrawerOpen(false)}
            bars={activeCandles}
            symbol={activeSymbol}
            timeframe={activeTimeframe}
            onRunResult={(script, result) => {
              if (!result.ok || !activePane) return;
              const instId = `script_inst_${script.id}`;
              const existing = activePane.indicators.find((i) => i.id === instId);
              const defaultInputs: IndicatorConfig['inputs'] = {};
              for (const inp of result.inputs) {
                defaultInputs[inp.name] = existing?.inputs[inp.name] ?? inp.defaultValue;
              }
              const nextCfg: IndicatorConfig = {
                id: instId,
                type: CUSTOM_SCRIPT_TYPE,
                enabled: true,
                inputs: defaultInputs,
                color: existing?.color,
                lineWidth: existing?.lineWidth,
                scriptCode: script.code,
                scriptName: script.name,
              };
              handleUpdateScriptIndicator(nextCfg);
              controllerRef.current?.select(null);
              setSelectedIndicatorId(instId);
              setObjectTreeOpen(true);
            }}
          />
        </div>

        {alertsOpen && (
          <aside
            aria-label="Alerts sidebar"
            style={{
              width: 280,
              borderLeft: '1px solid #2a2e39',
              background: '#1e222d',
              display: 'flex',
              flexDirection: 'column',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '4px 6px 0' }}>
              <button
                type="button"
                aria-label="Close alerts panel"
                onClick={() => setAlertsOpen(false)}
                style={{ background: 'transparent', border: 'none', color: '#868d9d', cursor: 'pointer', padding: 2 }}
              >
                <X size={14} />
              </button>
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <AlertsPanel
                defaultSymbol={activeSymbol}
                currentPrice={currentActivePrice}
                alerts={liveAlerts.alerts}
                onCreate={liveAlerts.createAlert}
                onToggle={liveAlerts.toggleAlert}
                onDelete={liveAlerts.deleteAlert}
              />
            </div>
          </aside>
        )}

        {watchlistOpen && (
          <WatchlistSidebar
            activeSymbol={activeSymbol}
            onSelectSymbol={(sym) => {
              if (activePane) void updatePane(activePane.id, { symbol: sym });
            }}
            onCollapse={() => setWatchlistOpen(false)}
          />
        )}
      </div>

      <StatusBar
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenAccount={() => setAccountModalOpen(true)}
        onOpenLogin={() => setLoginModalOpen(true)}
      />

      <IndicatorPickerModal
        open={indicatorModalOpen}
        onClose={() => setIndicatorModalOpen(false)}
        onApply={handleApplyIndicator}
      />

      <LoginModal open={loginModalOpen} onClose={() => setLoginModalOpen(false)} />
      <AccountModal open={accountModalOpen} onClose={() => setAccountModalOpen(false)} />
      <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}

/** Complete dark-theme production V2 application wrapped in ErrorBoundary and AuthProvider. */
export default function V2App() {
  return (
    <ErrorBoundary title="MunkyCharts Application Error" fullScreen>
      <AuthProvider>
        <V2Workspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}
