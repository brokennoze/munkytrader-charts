import { Button, Checkbox, Dialog, FormField } from '../../components/ui';
import type { PaneAppearance } from '../../storage/schemas';

export interface ChartSettingsDialogProps {
  open: boolean;
  symbol: string;
  appearance: PaneAppearance;
  onChange: (next: PaneAppearance) => void;
  onReset: () => void;
  onClose: () => void;
}

const DEFAULTS: Required<PaneAppearance> = {
  backgroundColor: '#0f1115',
  textColor: '#b2b5be',
  upColor: '#26a69a',
  downColor: '#ef5350',
  showGrid: true,
};

/** Modal dialog for customizing a chart pane's background, text, candle colors, and grid visibility. */
export function ChartSettingsDialog({
  open,
  symbol,
  appearance,
  onChange,
  onReset,
  onClose,
}: ChartSettingsDialogProps) {
  const value: Required<PaneAppearance> = {
    backgroundColor: appearance.backgroundColor ?? DEFAULTS.backgroundColor,
    textColor: appearance.textColor ?? DEFAULTS.textColor,
    upColor: appearance.upColor ?? DEFAULTS.upColor,
    downColor: appearance.downColor ?? DEFAULTS.downColor,
    showGrid: appearance.showGrid ?? DEFAULTS.showGrid,
  };

  const update = (patch: Partial<PaneAppearance>) => onChange({ ...appearance, ...patch });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-[360px]"
      title={`Chart Settings · ${symbol}`}
      ariaLabel="Chart settings"
    >
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Background">
            <input
              type="color"
              aria-label="Background color"
              value={value.backgroundColor}
              onChange={(e) => update({ backgroundColor: e.target.value })}
              className="h-8 w-full cursor-pointer rounded border border-[#2a2e39] bg-[#131722] p-0.5"
            />
          </FormField>
          <FormField label="Axis Text">
            <input
              type="color"
              aria-label="Axis text color"
              value={value.textColor}
              onChange={(e) => update({ textColor: e.target.value })}
              className="h-8 w-full cursor-pointer rounded border border-[#2a2e39] bg-[#131722] p-0.5"
            />
          </FormField>
          <FormField label="Bullish Candle">
            <input
              type="color"
              aria-label="Bullish candle color"
              value={value.upColor}
              onChange={(e) => update({ upColor: e.target.value })}
              className="h-8 w-full cursor-pointer rounded border border-[#2a2e39] bg-[#131722] p-0.5"
            />
          </FormField>
          <FormField label="Bearish Candle">
            <input
              type="color"
              aria-label="Bearish candle color"
              value={value.downColor}
              onChange={(e) => update({ downColor: e.target.value })}
              className="h-8 w-full cursor-pointer rounded border border-[#2a2e39] bg-[#131722] p-0.5"
            />
          </FormField>
        </div>

        <Checkbox
          label="Show grid lines"
          checked={value.showGrid}
          onChange={(e) => update({ showGrid: e.target.checked })}
        />

        <div className="flex items-center justify-between border-t border-[#2a2e39] pt-3">
          <Button variant="ghost" onClick={onReset} className="px-2.5 py-1">
            Reset defaults
          </Button>
          <Button variant="primary" onClick={onClose} className="px-3.5 py-1">
            Done
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
