import { useState } from 'react';
import { Button, Dialog, Input, StatusBadge } from '../components/ui';
import { useAuth } from './useAuth.ts';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
}

function formatProvider(providerId: string): string {
  if (providerId === 'google.com') return 'Google';
  if (providerId === 'password') return 'Email & Password';
  return providerId;
}

export function AccountModal({ open, onClose }: AccountModalProps) {
  const {
    user,
    error,
    pendingGuestMerge,
    signOut,
    mergeGuestData,
    dismissGuestMerge,
    exportAccountData,
    deleteAccountAndData,
  } = useAuth();

  const [busy, setBusy] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  if (!user) return null;

  const handleExport = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const bundle = await exportAccountData();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `munkycharts-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setStatus('Exported account data as JSON.');
    } finally {
      setBusy(false);
    }
  };

  const handleMerge = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const summary = await mergeGuestData();
      if (summary) {
        setStatus(
          `Merged local data (${summary.mergedDrawingSymbols} symbol drawing sets, ${summary.mergedLayouts} layouts).`,
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (confirmText !== 'DELETE') return;
    setBusy(true);
    setStatus(null);
    try {
      await deleteAccountAndData();
      onClose();
    } catch {
      // Error surfaced via AuthContext
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Account" ariaLabel="Account" maxWidthClass="max-w-[460px]">
      <div className="mb-3.5 grid gap-1.5 text-[13px]">
        <div>
          <span className="text-[#9598a1]">Email: </span>
          <strong>{user.email ?? 'Unknown'}</strong>
        </div>
        {user.displayName && (
          <div>
            <span className="text-[#9598a1]">Name: </span>
            <span>{user.displayName}</span>
          </div>
        )}
        <div className="mt-1 flex items-center gap-2">
          <StatusBadge
            color={user.approved ? '#26a69a' : '#ffb74d'}
            background={user.approved ? 'rgba(38, 166, 154, 0.16)' : 'rgba(255, 152, 0, 0.16)'}
            borderColor="transparent"
          >
            {user.approved ? 'Approved' : 'Pending approval'}
          </StatusBadge>
          <StatusBadge
            color="#d1d4dc"
            background="#2a2e39"
            borderColor="transparent"
            style={{ textTransform: 'capitalize' }}
          >
            {user.role}
          </StatusBadge>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-3 rounded-md border border-[#ef5350]/40 bg-[#ef5350]/12 px-3 py-2.5 text-[13px] text-[#ef5350]"
        >
          {error}
        </div>
      )}

      {status && (
        <div className="mb-3 rounded-md border border-[#26a69a]/40 bg-[#26a69a]/14 px-3 py-2.5 text-[13px] text-[#26a69a]">
          {status}
        </div>
      )}

      {pendingGuestMerge && (
        <div className="mb-3.5 rounded-md border border-[#2962ff]/40 bg-[#2962ff]/12 p-3 text-[13px]">
          <div className="mb-2">Local guest drawings or settings were found on this device.</div>
          <div className="flex gap-2">
            <Button onClick={() => void handleMerge()} disabled={busy} className="px-3.5 py-2 text-[13px]">
              Merge into account
            </Button>
            <Button onClick={dismissGuestMerge} disabled={busy} className="px-3.5 py-2 text-[13px]">
              Dismiss
            </Button>
          </div>
        </div>
      )}

      <div className="border-t border-[#2a2e39] py-3.5">
        <div className="mb-2 text-xs text-[#9598a1]">Linked sign-in providers</div>
        <div className="flex flex-wrap gap-2">
          {user.providerIds.length > 0 ? (
            user.providerIds.map((pid) => (
              <span
                key={pid}
                className="rounded-md border border-[#2a2e39] bg-[#131722] px-2.5 py-1 text-xs"
              >
                {formatProvider(pid)}
              </span>
            ))
          ) : (
            <span className="text-xs text-[#787b86]">None</span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[#2a2e39] py-3.5">
        <Button onClick={() => void handleExport()} disabled={busy} className="px-3.5 py-2 text-[13px]">
          Export Data (JSON)
        </Button>
        <Button onClick={() => void handleSignOut()} disabled={busy} className="px-3.5 py-2 text-[13px]">
          Sign out
        </Button>
      </div>

      <div className="border-t border-[#2a2e39] pt-3.5">
        {!confirmDeleteOpen ? (
          <Button
            variant="danger"
            onClick={() => setConfirmDeleteOpen(true)}
            disabled={busy}
            className="px-3.5 py-2 text-[13px] font-semibold"
          >
            Delete Account &amp; Data
          </Button>
        ) : (
          <div className="grid gap-2.5">
            <div className="text-[13px] text-[#ef5350]">
              This permanently deletes your Firestore data and Firebase account. Type{' '}
              <strong>DELETE</strong> to confirm.
            </div>
            <Input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Type DELETE"
              className="border-[#ef5350]/50 px-2.5 py-2 text-[13px]"
            />
            <div className="flex gap-2">
              <Button
                variant="danger"
                onClick={() => void handleDelete()}
                disabled={busy || confirmText !== 'DELETE'}
                className="px-3.5 py-2 text-[13px] font-semibold"
              >
                Confirm permanent deletion
              </Button>
              <Button
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  setConfirmText('');
                }}
                className="px-3.5 py-2 text-[13px]"
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
