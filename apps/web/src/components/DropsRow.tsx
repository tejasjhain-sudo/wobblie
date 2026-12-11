'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Plus, Send, Trash2, X, Zap } from 'lucide-react';
import { Avatar, Button } from '@echo/ui';
import { apiFetch } from '@/lib/api';
import { isAuthError, openAuthModal } from '@/lib/authPrompt';

const QUICK_REACTIONS = ['❤️', '🔥', '👏', '😮', '😂'];

function timeLeft(expiresAt: string) {
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return 'Expired';
  const hrs = Math.floor(diff / 3600000);
  if (hrs >= 1) return `${hrs}h left`;
  const mins = Math.max(1, Math.floor(diff / 60000));
  return `${mins}m left`;
}

function remainingFraction(expiresAt?: string) {
  if (!expiresAt) return 1;
  const diff = new Date(expiresAt).getTime() - Date.now();
  const full = 24 * 3600 * 1000;
  return Math.max(0.08, Math.min(1, diff / full));
}

export function DropsRow() {
  const [groups, setGroups] = useState<any[]>([]);
  const [viewerGroupIdx, setViewerGroupIdx] = useState<number | null>(null);
  const [viewerDropIdx, setViewerDropIdx] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const loadDrops = useCallback(async () => {
    try {
      const res = await apiFetch<{ groups: any[] }>('/api/drops');
      setGroups(res.groups || []);
    } catch {
      setGroups([]);
    }
  }, []);

  useEffect(() => {
    loadDrops();
  }, [loadDrops]);

  const activeGroup = viewerGroupIdx !== null ? groups[viewerGroupIdx] : null;
  const activeDrop = activeGroup ? activeGroup.drops[viewerDropIdx] : null;

  useEffect(() => {
    if (activeDrop && !activeDrop.seen) {
      apiFetch(`/api/drops/${activeDrop.id}/view`, { method: 'POST' }).catch(() => {});
    }
  }, [activeDrop]);

  function openGroup(idx: number) {
    setViewerGroupIdx(idx);
    setViewerDropIdx(0);
    setReplyText('');
  }

  function nextDrop() {
    if (!activeGroup || viewerGroupIdx === null) return;
    if (viewerDropIdx < activeGroup.drops.length - 1) {
      setViewerDropIdx((i) => i + 1);
    } else if (viewerGroupIdx < groups.length - 1) {
      setViewerGroupIdx((g) => (g ?? 0) + 1);
      setViewerDropIdx(0);
    } else {
      setViewerGroupIdx(null);
    }
  }

  function prevDrop() {
    if (viewerGroupIdx === null) return;
    if (viewerDropIdx > 0) {
      setViewerDropIdx((i) => i - 1);
    } else if (viewerGroupIdx > 0) {
      const prevG = groups[viewerGroupIdx - 1];
      setViewerGroupIdx(viewerGroupIdx - 1);
      setViewerDropIdx(Math.max(0, prevG.drops.length - 1));
    }
  }

  async function handleReact(emoji: string) {
    if (!activeDrop) return;
    try {
      const res = await apiFetch<{ myReaction: string | null }>(`/api/drops/${activeDrop.id}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      setGroups((prev) =>
        prev.map((g, gi) =>
          gi === viewerGroupIdx
            ? {
                ...g,
                drops: g.drops.map((d: any, di: number) =>
                  di === viewerDropIdx ? { ...d, myReaction: res.myReaction } : d
                ),
              }
            : g
        )
      );
    } catch (err) {
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in to react to Drops.' });
      }
    }
  }

  async function handleReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeDrop || !replyText.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      await apiFetch(`/api/drops/${activeDrop.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: replyText.trim() }),
      });
      setReplyText('');
    } catch (err: any) {
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in to reply to Drops.' });
      } else {
        alert(err.message || 'Could not send reply.');
      }
    } finally {
      setSendingReply(false);
    }
  }

  async function handleDelete() {
    if (!activeDrop) return;
    try {
      await apiFetch(`/api/drops/${activeDrop.id}`, { method: 'DELETE' });
      setViewerGroupIdx(null);
      loadDrops();
    } catch {
      // ignore
    }
  }

  const radius = 32;
  const circumference = 2 * Math.PI * radius;

  return (
    <>
      <div className="bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl p-4 shadow-[var(--echo-shadow-card)] space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg echo-gradient-bg text-white flex items-center justify-center">
              <Zap className="w-3.5 h-3.5" />
            </span>
            <h2 className="text-sm font-bold text-[var(--echo-text)]">WOBELI Drops</h2>
            <span className="text-[11px] text-[var(--echo-muted)]">24h moments</span>
          </div>
          <Link href="/drops/create" className="text-xs font-semibold text-[var(--echo-accent)] hover:underline">
            + New Drop
          </Link>
        </div>

        <div className="flex items-start gap-3.5 overflow-x-auto pb-1 no-scrollbar">
          {/* Your Drop CTA */}
          <Link
            href="/drops/create"
            className="shrink-0 flex flex-col items-center gap-1.5 w-[72px] group focus:outline-none"
          >
            <div className="relative w-[68px] h-[68px] rounded-full border-2 border-dashed border-[var(--echo-accent)]/60 bg-[var(--echo-elevated)] flex items-center justify-center group-hover:border-[var(--echo-accent)] group-hover:scale-105 transition-all">
              <div className="w-9 h-9 rounded-full echo-gradient-bg text-white flex items-center justify-center shadow-sm">
                <Plus className="w-5 h-5" />
              </div>
            </div>
            <span className="text-[11px] font-semibold text-[var(--echo-text)] truncate w-full text-center">
              Your Drop
            </span>
          </Link>

          {/* Circular Avatar Drops with 24h SVG Progress Ring */}
          {groups.map((g, idx) => {
            const latest = g.drops?.[0];
            const frac = remainingFraction(latest?.expiresAt);
            const dashOffset = circumference * (1 - frac);
            const gradId = `dropGrad-${idx}`;
            return (
              <button
                key={g.author.username}
                type="button"
                onClick={() => openGroup(idx)}
                className="shrink-0 flex flex-col items-center gap-1.5 w-[72px] group focus:outline-none"
              >
                <div className="relative w-[68px] h-[68px] flex items-center justify-center">
                  <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 70 70" aria-hidden="true">
                    <defs>
                      <linearGradient id={gradId} x1="0" y1="0" x2="70" y2="70" gradientUnits="userSpaceOnUse">
                        <stop stopColor="#6D28D9" />
                        <stop offset="0.55" stopColor="#EC4899" />
                        <stop offset="1" stopColor="#F97316" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="35"
                      cy="35"
                      r={radius}
                      fill="none"
                      stroke="var(--echo-border)"
                      strokeWidth="2.5"
                    />
                    <circle
                      cx="35"
                      cy="35"
                      r={radius}
                      fill="none"
                      stroke={g.hasUnseen ? `url(#${gradId})` : 'var(--echo-muted)'}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                    />
                  </svg>
                  <div className="w-[54px] h-[54px] rounded-full overflow-hidden bg-[var(--echo-elevated)] ring-2 ring-[var(--echo-surface)] group-hover:scale-105 transition-transform">
                    {g.author.avatarUrl ? (
                      <img
                        src={g.author.avatarUrl}
                        alt={g.author.username}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-sm font-bold text-[var(--echo-text)] uppercase">
                        {String(g.author.username || 'U').slice(0, 2)}
                      </div>
                    )}
                  </div>
                </div>
                <span className="text-[11px] font-medium text-[var(--echo-text)] truncate w-full text-center">
                  {g.author.isOwn ? 'You' : `@${g.author.username}`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Full-Screen Drop Viewer with Tap Zones & Progress Bars */}
      {activeGroup && activeDrop && (
        <div className="fixed inset-0 z-[120] bg-[#0B0B0F] text-white flex flex-col items-center justify-between p-4 animate-echo-fade-up">
          <div className="w-full max-w-md space-y-3 z-20">
            <div className="flex gap-1.5">
              {activeGroup.drops.map((d: any, i: number) => (
                <div key={d.id} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      i <= viewerDropIdx ? 'w-full echo-gradient-bg' : 'w-0'
                    }`}
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between">
              <Link
                href={`/profile/${activeGroup.author.username}`}
                className="flex items-center gap-2.5"
                onClick={() => setViewerGroupIdx(null)}
              >
                <Avatar
                  src={activeGroup.author.avatarUrl}
                  alt={activeGroup.author.username}
                  fallback={activeGroup.author.username}
                  size="sm"
                />
                <div>
                  <div className="text-xs font-bold">@{activeGroup.author.username}</div>
                  <div className="text-[10px] text-white/70">{timeLeft(activeDrop.expiresAt)}</div>
                </div>
              </Link>
              <div className="flex items-center gap-1">
                {activeDrop.isOwn && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-white/70 hover:text-red-400"
                    aria-label="Delete Drop"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewerGroupIdx(null)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-white/75 hover:text-white"
                  aria-label="Close Drop viewer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Tap Zones + Drop Media */}
          <div className="relative w-full max-w-md flex-1 flex items-center justify-center my-3">
            <button
              type="button"
              onClick={prevDrop}
              aria-label="Previous Drop"
              className="absolute inset-y-0 left-0 w-1/3 z-10 flex items-center justify-start pl-1 text-white/60 hover:text-white focus:outline-none"
            >
              <span className="p-2 rounded-full bg-black/40">
                <ChevronLeft className="w-5 h-5" />
              </span>
            </button>

            <div className="w-full max-h-[66vh] flex flex-col items-center justify-center text-center px-10 space-y-3">
              {activeDrop.mediaUrls?.[0] &&
                (activeDrop.type === 'VIDEO' ? (
                  <video src={activeDrop.mediaUrls[0]} controls autoPlay className="max-h-[54vh] rounded-2xl shadow-2xl" />
                ) : (
                  <img src={activeDrop.mediaUrls[0]} alt="Drop" className="max-h-[54vh] rounded-2xl object-contain shadow-2xl" />
                ))}
              {(activeDrop.text || activeDrop.questionPrompt) && (
                <p className="text-base font-medium leading-relaxed bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-2xl">
                  {activeDrop.text || activeDrop.questionPrompt}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={nextDrop}
              aria-label="Next Drop"
              className="absolute inset-y-0 right-0 w-1/3 z-10 flex items-center justify-end pr-1 text-white/60 hover:text-white focus:outline-none"
            >
              <span className="p-2 rounded-full bg-black/40">
                <ChevronRight className="w-5 h-5" />
              </span>
            </button>
          </div>

          {/* Quick Reactions + Reply Bar */}
          <div className="w-full max-w-md space-y-3 z-20">
            <div className="flex items-center justify-center gap-2">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleReact(emoji)}
                  className={`min-w-[44px] min-h-[44px] rounded-full text-lg flex items-center justify-center transition-transform active:scale-125 ${
                    activeDrop.myReaction === emoji
                      ? 'echo-gradient-bg scale-110 shadow-md'
                      : 'bg-white/10 hover:bg-white/20'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>

            {!activeDrop.isOwn && (
              <form onSubmit={handleReply} className="flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to @${activeGroup.author.username}...`}
                  className="flex-1 bg-white/10 border border-white/20 rounded-full px-4 py-2.5 text-sm text-white placeholder:text-white/60 focus:outline-none focus:border-white"
                />
                <Button type="submit" variant="primary" size="sm" disabled={sendingReply}>
                  <Send className="w-4 h-4" />
                </Button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
