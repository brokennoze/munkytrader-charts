import { Eye, EyeOff, Lock, Trash2, Unlock } from 'lucide-react';
import {
  Button,
  Checkbox,
  FormField,
  Input,
  Panel,
  PanelHeader,
  Select,
} from '../../components/ui';
import {
  FIB_LEVELS,
  getTool,
  type Drawing,
  type DrawingPatch,
  type DrawingStyle,
} from '../../domain/drawings';

export interface DrawingPropertiesPanelProps {
  drawing: Drawing;
  onUpdate: (id: string, patch: DrawingPatch) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const SWATCHES = ['#2962ff', '#26a69a', '#ef5350', '#ff9800', '#ab47bc', '#e0e3eb'] as const;
const LINE_STYLES: readonly DrawingStyle['dash'][] = ['solid', 'dashed', 'dotted'];

interface FieldCtx {
  drawing: Drawing;
  onUpdate: (id: string, patch: DrawingPatch) => void;
  updateStyle: (patch: Partial<DrawingStyle>) => void;
}

function ColorField({ drawing, updateStyle }: FieldCtx) {
  return (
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
  );
}

function StrokeRow({ drawing, updateStyle, widthLabel = 'Width' }: FieldCtx & { widthLabel?: string }) {
  return (
    <div className="flex gap-2">
      <FormField label={widthLabel} className="flex-1">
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
  );
}

function OpacityField({ drawing, updateStyle, label = 'Opacity' }: FieldCtx & { label?: string }) {
  return (
    <FormField
      label={
        <span className="flex w-full justify-between">
          <span>{label}</span>
          <span>{Math.round(drawing.style.opacity * 100)}%</span>
        </span>
      }
    >
      <input
        type="range"
        aria-label={label}
        min={0.1}
        max={1}
        step={0.05}
        value={drawing.style.opacity}
        onChange={(e) => updateStyle({ opacity: Number(e.target.value) })}
        className="accent-[#2962ff]"
      />
    </FormField>
  );
}

function LabelField({ drawing, onUpdate, label = 'Label', placeholder = 'Optional label...' }: FieldCtx & {
  label?: string;
  placeholder?: string;
}) {
  return (
    <FormField label={label}>
      <Input
        fullWidth
        type="text"
        aria-label="Drawing label"
        value={drawing.text ?? ''}
        onChange={(e) => onUpdate(drawing.id, { text: e.target.value })}
        placeholder={placeholder}
        className="px-1.5 py-1"
      />
    </FormField>
  );
}

function TrendlineEditor(ctx: FieldCtx) {
  return (
    <>
      <ColorField {...ctx} />
      <StrokeRow {...ctx} />
      <OpacityField {...ctx} />
      <FormField label="Extend Segment">
        <div className="flex items-center gap-3 pt-0.5">
          <Checkbox
            label="Left"
            checked={ctx.drawing.extendLeft ?? false}
            onChange={(e) => ctx.onUpdate(ctx.drawing.id, { extendLeft: e.target.checked })}
          />
          <Checkbox
            label="Right"
            checked={ctx.drawing.extendRight ?? false}
            onChange={(e) => ctx.onUpdate(ctx.drawing.id, { extendRight: e.target.checked })}
          />
        </div>
      </FormField>
      <LabelField {...ctx} />
    </>
  );
}

function RayEditor(ctx: FieldCtx) {
  const extLeft = ctx.drawing.extendLeft ?? false;
  const extRight = ctx.drawing.extendRight ?? true;
  return (
    <>
      <ColorField {...ctx} />
      <StrokeRow {...ctx} />
      <FormField label="Ray Direction">
        <div className="flex items-center gap-3 pt-0.5">
          <Checkbox
            label="Extend Left"
            checked={extLeft}
            onChange={(e) => ctx.onUpdate(ctx.drawing.id, { extendLeft: e.target.checked })}
          />
          <Checkbox
            label="Extend Right"
            checked={extRight}
            onChange={(e) => ctx.onUpdate(ctx.drawing.id, { extendRight: e.target.checked })}
          />
        </div>
      </FormField>
      <OpacityField {...ctx} />
    </>
  );
}

function HLineEditor(ctx: FieldCtx) {
  const anchor = ctx.drawing.anchors[0];
  return (
    <>
      {anchor && (
        <FormField label="Exact Price">
          <Input
            fullWidth
            type="number"
            step="any"
            aria-label="Horizontal line price"
            value={Number(anchor.price.toFixed(6))}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (Number.isFinite(next)) {
                ctx.onUpdate(ctx.drawing.id, {
                  anchors: [{ ...anchor, price: next }],
                });
              }
            }}
            className="px-1.5 py-1 tabular-nums"
          />
        </FormField>
      )}
      <ColorField {...ctx} />
      <StrokeRow {...ctx} />
      <LabelField {...ctx} placeholder="e.g. Support / Resistance" />
    </>
  );
}

