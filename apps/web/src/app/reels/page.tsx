'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Film, Heart, Plus, Share2, Volume2, VolumeX } from 'lucide-react';
import { Avatar, Button } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { Toast } from '@/components/Feedback';
import { apiFetch } from '@/lib/api';

export default function ReelsPage() {
  const [reels, setReels] = useState<any[]>([]);
  const [muted, setMuted] = useState(true);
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
    </AppShell>
  );
}
