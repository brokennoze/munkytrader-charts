import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { BeforeMount } from '@monaco-editor/react';
import {
  SCRIPT_API_DTS,
  SCRIPT_API_DTS_URI,
  SCRIPT_PRESETS,
  createScriptFromPreset,
  type SavedScript,
  type ScriptCandle,
  type ScriptRunResult,
} from '../../domain/scripting';
import { ScriptRunner } from './ScriptRunner';
import { ScriptDrawerToolbar } from './ScriptDrawerToolbar';
import { ScriptOutputPanel, type OutputTab } from './ScriptOutputPanel';

const MonacoEditor = lazy(() => import('@monaco-editor/react'));

let dtsRegistered = false;

const MIN_DRAWER_HEIGHT = 180;
const MAX_DRAWER_HEIGHT = 640;
const DEFAULT_DRAWER_HEIGHT = 320;

export interface ScriptEditorDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly bars: readonly ScriptCandle[];
  readonly symbol: string;
  readonly timeframe: string;
  readonly scripts?: readonly SavedScript[];
  readonly onSaveScript?: (script: SavedScript) => void;
  readonly onDeleteScript?: (scriptId: string) => void;
  readonly onRunResult?: (script: SavedScript, result: ScriptRunResult) => void;
  readonly theme?: 'dark' | 'light';
}

function createInitialScripts(): SavedScript[] {
  return [createScriptFromPreset(SCRIPT_PRESETS[0].id, 'script_default_1')];
}

