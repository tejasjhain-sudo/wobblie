'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Film, Heart, MessageCircle, MoreVertical, Pencil, Plus, Share2, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { Avatar, Button } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { Toast } from '@/components/Feedback';
import { apiFetch } from '@/lib/api';

export default function ReelsPage() {
  const [reels, setReels] = useState<any[]>([]);
  const [muted, setMuted] = useState(true);
  const [commentReelId, setCommentReelId] = useState<string | null>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState('');
  const [commentDraft, setCommentDraft] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [menuReelId, setMenuReelId] = useState<string | null>(null);
  const [editingReel, setEditingReel] = useState<{ id: string; caption: string } | null>(null);

  async function handleDeleteReel(reelId: string) {
    if (!window.confirm('Delete this reel? This cannot be undone.')) return;
    try {
      await apiFetch(`/api/reels/${reelId}`, { method: 'DELETE' });
      setReels((prev) => prev.filter((r) => r.id !== reelId));
      setMenuReelId(null);
      setToast('Reel deleted');
    } catch (err: any) {
      setToast(err?.message || 'Could not delete reel');
    }
  }

  async function handleSaveCaption(e: React.FormEvent) {
    e.preventDefault();
    if (!editingReel) return;
    try {
      await apiFetch(`/api/reels/${editingReel.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ caption: editingReel.caption }),
      });
      setReels((prev) =>
        prev.map((r) => (r.id === editingReel.id ? { ...r, caption: editingReel.caption } : r))
      );
      setEditingReel(null);
      setToast('Caption updated');
    } catch (err: any) {
      setToast(err?.message || 'Could not update caption');
    }
  }

  async function openComments(reelId: string) {
    setCommentReelId(reelId);
    setComments([]);
    setCommentsError('');
    setCommentsLoading(true);
    try {
      const res = await apiFetch<{ comments: any[] }>(`/api/reels/${reelId}/comments`);
      setComments(res.comments || []);
    } catch (err: any) {
      setCommentsError(err?.message || 'Could not load comments');
    } finally {
      setCommentsLoading(false);
    }
  }

  async function submitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentReelId || !commentDraft.trim() || commentSubmitting) return;
    setCommentSubmitting(true);
    setCommentsError('');
    try {
      const res = await apiFetch<{ comment: any }>(`/api/reels/${commentReelId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentDraft.trim() }),
      });
      setComments((prev) => [res.comment, ...prev]);
      setReels((prev) =>
        prev.map((r) =>
          r.id === commentReelId ? { ...r, commentsCount: (r.commentsCount || 0) + 1 } : r
        )
      );
      setCommentDraft('');
    } catch (err: any) {
      setCommentsError(err?.message || 'Could not post comment');
    } finally {
      setCommentSubmitting(false);
    }
  }
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  }

  async function loadReels() {
    setLoading(true);
    try {
      const res = await apiFetch<{ reels: any[] }>('/api/reels');
      setReels(res.reels || []);
    } catch {
      setReels([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReels();
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || reels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const idx = Number((entry.target as HTMLElement).dataset.index);
          const video = videoRefs.current[idx];
          if (!video) return;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            setActiveIndex(idx);
            video.play().catch(() => {});
          } else {
            video.pause();
          }
        });
      },
      { root: container, threshold: 0.6 }
    );

    const items = container.querySelectorAll('[data-reel-item]');
    items.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [reels]);

  async function toggleLike(id: string) {
    try {
      const res = await apiFetch<{ liked: boolean }>(`/api/reels/${id}/like`, { method: 'POST' });
      setReels((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                hasLiked: res.liked,
                likesCount: res.liked ? r.likesCount + 1 : Math.max(0, r.likesCount - 1),
              }
            : r
        )
      );
    } catch {
      showToast('Sign in to like Reels');
    }
  }

  function handleShare(id: string) {
    navigator.clipboard?.writeText(`${window.location.origin}/reels?id=${id}`);
    showToast('Reel link copied');
  }

  function handleTogglePlay(idx: number) {
    const video = videoRefs.current[idx];
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }

  return (
    <AppShell>
      <div className="relative h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-5rem)] flex flex-col">
        <div className="flex items-center justify-between pb-3 shrink-0">
          <h1 className="text-lg font-semibold text-[var(--echo-text)]">Reels</h1>
          <Link href="/reels/create">
            <Button size="sm">
              <Plus className="w-4 h-4" />
              <span>Upload Reel</span>
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-sm text-[var(--echo-muted)]">
            Loading Reels...
          </div>
        ) : reels.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-[12px] p-8">
            <Film className="w-8 h-8 text-[var(--echo-muted)]" />
            <p className="text-sm font-medium text-[var(--echo-text)]">No Reels yet</p>
            <p className="text-xs text-[var(--echo-muted)]">
              Upload a short video (MP4 or WebM, up to 50 MB) to start the feed.
            </p>
            <Link href="/reels/create">
              <Button size="sm">Upload first Reel</Button>
            </Link>
          </div>
        ) : (
          <div
            ref={containerRef}
            className="flex-1 overflow-y-auto snap-y snap-mandatory overscroll-y-contain rounded-[12px] bg-[var(--echo-text)]"
          >
            {reels.map((r, idx) => (
              <div
                key={r.id}
                data-reel-item
                data-index={idx}
                className="h-full w-full snap-start relative flex items-center justify-center bg-black"
              >
                {r.videoUrl && (
                  <video
                    preload="metadata"
                    ref={(el) => {
                      videoRefs.current[idx] = el;
                    }}
                    src={r.videoUrl}
                    loop
                    muted={muted}
                    playsInline
                    onClick={() => handleTogglePlay(idx)}
                    className="h-full w-full max-w-[420px] object-contain cursor-pointer"
                  />
                )}

                {/* Right-side vertical interaction toolbar */}
                <div className="absolute right-4 bottom-20 flex flex-col items-center gap-4 text-white z-10">
                  <Link href={`/profile/${r.author.username}`} aria-label={`View @${r.author.username}`}>
                    <Avatar
                      src={r.author.avatarUrl}
                      alt={r.author.username}
                      fallback={r.author.username}
                      size="md"
                    />
                  </Link>

                  <button
                    type="button"
                    onClick={() => toggleLike(r.id)}
                    className="flex flex-col items-center gap-1"
                    aria-label="Like Reel"
                  >
                    <span className="p-2.5 rounded-full bg-black/50">
                      <Heart
                        className={`w-5 h-5 ${
                          r.hasLiked ? 'text-[var(--echo-accent)] fill-current' : 'text-white'
                        }`}
                      />
                    </span>
                    <span className="text-xs font-medium">{r.likesCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openComments(r.id)}
                    className="flex flex-col items-center gap-1"
                    aria-label="Comments"
                  >
                    <span className="p-2.5 rounded-full bg-black/50">
                      <MessageCircle className="w-5 h-5 text-white" />
                    </span>
                    <span className="text-xs font-medium">{r.commentsCount ?? 0}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleShare(r.id)}
                    className="flex flex-col items-center gap-1"
                    aria-label="Share Reel"
                  >
                    <span className="p-2.5 rounded-full bg-black/50">
                      <Share2 className="w-5 h-5 text-white" />
                    </span>
                    <span className="text-xs font-medium">Share</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMuted(!muted)}
                    className="p-2.5 rounded-full bg-black/50"
                    aria-label={muted ? 'Unmute' : 'Mute'}
                  >
                    {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                  </button>

                  {r.isOwner && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setMenuReelId(menuReelId === r.id ? null : r.id)}
                        className="p-2.5 rounded-full bg-black/50"
                        aria-label="Reel options"
                      >
                        <MoreVertical className="w-5 h-5 text-white" />
                      </button>
                      {menuReelId === r.id && (
                        <div className="absolute right-12 bottom-0 w-40 rounded-xl bg-[var(--echo-surface)] border border-[var(--echo-border)] shadow-xl py-1 text-left z-20">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingReel({ id: r.id, caption: r.caption || '' });
                              setMenuReelId(null);
                            }}
                            className="w-full px-3 py-2 text-xs text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] flex items-center gap-2"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit caption
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteReel(r.id)}
                            className="w-full px-3 py-2 text-xs text-red-500 hover:bg-[var(--echo-elevated)] flex items-center gap-2"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete reel
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Bottom creator info */}
                <div className="absolute left-4 right-16 bottom-5 text-white space-y-1 z-10">
                  <Link
                    href={`/profile/${r.author.username}`}
                    className="text-sm font-semibold hover:underline"
                  >
                    @{r.author.username}
                  </Link>
                  {r.caption && <p className="text-sm text-white/90 line-clamp-2">{r.caption}</p>}
                  {r.hashtags?.length > 0 && (
                    <p className="text-xs text-white/75">
                      {r.hashtags.map((h: string) => `#${h}`).join(' ')}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Toast message={toast} />

      {editingReel && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingReel(null)}
        >
          <form
            onSubmit={handleSaveCaption}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl p-4 space-y-3"
          >
            <h2 className="text-sm font-semibold text-[var(--echo-text)]">Edit Reel Caption</h2>
            <textarea
              value={editingReel.caption}
              onChange={(e) => setEditingReel({ ...editingReel, caption: e.target.value })}
              rows={3}
              maxLength={500}
              className="w-full rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] px-3 py-2 text-sm text-[var(--echo-text)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingReel(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-[var(--echo-accent)] text-white text-xs font-semibold"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {commentReelId && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCommentReelId(null)}
        >
          <div
            className="w-full sm:max-w-md bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-t-2xl sm:rounded-2xl max-h-[80vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--echo-border)] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--echo-text)]">Comments</h2>
              <button
                type="button"
                onClick={() => setCommentReelId(null)}
                className="p-1.5 rounded-lg text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                aria-label="Close comments"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {commentsLoading ? (
                <p className="text-xs text-[var(--echo-muted)]">Loading comments...</p>
              ) : commentsError ? (
                <p className="text-xs text-red-500">{commentsError}</p>
              ) : comments.length === 0 ? (
                <p className="text-xs text-[var(--echo-muted)]">No comments yet. Be the first to comment.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-[var(--echo-border)] overflow-hidden shrink-0 flex items-center justify-center text-[11px] font-semibold">
                      {c.author?.avatarUrl ? (
                        <img src={c.author.avatarUrl} alt={c.author.username} className="w-full h-full object-cover" />
                      ) : (
                        (c.author?.username?.[0] || 'U').toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-semibold text-[var(--echo-text)]">
                          {c.author?.displayName || `@${c.author?.username}`}
                        </span>
                        <span className="text-[var(--echo-muted)]">
                          {new Date(c.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-sm text-[var(--echo-text)] break-words">{c.body}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={submitComment} className="p-3 border-t border-[var(--echo-border)] flex items-center gap-2">
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Add a comment..."
                maxLength={500}
                className="flex-1 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] px-3 py-2 text-sm text-[var(--echo-text)] focus:outline-none focus:ring-2 focus:ring-[var(--echo-accent)]/30"
              />
              <button
                type="submit"
                disabled={commentSubmitting || !commentDraft.trim()}
                className="px-3.5 py-2 rounded-xl bg-[var(--echo-accent)] text-white text-xs font-semibold disabled:opacity-50"
              >
                {commentSubmitting ? 'Posting...' : 'Post'}
              </button>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
