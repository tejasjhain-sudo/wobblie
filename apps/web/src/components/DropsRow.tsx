'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Plus, Send, Trash2, X, Zap } from 'lucide-react';
import { Avatar, Button } from '@echo/ui';
import { apiFetch } from '@/lib/api';

const QUICK_REACTIONS = ['❤️', '🔥', '👏', '😮', '😂'];

function timeLeft(expiresAt: string) {
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return 'Expired';
  const hrs = Math.floor(diff / 3600000);
  if (hrs >= 1) return `${hrs}h left`;
  const mins = Math.max(1, Math.floor(diff / 60000));
  return `${mins}m left`;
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
    } catch {
      // ignore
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
      alert('Reply sent to Messages.');
    } catch (err: any) {
      alert(err.message || 'Could not send reply.');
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

  return (
    <>
      {/* ECHO Drops Visual Carousel */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-[#3457D5]" />
            <h2 className="text-sm font-semibold text-[#191A18]">ECHO Drops</h2>
          </div>
          <Link href="/drops/create" className="text-xs font-medium text-[#3457D5] hover:underline">
            See all →
          </Link>
        </div>

        <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar">
          {/* Your Drop CTA Card */}
          <Link
            href="/drops/create"
            className="shrink-0 w-36 sm:w-40 h-28 rounded-xl bg-[#FFFFFF] border border-dashed border-[#3457D5]/60 hover:border-[#3457D5] p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-[#EEF2FF] text-[#3457D5] flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </div>
            <span className="text-xs font-semibold text-[#191A18]">Your Drop</span>
            <span className="text-[10px] text-[#777A76]">Share 24h moment</span>
          </Link>

          {groups.map((g, idx) => {
            const latest = g.drops?.[0];
            const hasMedia = Boolean(latest?.mediaUrls?.[0]);
            return (
              <button
                key={g.author.username}
                type="button"
                onClick={() => openGroup(idx)}
                className="relative shrink-0 w-40 sm:w-44 h-28 rounded-xl overflow-hidden text-left group border border-[#E5E5E1]"
              >
                {hasMedia ? (
                  <img
                    src={latest.mediaUrls[0]}
                    alt={g.author.username}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#3457D5] via-[#4F6FE3] to-[#1E293B]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/35" />

                <div className="relative h-full p-2.5 flex flex-col justify-between text-white">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Avatar
                      src={g.author.avatarUrl}
                      alt={g.author.username}
                      fallback={g.author.username}
                      size="sm"
                    />
                    <span className="text-[11px] font-medium truncate">
                      {g.author.isOwn ? 'You' : `@${g.author.username}`}
                    </span>
                  </div>

                  <p className="text-xs font-medium line-clamp-2 leading-snug">
                    {latest?.text || latest?.questionPrompt || 'View Drop'}
                  </p>

                  <div className="flex items-center justify-between text-[10px] text-white/85">
                    <span>{latest?._count?.views ?? 0} views</span>
                    {g.hasUnseen && <span className="w-1.5 h-1.5 rounded-full bg-[#3457D5]" />}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Full-Screen Drop Viewer */}
      {activeGroup && activeDrop && (
        <div className="fixed inset-0 z-50 bg-[#191A18] text-white flex flex-col items-center justify-between p-4">
          {/* Progress + Header */}
          <div className="w-full max-w-md space-y-3">
            <div className="flex gap-1">
              {activeGroup.drops.map((d: any, i: number) => (
                <div
                  key={d.id}
                  className={`h-1 flex-1 rounded-full ${
                    i <= viewerDropIdx ? 'bg-white' : 'bg-white/25'
                  }`}
                />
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
                  <div className="text-xs font-semibold">@{activeGroup.author.username}</div>
                  <div className="text-[10px] text-white/70">{timeLeft(activeDrop.expiresAt)}</div>
                </div>
              </Link>
              <div className="flex items-center gap-2">
                {activeDrop.isOwn && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="p-1.5 text-white/70 hover:text-red-400"
                    title="Delete Drop"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewerGroupIdx(null)}
                  className="p-1.5 text-white/70 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Main Drop Content */}
          <div className="relative w-full max-w-md flex-1 flex items-center justify-center my-4">
            <button
              type="button"
              onClick={prevDrop}
              className="absolute left-0 z-10 p-2 rounded-full bg-black/40 text-white hover:bg-black/70"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="w-full max-h-[68vh] flex flex-col items-center justify-center text-center px-8 space-y-3">
              {activeDrop.mediaUrls?.[0] &&
                (activeDrop.type === 'VIDEO' ? (
                  <video
                    src={activeDrop.mediaUrls[0]}
                    controls
                    autoPlay
                    className="max-h-[56vh] rounded-2xl"
                  />
                ) : (
                  <img
                    src={activeDrop.mediaUrls[0]}
                    alt="Drop"
                    className="max-h-[56vh] rounded-2xl object-contain"
                  />
                ))}
              {activeDrop.mood && (
                <div className="px-3 py-1 rounded-full bg-white/15 text-xs font-medium">
                  Mood: {activeDrop.mood}
                </div>
              )}
              {activeDrop.body && (
                <p className="text-base font-medium leading-relaxed whitespace-pre-wrap">
                  {activeDrop.body}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={nextDrop}
              className="absolute right-0 z-10 p-2 rounded-full bg-black/40 text-white hover:bg-black/70"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Reactions + Private Reply */}
          {!activeDrop.isOwn && (
            <div className="w-full max-w-md space-y-2.5">
              <div className="flex items-center justify-center gap-2">
                {QUICK_REACTIONS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => handleReact(em)}
                    className={`px-2.5 py-1 rounded-full text-sm border ${
                      activeDrop.myReaction === em
                        ? 'bg-[#3457D5] border-[#3457D5]'
                        : 'bg-white/10 border-white/20'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
              <form onSubmit={handleReply} className="flex gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply privately to @${activeGroup.author.username}...`}
                  className="flex-1 bg-white/10 border border-white/20 rounded-full px-4 py-2 text-xs text-white placeholder-white/60 focus:outline-none focus:border-white"
                />
                <Button type="submit" size="sm" disabled={!replyText.trim() || sendingReply}>
                  <Send className="w-3.5 h-3.5" />
                </Button>
              </form>
            </div>
          )}
        </div>
      )}
    </>
  );
}
