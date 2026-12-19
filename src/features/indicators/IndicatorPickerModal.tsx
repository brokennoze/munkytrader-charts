import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Button, Dialog, FormField, Input, Select } from '../../components/ui';
import {
  createIndicatorInstance,
  getIndicatorDefinition,
  IndicatorStyleSchema,
  listIndicatorDefinitions,
  PRICE_SOURCES,
  type IndicatorDefinition,
  type IndicatorId,
  type IndicatorInputValue,
  type IndicatorInstance,
} from '../../domain/indicators';

export interface IndicatorPickerModalProps {
  open: boolean;
  /** When provided, edits this existing instance instead of adding a new one. */
  editingInstance?: IndicatorInstance | null;
  onClose: () => void;
  onApply: (instance: IndicatorInstance) => void;
}

interface ModalContentProps {
  editingInstance?: IndicatorInstance | null;
  onClose: () => void;
  onApply: (instance: IndicatorInstance) => void;
}

function IndicatorPickerContent({ editingInstance, onClose, onApply }: ModalContentProps) {
  const definitions = useMemo(() => listIndicatorDefinitions(), []);
  const initialId: IndicatorId = editingInstance?.indicatorId ?? 'sma';
  const initialDef = getIndicatorDefinition(initialId);

  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<IndicatorId>(initialId);
  const [inputs, setInputs] = useState<Record<string, IndicatorInputValue>>(() => ({
    ...(editingInstance ? editingInstance.inputs : initialDef.defaultInputs),
  }));
  const [color, setColor] = useState(() =>
    editingInstance ? editingInstance.style.color : initialDef.defaultStyle.color,
  );
  const [lineWidth, setLineWidth] = useState(() =>
    editingInstance ? editingInstance.style.lineWidth : initialDef.defaultStyle.lineWidth,
  );
  const [error, setError] = useState<string | null>(null);

  const selectedDef: IndicatorDefinition = getIndicatorDefinition(selectedId);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return definitions;
    return definitions.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.shortName.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q),
    );
  }, [definitions, query]);

  const handleSelectIndicator = (id: IndicatorId) => {
    setSelectedId(id);
    const def = getIndicatorDefinition(id);
    setInputs({ ...def.defaultInputs });
    setColor(def.defaultStyle.color);
    setLineWidth(def.defaultStyle.lineWidth);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedInputs = selectedDef.inputsSchema.safeParse(inputs);
    if (!parsedInputs.success) {
      setError(parsedInputs.error.issues[0]?.message ?? 'Invalid indicator inputs');
      return;
    }
    const parsedStyle = IndicatorStyleSchema.safeParse({
      ...(editingInstance?.style ?? selectedDef.defaultStyle),
      color,
      lineWidth,
    });
    if (!parsedStyle.success) {
      setError(parsedStyle.error.issues[0]?.message ?? 'Invalid style settings');
      return;
    }

    const next = editingInstance
      ? { ...editingInstance, inputs: parsedInputs.data, style: parsedStyle.data }
      : createIndicatorInstance(selectedId, {
          inputs: parsedInputs.data,
          style: parsedStyle.data,
        });

    onApply(next);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      maxWidthClass="max-w-[620px]"
      title={editingInstance ? `Settings: ${selectedDef.name}` : 'Indicators'}
      ariaLabel={editingInstance ? 'Configure indicator' : 'Add indicator'}
    >
      <div className="-mx-5 -my-5 flex min-h-[320px]">
        {!editingInstance && (
          <div className="flex w-60 shrink-0 flex-col border-r border-[#2a2e39]">
            <div className="relative border-b border-[#2a2e39] p-2.5">
              <Search
                size={14}
                className="pointer-events-none absolute left-[18px] top-1/2 -translate-y-1/2 text-[#868d9d]"
              />
              <Input
                fullWidth
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search indicators..."
                aria-label="Search indicators"
                className="pl-7 text-[13px]"
              />
            </div>
            <div className="flex-1 overflow-y-auto">
              {filtered.map((def) => {
                const active = def.id === selectedId;
                return (
                  <button
                    key={def.id}
                    type="button"
                    onClick={() => handleSelectIndicator(def.id)}
                    className={`flex w-full cursor-pointer items-center justify-between border-none px-3 py-2 text-left text-[13px] ${
                      active
                        ? 'bg-[#2962ff]/20 text-white'
                        : 'bg-transparent text-[#d1d4dc] hover:bg-[#2a2e39]'
                    }`}
                  >
                    <span>{def.name}</span>
                    <span className="rounded-sm bg-[#131722] px-1.5 py-0.5 text-[10px] uppercase text-[#868d9d]">
                      {def.placement}
                    </span>
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <div className="p-4 text-xs text-[#868d9d]">No matching indicators</div>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-3 p-4">
          <div>
            <div className="text-sm font-semibold text-[#f0f3fa]">{selectedDef.name}</div>
            <div className="mt-0.5 text-xs text-[#868d9d]">{selectedDef.description}</div>
          </div>

          {selectedDef.inputFields.map((field) => (
            <FormField key={field.key} label={field.label}>
              {field.kind === 'number' ? (
                <Input
                  fullWidth
                  type="number"
                  min={field.min}
                  max={field.max}
                  step={field.step ?? 1}
                  value={Number(inputs[field.key] ?? selectedDef.defaultInputs[field.key] ?? 0)}
                  onChange={(e) =>
                    setInputs((prev) => ({ ...prev, [field.key]: Number(e.target.value) }))
                  }
                  className="text-[13px]"
                />
              ) : (
                <Select
                  fullWidth
                  value={String(inputs[field.key] ?? 'close')}
                  onChange={(e) =>
                    setInputs((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                  className="text-[13px]"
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

          <div className="flex gap-3">
            <FormField label="Color" className="flex-1">
              <input
                type="color"
                value={color.startsWith('#') ? color : '#2962ff'}
                onChange={(e) => setColor(e.target.value)}
                className="h-8 w-full cursor-pointer rounded border border-[#2a2e39] bg-[#131722] p-0.5"
              />
            </FormField>
            <FormField label="Line Width" className="flex-1">
              <Input
                fullWidth
                type="number"
                min={1}
                max={6}
                step={1}
                value={lineWidth}
                onChange={(e) => setLineWidth(Number(e.target.value))}
                className="text-[13px]"
              />
            </FormField>
          </div>

          {error && (
            <div role="alert" className="text-xs text-[#ef5350]">
              {error}
            </div>
          )}

          <div className="mt-auto flex justify-end gap-2">
            <Button onClick={onClose} className="bg-transparent px-3.5 py-1.5 text-[13px]">
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px]"
            >
              {!editingInstance && <Plus size={14} />}
              {editingInstance ? 'Save' : 'Add to Chart'}
            </Button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}

/** Searchable modal to add or configure indicators with Zod input/style validation. */
export function IndicatorPickerModal({
  open,
  editingInstance,
  onClose,
  onApply,
}: IndicatorPickerModalProps) {
  if (!open) return null;
  return (
    <IndicatorPickerContent
      key={editingInstance?.id ?? 'new'}
      editingInstance={editingInstance}
      onClose={onClose}
      onApply={onApply}
    />
  );
}
