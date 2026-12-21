import { ExternalLink, Minimize2 } from 'lucide-react';
import { Button, Select } from '../../components/ui';
import { SCRIPT_PRESETS, type SavedScript } from '../../domain/scripting';

export interface ScriptDrawerToolbarProps {
  readonly scripts: readonly SavedScript[];
  readonly activeScript: SavedScript;
  readonly isDirty: boolean;
  readonly isRunning: boolean;
  readonly isPoppedOut?: boolean;
  readonly popoutBlocked?: boolean;
  readonly onSelectScript: (id: string) => void;
  readonly onDeleteScript: (id: string) => void;
  readonly onNewScript: (presetId: string) => void;
  readonly onLoadPreset: (presetId: string) => void;
  readonly onSave: () => void;
  readonly onRun: () => void;
  readonly onTogglePopout?: () => void;
  readonly onClose: () => void;
}

/** Toolbar for managing script tabs, templates, saving, applying to chart, and popping out. */
export function ScriptDrawerToolbar({
  scripts,
  activeScript,
  isDirty,
  isRunning,
  isPoppedOut = false,
  popoutBlocked = false,
  onSelectScript,
  onDeleteScript,
  onNewScript,
  onLoadPreset,
  onSave,
  onRun,
  onTogglePopout,
  onClose,
}: ScriptDrawerToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-[#2a2e39] bg-[#1e222d] px-2.5 py-1.5">
      <div className="flex min-w-[160px] flex-1 items-center gap-1 overflow-x-auto">
        {scripts.map((script) => {
          const selected = script.id === activeScript.id;
          return (
            <div
              key={script.id}
              className={`flex items-center rounded px-1.5 py-0.5 ${
                selected ? 'bg-[#2a2e39]' : 'bg-transparent'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectScript(script.id)}
                className={`cursor-pointer border-none bg-transparent px-1 py-0.5 text-xs ${
                  selected ? 'text-white' : 'text-[#9598a1] hover:text-[#d1d4dc]'
                }`}
              >
                {script.name}
                {selected && isDirty ? ' *' : ''}
              </button>
              {scripts.length > 1 && (
                <button
                  type="button"
                  aria-label={`Delete ${script.name}`}
                  onClick={() => onDeleteScript(script.id)}
                  className="cursor-pointer border-none bg-transparent px-0.5 text-xs text-[#787b86] hover:text-[#ef5350]"
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
        <Button
          onClick={() => onNewScript(SCRIPT_PRESETS[0].id)}
          className="bg-[#2a2e39] px-2.5 py-1 text-xs"
        >
          + New
        </Button>
      </div>

      <label className="flex items-center gap-1 text-xs">
        <span className="text-[#787b86]">Template:</span>
        <Select
          aria-label="Load script preset"
          defaultValue=""
          onChange={(e) => {
            onLoadPreset(e.target.value);
            e.target.value = '';
          }}
          className="px-1.5 py-1 text-xs"
        >
          <option value="" disabled>
            Insert template...
          </option>
          {SCRIPT_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </Select>
      </label>

      {popoutBlocked && (
        <span role="alert" className="text-[11px] text-[#ff9800]">
          Pop-up blocked by browser
        </span>
      )}

      <Button onClick={onSave} disabled={!isDirty} className="bg-[#2a2e39] px-2.5 py-1 text-xs">
        Save
      </Button>
      <Button
        variant="primary"
        onClick={onRun}
        disabled={isRunning}
        className={`px-3 py-1 text-xs font-semibold ${isRunning ? 'cursor-wait' : ''}`}
      >
        {isRunning ? 'Applying...' : 'Apply to Chart'}
      </Button>
      {onTogglePopout && (
        <Button
          onClick={onTogglePopout}
          aria-label={isPoppedOut ? 'Dock script editor' : 'Pop out script editor'}
          title={isPoppedOut ? 'Dock back into workspace' : 'Open in separate window'}
          className="inline-flex items-center gap-1 bg-[#2a2e39] px-2.5 py-1 text-xs"
        >
          {isPoppedOut ? <Minimize2 size={12} /> : <ExternalLink size={12} />}
          {isPoppedOut ? 'Dock' : 'Pop out'}
        </Button>
      )}
      <Button
        onClick={onClose}
        aria-label="Close script editor"
        className="bg-[#2a2e39] px-2.5 py-1 text-xs"
      >
        Close
      </Button>
    </div>
  );
}
