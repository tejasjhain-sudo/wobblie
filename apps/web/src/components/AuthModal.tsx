'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { X, Eye, EyeOff } from 'lucide-react';
import { Button } from '@echo/ui';
import { apiFetch } from '@/lib/api';

type AuthMode = 'login' | 'signup';

interface AuthRequiredDetail {
  mode?: AuthMode;
  reason?: string;
}

export function AuthModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [reason, setReason] = useState<string>(
    'Sign in or create an account to like, comment, and join communities on ECHO.'
  );

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    function handleAuthRequired(e: Event) {
      const detail = (e as CustomEvent<AuthRequiredDetail>).detail || {};
      setMode(detail.mode || 'login');
      setReason(
        detail.reason ||
          'Sign in or create an account to like, comment, and join communities on ECHO.'
      );
      setError('');
      setOpen(true);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }

    window.addEventListener('echo:auth-required', handleAuthRequired);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('echo:auth-required', handleAuthRequired);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (!open) return null;

  function switchMode(next: AuthMode) {
    setMode(next);
    setError('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (mode === 'login') {
        const data = await apiFetch<{
          user: { onboardingCompleted: boolean; emailVerified?: boolean; email?: string };
        }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setOpen(false);
        setPassword('');
        window.dispatchEvent(new CustomEvent('echo:auth-changed', { detail: { user: data.user } }));
        if (data.user && !data.user.onboardingCompleted) {
          router.push('/onboarding');
        } else {
          router.refresh();
        }
      } else {
        await apiFetch('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({ email, username, password }),
        });
        setOpen(false);
        setPassword('');
        router.push(`/verify-email?email=${encodeURIComponent(email)}`);
      }
    } catch (err: any) {
      if (mode === 'signup' && err?.message?.includes('verification email')) {
        setOpen(false);
        router.push(`/verify-email?email=${encodeURIComponent(email)}`);
        return;
      }
      setError(err?.message || (mode === 'login' ? 'Sign in failed' : 'Sign up failed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="echo-auth-modal-title"
      onClick={() => setOpen(false)}
    >
      <div
        className="relative w-full max-w-[400px] bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl shadow-2xl overflow-hidden animate-echo-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close authentication dialog"
          className="absolute top-3.5 right-3.5 p-1.5 rounded-full text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Top Branding + Form */}
        <div className="px-7 pt-8 pb-6 space-y-5">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center justify-center gap-2">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="2" y="9" width="2.2" height="6" rx="1.1" fill="var(--echo-accent)" />
                <rect x="6.5" y="5" width="2.2" height="14" rx="1.1" fill="var(--echo-accent)" />
                <rect x="11" y="3" width="2.2" height="18" rx="1.1" fill="var(--echo-text)" />
                <rect x="15.5" y="7" width="2.2" height="10" rx="1.1" fill="var(--echo-accent)" />
                <rect x="20" y="10" width="2.2" height="4" rx="1.1" fill="var(--echo-accent)" />
              </svg>
              <span
                id="echo-auth-modal-title"
                className="text-2xl font-bold tracking-tight text-[var(--echo-text)]"
              >
                ECHO
              </span>
            </div>
            <p className="text-sm text-[var(--echo-muted)] leading-snug max-w-[300px] mx-auto">
              {reason}
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-[10px] bg-[var(--echo-elevated)] border border-[var(--echo-border)]">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-1.5 text-sm font-semibold rounded-[8px] transition-colors ${
                mode === 'login'
                  ? 'bg-[var(--echo-surface)] text-[var(--echo-text)] shadow-sm'
                  : 'text-[var(--echo-muted)] hover:text-[var(--echo-text)]'
              }`}
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`py-1.5 text-sm font-semibold rounded-[8px] transition-colors ${
                mode === 'signup'
                  ? 'bg-[var(--echo-surface)] text-[var(--echo-text)] shadow-sm'
                  : 'text-[var(--echo-muted)] hover:text-[var(--echo-text)]'
              }`}
            >
              Sign up
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-[10px] bg-[var(--echo-danger)]/10 text-[var(--echo-danger)] text-xs font-medium text-center">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'signup' && (
              <div>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username"
                  aria-label="Username"
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-elevated)]/60 text-sm text-[var(--echo-text)] placeholder:text-[var(--echo-muted)] focus:outline-none focus:bg-[var(--echo-surface)] focus:border-[var(--echo-accent)]"
                />
              </div>
            )}

            <div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                aria-label="Email address"
                className="w-full px-3.5 py-2.5 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-elevated)]/60 text-sm text-[var(--echo-text)] placeholder:text-[var(--echo-muted)] focus:outline-none focus:bg-[var(--echo-surface)] focus:border-[var(--echo-accent)]"
              />
            </div>

            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'signup' ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Password (8+ characters)' : 'Password'}
                aria-label="Password"
                className="w-full pl-3.5 pr-10 py-2.5 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-elevated)]/60 text-sm text-[var(--echo-text)] placeholder:text-[var(--echo-muted)] focus:outline-none focus:bg-[var(--echo-surface)] focus:border-[var(--echo-accent)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <Button type="submit" className="w-full py-2.5 font-semibold" disabled={loading}>
              {loading
                ? mode === 'login'
                  ? 'Logging in...'
                  : 'Creating account...'
                : mode === 'login'
                ? 'Log in'
                : 'Sign up'}
            </Button>
          </form>

          <div className="flex items-center gap-3 pt-1">
            <div className="h-px flex-1 bg-[var(--echo-border)]" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--echo-muted)]">
              or
            </span>
            <div className="h-px flex-1 bg-[var(--echo-border)]" />
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="w-full text-center text-xs font-medium text-[var(--echo-muted)] hover:text-[var(--echo-text)] transition-colors"
          >
            Continue browsing as guest
          </button>
        </div>

        {/* Bottom Switch Footer (Instagram-style) */}
        <div className="bg-[var(--echo-elevated)] border-t border-[var(--echo-border)] px-6 py-4 text-center text-sm text-[var(--echo-muted)]">
          {mode === 'login' ? (
            <>
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className="text-[var(--echo-accent)] font-semibold hover:underline"
              >
                Sign up
              </button>
            </>
          ) : (
            <>
              Have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-[var(--echo-accent)] font-semibold hover:underline"
              >
                Log in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
