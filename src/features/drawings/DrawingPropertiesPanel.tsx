import { Eye, EyeOff, Lock, Trash2, Unlock } from 'lucide-react';
import { Button, FormField, Input, Panel, PanelHeader, Select } from '../../components/ui';
import type { Drawing, DrawingPatch, DrawingStyle } from '../../domain/drawings';

export interface DrawingPropertiesPanelProps {
  drawing: Drawing;
  onUpdate: (id: string, patch: DrawingPatch) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const SWATCHES = ['#2962ff', '#26a69a', '#ef5350', '#ff9800', '#ab47bc', '#e0e3eb'] as const;
const LINE_STYLES: readonly DrawingStyle['dash'][] = ['solid', 'dashed', 'dotted'];

/** Compact floating inspector for the currently selected drawing. */
export function DrawingPropertiesPanel({
  drawing,
  onUpdate,
  onDelete,
  onClose,
}: DrawingPropertiesPanelProps) {
  const updateStyle = (patch: Partial<DrawingStyle>) => {
    onUpdate(drawing.id, { style: { ...drawing.style, ...patch } });
  };

  return (
    <Panel
      role="region"
      aria-label="Drawing properties"
      className="absolute left-3 top-11 z-30 w-60 rounded-lg bg-[#1e222d]/95 text-xs shadow-2xl"
    >
      <PanelHeader
        title={<span className="capitalize">{drawing.kind} Properties</span>}
        onClose={onClose}
        closeLabel="Close drawing properties"
        className="rounded-t-lg bg-transparent px-2.5 py-2"
      />

      <div className="flex flex-col gap-2.5 p-2.5">
        <FormField label="Color">
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              aria-label="Drawing color"
              value={drawing.style.color.startsWith('#') ? drawing.style.color : '#2962ff'}
              onChange={(e) => updateStyle({ color: e.target.value })}
              className="h-6 w-7 cursor-pointer border border-[#2a2e39] bg-[#131722]"
            />
            {SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Color ${swatch}`}
                onClick={() => updateStyle({ color: swatch })}
                style={{ background: swatch }}
                className={`h-[18px] w-[18px] cursor-pointer rounded-full p-0 ${
                  drawing.style.color === swatch
                    ? 'border-2 border-white'
                    : 'border border-[#363a45]'
                }`}
              />
            ))}
          </div>
        </FormField>

        <div className="flex gap-2">
          <FormField label="Width" className="flex-1">
            <Select
              fullWidth
              aria-label="Line width"
              value={drawing.style.width}
              onChange={(e) => updateStyle({ width: Number(e.target.value) })}
              className="px-1.5 py-1"
            >
              {[1, 2, 3, 4, 6].map((w) => (
                <option key={w} value={w}>
                  {w}px
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Style" className="flex-[1.3]">
            <Select
              fullWidth
              aria-label="Line style"
              value={drawing.style.dash}
              onChange={(e) => updateStyle({ dash: e.target.value as DrawingStyle['dash'] })}
              className="px-1.5 py-1"
            >
              {LINE_STYLES.map((s) => (
                <option key={s} value={s}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        <FormField
          label={
            <span className="flex w-full justify-between">
              <span>Opacity</span>
              <span>{Math.round(drawing.style.opacity * 100)}%</span>
            </span>
          }
        >
          <input
            type="range"
            aria-label="Drawing opacity"
            min={0.1}
            max={1}
            step={0.05}
            value={drawing.style.opacity}
            onChange={(e) => updateStyle({ opacity: Number(e.target.value) })}
            className="accent-[#2962ff]"
          />
        </FormField>

        <FormField label="Label">
          <Input
            fullWidth
            type="text"
            aria-label="Drawing label"
            value={drawing.text ?? ''}
            onChange={(e) => onUpdate(drawing.id, { text: e.target.value })}
            placeholder="Optional label..."
            className="px-1.5 py-1"
          />
        </FormField>

        <div className="flex items-center gap-1.5 pt-0.5">
          <Button
            aria-label={drawing.locked ? 'Unlock drawing' : 'Lock drawing'}
            onClick={() => onUpdate(drawing.id, { locked: !drawing.locked })}
            className={`inline-flex flex-1 items-center justify-center gap-1 bg-[#2a2e39] px-2 py-1 text-[11px] ${
              drawing.locked ? 'text-[#ff9800]' : 'text-[#d1d4dc]'
            }`}
          >
            {drawing.locked ? <Lock size={13} /> : <Unlock size={13} />}
            {drawing.locked ? 'Locked' : 'Lock'}
          </Button>

          <Button
            aria-label={drawing.visible ? 'Hide drawing' : 'Show drawing'}
            onClick={() => onUpdate(drawing.id, { visible: !drawing.visible })}
            className="inline-flex flex-1 items-center justify-center gap-1 bg-[#2a2e39] px-2 py-1 text-[11px] text-[#d1d4dc]"
          >
            {drawing.visible ? <Eye size={13} /> : <EyeOff size={13} />}
            {drawing.visible ? 'Visible' : 'Hidden'}
          </Button>

          <Button
            variant={drawing.locked ? 'default' : 'danger'}
            aria-label="Delete drawing"
            title={drawing.locked ? 'Unlock before deleting' : 'Delete drawing'}
            disabled={drawing.locked}
            onClick={() => onDelete(drawing.id)}
            className="inline-flex items-center justify-center px-2 py-1"
          >
            <Trash2 size={13} />
          </Button>
        </div>
      </div>
    </Panel>
  );
}
