import { useEffect, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { useAuth } from './useAuth.ts';

interface LoginModalProps {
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
  maxWidth: 400,
  backgroundColor: '#1e222d',
  border: '1px solid #2a2e39',
  borderRadius: 10,
  padding: 24,
  color: '#d1d4dc',
  boxShadow: '0 20px 50px rgba(0, 0, 0, 0.5)',
};

const inputStyle: CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: 6,
  border: '1px solid #363a45',
  backgroundColor: '#131722',
  color: '#d1d4dc',
  fontSize: 14,
  boxSizing: 'border-box',
};

const primaryButtonStyle: CSSProperties = {
  width: '100%',
  padding: '10px 14px',
  borderRadius: 6,
  border: 'none',
  backgroundColor: '#2962ff',
  color: '#ffffff',
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
};

const secondaryButtonStyle: CSSProperties = {
  width: '100%',
  padding: '10px 14px',
  borderRadius: 6,
  border: '1px solid #363a45',
  backgroundColor: '#2a2e39',
  color: '#d1d4dc',
  fontSize: 14,
  fontWeight: 500,
  cursor: 'pointer',
};

export function LoginModal({ open, onClose }: LoginModalProps) {
  const { isConfigured, error, clearError, signInWithGoogle, signInWithEmail, sendPasswordReset } =
    useAuth();
  const [view, setView] = useState<'signin' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleClose = () => {
    clearError();
    setStatusMessage(null);
    onClose();
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    setStatusMessage(null);
    try {
      await signInWithGoogle();
      onClose();
    } catch {
      // Error surfaced via AuthContext
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setStatusMessage(null);
    try {
      if (view === 'reset') {
        await sendPasswordReset(email);
        setStatusMessage('Password reset email sent if an account exists for that address.');
      } else {
        await signInWithEmail(email, password);
        onClose();
      }
    } catch {
      // Error surfaced via AuthContext
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={backdropStyle} onClick={handleClose} role="presentation">
      <div
        style={cardStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h2 id="login-modal-title" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
            {view === 'signin' ? 'Sign in — invite only' : 'Reset password'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close sign in dialog"
            style={{
              background: 'transparent',
              border: 'none',
              color: '#787b86',
              fontSize: 20,
              cursor: 'pointer',
              padding: 4,
            }}
          >
            ×
          </button>
        </div>

        <p style={{ margin: '0 0 16px', fontSize: 13, color: '#9598a1', lineHeight: 1.5 }}>
          {view === 'signin'
            ? 'Accounts are invite-only. Guests can continue using charts locally without signing in.'
            : 'Enter your invited account email to receive a password reset link.'}
        </p>

        {!isConfigured && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 6,
              backgroundColor: 'rgba(255, 152, 0, 0.12)',
              border: '1px solid rgba(255, 152, 0, 0.35)',
              color: '#ffb74d',
              fontSize: 13,
              marginBottom: 16,
            }}
          >
            Firebase authentication is not configured in this environment. Running in local guest mode.
          </div>
        )}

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
              marginBottom: 14,
            }}
          >
            {error}
          </div>
        )}

        {statusMessage && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 6,
              backgroundColor: 'rgba(38, 166, 154, 0.14)',
              border: '1px solid rgba(38, 166, 154, 0.4)',
              color: '#26a69a',
              fontSize: 13,
              marginBottom: 14,
            }}
          >
            {statusMessage}
          </div>
        )}

        {view === 'signin' && (
          <>
            <button
              type="button"
              onClick={() => void handleGoogle()}
              disabled={!isConfigured || submitting}
              style={{ ...secondaryButtonStyle, opacity: !isConfigured || submitting ? 0.55 : 1 }}
            >
              Continue with Google
            </button>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                margin: '16px 0',
                color: '#787b86',
                fontSize: 12,
              }}
            >
              <div style={{ flex: 1, height: 1, backgroundColor: '#2a2e39' }} />
              <span>or</span>
              <div style={{ flex: 1, height: 1, backgroundColor: '#2a2e39' }} />
            </div>
          </>
        )}

        <form onSubmit={(e) => void handleEmailSubmit(e)} style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'grid', gap: 6, fontSize: 13 }}>
            <span>Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={!isConfigured || submitting}
              placeholder="you@example.com"
              style={inputStyle}
            />
          </label>

          {view === 'signin' && (
            <label style={{ display: 'grid', gap: 6, fontSize: 13 }}>
              <span>Password</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={!isConfigured || submitting}
                placeholder="••••••••"
                style={inputStyle}
              />
            </label>
          )}

          <button
            type="submit"
            disabled={!isConfigured || submitting}
            style={{ ...primaryButtonStyle, marginTop: 4, opacity: !isConfigured || submitting ? 0.55 : 1 }}
          >
            {submitting
              ? 'Please wait…'
              : view === 'signin'
                ? 'Sign in'
                : 'Send reset link'}
          </button>
        </form>

        <div style={{ marginTop: 14, textAlign: 'right' }}>
          <button
            type="button"
            onClick={() => {
              clearError();
              setStatusMessage(null);
              setView(view === 'signin' ? 'reset' : 'signin');
            }}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#5b9cf6',
              fontSize: 13,
              cursor: 'pointer',
              padding: 0,
            }}
          >
            {view === 'signin' ? 'Forgot password?' : 'Back to sign in'}
          </button>
        </div>
      </div>
    </div>
  );
}
