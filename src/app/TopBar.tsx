import { Activity, Bell, Code2, HelpCircle, LogIn, PanelRightOpen, User } from 'lucide-react';
import { useAuth } from '../auth';
import { Button, Select } from '../components/ui';
import { TIMEFRAMES, type Timeframe } from '../data/timeframes';
import { GridSelector } from '../features/layouts/GridSelector';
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

const navBtnClass = (active = false) =>
  `inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 text-xs ${
    active
      ? 'border-[#2962ff] bg-[#2962ff]/20 text-white'
      : 'border-[#2a2e39] bg-[#131722] text-[#d1d4dc]'
  }`;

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
    <header className="flex h-11 shrink-0 select-none items-center gap-2 border-b border-[#2a2e39] bg-[#1e222d] px-2.5">
      <div className="mr-1 inline-flex items-center gap-1.5">
        <img src="/favicon.jpg" alt="MunkyCharts" className="h-[22px] w-[22px] rounded object-cover" />
        <span className="text-sm font-bold tracking-wide text-[#f0f3fa]">MunkyCharts</span>
      </div>

      <div className="inline-flex items-center gap-1.5 rounded border border-[#2a2e39] bg-[#131722] px-2 py-0.5 text-xs">
        <strong className="text-[#f0f3fa]">{symbol}</strong>
        <span className="text-[#363a45]">|</span>
        <Select
          aria-label="Active pane timeframe"
          value={timeframe}
          onChange={(e) => onTimeframeChange(e.target.value as Timeframe)}
          className="border-none bg-transparent px-0 py-0 font-semibold text-[#5b9cf6]"
        >
          {TIMEFRAMES.map((tf) => (
            <option key={tf} value={tf} className="bg-[#1e222d] text-[#d1d4dc]">
              {tf.toUpperCase()}
            </option>
          ))}
        </Select>
      </div>

      <Button onClick={onOpenIndicators} className={navBtnClass(false)}>
        <Activity size={14} />
        <span>Indicators</span>
      </Button>

      <Button onClick={onToggleAlerts} aria-pressed={alertsOpen} className={navBtnClass(alertsOpen)}>
        <Bell size={14} />
        <span>Alerts</span>
        {activeAlertCount > 0 && (
          <span className="rounded-full bg-[#2962ff] px-1.5 text-[10px] font-bold leading-[15px] text-white">
            {activeAlertCount}
          </span>
        )}
      </Button>

      <Button
        onClick={onToggleScriptDrawer}
        aria-pressed={scriptDrawerOpen}
        className={navBtnClass(scriptDrawerOpen)}
      >
        <Code2 size={14} />
        <span>Script Editor</span>
      </Button>

      <div className="ml-auto inline-flex items-center gap-1.5">
        <LayoutSelector />
        <GridSelector />

        {!watchlistOpen && (
          <Button
            aria-label="Show watchlist"
            title="Show watchlist"
            onClick={onOpenWatchlist}
            className={navBtnClass(false)}
          >
            <PanelRightOpen size={14} />
          </Button>
        )}

        <Button
          aria-label="Keyboard shortcuts (?)"
          title="Keyboard shortcuts (?)"
          onClick={onOpenShortcuts}
          className={navBtnClass(false)}
        >
          <HelpCircle size={14} />
        </Button>

        {mode === 'signed-in' && user ? (
          <Button
            aria-label="Account"
            onClick={onOpenAccount}
            className={navBtnClass(false)}
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName ?? 'Account'}
                className="h-[18px] w-[18px] rounded-full"
              />
            ) : (
              <User size={14} />
            )}
            <span>{user.displayName ?? user.email ?? 'Account'}</span>
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={onOpenLogin}
            className="inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 text-xs font-semibold"
          >
            <LogIn size={14} />
            <span>Sign in</span>
          </Button>
        )}
      </div>
    </header>
  );
}
