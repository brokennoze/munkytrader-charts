import { useMemo } from 'react';
import { Code2, Copy, Eye, EyeOff, Trash2 } from 'lucide-react';
import { Button, Checkbox, FormField, Input, Panel, PanelHeader, Select } from '../../components/ui';
import type { Candle } from '../../data/timeframes';
import type { IndicatorConfig } from '../../storage/schemas';
import { runScriptSync } from '../scripting';

export interface ScriptPropertiesPanelProps {
  config: IndicatorConfig;
  symbol: string;
  timeframe: string;
  candles: readonly Candle[];
  onUpdate: (next: IndicatorConfig) => void;
  onToggleVisibility: (id: string) => void;
  onApplyToAll?: () => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const SWATCHES = ['#2962ff', '#26a69a', '#ef5350', '#ff9800', '#ab47bc', '#e0e3eb'] as const;

/** Compact floating inspector for editing a custom script indicator's inputs and style on the active chart. */
export function ScriptPropertiesPanel({
  config,
  symbol,
  timeframe,
  candles,
  onUpdate,
  onToggleVisibility,
  onApplyToAll,
  onDelete,
  onClose,
}: ScriptPropertiesPanelProps) {
  const discoveredInputs = useMemo(() => {
    if (!config.scriptCode || candles.length === 0) return [];
    try {
      const res = runScriptSync({
        code: config.scriptCode,
        bars: candles,
        symbol,
        timeframe,
        inputOverrides: config.inputs,
      });
      return res.inputs;
    } catch {
      return [];
    }
  }, [config.scriptCode, config.inputs, candles, symbol, timeframe]);

  const title = config.scriptName || 'Custom Script';

  const handleInputChange = (name: string, value: number | boolean | string) => {
    onUpdate({
      ...config,
      inputs: {
        ...config.inputs,
        [name]: value,
      },
    });
  };

  return (
    <Panel
      role="region"
      aria-label="Script properties"
      className="absolute left-3 top-11 z-30 w-60 rounded-lg bg-[#1e222d]/95 text-xs shadow-2xl"
    >
      <PanelHeader
        title={
          <span className="flex min-w-0 flex-col">
            <span className="inline-flex items-center gap-1 truncate font-semibold">
              <Code2 size={12} className="shrink-0 text-[#5b9cf6]" />
              <span className="truncate">{title}</span>
            </span>
            <span className="truncate text-[10px] font-normal text-[#868d9d]">{symbol}</span>
          </span>
        }
        onClose={onClose}
        closeLabel="Close script properties"
        className="rounded-t-lg bg-transparent px-2.5 py-2"
      />

      <div className="flex flex-col gap-2.5 p-2.5">
        {discoveredInputs.map((input) => {
          const label = input.label || input.name;
          if (input.type === 'number') {
            const val = Number(config.inputs[input.name] ?? input.defaultValue);
            return (
              <FormField key={input.name} label={label}>
                <Input
                  fullWidth
                  type="number"
                  aria-label={label}
                  min={input.min}
                  max={input.max}
                  step={input.step ?? 1}
                  value={Number.isFinite(val) ? val : input.defaultValue}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    if (Number.isFinite(next)) handleInputChange(input.name, next);
                  }}
                  className="px-1.5 py-1"
                />
              </FormField>
            );
          }
          if (input.type === 'boolean') {
            const checked = Boolean(config.inputs[input.name] ?? input.defaultValue);
            return (
              <Checkbox
                key={input.name}
                checked={checked}
                label={label}
                onChange={(e) => handleInputChange(input.name, e.target.checked)}
              />
            );
          }
          const strVal = String(config.inputs[input.name] ?? input.defaultValue);
          if (input.options && input.options.length > 0) {
            return (
              <FormField key={input.name} label={label}>
                <Select
                  fullWidth
                  aria-label={label}
                  value={strVal}
                  onChange={(e) => handleInputChange(input.name, e.target.value)}
                  className="px-1.5 py-1"
                >
                  {input.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </Select>
              </FormField>
            );
          }
          return (
            <FormField key={input.name} label={label}>
              <Input
                fullWidth
                type="text"
                aria-label={label}
                value={strVal}
                onChange={(e) => handleInputChange(input.name, e.target.value)}
                className="px-1.5 py-1"
              />
            </FormField>
          );
        })}

        <FormField label="Color (single-line)">
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              aria-label="Script color"
              value={config.color && config.color.startsWith('#') ? config.color : '#2962ff'}
              onChange={(e) => onUpdate({ ...config, color: e.target.value })}
              className="h-6 w-7 cursor-pointer border border-[#2a2e39] bg-[#131722]"
            />
            {SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Color ${swatch}`}
                onClick={() => onUpdate({ ...config, color: swatch })}
                style={{ background: swatch }}
                className={`h-[18px] w-[18px] cursor-pointer rounded-full p-0 ${
                  config.color === swatch
                    ? 'border-2 border-white'
                    : 'border border-[#363a45]'
                }`}
              />
            ))}
          </div>
        </FormField>

        <FormField label="Line Width">
          <Select
            fullWidth
            aria-label="Script line width"
            value={config.lineWidth ?? 2}
            onChange={(e) => onUpdate({ ...config, lineWidth: Number(e.target.value) })}
            className="px-1.5 py-1"
          >
            {[1, 2, 3, 4, 6].map((w) => (
              <option key={w} value={w}>
                {w}px
              </option>
            ))}
          </Select>
        </FormField>

        <div className="flex items-center gap-1.5 pt-0.5">
          <Button
            aria-label={config.enabled ? 'Hide script' : 'Show script'}
            onClick={() => onToggleVisibility(config.id)}
            className="inline-flex flex-1 items-center justify-center gap-1 bg-[#2a2e39] px-2 py-1 text-[11px] text-[#d1d4dc]"
          >
            {config.enabled ? <Eye size={13} /> : <EyeOff size={13} />}
            {config.enabled ? 'Visible' : 'Hidden'}
          </Button>

          {onApplyToAll && (
            <Button
              aria-label="Apply indicators to all charts"
              title="Apply this chart's indicators and scripts to all charts"
              onClick={onApplyToAll}
              className="inline-flex flex-1 items-center justify-center gap-1 bg-[#2a2e39] px-2 py-1 text-[11px] text-[#d1d4dc]"
            >
              <Copy size={12} />
              All Charts
            </Button>
          )}

          <Button
            variant="danger"
            aria-label="Delete script indicator"
            title="Remove script from this chart"
            onClick={() => onDelete(config.id)}
            className="inline-flex items-center justify-center px-2 py-1"
          >
            <Trash2 size={13} />
          </Button>
        </div>
      </div>
    </Panel>
  );
}

