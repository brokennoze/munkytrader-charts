import { useState } from 'react';
import { Bell, BellOff, Play, Plus, Trash2, Volume2 } from 'lucide-react';
import { Button, Input, Panel, PanelHeader, Select } from '../../components/ui';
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

function describeCondition(c: AlertCondition): string {
  if (c.kind === 'drawing_touch') return `Touches drawing ${c.drawingId}`;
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
          sound: { soundId, repeat, repeatCount: 3, repeatIntervalSec: 5, volume },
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
    <Panel bordered={false} className="h-full text-[13px]">
      <PanelHeader
        title={
          <span className="inline-flex items-center gap-1.5">
            <Bell size={15} />
            <span>Alerts ({alerts.length})</span>
          </span>
        }
        className="bg-transparent px-3 py-2.5 text-[13px]"
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-2 border-b border-[#2a2e39] p-3">
        <div className="flex gap-1.5">
          <Input
            aria-label="Symbol"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            placeholder="BTCUSD"
            className="min-w-0 flex-1"
          />
          <Select
            aria-label="Condition"
            value={kind}
            onChange={(e) => setKind(e.target.value as PriceConditionKind)}
            className="min-w-0 flex-[1.3]"
          >
            {(Object.keys(CONDITION_LABELS) as PriceConditionKind[]).map((k) => (
              <option key={k} value={k}>
                {CONDITION_LABELS[k]}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex gap-1.5">
          <Input
            aria-label="Target price"
            type="number"
            step="any"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="Target price"
            className="min-w-0 flex-1"
          />
          <Select
            aria-label="Frequency"
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as AlertFrequency)}
            className="min-w-0 flex-1"
          >
            <option value="once">Only Once</option>
            <option value="every_time">Every Time</option>
          </Select>
        </div>

        <div className="flex items-center gap-1.5">
          <Select
            aria-label="Alert sound"
            value={soundId}
            onChange={(e) => setSoundId(e.target.value as AlertSoundId)}
            className="min-w-0 flex-[1.2]"
          >
            {ALERT_SOUND_IDS.map((id) => (
              <option key={id} value={id}>
                {SOUND_LABELS[id]}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Sound repeat"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value as AlertSoundRepeat)}
            className="min-w-0 flex-1"
          >
            <option value="once">Play Once</option>
            <option value="times">3 Times</option>
            <option value="until_dismissed">Until Dismissed</option>
          </Select>
          <Button
            title="Test sound"
            aria-label="Test sound"
            onClick={handleTestSound}
            className="inline-flex items-center bg-[#2a2e39] px-2 py-1.5"
          >
            <Play size={13} />
          </Button>
        </div>

        <label className="flex items-center gap-2 text-[11px] text-[#868d9d]">
          <Volume2 size={13} />
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Sound volume"
            className="flex-1 accent-[#2962ff]"
          />
          <span>{Math.round(volume * 100)}%</span>
        </label>

        <Input
          fullWidth
          aria-label="Alert note"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Optional note..."
        />

        {error && (
          <div role="alert" className="text-[11px] text-[#ef5350]">
            {error}
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 font-semibold"
        >
          <Plus size={14} />
          Create Alert
        </Button>
      </form>

      <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto p-2">
        {alerts.length === 0 && (
          <div className="p-4 text-center text-xs text-[#868d9d]">
            No alerts yet. Create one above.
          </div>
        )}
        {alerts.map((rule) => (
          <div
            key={rule.id}
            className={`flex items-center justify-between gap-2 rounded border border-[#2a2e39] bg-[#131722] px-2.5 py-2 ${
              rule.active ? 'opacity-100' : 'opacity-55'
            }`}
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#e0e3eb]">
                {rule.symbol} · {describeCondition(rule.condition)}
              </div>
              {rule.message && (
                <div className="truncate text-[11px] text-[#868d9d]">{rule.message}</div>
              )}
              <div className="mt-0.5 text-[10px] text-[#6b7280]">
                {rule.frequency === 'once' ? 'Once' : `Every time (${rule.cooldownSec}s)`}
                {rule.triggerCount > 0 ? ` · Fired ${rule.triggerCount}x` : ''}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant="icon"
                aria-label={rule.active ? 'Pause alert' : 'Activate alert'}
                title={rule.active ? 'Pause' : 'Activate'}
                onClick={() => onToggle(rule.id)}
                className={rule.active ? 'text-[#26a69a]' : ''}
              >
                {rule.active ? <Bell size={14} /> : <BellOff size={14} />}
              </Button>
              <Button
                variant="icon"
                aria-label="Delete alert"
                title="Delete"
                onClick={() => onDelete(rule.id)}
              >
                <Trash2 size={14} />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