function VLineEditor(ctx: FieldCtx) {
  return (
    <>
      <ColorField {...ctx} />
      <StrokeRow {...ctx} />
      <OpacityField {...ctx} />
      <LabelField {...ctx} placeholder="e.g. Event / Open" />
    </>
  );
}

function ShapeEditor(ctx: FieldCtx) {
  return (
    <>
      <ColorField {...ctx} />
      <StrokeRow {...ctx} widthLabel="Border" />
      <OpacityField {...ctx} label="Fill & Border Opacity" />
      <LabelField {...ctx} placeholder="Zone note..." />
    </>
  );
}

function FibEditor(ctx: FieldCtx) {
  return (
    <>
      <ColorField {...ctx} />
      <StrokeRow {...ctx} />
      <FormField label="Levels">
        <div className="flex flex-wrap gap-1">
          {FIB_LEVELS.map((lvl) => (
            <span
              key={lvl}
              className="rounded border border-[#2a2e39] bg-[#131722] px-1.5 py-0.5 text-[10px] text-[#d1d4dc]"
            >
              {lvl}
            </span>
          ))}
        </div>
      </FormField>
      <OpacityField {...ctx} />
    </>
  );
}

function ArrowEditor(ctx: FieldCtx) {
  return (
    <>
      <ColorField {...ctx} />
      <StrokeRow {...ctx} />
      <OpacityField {...ctx} />
    </>
  );
}

function TextEditor(ctx: FieldCtx) {
  const isCallout = ctx.drawing.kind === 'callout';
  return (
    <>
      <LabelField
        {...ctx}
        label={isCallout ? 'Callout Text' : 'Note Text'}
        placeholder={isCallout ? 'Defaults to price...' : 'Enter text...'}
      />
      <ColorField {...ctx} />
      <OpacityField {...ctx} />
    </>
  );
}

function RangeEditor(ctx: FieldCtx) {
  const [a, b] = ctx.drawing.anchors;
  const delta = a && b ? b.price - a.price : 0;
  const pct = a && b && a.price !== 0 ? (delta / a.price) * 100 : 0;
  return (
    <>
      {a && b && (
        <div className="rounded border border-[#2a2e39] bg-[#131722] p-2 text-[11px] tabular-nums">
          <div className="flex justify-between">
            <span className="text-[#868d9d]">Start</span>
            <span className="text-[#f0f3fa]">{a.price.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#868d9d]">End</span>
            <span className="text-[#f0f3fa]">{b.price.toFixed(2)}</span>
          </div>
          <div className="mt-1 flex justify-between border-t border-[#2a2e39] pt-1 font-semibold">
            <span className="text-[#868d9d]">Delta</span>
            <span className={delta >= 0 ? 'text-[#26a69a]' : 'text-[#ef5350]'}>
              {delta >= 0 ? '+' : ''}
              {delta.toFixed(2)} ({pct >= 0 ? '+' : ''}
              {pct.toFixed(2)}%)
            </span>
          </div>
        </div>
      )}
      <ColorField {...ctx} />
      <OpacityField {...ctx} label="Box Opacity" />
    </>
  );
}

function renderEditor(ctx: FieldCtx) {
  switch (ctx.drawing.kind) {
    case 'trendline':
      return <TrendlineEditor {...ctx} />;
    case 'ray':
      return <RayEditor {...ctx} />;
    case 'hline':
      return <HLineEditor {...ctx} />;
    case 'vline':
      return <VLineEditor {...ctx} />;
    case 'rect':
    case 'ellipse':
      return <ShapeEditor {...ctx} />;
    case 'fib':
      return <FibEditor {...ctx} />;
    case 'arrow':
      return <ArrowEditor {...ctx} />;
    case 'text':
    case 'callout':
      return <TextEditor {...ctx} />;
    case 'measure':
    case 'pricerange':
      return <RangeEditor {...ctx} />;
  }
}

/** Floating inspector that dispatches to a tool-specific editor for the selected drawing. */
export function DrawingPropertiesPanel({
  drawing,
  onUpdate,
  onDelete,
  onClose,
}: DrawingPropertiesPanelProps) {
  const updateStyle = (patch: Partial<DrawingStyle>) => {
    onUpdate(drawing.id, { style: { ...drawing.style, ...patch } });
  };

  const title = getTool(drawing.kind).label;

  return (
    <Panel
      role="region"
      aria-label={`${title} properties`}
      className="absolute left-3 top-11 z-30 w-60 rounded-lg bg-[#1e222d]/95 text-xs shadow-2xl"
    >
      <PanelHeader
        title={<span>{title}</span>}
        onClose={onClose}
        closeLabel="Close drawing properties"
        className="rounded-t-lg bg-transparent px-2.5 py-2"
      />

      <div className="flex flex-col gap-2.5 p-2.5">
        {renderEditor({ drawing, onUpdate, updateStyle })}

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
