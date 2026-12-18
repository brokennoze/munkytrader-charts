import { Eye, EyeOff, Settings, X } from 'lucide-react';
import {
  formatIndicatorTitle,
  type IndicatorInstance,
  type IndicatorOutputSeries,
} from '../../domain/indicators';

export interface IndicatorLegendProps {
  instances: readonly IndicatorInstance[];
  /** Optional map of instance.id -> computed series to show latest numeric readout. */
  seriesByInstanceId?: Readonly<Record<string, readonly IndicatorOutputSeries[]>>;
  onToggleVisibility: (id: string) => void;
  onOpenSettings: (instance: IndicatorInstance) => void;
  onRemove: (id: string) => void;
}

function formatReadout(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return value.toFixed(1);
  if (abs >= 100) return value.toFixed(2);
  return value.toFixed(4);
}

const iconButtonStyle: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: '#868d9d',
  cursor: 'pointer',
  padding: 2,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 3,
};

/** Compact TradingView-style indicator legend for chart overlays or sub-panes. */
export function IndicatorLegend({
  instances,
  seriesByInstanceId,
  onToggleVisibility,
  onOpenSettings,
  onRemove,
}: IndicatorLegendProps) {
  if (instances.length === 0) return null;

  return (
    <div
      aria-label="Active indicators"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        fontSize: 12,
        color: '#d1d4dc',
        pointerEvents: 'auto',
        userSelect: 'none',
      }}
    >
      {instances.map((inst) => {
        const title = formatIndicatorTitle(inst);
        const series = seriesByInstanceId?.[inst.id] ?? [];
        return (
          <div
            key={inst.id}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '2px 6px',
              borderRadius: 4,
              background: 'rgba(19, 23, 34, 0.78)',
              border: '1px solid rgba(42, 46, 57, 0.85)',
              opacity: inst.visible ? 1 : 0.5,
              width: 'fit-content',
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: inst.style.color,
                flexShrink: 0,
              }}
            />
            <span style={{ fontWeight: 500, color: '#e0e3eb' }}>{title}</span>

            {inst.visible && series.length > 0 && (
              <span style={{ display: 'inline-flex', gap: 6, fontVariantNumeric: 'tabular-nums' }}>
                {series.map((s) => {
                  const last = s.data[s.data.length - 1];
                  if (!last) return null;
                  return (
                    <span key={s.key} style={{ color: s.color }}>
                      {series.length > 1 ? `${s.label}: ` : ''}
                      {formatReadout(last.value)}
                    </span>
                  );
                })}
              </span>
            )}

            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, marginLeft: 4 }}>
              <button
                type="button"
                aria-label={inst.visible ? `Hide ${title}` : `Show ${title}`}
                title={inst.visible ? 'Hide' : 'Show'}
                onClick={() => onToggleVisibility(inst.id)}
                style={iconButtonStyle}
              >
                {inst.visible ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>
              <button
                type="button"
                aria-label={`Settings for ${title}`}
                title="Settings"
                onClick={() => onOpenSettings(inst)}
                style={iconButtonStyle}
              >
                <Settings size={13} />
              </button>
              <button
                type="button"
                aria-label={`Remove ${title}`}
                title="Remove"
                onClick={() => onRemove(inst.id)}
                style={iconButtonStyle}
              >
                <X size={13} />
              </button>
            </span>
          </div>
        );
      })}
    </div>
  );
}
