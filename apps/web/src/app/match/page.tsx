'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Sparkles, X, Heart, Check, ArrowRight } from 'lucide-react';
import { Avatar, Badge, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { } from '@/components/Feedback';
import { apiFetch } from '@/lib/api';
import { isAuthError, openAuthModal } from '@/lib/authPrompt';

export default function EchoMatchPage() {
  const [matches, setMatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('echo_match_dismissed');
      if (saved) setDismissed(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  const loadMatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ matches: any[] }>('/api/discover/match');
      setMatches(res.matches || []);
    } catch {
      setMatches([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  async function handleConnect(username: string) {
    try {
      await apiFetch(`/api/connections/request/${username}`, { method: 'POST' });
      setSent((prev) => ({ ...prev, [username]: true }));
    } catch (err: any) {
      if (isAuthError(err)) {
        openAuthModal({ reason: `Sign in to connect with @${username}.` });
      } else {
        alert(err?.message || 'Could not send request');
      }
    }
  }

  function handleDismiss(username: string) {
    const next = { ...dismissed, [username]: true };
    setDismissed(next);
    try {
      localStorage.setItem('echo_match_dismissed', JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function resetDismissed() {
    setDismissed({});
    try {
      localStorage.removeItem('echo_match_dismissed');
    } catch {
      // ignore
    }
  }

  const visibleMatches = matches.filter((m) => !dismissed[m.username] && !sent[m.username]);
  const current = visibleMatches[0];
  const nextCard = visibleMatches[1];

  function onPointerDown(e: React.PointerEvent) {
    startXRef.current = e.clientX;
    setDragging(true);
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!dragging || startXRef.current === null) return;
    setDragX(e.clientX - startXRef.current);
  }

  function onPointerUp() {
    if (!dragging || !current) return;
    if (dragX > 95) {
      handleConnect(current.username);
    } else if (dragX < -95) {
      handleDismiss(current.username);
    }
    setDragX(0);
    setDragging(false);
    startXRef.current = null;
  }

  return (
    <AppShell>
      <div className="space-y-5 animate-echo-fade-up">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--echo-text)] flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg echo-gradient-bg text-white flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </span>
              <span>Echo Match</span>
            </h1>
            <p className="text-xs text-[var(--echo-muted)] mt-0.5">
              Swipe right to connect, left to pass — matched on shared interests.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={loadMatches} disabled={loading}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </Button>
        </div>

        {loading ? (
          <div className="h-[420px] rounded-3xl border border-[var(--echo-border)] bg-[var(--echo-surface)] animate-pulse" />
        ) : !current ? (
          <Card className="p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl echo-gradient-bg text-white flex items-center justify-center mx-auto shadow-md">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-bold text-[var(--echo-text)]">No more matches right now</p>
              <p className="text-xs text-[var(--echo-muted)] max-w-xs mx-auto">
                Add more interests in onboarding or reset passed profiles to discover more people.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2">
              <Button variant="primary" size="sm" onClick={resetDismissed}>
                Reset skipped
              </Button>
              <Link href="/discover">
                <Button variant="secondary" size="sm">
                  Explore Discover <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </div>
          </Card>
        ) : (
          <div className="relative pt-2 pb-4">
            {/* Background Next Card Preview */}
            {nextCard && (
              <div className="absolute inset-x-4 top-5 bottom-1 rounded-2xl bg-[var(--echo-surface)] border border-[var(--echo-border)] opacity-55 scale-[0.96] pointer-events-none" />
            )}

            {/* Active Swipeable Card */}
            <div
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              style={{
                transform: `translateX(${dragX}px) rotate(${dragX * 0.045}deg)`,
                transition: dragging ? 'none' : 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1)',
                touchAction: 'pan-y',
              }}
              className="relative z-10 cursor-grab active:cursor-grabbing select-none"
            >
              <Card className="p-6 sm:p-8 space-y-5 shadow-[var(--echo-shadow-lift)]">
                {/* Swipe Indicators */}
                {dragX > 35 && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-600 text-xs font-bold">
                    <Check className="w-3.5 h-3.5" /> CONNECT
                  </div>
                )}
                {dragX < -35 && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--echo-danger)]/15 text-[var(--echo-danger)] text-xs font-bold">
                    <X className="w-3.5 h-3.5" /> PASS
                  </div>
                )}

                <div className="flex items-center gap-4">
                  <div className="p-1 rounded-full echo-gradient-bg shrink-0">
                    <div className="rounded-full ring-2 ring-[var(--echo-surface)]">
                      <Avatar
                        src={current.avatarUrl}
                        alt={current.username}
                        fallback={current.username}
                        size="lg"
                      />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <Link
                      href={`/profile/${current.username}`}
                      className="text-lg font-bold text-[var(--echo-text)] hover:text-[var(--echo-accent)] transition-colors"
                    >
                      @{current.username}
                    </Link>
                    {current.matchScore !== undefined && (
                      <p className="text-xs font-semibold echo-gradient-text">
                        {Math.min(99, Math.max(55, Math.round(current.matchScore * 10 || 85)))}% Resonance Match
                      </p>
                    )}
                  </div>
                </div>

                {current.bio && (
                  <p className="text-sm text-[var(--echo-text)]/90 leading-relaxed">{current.bio}</p>
                )}

                {/* Why you matched */}
                <div className="space-y-2 p-3.5 rounded-xl bg-[var(--echo-elevated)] border border-[var(--echo-border)]">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--echo-muted)]">
                    Why you matched
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(current.sharedInterests || current.interests || ['Thoughtful discussions']).map(
                      (tag: any, i: number) => (
                        <Badge key={i} variant="accent">
                          #{typeof tag === 'string' ? tag : tag.name || tag.slug}
                        </Badge>
                      )
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => handleDismiss(current.username)}
                    aria-label="Pass"
                    className="w-14 h-14 rounded-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-[var(--echo-muted)] hover:text-[var(--echo-danger)] hover:border-[#DC2626]/40 flex items-center justify-center transition-all active:scale-90"
                  >
                    <X className="w-6 h-6" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConnect(current.username)}
                    aria-label="Connect"
                    className="w-16 h-16 rounded-full echo-gradient-bg text-white shadow-lg flex items-center justify-center hover:scale-105 active:scale-90 transition-all"
                  >
                    <Heart className="w-7 h-7 fill-current" />
                  </button>
                </div>
              </Card>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
