import type { ScriptRunResult } from '../../domain/scripting';

export type OutputTab = 'console' | 'errors' | 'output';

export interface ScriptOutputPanelProps {
  readonly activeTab: OutputTab;
  readonly onSelectTab: (tab: OutputTab) => void;
  readonly result: ScriptRunResult | null;
  readonly isRunning: boolean;
}

export function ScriptOutputPanel({
  activeTab,
  onSelectTab,
  result,
  isRunning,
}: ScriptOutputPanelProps) {
  const errorCount = result?.error ? 1 : 0;
  const logCount = result?.logs.length ?? 0;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        borderLeft: '1px solid #2a2e39',
        background: '#131722',
        color: '#d1d4dc',
        fontSize: 12,
      }}
    >
      <div
        role="tablist"
        aria-label="Script output tabs"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: '4px 8px',
          borderBottom: '1px solid #2a2e39',
          background: '#1e222d',
        }}
      >
        <TabButton
          active={activeTab === 'console'}
          onClick={() => onSelectTab('console')}
          label={`Console (${logCount})`}
        />
        <TabButton
          active={activeTab === 'errors'}
          onClick={() => onSelectTab('errors')}
          label={`Errors (${errorCount})`}
          accent={errorCount > 0 ? '#ef5350' : undefined}
        />
        <TabButton
          active={activeTab === 'output'}
          onClick={() => onSelectTab('output')}
          label="Summary"
        />
        <span style={{ marginLeft: 'auto', color: '#787b86', fontSize: 11 }}>
          {isRunning
            ? 'Running...'
            : result
              ? `${result.durationMs.toFixed(1)} ms`
              : 'Idle'}
        </span>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          padding: 8,
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        }}
      >
        {!result && !isRunning && (
          <div style={{ color: '#787b86' }}>Press Run to execute the active script.</div>
        )}

        {activeTab === 'console' && result && (
          result.logs.length === 0 ? (
            <div style={{ color: '#787b86' }}>No console output.</div>
          ) : (
            result.logs.map((entry, idx) => (
              <div
                key={`${entry.timestamp}_${idx}`}
                style={{
                  padding: '2px 0',
                  borderBottom: '1px solid #1e222d',
                  color:
                    entry.level === 'error'
                      ? '#ef5350'
                      : entry.level === 'warn'
                        ? '#ffb74d'
                        : '#d1d4dc',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {entry.message}
              </div>
            ))
          )
        )}

        {activeTab === 'errors' && result && (
          !result.error ? (
            <div style={{ color: '#26a69a' }}>No errors.</div>
          ) : (
            <div style={{ color: '#ef5350', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>
                [{result.error.phase.toUpperCase()}]
                {result.error.line !== undefined
                  ? ` Line ${result.error.line}${result.error.column !== undefined ? `:${result.error.column}` : ''}`
                  : ''}
              </div>
              <div>{result.error.message}</div>
            </div>
          )
        )}

        {activeTab === 'output' && result && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div>Status: {result.ok ? 'OK' : 'Failed'}</div>
            <div>Plots: {result.plots.length}</div>
            <div>Shapes: {result.shapes.length}</div>
            <div>Alerts: {result.alerts.length}</div>
            <div>Inputs: {result.inputs.length}</div>
            {result.plots.length > 0 && (
              <div style={{ marginTop: 4 }}>
                <div style={{ color: '#787b86', marginBottom: 2 }}>Series:</div>
                {result.plots.map((p) => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 2,
                        background: p.color,
                        display: 'inline-block',
                      }}
                    />
                    <span>
                      {p.title} ({p.overlay ? 'overlay' : 'pane'}, {p.points.length} pts)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface TabButtonProps {
  readonly active: boolean;
  readonly onClick: () => void;
  readonly label: string;
  readonly accent?: string;
}

function TabButton({ active, onClick, label, accent }: TabButtonProps) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      style={{
        background: active ? '#2a2e39' : 'transparent',
        color: accent ?? (active ? '#ffffff' : '#9598a1'),
        border: 'none',
        borderRadius: 4,
        padding: '3px 8px',
        fontSize: 11,
        cursor: 'pointer',
      }}
    >
      {label}
    </button>
  );
}
