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
    <div className="min-h-screen bg-[#F7F7F4] flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 sm:p-8 space-y-6">
        <div>
          <Link href="/" className="text-xl font-semibold tracking-tight text-[#191A18]">
            ECHO
          </Link>
          <h1 className="text-lg font-semibold mt-3">Create your ECHO account</h1>
          <p className="text-sm text-[#777A76] mt-1">Join thoughtful conversations and communities.</p>
        </div>

        {error && (
          <div className="p-3 rounded-[10px] bg-[#DC2626]/10 text-[#DC2626] text-sm">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] bg-[#FFFFFF] text-sm focus:outline-none focus:border-[#3457D5]"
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
              className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] bg-[#FFFFFF] text-sm focus:outline-none focus:border-[#3457D5]"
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
              className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] bg-[#FFFFFF] text-sm focus:outline-none focus:border-[#3457D5]"
              placeholder="At least 8 characters"
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <p className="text-sm text-[#777A76] text-center">
          Already have an account?{' '}
          <Link href="/auth/login" className="text-[#3457D5] font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
