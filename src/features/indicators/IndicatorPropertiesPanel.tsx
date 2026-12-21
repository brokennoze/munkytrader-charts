import { Copy, Eye, EyeOff, Trash2 } from 'lucide-react';
import { Button, FormField, Input, Panel, PanelHeader, Select } from '../../components/ui';
import {
  formatIndicatorTitle,
  getIndicatorDefinition,
  IndicatorStyleSchema,
  PRICE_SOURCES,
  type IndicatorInputValue,
  type IndicatorInstance,
} from '../../domain/indicators';

export interface IndicatorPropertiesPanelProps {
  instance: IndicatorInstance;
  symbol: string;
  onUpdate: (next: IndicatorInstance) => void;
  onToggleVisibility: (id: string) => void;
  onApplyToAll?: () => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const SWATCHES = ['#2962ff', '#26a69a', '#ef5350', '#ff9800', '#ab47bc', '#e0e3eb'] as const;

/** Compact floating inspector for editing a single indicator instance on the active chart pane. */
export function IndicatorPropertiesPanel({
  instance,
  symbol,
  onUpdate,
  onToggleVisibility,
  onApplyToAll,
  onDelete,
  onClose,
}: IndicatorPropertiesPanelProps) {
  const def = getIndicatorDefinition(instance.indicatorId);
  const title = formatIndicatorTitle(instance);

  const handleInputChange = (key: string, value: IndicatorInputValue) => {
    const nextInputs = { ...instance.inputs, [key]: value };
    const parsed = def.inputsSchema.safeParse(nextInputs);
    if (parsed.success) {
      onUpdate({ ...instance, inputs: parsed.data });
    }
  };

  const handleStyleChange = (patch: { color?: string; lineWidth?: number }) => {
    const parsed = IndicatorStyleSchema.safeParse({ ...instance.style, ...patch });
    if (parsed.success) {
      onUpdate({ ...instance, style: parsed.data });
    }
  };

  return (
    <Panel
      role="region"
      aria-label="Indicator properties"
      className="absolute left-3 top-11 z-30 w-60 rounded-lg bg-[#1e222d]/95 text-xs shadow-2xl"
    >
      <PanelHeader
        title={
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold">{title}</span>
            <span className="truncate text-[10px] font-normal text-[#868d9d]">{symbol}</span>
          </span>
        }
        onClose={onClose}
        closeLabel="Close indicator properties"
        className="rounded-t-lg bg-transparent px-2.5 py-2"
      />

      <div className="flex flex-col gap-2.5 p-2.5">
        {def.inputFields.map((field) => (
          <FormField key={field.key} label={field.label}>
            {field.kind === 'number' ? (
              <Input
                fullWidth
                type="number"
                aria-label={field.label}
                min={field.min}
                max={field.max}
                step={field.step ?? 1}
                value={Number(instance.inputs[field.key] ?? def.defaultInputs[field.key] ?? 0)}
                onChange={(e) => handleInputChange(field.key, Number(e.target.value))}
                className="px-1.5 py-1"
              />
            ) : (
              <Select
                fullWidth
                aria-label={field.label}
                value={String(instance.inputs[field.key] ?? 'close')}
                onChange={(e) => handleInputChange(field.key, e.target.value)}
                className="px-1.5 py-1"
              >
                {PRICE_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src.toUpperCase()}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        ))}

        <FormField label="Color">
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              aria-label="Indicator color"
              value={instance.style.color.startsWith('#') ? instance.style.color : '#2962ff'}
              onChange={(e) => handleStyleChange({ color: e.target.value })}
              className="h-6 w-7 cursor-pointer border border-[#2a2e39] bg-[#131722]"
            />
            {SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Color ${swatch}`}
                onClick={() => handleStyleChange({ color: swatch })}
                style={{ background: swatch }}
                className={`h-[18px] w-[18px] cursor-pointer rounded-full p-0 ${
                  instance.style.color === swatch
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
            aria-label="Indicator line width"
            value={instance.style.lineWidth}
            onChange={(e) => handleStyleChange({ lineWidth: Number(e.target.value) })}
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
            aria-label={instance.visible ? 'Hide indicator' : 'Show indicator'}
            onClick={() => onToggleVisibility(instance.id)}
            className="inline-flex flex-1 items-center justify-center gap-1 bg-[#2a2e39] px-2 py-1 text-[11px] text-[#d1d4dc]"
          >
            {instance.visible ? <Eye size={13} /> : <EyeOff size={13} />}
            {instance.visible ? 'Visible' : 'Hidden'}
          </Button>

          {onApplyToAll && (
            <Button
              aria-label="Apply indicators to all charts"
              title="Apply this chart's indicators and styles to all charts"
              onClick={onApplyToAll}
              className="inline-flex flex-1 items-center justify-center gap-1 bg-[#2a2e39] px-2 py-1 text-[11px] text-[#d1d4dc]"
            >
              <Copy size={12} />
              All Charts
            </Button>
          )}

          <Button
            variant="danger"
            aria-label="Delete indicator"
            title="Remove indicator from this chart"
            onClick={() => onDelete(instance.id)}
            className="inline-flex items-center justify-center px-2 py-1"
          >
            <Trash2 size={13} />
          </Button>
        </div>
      </div>
    </Panel>
  );
}
