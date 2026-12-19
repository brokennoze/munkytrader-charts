import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button, Dialog, FormField, Input } from '../components/ui';
import { useAuth } from './useAuth.ts';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
}

export function LoginModal({ open, onClose }: LoginModalProps) {
  const { isConfigured, error, clearError, signInWithGoogle, signInWithEmail, sendPasswordReset } =
    useAuth();
  const [view, setView] = useState<'signin' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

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
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidthClass="max-w-[400px]"
      title={view === 'signin' ? 'Sign in — invite only' : 'Reset password'}
      ariaLabel={view === 'signin' ? 'Sign in' : 'Reset password'}
    >
      <p className="mb-4 text-[13px] leading-relaxed text-[#9598a1]">
        {view === 'signin'
          ? 'Accounts are invite-only. Guests can continue using charts locally without signing in.'
          : 'Enter your invited account email to receive a password reset link.'}
      </p>

      {!isConfigured && (
        <div className="mb-4 rounded-md border border-[#ff9800]/35 bg-[#ff9800]/12 px-3 py-2.5 text-[13px] text-[#ffb74d]">
          Firebase authentication is not configured in this environment. Running in local guest mode.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-3.5 rounded-md border border-[#ef5350]/40 bg-[#ef5350]/12 px-3 py-2.5 text-[13px] text-[#ef5350]"
        >
          {error}
        </div>
      )}

      {statusMessage && (
        <div className="mb-3.5 rounded-md border border-[#26a69a]/40 bg-[#26a69a]/14 px-3 py-2.5 text-[13px] text-[#26a69a]">
          {statusMessage}
        </div>
      )}

      {view === 'signin' && (
        <>
          <Button
            variant="default"
            onClick={() => void handleGoogle()}
            disabled={!isConfigured || submitting}
            className="w-full py-2.5 text-sm font-medium"
          >
            Continue with Google
          </Button>

          <div className="my-4 flex items-center gap-2.5 text-xs text-[#787b86]">
            <div className="h-px flex-1 bg-[#2a2e39]" />
            <span>or</span>
            <div className="h-px flex-1 bg-[#2a2e39]" />
          </div>
        </>
      )}

      <form onSubmit={(e) => void handleEmailSubmit(e)} className="grid gap-3">
        <FormField label="Email" htmlFor="login-email">
          <Input
            id="login-email"
            fullWidth
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={!isConfigured || submitting}
            placeholder="you@example.com"
            className="px-3 py-2.5 text-sm"
          />
        </FormField>

        {view === 'signin' && (
          <FormField label="Password" htmlFor="login-password">
            <Input
              id="login-password"
              fullWidth
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={!isConfigured || submitting}
              placeholder="••••••••"
              className="px-3 py-2.5 text-sm"
            />
          </FormField>
        )}

        <Button
          type="submit"
          variant="primary"
          disabled={!isConfigured || submitting}
          className="mt-1 w-full py-2.5 text-sm font-semibold"
        >
          {submitting
            ? 'Please wait…'
            : view === 'signin'
              ? 'Sign in'
              : 'Send reset link'}
        </Button>
      </form>

      <div className="mt-3.5 text-right">
        <button
          type="button"
          onClick={() => {
            clearError();
            setStatusMessage(null);
            setView(view === 'signin' ? 'reset' : 'signin');
          }}
          className="cursor-pointer border-none bg-transparent p-0 text-[13px] text-[#5b9cf6] hover:underline"
        >
          {view === 'signin' ? 'Forgot password?' : 'Back to sign in'}
        </button>
      </div>
    </Dialog>
  );
}
