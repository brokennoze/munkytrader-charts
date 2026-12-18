import { useState } from 'react';
import { Bell, BellOff, Play, Plus, Trash2, Volume2 } from 'lucide-react';
import {
  ALERT_SOUND_IDS,
  AlertRuleSchema,
  DEFAULT_SOUND_CONFIG,
  type AlertCondition,
  type AlertFrequency,
  type AlertRule,
  type AlertSoundId,
  type AlertSoundRepeat,
} from '../../domain/alerts';
import { playOnce, SOUND_LABELS, unlockAudio } from './soundLibrary';

export interface AlertsPanelProps {
  defaultSymbol: string;
  currentPrice?: number;
  alerts: readonly AlertRule[];
  onCreate: (rule: AlertRule) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

type PriceConditionKind =
  | 'price_crossing'
  | 'price_crossing_up'
  | 'price_crossing_down'
  | 'price_above'
  | 'price_below';

const CONDITION_LABELS: Readonly<Record<PriceConditionKind, string>> = {
  price_crossing: 'Crossing',
  price_crossing_up: 'Crossing Up',
  price_crossing_down: 'Crossing Down',
  price_above: 'Greater Than',
  price_below: 'Less Than',
};

const fieldStyle: React.CSSProperties = {
  background: '#131722',
  border: '1px solid #2a2e39',
  borderRadius: 4,
  color: '#d1d4dc',
  padding: '6px 8px',
  fontSize: 12,
  width: '100%',
};

function describeCondition(c: AlertCondition): string {
  if (c.kind === 'drawing_touch') {
    return `Touches drawing ${c.drawingId}`;
  }
  return `${CONDITION_LABELS[c.kind]} ${c.price}`;
}

/** Dark-theme alerts management panel with creation form, sound picker, and sound preview. */
export function AlertsPanel({
  defaultSymbol,
  currentPrice,
  alerts,
  onCreate,
  onToggle,
  onDelete,
}: AlertsPanelProps) {
  const [symbol, setSymbol] = useState(defaultSymbol);
  const [kind, setKind] = useState<PriceConditionKind>('price_crossing');
  const [price, setPrice] = useState(currentPrice ? String(currentPrice) : '');
  const [frequency, setFrequency] = useState<AlertFrequency>('once');
  const [soundId, setSoundId] = useState<AlertSoundId>(DEFAULT_SOUND_CONFIG.soundId);
  const [repeat, setRepeat] = useState<AlertSoundRepeat>(DEFAULT_SOUND_CONFIG.repeat);
  const [volume, setVolume] = useState(DEFAULT_SOUND_CONFIG.volume);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleTestSound = () => {
    unlockAudio();
    playOnce(soundId, volume);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    const numericPrice = Number(price);
    const candidate = {
      id: `alert-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      symbol: symbol.trim().toUpperCase(),
      message: message.trim() || undefined,
      condition: { kind, price: numericPrice },
      frequency,
      cooldownSec: frequency === 'every_time' ? 60 : 0,
      active: true,
      armed: false,
      actions: [
        {
          type: 'notify' as const,
          channels: ['in_app' as const, 'push' as const],
          sound: {
            soundId,
            repeat,
            repeatCount: 3,
            repeatIntervalSec: 5,
            volume,
          },
        },
      ],
      lastTriggeredAt: null,
      triggerCount: 0,
      createdAt: Math.floor(Date.now() / 1000),
    };

    const parsed = AlertRuleSchema.safeParse(candidate);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please enter a valid symbol and target price.');
      return;
    }

    setError(null);
    onCreate(parsed.data);
    setMessage('');
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: '#1e222d',
        color: '#d1d4dc',
        fontSize: 13,
      }}
    >
      <div
        style={{
          padding: '10px 12px',
          borderBottom: '1px solid #2a2e39',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <Bell size={15} />
        <span>Alerts ({alerts.length})</span>
      </div>

      <form
        onSubmit={handleSubmit}
        style={{
          padding: 12,
          borderBottom: '1px solid #2a2e39',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            aria-label="Symbol"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            placeholder="BTCUSD"
            style={{ ...fieldStyle, flex: 1 }}
          />
          <select
            aria-label="Condition"
            value={kind}
            onChange={(e) => setKind(e.target.value as PriceConditionKind)}
            style={{ ...fieldStyle, flex: 1.3 }}
          >
            {(Object.keys(CONDITION_LABELS) as PriceConditionKind[]).map((k) => (
              <option key={k} value={k}>
                {CONDITION_LABELS[k]}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <input
            aria-label="Target price"
            type="number"
            step="any"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="Target price"
            style={{ ...fieldStyle, flex: 1 }}
          />
          <select
            aria-label="Frequency"
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as AlertFrequency)}
            style={{ ...fieldStyle, flex: 1 }}
          >
            <option value="once">Only Once</option>
            <option value="every_time">Every Time</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <select
            aria-label="Alert sound"
            value={soundId}
            onChange={(e) => setSoundId(e.target.value as AlertSoundId)}
            style={{ ...fieldStyle, flex: 1.2 }}
          >
            {ALERT_SOUND_IDS.map((id) => (
              <option key={id} value={id}>
                {SOUND_LABELS[id]}
              </option>
            ))}
          </select>
          <select
            aria-label="Sound repeat"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value as AlertSoundRepeat)}
            style={{ ...fieldStyle, flex: 1 }}
          >
            <option value="once">Play Once</option>
            <option value="times">3 Times</option>
            <option value="until_dismissed">Until Dismissed</option>
          </select>
          <button
            type="button"
            title="Test sound"
            aria-label="Test sound"
            onClick={handleTestSound}
            style={{
              background: '#2a2e39',
              border: 'none',
              color: '#d1d4dc',
              borderRadius: 4,
              padding: '6px 8px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <Play size={13} />
          </button>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: '#868d9d' }}>
          <Volume2 size={13} />
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Sound volume"
            style={{ flex: 1 }}
          />
          <span>{Math.round(volume * 100)}%</span>
        </label>

        <input
          aria-label="Alert note"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Optional note..."
          style={fieldStyle}
        />

        {error && (
          <div role="alert" style={{ color: '#ef5350', fontSize: 11 }}>
            {error}
          </div>
        )}

        <button
          type="submit"
          style={{
            background: '#2962ff',
            color: '#fff',
            border: 'none',
            borderRadius: 4,
            padding: '7px 10px',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          <Plus size={14} />
          Create Alert
        </button>
      </form>

      <div style={{ flex: 1, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {alerts.length === 0 && (
          <div style={{ padding: 16, textAlign: 'center', color: '#868d9d', fontSize: 12 }}>
            No alerts yet. Create one above.
          </div>
        )}
        {alerts.map((rule) => (
          <div
            key={rule.id}
            style={{
              padding: '8px 10px',
              borderRadius: 5,
              background: '#131722',
              border: '1px solid #2a2e39',
              opacity: rule.active ? 1 : 0.55,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, color: '#e0e3eb', fontSize: 12 }}>
                {rule.symbol} · {describeCondition(rule.condition)}
              </div>
              {rule.message && (
                <div style={{ fontSize: 11, color: '#868d9d', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {rule.message}
                </div>
              )}
              <div style={{ fontSize: 10, color: '#6b7280', marginTop: 2 }}>
                {rule.frequency === 'once' ? 'Once' : `Every time (${rule.cooldownSec}s)`}
                {rule.triggerCount > 0 ? ` · Fired ${rule.triggerCount}x` : ''}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
              <button
                type="button"
                aria-label={rule.active ? 'Pause alert' : 'Activate alert'}
                title={rule.active ? 'Pause' : 'Activate'}
                onClick={() => onToggle(rule.id)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: rule.active ? '#26a69a' : '#868d9d',
                  cursor: 'pointer',
                  padding: 4,
                }}
              >
                {rule.active ? <Bell size={14} /> : <BellOff size={14} />}
              </button>
              <button
                type="button"
                aria-label="Delete alert"
                title="Delete"
                onClick={() => onDelete(rule.id)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#868d9d',
                  cursor: 'pointer',
                  padding: 4,
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
