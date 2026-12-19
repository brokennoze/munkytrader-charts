import { SCRIPT_PRESETS, type SavedScript } from '../../domain/scripting';

export interface ScriptDrawerToolbarProps {
  readonly scripts: readonly SavedScript[];
  readonly activeScript: SavedScript;
  readonly isDirty: boolean;
  readonly isRunning: boolean;
  readonly onSelectScript: (id: string) => void;
  readonly onDeleteScript: (id: string) => void;
  readonly onNewScript: (presetId: string) => void;
  readonly onLoadPreset: (presetId: string) => void;
  readonly onSave: () => void;
  readonly onRun: () => void;
  readonly onClose: () => void;
}

const secondaryBtnStyle = {
  background: '#2a2e39',
  color: '#d1d4dc',
  border: 'none',
  borderRadius: 4,
  padding: '4px 10px',
  fontSize: 12,
  cursor: 'pointer',
} as const;

export function ScriptDrawerToolbar({
  scripts,
  activeScript,
  isDirty,
  isRunning,
  onSelectScript,
  onDeleteScript,
  onNewScript,
  onLoadPreset,
  onSave,
  onRun,
  onClose,
}: ScriptDrawerToolbarProps) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 10px',
        background: '#1e222d',
        borderBottom: '1px solid #2a2e39',
        flexWrap: 'wrap',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          flex: 1,
          minWidth: 160,
          overflowX: 'auto',
        }}
      >
        {scripts.map((script) => {
          const selected = script.id === activeScript.id;
          return (
            <div
              key={script.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                background: selected ? '#2a2e39' : 'transparent',
                borderRadius: 4,
                padding: '2px 6px',
              }}
            >
              <button
                type="button"
                onClick={() => onSelectScript(script.id)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: selected ? '#ffffff' : '#9598a1',
                  cursor: 'pointer',
                  fontSize: 12,
                  padding: '2px 4px',
                }}
              >
                {script.name}
                {selected && isDirty ? ' *' : ''}
              </button>
              {scripts.length > 1 && (
                <button
                  type="button"
                  aria-label={`Delete ${script.name}`}
                  onClick={() => onDeleteScript(script.id)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#787b86',
                    cursor: 'pointer',
                    fontSize: 12,
                    padding: '0 2px',
                  }}
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => onNewScript(SCRIPT_PRESETS[0].id)}
          style={secondaryBtnStyle}
        >
          + New
        </button>
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
        <span style={{ color: '#787b86' }}>Preset:</span>
        <select
          aria-label="Load script preset"
          defaultValue=""
          onChange={(e) => {
            onLoadPreset(e.target.value);
            e.target.value = '';
          }}
          style={{
            background: '#131722',
            color: '#d1d4dc',
            border: '1px solid #2a2e39',
            borderRadius: 4,
            padding: '3px 6px',
            fontSize: 12,
          }}
        >
          <option value="" disabled>
            Insert template...
          </option>
          {SCRIPT_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </select>
      </label>

      <button type="button" onClick={onSave} disabled={!isDirty} style={secondaryBtnStyle}>
        Save
      </button>
      <button
        type="button"
        onClick={onRun}
        disabled={isRunning}
        style={{
          background: '#2962ff',
          color: '#ffffff',
          border: 'none',
          borderRadius: 4,
          padding: '4px 12px',
          fontSize: 12,
          fontWeight: 600,
          cursor: isRunning ? 'wait' : 'pointer',
        }}
      >
        {isRunning ? 'Running...' : 'Run'}
      </button>
      <button type="button" onClick={onClose} aria-label="Close script editor" style={secondaryBtnStyle}>
        Close
      </button>
    </div>
  );
}
