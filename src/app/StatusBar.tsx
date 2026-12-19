import { useEffect, useState } from 'react';
import { User } from 'lucide-react';
import { useAuth } from '../auth';
import { StatusDot } from '../components/ui';

export interface StatusBarProps {
  onOpenShortcuts?: () => void;
  onOpenAccount?: () => void;
  onOpenLogin?: () => void;
}

function formatReleaseDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

/** Full-width bottom status bar showing connection state, user, attribution, and build version. */
export function StatusBar({ onOpenShortcuts, onOpenAccount, onOpenLogin }: StatusBarProps) {
  const { mode, user } = useAuth();
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const version = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '2.0.0';
  const buildIso = typeof __BUILD_TIMESTAMP__ === 'string' ? __BUILD_TIMESTAMP__ : '';
  const gitSha = typeof __GIT_SHA__ === 'string' ? __GIT_SHA__ : '';
  const releaseLabel = buildIso ? formatReleaseDate(buildIso) : 'dev';
  const isDevEnv = import.meta.env.VITE_APP_ENV === 'dev';
  const userLabel =
    mode === 'signed-in' && user ? (user.displayName ?? user.email ?? 'Signed in') : 'Guest';

  return (
    <footer
      role="status"
      aria-label="Application status bar"
      className="flex h-6 shrink-0 select-none items-center justify-between gap-3 border-t border-[#2a2e39] bg-[#161a25] px-3 text-[11px] text-[#787b86]"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          className="inline-flex items-center gap-1.5 whitespace-nowrap"
          title={online ? 'Browser is online' : 'Browser is offline'}
        >
          <StatusDot
            color={online ? '#26a69a' : '#ef5350'}
            boxShadow={
              online ? '0 0 5px rgba(38, 166, 154, 0.8)' : '0 0 5px rgba(239, 83, 80, 0.8)'
            }
          />
          <span className={online ? 'text-[#d1d4dc]' : 'text-[#ef5350]'}>
            {online ? 'Connected' : 'Offline'}
          </span>
        </span>

        <span className="h-3 w-px bg-[#2a2e39]" aria-hidden="true" />

        <button
          type="button"
          onClick={mode === 'signed-in' && user ? onOpenAccount : onOpenLogin}
          className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap border-none bg-transparent p-0 text-[11px] text-[#9598a1] hover:text-[#d1d4dc]"
          title={mode === 'signed-in' && user ? 'Open account settings' : 'Sign in'}
        >
          <User size={11} />
          <span className="max-w-[180px] truncate">{userLabel}</span>
        </button>

        <span className="hidden h-3 w-px bg-[#2a2e39] md:inline-block" aria-hidden="true" />
        <span className="hidden truncate md:inline">
          Charts powered by TradingView Lightweight Charts · Not financial advice
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {onOpenShortcuts ? (
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="hidden cursor-pointer border-none bg-transparent p-0 text-[11px] text-[#787b86] hover:text-[#d1d4dc] sm:inline"
          >
            Press ? for shortcuts
          </button>
        ) : (
          <span className="hidden sm:inline">Press ? for shortcuts</span>
        )}

        <span className="hidden h-3 w-px bg-[#2a2e39] sm:inline-block" aria-hidden="true" />

        <span
          className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[10px] text-[#9598a1]"
          title={`Version ${version}${gitSha ? ` (${gitSha})` : ''} — Built ${buildIso || 'locally'}`}
        >
          {isDevEnv && (
            <span className="rounded bg-[#f59e0b]/20 px-1 py-px text-[9px] font-bold tracking-wider text-[#f59e0b]">
              DEV
            </span>
          )}
          v{version}
          {gitSha ? ` (${gitSha})` : ''} · {releaseLabel}
        </span>
      </div>
    </footer>
  );
}
