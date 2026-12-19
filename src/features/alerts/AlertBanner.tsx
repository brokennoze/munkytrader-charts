import { AlertTriangle, Clock, VolumeX } from 'lucide-react';
import { stopLoop } from './soundLibrary';

export interface ActiveAlertBannerItem {
  alertId: string;
  symbol: string;
  message: string;
  triggerPrice: number;
  triggeredAt: number;
}

export interface AlertBannerProps {
  alerts: readonly ActiveAlertBannerItem[];
  onDismiss: (alertId: string) => void;
  /** Snooze duration in seconds (default 300s = 5 minutes). */
  onSnooze: (alertId: string, durationSec: number) => void;
  snoozeDurationSec?: number;
}

const DEFAULT_SNOOZE_SEC = 300;

/** Persistent top banner displayed when repeating alerts trigger; stops audio on dismiss/snooze. */
export function AlertBanner({
  alerts,
  onDismiss,
  onSnooze,
  snoozeDurationSec = DEFAULT_SNOOZE_SEC,
}: AlertBannerProps) {
  if (alerts.length === 0) return null;

  const handleDismiss = (alertId: string) => {
    stopLoop(alertId);
    onDismiss(alertId);
  };

  const handleSnooze = (alertId: string) => {
    stopLoop(alertId);
    onSnooze(alertId, snoozeDurationSec);
  };

  const snoozeMins = Math.max(1, Math.round(snoozeDurationSec / 60));

  return (
    <div
      role="alert"
      aria-live="assertive"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        padding: '8px 12px',
        background: '#2c1d1e',
        borderBottom: '1px solid #ef5350',
        color: '#f8fafc',
        fontSize: 13,
      }}
    >
      {alerts.map((item) => (
        <div
          key={item.alertId}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={16} color="#ff9800" />
            <strong style={{ color: '#ffffff' }}>{item.symbol}</strong>
            <span>{item.message}</span>
            <span style={{ color: '#ffb74d', fontVariantNumeric: 'tabular-nums' }}>
              @ {item.triggerPrice}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              onClick={() => handleSnooze(item.alertId)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 10px',
                borderRadius: 4,
                border: '1px solid #5c4033',
                background: '#3d2b24',
                color: '#ffd54f',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 500,
              }}
            >
              <Clock size={13} />
              Snooze {snoozeMins}m
            </button>
            <button
              type="button"
              onClick={() => handleDismiss(item.alertId)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 10px',
                borderRadius: 4,
                border: 'none',
                background: '#ef5350',
                color: '#ffffff',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <VolumeX size={13} />
              Dismiss
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