export function ScriptEditorDrawer({
  open,
  onClose,
  bars,
  symbol,
  timeframe,
  scripts: controlledScripts,
  onSaveScript,
  onDeleteScript,
  onRunResult,
  theme = 'dark',
}: ScriptEditorDrawerProps) {
  const [localScripts, setLocalScripts] = useState<SavedScript[]>(createInitialScripts);
  const scripts = controlledScripts && controlledScripts.length > 0 ? controlledScripts : localScripts;

  const [activeId, setActiveId] = useState<string>(() => scripts[0]?.id ?? 'script_default_1');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [height, setHeight] = useState<number>(DEFAULT_DRAWER_HEIGHT);
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<ScriptRunResult | null>(null);
  const [outputTab, setOutputTab] = useState<OutputTab>('console');

  const runnerRef = useRef<ScriptRunner | null>(null);
  const dragRef = useRef<{ startY: number; startHeight: number } | null>(null);

  useEffect(() => {
    const runner = new ScriptRunner();
    runnerRef.current = runner;
    return () => {
      runner.dispose();
      runnerRef.current = null;
    };
  }, []);

  const activeScript = useMemo(() => {
    return scripts.find((s) => s.id === activeId) ?? scripts[0];
  }, [scripts, activeId]);

  const activeCode = activeScript ? (drafts[activeScript.id] ?? activeScript.code) : '';

  const handleBeforeMount: BeforeMount = useCallback((monaco) => {
    if (dtsRegistered) return;
    const tsDefaults = monaco.languages.typescript.typescriptDefaults;
    tsDefaults.setCompilerOptions({
      target: monaco.languages.typescript.ScriptTarget.ES2020,
      allowNonTsExtensions: true,
      noEmit: true,
      strict: true,
    });
    tsDefaults.addExtraLib(SCRIPT_API_DTS, SCRIPT_API_DTS_URI);
    dtsRegistered = true;
  }, []);

  const handleCodeChange = useCallback(
    (value: string | undefined) => {
      if (!activeScript || value === undefined) return;
      setDrafts((prev) => ({ ...prev, [activeScript.id]: value }));
    },
    [activeScript],
  );

  const handleRun = useCallback(async () => {
    if (!activeScript || !runnerRef.current) return;
    setIsRunning(true);
    const runResult = await runnerRef.current.run({
      code: activeCode,
      bars,
      symbol,
      timeframe,
    });
    setIsRunning(false);
    setResult(runResult);
    setOutputTab(runResult.ok ? 'console' : 'errors');
    onRunResult?.({ ...activeScript, code: activeCode }, runResult);
  }, [activeScript, activeCode, bars, symbol, timeframe, onRunResult]);

  const handleSave = useCallback(() => {
    if (!activeScript) return;
    const updated: SavedScript = {
      ...activeScript,
      code: activeCode,
      updatedAt: Date.now(),
    };
    if (onSaveScript) {
      onSaveScript(updated);
    } else {
      setLocalScripts((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    }
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[updated.id];
      return next;
    });
  }, [activeScript, activeCode, onSaveScript]);

  const handleNewScript = useCallback(
    (presetId: string) => {
      const created = createScriptFromPreset(presetId, `script_${Date.now()}`);
      if (onSaveScript) {
        onSaveScript(created);
      } else {
        setLocalScripts((prev) => [...prev, created]);
      }
      setActiveId(created.id);
    },
    [onSaveScript],
  );

  const handleLoadPreset = useCallback(
    (presetId: string) => {
      if (!activeScript || !presetId) return;
      const preset = SCRIPT_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setDrafts((prev) => ({ ...prev, [activeScript.id]: preset.code }));
    },
    [activeScript],
  );

  const handleDelete = useCallback(
    (scriptId: string) => {
      if (scripts.length <= 1) return;
      if (onDeleteScript) {
        onDeleteScript(scriptId);
      } else {
        setLocalScripts((prev) => prev.filter((s) => s.id !== scriptId));
      }
      if (activeId === scriptId) {
        const remaining = scripts.find((s) => s.id !== scriptId);
        if (remaining) setActiveId(remaining.id);
      }
    },
    [scripts, activeId, onDeleteScript],
  );

  const handleResizePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { startY: e.clientY, startHeight: height };
    },
    [height],
  );

  const handleResizePointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const delta = dragRef.current.startY - e.clientY;
    const next = Math.min(
      MAX_DRAWER_HEIGHT,
      Math.max(MIN_DRAWER_HEIGHT, dragRef.current.startHeight + delta),
    );
    setHeight(next);
  }, []);

  const handleResizePointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      dragRef.current = null;
    }
  }, []);

  if (!open || !activeScript) return null;

  const isDirty = drafts[activeScript.id] !== undefined && drafts[activeScript.id] !== activeScript.code;

  return (
    <section
      aria-label="TypeScript Script Editor"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height,
        background: '#131722',
        borderTop: '1px solid #2a2e39',
        color: '#d1d4dc',
      }}
    >
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize script editor"
        onPointerDown={handleResizePointerDown}
        onPointerMove={handleResizePointerMove}
        onPointerUp={handleResizePointerUp}
        style={{
          height: 6,
          cursor: 'ns-resize',
          background: '#1e222d',
          borderBottom: '1px solid #2a2e39',
        }}
      />

      <ScriptDrawerToolbar
        scripts={scripts}
        activeScript={activeScript}
        isDirty={isDirty}
        isRunning={isRunning}
        onSelectScript={setActiveId}
        onDeleteScript={handleDelete}
        onNewScript={handleNewScript}
        onLoadPreset={handleLoadPreset}
        onSave={handleSave}
        onRun={() => void handleRun()}
        onClose={onClose}
      />

      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <div style={{ flex: 2, minWidth: 0, minHeight: 0 }}>
          <Suspense
            fallback={
              <div style={{ padding: 16, color: '#787b86', fontSize: 12 }}>
                Loading TypeScript editor...
              </div>
            }
          >
            <MonacoEditor
              height="100%"
              language="typescript"
              path={`file:///scripts/${activeScript.id}.ts`}
              theme={theme === 'light' ? 'light' : 'vs-dark'}
              value={activeCode}
              beforeMount={handleBeforeMount}
              onChange={handleCodeChange}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                tabSize: 2,
                automaticLayout: true,
                scrollBeyondLastLine: false,
                wordWrap: 'on',
              }}
            />
          </Suspense>
        </div>

        <div style={{ flex: 1, minWidth: 240, maxWidth: 420, minHeight: 0 }}>
          <ScriptOutputPanel
            activeTab={outputTab}
            onSelectTab={setOutputTab}
            result={result}
            isRunning={isRunning}
          />
        </div>
      </div>
    </section>
  );
}
