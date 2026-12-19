import { useMemo, useState } from 'react';
import { Bell, List, X } from 'lucide-react';
import { ErrorBoundary } from '../../app/ErrorBoundary';
import { TIMEFRAMES, type Timeframe } from '../../data/timeframes';
import type { AlertRule } from '../../domain/alerts';
import { selectActiveLayout, useLayoutStore } from '../../store';
import { AlertBanner, AlertsPanel, type ActiveAlertBannerItem } from '../alerts';
import { ChartPane } from '../chart/ChartPane';
import { toIndicatorInstances } from '../layouts/layoutHelpers';
import { WatchlistSidebar } from '../watchlist/WatchlistSidebar';

export interface MobileShellProps {
  alerts: readonly AlertRule[];
  bannerAlerts: readonly ActiveAlertBannerItem[];
  currentPrice?: number;
  onCreateAlert: (rule: AlertRule) => void;
  onToggleAlert: (id: string) => void;
  onDeleteAlert: (id: string) => void;
  onDismissBanner: (alertId: string) => void;
  onSnoozeBanner: (alertId: string, durationSec: number) => void;
  onPriceUpdate?: (symbol: string, price: number) => void;
}

/**
 * Mobile view-only shell (< 768px) per §8A:
 * Full-screen read-only chart + compact symbol/timeframe bar + slide-out Watchlist drawer + Alerts modal.
 * Hides all drawing tools, layout management, scripting editor, and multi-chart grid.
 */
export function MobileShell({
  alerts,
  bannerAlerts,
  currentPrice,
  onCreateAlert,
  onToggleAlert,
  onDeleteAlert,
  onDismissBanner,
  onSnoozeBanner,
  onPriceUpdate,
}: MobileShellProps) {
  const layout = useLayoutStore(selectActiveLayout);
  const updatePane = useLayoutStore((s) => s.updatePane);

  const [watchlistDrawerOpen, setWatchlistDrawerOpen] = useState(false);
  const [alertsModalOpen, setAlertsModalOpen] = useState(false);

  const activePane = useMemo(() => {
    if (!layout) return undefined;
    return layout.panes.find((p) => p.id === layout.activePaneId) ?? layout.panes[0];
  }, [layout]);

  const indicatorInstances = useMemo(
    () => (activePane ? toIndicatorInstances(activePane.indicators) : []),
    [activePane],
  );

  if (!activePane) return null;

  const activeAlertCount = alerts.filter((a) => a.active).length;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100vw',
        height: '100dvh',
        background: '#0f1115',
        color: '#d1d4dc',
        overflow: 'hidden',
      }}
    >
      <header
        style={{
          height: 46,
          background: '#1e222d',
          borderBottom: '1px solid #2a2e39',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 10px',
          gap: 8,
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          aria-label="Open watchlist"
          onClick={() => setWatchlistDrawerOpen(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 10px',
            borderRadius: 6,
            border: '1px solid #2a2e39',
            background: '#131722',
            color: '#f0f3fa',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <List size={15} />
          <span>{activePane.symbol}</span>
        </button>

        <select
          aria-label="Timeframe"
          value={activePane.timeframe}
          onChange={(e) => void updatePane(activePane.id, { timeframe: e.target.value as Timeframe })}
          style={{
            background: '#131722',
            border: '1px solid #2a2e39',
            borderRadius: 6,
            color: '#d1d4dc',
            padding: '6px 8px',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          {TIMEFRAMES.map((tf) => (
            <option key={tf} value={tf}>
              {tf.toUpperCase()}
            </option>
          ))}
        </select>

        <button
          type="button"
          aria-label="Alerts"
          onClick={() => setAlertsModalOpen(true)}
          style={{
            position: 'relative',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 36,
            height: 36,
            borderRadius: 6,
            border: '1px solid #2a2e39',
            background: '#131722',
            color: '#d1d4dc',
            cursor: 'pointer',
          }}
        >
          <Bell size={16} />
          {activeAlertCount > 0 && (
            <span
              style={{
                position: 'absolute',
                top: -4,
                right: -4,
                minWidth: 16,
                height: 16,
                borderRadius: 999,
                background: '#2962ff',
                color: '#fff',
                fontSize: 10,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0 4px',
              }}
            >
              {activeAlertCount}
            </span>
          )}
        </button>
      </header>

      <AlertBanner
        alerts={bannerAlerts}
        onDismiss={onDismissBanner}
        onSnooze={onSnoozeBanner}
      />

      <main style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <ErrorBoundary title={`Chart (${activePane.symbol})`}>
          <ChartPane
            symbol={activePane.symbol}
            timeframe={activePane.timeframe}
            chartType={activePane.chartType}
            indicators={indicatorInstances}
            readOnly
            showHeader={false}
            onPriceUpdate={onPriceUpdate}
          />
        </ErrorBoundary>
      </main>

      {watchlistDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Watchlist drawer"
          onClick={() => setWatchlistDrawerOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 900,
            background: 'rgba(0, 0, 0, 0.55)',
            display: 'flex',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: '82%', maxWidth: 320, height: '100%', background: '#1e222d' }}
          >
            <WatchlistSidebar
              activeSymbol={activePane.symbol}
              width="100%"
              onSelectSymbol={(sym) => {
                void updatePane(activePane.id, { symbol: sym });
                setWatchlistDrawerOpen(false);
              }}
              onCollapse={() => setWatchlistDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      {alertsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Alerts"
          onClick={() => setAlertsModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 950,
            background: 'rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'flex-end',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              height: '80dvh',
              background: '#1e222d',
              borderTopLeftRadius: 12,
              borderTopRightRadius: 12,
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                padding: '6px 10px',
                borderBottom: '1px solid #2a2e39',
              }}
            >
              <button
                type="button"
                aria-label="Close alerts"
                onClick={() => setAlertsModalOpen(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#868d9d',
                  cursor: 'pointer',
                  padding: 4,
                }}
              >
                <X size={18} />
              </button>
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <AlertsPanel
                defaultSymbol={activePane.symbol}
                currentPrice={currentPrice}
                alerts={alerts}
                onCreate={onCreateAlert}
                onToggle={onToggleAlert}
                onDelete={onDeleteAlert}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
