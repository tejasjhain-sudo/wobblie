'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Card } from '@echo/ui';
import { apiFetch } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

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

  return (
    <div className="min-h-screen bg-[#F7F7F4] flex items-center justify-center p-4">
      <Card className="w-full max-w-3xl overflow-hidden grid md:grid-cols-2">
        <div className="bg-[#191A18] text-white p-8 flex flex-col justify-between min-h-[260px]">
          <Link href="/" className="text-xl font-bold tracking-tight">
            ECHO
          </Link>
          <div className="space-y-2">
            <h2 className="text-2xl font-semibold leading-snug">Be heard. Find your people.</h2>
            <p className="text-sm text-white/70">
              A conversation-first social network built around honest thoughts and communities.
            </p>
          </div>
          <p className="text-xs text-white/50">ECHO · Editorial Social Platform</p>
        </div>

        <div className="p-6 sm:p-8 space-y-6 bg-[#FFFFFF]">
          <div>
            <h1 className="text-xl font-semibold text-[#191A18]">Welcome back</h1>
            <p className="text-sm text-[#777A76] mt-1">Sign in to continue your journey.</p>
          </div>

          {error && (
            <div className="p-3 rounded-[10px] bg-[#DC2626]/10 text-[#DC2626] text-sm">{error}</div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Email address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] bg-[#FFFFFF] text-sm focus:outline-none focus:border-[#3457D5]"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] bg-[#FFFFFF] text-sm focus:outline-none focus:border-[#3457D5]"
                placeholder="••••••••"
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          <p className="text-sm text-[#777A76] text-center">
            Don&apos;t have an account?{' '}
            <Link href="/auth/signup" className="text-[#3457D5] font-medium hover:underline">
              Sign up
            </Link>
          </p>
        </div>
      </Card>
    </div>
  );
}
