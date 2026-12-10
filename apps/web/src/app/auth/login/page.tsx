'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, ShieldAlert } from 'lucide-react';
import { Button, Card } from '@echo/ui';
import { apiFetch } from '@/lib/api';
import { SixDigitCodeInput } from '@/components/account/SixDigitCodeInput';

function evaluatePasswordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((r) => r.test(pw)).length;
  if (classes >= 3) score += 1;
  if (classes === 4 && pw.length >= 10) score += 1;
  return score;
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'forgot-email' | 'forgot-verify' | 'forgot-done'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetExpiresAt, setResetExpiresAt] = useState<string | null>(null);

  const [lockMessage, setLockMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const lockToken = params.get('lockToken');
    if (!lockToken) return;
    apiFetch<{ ok: boolean; message: string }>('/api/auth/account-lock', {
      method: 'POST',
      body: JSON.stringify({ lockToken }),
    })
      .then((res) => setLockMessage(res.message))
      .catch((err: any) => setError(err.message || 'Could not process account lock link.'));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{
        user: { onboardingCompleted: boolean; emailVerified?: boolean; email?: string };
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      router.push(data.user.onboardingCompleted ? '/' : '/onboarding');
    } catch (err: any) {
      setError(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestReset(e?: React.FormEvent) {
    e?.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiFetch('/api/auth/password-reset/request', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail }),
      });
      setResetExpiresAt(new Date(Date.now() + 10 * 60 * 1000).toISOString());
      setMode('forgot-verify');
    } catch (err: any) {
      setError(err.message || 'Could not send recovery code');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmReset(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (!/^\d{6}$/.test(resetCode)) {
      setError('Enter the 6-digit recovery code first');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/api/auth/password-reset/confirm', {
        method: 'POST',
        body: JSON.stringify({
          email: resetEmail,
          code: resetCode,
          newPassword,
        }),
      });
      setMode('forgot-done');
    } catch (err: any) {
      setError(err.message || 'Password reset failed');
    } finally {
      setLoading(false);
    }
  }

  const strength = evaluatePasswordStrength(newPassword);
  const strengthLabels = ['Too weak', 'Weak', 'Fair', 'Strong', 'Very strong'];
  const strengthColors = ['bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-emerald-500', 'bg-emerald-600'];

  return (
    <div className="min-h-screen bg-[var(--echo-bg)] flex items-center justify-center p-4">
      <Card className="w-full max-w-3xl overflow-hidden grid md:grid-cols-2 border-[var(--echo-border)] bg-[var(--echo-surface)]">
        <div
          className="text-white p-8 flex flex-col justify-between min-h-[260px]"
          style={{ background: 'linear-gradient(145deg, var(--echo-text) 0%, #312E81 60%, #4F46E5 100%)' }}
        >
          <Link href="/" className="text-xl font-bold tracking-tight">
            ECHO
          </Link>
          <div className="space-y-2">
            <h2 className="text-2xl font-semibold leading-snug">Be heard. Find your people.</h2>
            <p className="text-sm text-white/75">
              A conversation-first social network built around honest thoughts and communities.
            </p>
          </div>
          <p className="text-xs text-white/55">ECHO · Signal &amp; Resonance</p>
        </div>

        <div className="p-6 sm:p-8 space-y-5 bg-[var(--echo-surface)]">
          {lockMessage && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{lockMessage}</span>
            </div>
          )}

          {mode === 'login' && (
            <>
              <div>
                <h1 className="text-xl font-semibold text-[var(--echo-text)]">Welcome back</h1>
                <p className="text-sm text-[var(--echo-text-muted)] mt-1">
                  Sign in to continue your journey.
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-[10px] bg-red-500/10 text-red-600 text-sm">{error}</div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1 text-[var(--echo-text)]">
                    Email address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm text-[var(--echo-text)] focus:outline-none focus:border-[var(--echo-primary)]"
                    placeholder="you@example.com"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-medium text-[var(--echo-text)]">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setResetEmail(email);
                        setMode('forgot-email');
                      }}
                      className="text-xs font-medium text-[var(--echo-primary)] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 pr-10 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm text-[var(--echo-text)] focus:outline-none focus:border-[var(--echo-primary)]"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--echo-text-muted)] hover:text-[var(--echo-text)]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? 'Signing in...' : 'Sign In'}
                </Button>
              </form>

              <p className="text-sm text-[var(--echo-text-muted)] text-center">
                Don&apos;t have an account?{' '}
                <Link href="/auth/signup" className="text-[var(--echo-primary)] font-medium hover:underline">
                  Sign up
                </Link>
              </p>
            </>
          )}

          {mode === 'forgot-email' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('login');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--echo-text-muted)] hover:text-[var(--echo-text)]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </button>

              <div>
                <h1 className="text-xl font-semibold text-[var(--echo-text)] flex items-center gap-2">
                  <Lock className="w-5 h-5 text-[var(--echo-primary)]" />
                  Recover account
                </h1>
                <p className="text-sm text-[var(--echo-text-muted)] mt-1">
                  Enter the email you signed up with. We&apos;ll send a 6-digit one-time code.
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-[10px] bg-red-500/10 text-red-600 text-sm">{error}</div>
              )}

              <form onSubmit={handleRequestReset} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1 text-[var(--echo-text)]">
                    Signup email
                  </label>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm text-[var(--echo-text)] focus:outline-none focus:border-[var(--echo-primary)]"
                    placeholder="you@example.com"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? 'Sending code...' : 'Send 6-digit code'}
                </Button>
              </form>
            </>
          )}

          {mode === 'forgot-verify' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('forgot-email');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--echo-text-muted)] hover:text-[var(--echo-text)]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Change email
              </button>

              <div>
                <h1 className="text-xl font-semibold text-[var(--echo-text)]">Set a new password</h1>
                <p className="text-xs text-[var(--echo-text-muted)] mt-1">
                  If an account matches that email, a 6-digit recovery code was sent.
                </p>
              </div>

              <SixDigitCodeInput
                maskedEmail={resetEmail}
                expiresAt={resetExpiresAt}
                loading={loading}
                error={error || null}
                onComplete={(c) => setResetCode(c)}
                onResend={() => handleRequestReset()}
              />

              <form onSubmit={handleConfirmReset} className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-medium mb-1 text-[var(--echo-text)]">
                    New password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3.5 py-2 pr-10 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm"
                      placeholder="At least 8 characters"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--echo-text-muted)]"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {newPassword && (
                    <div className="mt-1.5 space-y-1">
                      <div className="grid grid-cols-4 gap-1">
                        {[0, 1, 2, 3].map((idx) => (
                          <div
                            key={idx}
                            className={`h-1 rounded-full ${
                              idx < strength ? strengthColors[strength] : 'bg-[var(--echo-border)]'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-[11px] text-[var(--echo-text-muted)]">
                        Strength: {strengthLabels[strength]}
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1 text-[var(--echo-text)]">
                    Confirm password
                  </label>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm"
                    placeholder="Repeat new password"
                  />
                </div>

                <Button type="submit" className="w-full" disabled={loading || resetCode.length !== 6}>
                  {loading ? 'Updating password...' : 'Reset Password'}
                </Button>
              </form>
            </>
          )}

          {mode === 'forgot-done' && (
            <div className="py-6 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-semibold text-[var(--echo-text)]">Password updated</h2>
              <p className="text-sm text-[var(--echo-text-muted)]">
                All previous sessions have been signed out. You can now sign in with your new password.
              </p>
              <Button
                className="w-full"
                onClick={() => {
                  setEmail(resetEmail);
                  setPassword('');
                  setError('');
                  setMode('login');
                }}
              >
                Return to Sign In
              </Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
