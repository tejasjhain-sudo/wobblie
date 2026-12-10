'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Card } from '@echo/ui';
import { apiFetch } from '@/lib/api';

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiFetch('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ email, username, password }),
      });
      router.push(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch (err: any) {
      if (err.message?.includes('verification email')) {
        router.push(`/verify-email?email=${encodeURIComponent(email)}`);
        return;
      }
      setError(err.message || 'Sign up failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--echo-elevated)] flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 sm:p-8 space-y-6">
        <div>
          <Link href="/" className="text-xl font-semibold tracking-tight text-[var(--echo-text)]">
            ECHO
          </Link>
          <h1 className="text-lg font-semibold mt-3">Create your ECHO account</h1>
          <p className="text-sm text-[var(--echo-muted)] mt-1">Join thoughtful conversations and communities.</p>
        </div>

        {error && (
          <div className="p-3 rounded-[10px] bg-[var(--echo-danger)]/10 text-[var(--echo-danger)] text-sm">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm focus:outline-none focus:border-[var(--echo-accent)]"
              placeholder="your_username"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm focus:outline-none focus:border-[var(--echo-accent)]"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm focus:outline-none focus:border-[var(--echo-accent)]"
              placeholder="At least 8 characters"
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <p className="text-sm text-[var(--echo-muted)] text-center">
          Already have an account?{' '}
          <Link href="/auth/login" className="text-[var(--echo-accent)] font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
