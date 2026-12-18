import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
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

const inputStyle: React.CSSProperties = {
  background: '#131722',
  border: '1px solid #2a2e39',
  borderRadius: 4,
  color: '#d1d4dc',
  padding: '6px 8px',
  fontSize: 13,
  width: '100%',
};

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingInstance ? 'Configure indicator' : 'Add indicator'}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(0, 0, 0, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 620,
          background: '#1e222d',
          border: '1px solid #2a2e39',
          borderRadius: 8,
          color: '#d1d4dc',
          overflow: 'hidden',
          boxShadow: '0 16px 48px rgba(0, 0, 0, 0.5)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '1px solid #2a2e39',
          }}
        >
          <span style={{ fontWeight: 600, fontSize: 15 }}>
            {editingInstance ? `Settings: ${selectedDef.name}` : 'Indicators'}
          </span>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#868d9d',
              cursor: 'pointer',
              padding: 4,
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', minHeight: 320 }}>
          {!editingInstance && (
            <div
              style={{
                width: 240,
                borderRight: '1px solid #2a2e39',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div style={{ padding: 10, borderBottom: '1px solid #2a2e39', position: 'relative' }}>
                <Search
                  size={14}
                  style={{
                    position: 'absolute',
                    left: 18,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#868d9d',
                  }}
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search indicators..."
                  aria-label="Search indicators"
                  style={{ ...inputStyle, paddingLeft: 28 }}
                />
              </div>
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {filtered.map((def) => {
                  const active = def.id === selectedId;
                  return (
                    <button
                      key={def.id}
                      type="button"
                      onClick={() => handleSelectIndicator(def.id)}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '9px 12px',
                        border: 'none',
                        background: active ? 'rgba(41, 98, 255, 0.18)' : 'transparent',
                        color: active ? '#fff' : '#d1d4dc',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 13,
                      }}
                    >
                      <span>{def.name}</span>
                      <span
                        style={{
                          fontSize: 10,
                          textTransform: 'uppercase',
                          color: '#868d9d',
                          background: '#131722',
                          padding: '2px 5px',
                          borderRadius: 3,
                        }}
                      >
                        {def.placement}
                      </span>
                    </button>
                  );
                })}
                {filtered.length === 0 && (
                  <div style={{ padding: 16, fontSize: 12, color: '#868d9d' }}>
                    No matching indicators
                  </div>
                )}
              </div>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            style={{
              flex: 1,
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{selectedDef.name}</div>
              <div style={{ fontSize: 12, color: '#868d9d', marginTop: 2 }}>
                {selectedDef.description}
              </div>
            </div>

            {selectedDef.inputFields.map((field) => (
              <label key={field.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 12, color: '#b2b5be' }}>{field.label}</span>
                {field.kind === 'number' ? (
                  <input
                    type="number"
                    min={field.min}
                    max={field.max}
                    step={field.step ?? 1}
                    value={Number(inputs[field.key] ?? selectedDef.defaultInputs[field.key] ?? 0)}
                    onChange={(e) =>
                      setInputs((prev) => ({
                        ...prev,
                        [field.key]: Number(e.target.value),
                      }))
                    }
                    style={inputStyle}
                  />
                ) : (
                  <select
                    value={String(inputs[field.key] ?? 'close')}
                    onChange={(e) =>
                      setInputs((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    style={inputStyle}
                  >
                    {PRICE_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {src.toUpperCase()}
                      </option>
                    ))}
                  </select>
                )}
              </label>
            ))}

            <div style={{ display: 'flex', gap: 12 }}>
              <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 12, color: '#b2b5be' }}>Color</span>
                <input
                  type="color"
                  value={color.startsWith('#') ? color : '#2962ff'}
                  onChange={(e) => setColor(e.target.value)}
                  style={{ ...inputStyle, padding: 2, height: 32, cursor: 'pointer' }}
                />
              </label>
              <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 12, color: '#b2b5be' }}>Line Width</span>
                <input
                  type="number"
                  min={1}
                  max={6}
                  step={1}
                  value={lineWidth}
                  onChange={(e) => setLineWidth(Number(e.target.value))}
                  style={inputStyle}
                />
              </label>
            </div>

            {error && (
              <div style={{ color: '#ef5350', fontSize: 12 }} role="alert">
                {error}
              </div>
            )}

            <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '7px 14px',
                  borderRadius: 4,
                  border: '1px solid #2a2e39',
                  background: 'transparent',
                  color: '#d1d4dc',
                  cursor: 'pointer',
                  fontSize: 13,
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                style={{
                  padding: '7px 14px',
                  borderRadius: 4,
                  border: 'none',
                  background: '#2962ff',
                  color: '#ffffff',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 500,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {!editingInstance && <Plus size={14} />}
                {editingInstance ? 'Save' : 'Add to Chart'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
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
