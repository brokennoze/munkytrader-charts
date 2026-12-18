import {
  Activity,
  Bell,
  Code2,
  HelpCircle,
  LogIn,
  PanelRightOpen,
  User,
} from 'lucide-react';
import { useAuth } from '../auth';
import { TIMEFRAMES, type Timeframe } from '../data/timeframes';
import { LayoutSelector } from '../features/layouts/LayoutSelector';

export interface TopBarProps {
  symbol: string;
  timeframe: Timeframe;
  activeAlertCount: number;
  alertsOpen: boolean;
  scriptDrawerOpen: boolean;
  watchlistOpen: boolean;
  onTimeframeChange: (tf: Timeframe) => void;
  onOpenIndicators: () => void;
  onToggleAlerts: () => void;
  onToggleScriptDrawer: () => void;
  onOpenWatchlist: () => void;
  onOpenShortcuts: () => void;
  onOpenLogin: () => void;
  onOpenAccount: () => void;
}

function navBtnStyle(active = false): React.CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    padding: '5px 9px',
    borderRadius: 5,
    border: active ? '1px solid #2962ff' : '1px solid #2a2e39',
    background: active ? 'rgba(41, 98, 255, 0.2)' : '#131722',
    color: active ? '#ffffff' : '#d1d4dc',
    fontSize: 12,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  };
}

/** Desktop top navigation bar for the V2 workspace. */
export function TopBar({
  symbol,
  timeframe,
  activeAlertCount,
  alertsOpen,
  scriptDrawerOpen,
  watchlistOpen,
  onTimeframeChange,
  onOpenIndicators,
  onToggleAlerts,
  onToggleScriptDrawer,
  onOpenWatchlist,
  onOpenShortcuts,
  onOpenLogin,
  onOpenAccount,
}: TopBarProps) {
  const { mode, user } = useAuth();

  return (
    <header
      style={{
        height: 44,
        background: '#1e222d',
        borderBottom: '1px solid #2a2e39',
        display: 'flex',
        alignItems: 'center',
        padding: '0 10px',
        gap: 8,
        flexShrink: 0,
        userSelect: 'none',
      }}
    >
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, marginRight: 4 }}>
        <img
          src="/favicon.jpg"
          alt="MunkyCharts"
          style={{ width: 22, height: 22, borderRadius: 5, objectFit: 'cover' }}
        />
        <span style={{ fontWeight: 700, fontSize: 14, color: '#f0f3fa', letterSpacing: 0.2 }}>
          MunkyCharts
        </span>
      </div>

      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '3px 8px',
          borderRadius: 5,
          background: '#131722',
          border: '1px solid #2a2e39',
          fontSize: 12,
        }}
      >
        <strong style={{ color: '#f0f3fa' }}>{symbol}</strong>
        <span style={{ color: '#363a45' }}>|</span>
        <select
          aria-label="Active pane timeframe"
          value={timeframe}
          onChange={(e) => onTimeframeChange(e.target.value as Timeframe)}
          style={{
            background: 'transparent',
            border: 'none',
            color: '#5b9cf6',
            fontWeight: 600,
            fontSize: 12,
            cursor: 'pointer',
            outline: 'none',
          }}
        >
          {TIMEFRAMES.map((tf) => (
            <option key={tf} value={tf} style={{ background: '#1e222d', color: '#d1d4dc' }}>
              {tf.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      <LayoutSelector />

      <button type="button" onClick={onOpenIndicators} style={navBtnStyle(false)}>
        <Activity size={14} />
        <span>Indicators</span>
      </button>

      <button
        type="button"
        onClick={onToggleAlerts}
        aria-pressed={alertsOpen}
        style={navBtnStyle(alertsOpen)}
      >
        <Bell size={14} />
        <span>Alerts</span>
        {activeAlertCount > 0 && (
          <span
            style={{
              background: '#2962ff',
              color: '#fff',
              borderRadius: 999,
              padding: '0 5px',
              fontSize: 10,
              fontWeight: 700,
              lineHeight: '15px',
            }}
          >
            {activeAlertCount}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={onToggleScriptDrawer}
        aria-pressed={scriptDrawerOpen}
        style={navBtnStyle(scriptDrawerOpen)}
      >
        <Code2 size={14} />
        <span>Script Editor</span>
      </button>

      <div style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        {!watchlistOpen && (
          <button
            type="button"
            aria-label="Show watchlist"
            title="Show watchlist"
            onClick={onOpenWatchlist}
            style={navBtnStyle(false)}
          >
            <PanelRightOpen size={14} />
          </button>
        )}

        <button
          type="button"
          aria-label="Keyboard shortcuts (?)"
          title="Keyboard shortcuts (?)"
          onClick={onOpenShortcuts}
          style={navBtnStyle(false)}
        >
          <HelpCircle size={14} />
        </button>

        {mode === 'signed-in' && user ? (
          <button
            type="button"
            aria-label="Account"
            onClick={onOpenAccount}
            style={{
              ...navBtnStyle(false),
              padding: '4px 9px',
            }}
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName ?? 'Account'}
                style={{ width: 18, height: 18, borderRadius: '50%' }}
              />
            ) : (
              <User size={14} />
            )}
            <span>{user.displayName ?? user.email ?? 'Account'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenLogin}
            style={{
              ...navBtnStyle(false),
              background: '#2962ff',
              borderColor: '#2962ff',
              color: '#ffffff',
              fontWeight: 600,
            }}
          >
            <LogIn size={14} />
            <span>Sign in</span>
          </button>
        )}
      </div>
    </header>
  );
}
