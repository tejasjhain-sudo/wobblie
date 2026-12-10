'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Mail, RefreshCw, ShieldCheck } from 'lucide-react';

interface SixDigitCodeInputProps {
  maskedEmail?: string;
  expiresAt?: string | null;
  cooldownSeconds?: number;
  loading?: boolean;
  verified?: boolean;
  error?: string | null;
  onComplete: (code: string) => void;
  onResend?: () => void;
}

export function SixDigitCodeInput({
  maskedEmail,
  expiresAt,
  cooldownSeconds = 60,
  loading = false,
  verified = false,
  error,
  onComplete,
  onResend,
}: SixDigitCodeInputProps) {
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendLeft, setResendLeft] = useState(cooldownSeconds);
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [shaking, setShaking] = useState(false);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const lastSubmittedRef = useRef<string>('');

  useEffect(() => {
    setResendLeft(cooldownSeconds);
  }, [cooldownSeconds, expiresAt]);

  useEffect(() => {
    const id = setInterval(() => {
      setResendLeft((prev) => (prev > 0 ? prev - 1 : 0));
      if (expiresAt) {
        const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
        setSecondsLeft(diff);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  useEffect(() => {
    if (error) {
      setShaking(true);
      lastSubmittedRef.current = '';
      const t = setTimeout(() => setShaking(false), 450);
      return () => clearTimeout(t);
    }
  }, [error]);

  useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  function updateDigits(next: string[]) {
    setDigits(next);
    const joined = next.join('');
    if (joined.length === 6 && /^\d{6}$/.test(joined) && joined !== lastSubmittedRef.current && !loading) {
      lastSubmittedRef.current = joined;
      onComplete(joined);
    }
  }

  function handleChange(index: number, raw: string) {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      updateDigits(next);
      return;
    }

    if (clean.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 6 && index + i < 6; i++) {
        next[index + i] = clean[i];
      }
      updateDigits(next);
      const focusIdx = Math.min(5, index + clean.length);
      inputsRef.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = clean;
    updateDigits(next);
    if (index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    updateDigits(next);
    inputsRef.current[Math.min(5, pasted.length - 1)]?.focus();
  }

  const progress = Math.max(0, Math.min(1, secondsLeft / 600));
  const circumference = 2 * Math.PI * 14;
  const strokeOffset = circumference * (1 - progress);
  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  if (verified) {
    return (
      <div className="flex items-center gap-3 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 animate-fade-in">
        <CheckCircle2 className="w-5 h-5 shrink-0" />
        <div className="text-sm font-medium">Verification code confirmed.</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-[var(--echo-text-muted)]">
          <Mail className="w-3.5 h-3.5 text-[var(--echo-primary)]" />
          <span>
            Code sent to{' '}
            <strong className="text-[var(--echo-text)] font-semibold">
              {maskedEmail || 'your signup email'}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--echo-text-muted)]" title="Code expiration">
          <svg className="w-8 h-8 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
            <circle
              cx="18"
              cy="18"
              r="14"
              fill="none"
              stroke="var(--echo-border)"
              strokeWidth="3"
            />
            <circle
              cx="18"
              cy="18"
              r="14"
              fill="none"
              stroke="var(--echo-primary)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeOffset}
              style={{ transition: 'stroke-dashoffset 0.4s ease' }}
            />
          </svg>
          <span className="tabular-nums font-medium">
            {mins}:{secs}
          </span>
        </div>
      </div>

      <div
        className={`flex items-center justify-between gap-2 sm:gap-3 ${shaking ? 'animate-shake' : ''}`}
        role="group"
        aria-label="6-digit verification code"
      >
        {digits.map((digit, i) => (
          <input
            key={i}
            ref={(el) => {
              inputsRef.current[i] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            maxLength={6}
            value={digit}
            disabled={loading}
            aria-label={`Digit ${i + 1} of 6`}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            className={`w-11 h-13 sm:w-12 sm:h-14 text-center text-xl font-bold tabular-nums rounded-xl border transition-all duration-150 focus:outline-none focus:ring-2 ${
              error
                ? 'border-red-500 bg-red-500/5 text-red-600 focus:ring-red-500/30'
                : digit
                ? 'border-[var(--echo-primary)] bg-[var(--echo-surface)] text-[var(--echo-text)] focus:ring-[var(--echo-primary)]/30 shadow-sm'
                : 'border-[var(--echo-border)] bg-[var(--echo-surface)] text-[var(--echo-text)] focus:border-[var(--echo-primary)] focus:ring-[var(--echo-primary)]/30'
            }`}
          />
        ))}
      </div>

      {error && (
        <p className="text-xs text-red-600 font-medium" role="alert">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 text-[var(--echo-text-muted)]">
          <ShieldCheck className="w-3.5 h-3.5" />
          Single-use · expires in 10m
        </span>
        {onResend && (
          <button
            type="button"
            disabled={resendLeft > 0 || loading}
            onClick={() => {
              setDigits(['', '', '', '', '', '']);
              lastSubmittedRef.current = '';
              onResend();
            }}
            className="inline-flex items-center gap-1.5 font-medium text-[var(--echo-primary)] disabled:opacity-50 disabled:cursor-not-allowed hover:underline"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {resendLeft > 0 ? `Resend in ${resendLeft}s` : 'Resend code'}
          </button>
        )}
      </div>
    </div>
  );
}
