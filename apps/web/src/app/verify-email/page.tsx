'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Card } from '@echo/ui';
import { apiFetch } from '@/lib/api';

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get('email') || '';

  const [email, setEmail] = useState(initialEmail);
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [cooldown, setCooldown] = useState(60);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [changingEmail, setChangingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function handleDigitChange(idx: number, val: string) {
    const clean = val.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[idx] = '';
      setDigits(next);
      return;
    }

    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      pasted.forEach((d, i) => {
        next[i] = d;
      });
      setDigits(next);
      inputRefs.current[Math.min(pasted.length, 5)]?.focus();
      return;
    }

    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    if (idx < 5) inputRefs.current[idx + 1]?.focus();
  }

  function handleKeyDown(idx: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    const otp = digits.join('');
    if (otp.length !== 6) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await apiFetch('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email, otp }),
      });
      setSuccess('Email verified! Redirecting to onboarding...');
      router.push('/onboarding');
    } catch (err: any) {
      setError(err.message || 'Invalid or expired code');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (cooldown > 0 || !email) return;
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setCooldown(60);
      setSuccess('A new 6-digit code has been sent.');
    } catch (err: any) {
      setError(err.message || 'Could not resend code');
    }
  }

  async function handleChangeEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setError('');
    try {
      const res = await apiFetch<{ email: string }>('/api/auth/change-pending-email', {
        method: 'POST',
        body: JSON.stringify({ currentEmail: email, newEmail: newEmail.trim() }),
      });
      setEmail(res.email);
      setChangingEmail(false);
      setNewEmail('');
      setCooldown(60);
      setSuccess('Email updated and new code sent.');
    } catch (err: any) {
      setError(err.message || 'Could not update email');
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F7F4] flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 sm:p-8 space-y-6">
        <div>
          <Link href="/" className="text-xl font-bold tracking-tight text-[#191A18]">
            ECHO
          </Link>
          <h1 className="text-xl font-semibold text-[#191A18] mt-4">Check your email</h1>
          <p className="text-sm text-[#777A76] mt-1">
            We&apos;ve sent a 6-digit verification code to{' '}
            <span className="font-medium text-[#191A18]">{maskEmail(email)}</span>.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-[10px] bg-[#DC2626]/10 text-[#DC2626] text-sm">{error}</div>
        )}
        {success && (
          <div className="p-3 rounded-[10px] bg-[#3457D5]/10 text-[#3457D5] text-sm">{success}</div>
        )}

        <form onSubmit={handleVerify} className="space-y-5">
          <div className="flex justify-between gap-2">
            {digits.map((d, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={d}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                aria-label={`Digit ${idx + 1}`}
                className="w-12 h-12 text-center text-lg font-bold rounded-[10px] border border-[#E5E5E1] bg-[#FFFFFF] focus:outline-none focus:border-[#3457D5]"
              />
            ))}
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Verifying...' : 'Verify'}
          </Button>
        </form>

        <div className="flex items-center justify-between text-xs text-[#777A76]">
          <button
            type="button"
            disabled={cooldown > 0}
            onClick={handleResend}
            className="text-[#3457D5] font-medium hover:underline disabled:opacity-50 disabled:no-underline"
          >
            {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          </button>

          <button
            type="button"
            onClick={() => setChangingEmail(!changingEmail)}
            className="hover:text-[#191A18] underline"
          >
            Change email
          </button>
        </div>

        {changingEmail && (
          <form onSubmit={handleChangeEmail} className="flex gap-2 pt-2 border-t border-[#E5E5E1]">
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="New email address"
              className="flex-1 px-3 py-1.5 rounded-[8px] border border-[#E5E5E1] text-sm"
            />
            <Button type="submit" size="sm">
              Update
            </Button>
          </form>
        )}

        <div className="text-center pt-2 border-t border-[#E5E5E1]">
          <Link href="/auth/signup" className="text-xs text-[#777A76] hover:text-[#191A18]">
            ← Back to signup
          </Link>
        </div>
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F7F4]" />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
