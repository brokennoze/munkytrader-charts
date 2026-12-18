import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { useAuth } from './useAuth.ts';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
}

const backdropStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 1000,
  backgroundColor: 'rgba(0, 0, 0, 0.7)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 16,
};

const cardStyle: CSSProperties = {
  width: '100%',
  maxWidth: 460,
  backgroundColor: '#1e222d',
  border: '1px solid #2a2e39',
  borderRadius: 10,
  padding: 24,
  color: '#d1d4dc',
  boxShadow: '0 20px 50px rgba(0, 0, 0, 0.5)',
};

const sectionStyle: CSSProperties = {
  padding: '14px 0',
  borderTop: '1px solid #2a2e39',
};

const buttonStyle: CSSProperties = {
  padding: '8px 14px',
  borderRadius: 6,
  border: '1px solid #363a45',
  backgroundColor: '#2a2e39',
  color: '#d1d4dc',
  fontSize: 13,
  fontWeight: 500,
  cursor: 'pointer',
};

const dangerButtonStyle: CSSProperties = {
  padding: '8px 14px',
  borderRadius: 6,
  border: '1px solid rgba(239, 83, 80, 0.6)',
  backgroundColor: 'rgba(239, 83, 80, 0.15)',
  color: '#ef5350',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
};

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

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !user) return null;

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
          `Merged local data (${summary.mergedDrawingSymbols} symbol drawing sets, ${summary.mergedLayouts} layouts).`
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
    <div style={backdropStyle} onClick={onClose} role="presentation">
      <div
        style={cardStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 id="account-modal-title" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
            Account
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account dialog"
            style={{ background: 'transparent', border: 'none', color: '#787b86', fontSize: 20, cursor: 'pointer' }}
          >
            ×
          </button>
        </div>

        <div style={{ display: 'grid', gap: 6, marginBottom: 14, fontSize: 13 }}>
          <div>
            <span style={{ color: '#9598a1' }}>Email: </span>
            <strong>{user.email ?? 'Unknown'}</strong>
          </div>
          {user.displayName && (
            <div>
              <span style={{ color: '#9598a1' }}>Name: </span>
              <span>{user.displayName}</span>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
            <span
              style={{
                padding: '2px 8px',
                borderRadius: 999,
                fontSize: 11,
                backgroundColor: user.approved ? 'rgba(38, 166, 154, 0.16)' : 'rgba(255, 152, 0, 0.16)',
                color: user.approved ? '#26a69a' : '#ffb74d',
              }}
            >
              {user.approved ? 'Approved' : 'Pending approval'}
            </span>
            <span
              style={{
                padding: '2px 8px',
                borderRadius: 999,
                fontSize: 11,
                backgroundColor: '#2a2e39',
                color: '#d1d4dc',
                textTransform: 'capitalize',
              }}
            >
              {user.role}
            </span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              padding: '10px 12px',
              borderRadius: 6,
              backgroundColor: 'rgba(239, 83, 80, 0.12)',
              border: '1px solid rgba(239, 83, 80, 0.4)',
              color: '#ef5350',
              fontSize: 13,
              marginBottom: 12,
            }}
          >
            {error}
          </div>
        )}

        {status && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 6,
              backgroundColor: 'rgba(38, 166, 154, 0.14)',
              border: '1px solid rgba(38, 166, 154, 0.4)',
              color: '#26a69a',
              fontSize: 13,
              marginBottom: 12,
            }}
          >
            {status}
          </div>
        )}

        {pendingGuestMerge && (
          <div
            style={{
              padding: 12,
              borderRadius: 6,
              backgroundColor: 'rgba(41, 98, 255, 0.12)',
              border: '1px solid rgba(41, 98, 255, 0.4)',
              marginBottom: 14,
              fontSize: 13,
            }}
          >
            <div style={{ marginBottom: 8 }}>Local guest drawings or settings were found on this device.</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => void handleMerge()} disabled={busy} style={buttonStyle}>
                Merge into account
              </button>
              <button type="button" onClick={dismissGuestMerge} disabled={busy} style={buttonStyle}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div style={sectionStyle}>
          <div style={{ fontSize: 12, color: '#9598a1', marginBottom: 8 }}>Linked sign-in providers</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {user.providerIds.length > 0 ? (
              user.providerIds.map((pid) => (
                <span
                  key={pid}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 6,
                    backgroundColor: '#131722',
                    border: '1px solid #2a2e39',
                    fontSize: 12,
                  }}
                >
                  {formatProvider(pid)}
                </span>
              ))
            ) : (
              <span style={{ fontSize: 12, color: '#787b86' }}>None</span>
            )}
          </div>
        </div>

        <div style={{ ...sectionStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <button type="button" onClick={() => void handleExport()} disabled={busy} style={buttonStyle}>
            Export Data (JSON)
          </button>
          <button type="button" onClick={() => void handleSignOut()} disabled={busy} style={buttonStyle}>
            Sign out
          </button>
        </div>

        <div style={sectionStyle}>
          {!confirmDeleteOpen ? (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              disabled={busy}
              style={dangerButtonStyle}
            >
              Delete Account &amp; Data
            </button>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ fontSize: 13, color: '#ef5350' }}>
                This permanently deletes your Firestore data and Firebase account. Type <strong>DELETE</strong> to
                confirm.
              </div>
              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="Type DELETE"
                style={{
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: '1px solid rgba(239, 83, 80, 0.5)',
                  backgroundColor: '#131722',
                  color: '#d1d4dc',
                  fontSize: 13,
                }}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={busy || confirmText !== 'DELETE'}
                  style={{ ...dangerButtonStyle, opacity: busy || confirmText !== 'DELETE' ? 0.5 : 1 }}
                >
                  Confirm permanent deletion
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteOpen(false);
                    setConfirmText('');
                  }}
                  style={buttonStyle}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
