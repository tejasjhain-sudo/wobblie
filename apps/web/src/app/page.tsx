'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  EyeOff,
  HelpCircle,
  Image as ImageIcon,
  BarChart2,
  FileText,
  RotateCcw,
  X,
} from 'lucide-react';
import type { PostDTO } from '@echo/shared';
import { Avatar, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { DropsRow } from '@/components/DropsRow';
import { MentionInput } from '@/components/MentionInput';
import { PostCard } from '@/components/PostCard';
import { PostSkeleton, Toast } from '@/components/Feedback';
import { apiFetch } from '@/lib/api';

export default function HomePage() {
  const [filter, setFilter] = useState<'relevant' | 'following'>('relevant');
  const [posts, setPosts] = useState<PostDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [quickType, setQuickType] = useState<'TEXT' | 'QUESTION'>('TEXT');
  const [composerExpanded, setComposerExpanded] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickBody, setQuickBody] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [posting, setPosting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [images, setImages] = useState<
    Array<{
      id: string;
      file: File;
      previewUrl: string;
      status: 'uploading' | 'done' | 'error';
      key?: string;
      error?: string;
    }>
  >([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }

  async function loadFeed(selectedFilter = filter) {
    setLoading(true);
    try {
      const apiFilter =
        selectedFilter === 'relevant'
          ? 'relevant'
          : selectedFilter === 'following'
          ? 'following'
          : 'recent';
      const data = await apiFetch<{ posts: PostDTO[] }>(`/api/posts?filter=${apiFilter}`);
      setPosts(data.posts);
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFeed(filter);
  }, [filter]);

  async function uploadImageItem(id: string, file: File) {
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('purpose', 'post');
      const res = await fetch('/api/uploads/direct', {
        method: 'POST',
        credentials: 'include',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setImages((prev) =>
        prev.map((img) => (img.id === id ? { ...img, status: 'done', key: data.key } : img))
      );
    } catch (err: any) {
      setImages((prev) =>
        prev.map((img) =>
          img.id === id ? { ...img, status: 'error', error: err?.message || 'Upload failed' } : img
        )
      );
    }
  }

  function handleSelectImages(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (files.length === 0) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    const maxBytes = 10 * 1024 * 1024;
    const remaining = 5 - images.length;
    if (remaining <= 0) {
      showToast('Maximum 5 images per post.');
      return;
    }

    const toAdd = files.slice(0, remaining);
    for (const file of toAdd) {
      if (!allowed.includes(file.type)) {
        showToast('Only JPEG, PNG, and WebP images are supported.');
        continue;
      }
      if (file.size > maxBytes) {
        showToast('Each image must be 10 MB or smaller.');
        continue;
      }
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const previewUrl = URL.createObjectURL(file);
      setImages((prev) => [...prev, { id, file, previewUrl, status: 'uploading' }]);
      uploadImageItem(id, file);
    }
  }

  function moveImage(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function handleQuickPost(e: React.FormEvent) {
    e.preventDefault();
    const uploadedKeys = images.filter((i) => i.status === 'done' && i.key).map((i) => i.key!);
    if (!quickBody.trim() && uploadedKeys.length === 0) return;
    if (images.some((i) => i.status === 'uploading')) {
      showToast('Please wait for images to finish uploading.');
      return;
    }
    setPosting(true);
    try {
      await apiFetch('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          type: uploadedKeys.length > 0 && quickType === 'TEXT' ? 'IMAGE' : quickType,
          title: quickTitle.trim() || undefined,
          body: quickBody.trim() || ' ',
          mediaUrls: uploadedKeys,
          isAnonymous,
        }),
      });
      setQuickTitle('');
      setQuickBody('');
      setImages([]);
      setQuickBody('');
      showToast(isAnonymous ? 'Published anonymously' : 'Published to feed');
      loadFeed(filter);
    } catch (err: any) {
      showToast(err.message || 'Please sign in to post');
    } finally {
      setPosting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-4">
        <DropsRow />
        {/* Sticky Underline Feed Tabs */}
        <div className="sticky top-14 z-20 bg-[var(--echo-bg)]/95 backdrop-blur-sm flex items-center gap-6 border-b border-[var(--echo-border)] pt-1">
          {(
            [
              { id: 'relevant', label: 'For You' },
              { id: 'following', label: 'Following' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`pb-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
                filter === tab.id
                  ? 'border-[var(--echo-accent)] text-[var(--echo-text)] font-semibold'
                  : 'border-transparent text-[var(--echo-muted)] hover:text-[var(--echo-text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Compact Composer */}
        <Card className="p-4">
          <form onSubmit={handleQuickPost} className="space-y-3">
            <div className="flex items-center gap-3">
              <Avatar alt="You" fallback={isAnonymous ? 'AN' : 'ME'} size="sm" />
              <MentionInput
                value={quickBody}
                onFocus={() => setComposerExpanded(true)}
                onChange={setQuickBody}
                placeholder="What's on your mind?"
                className="w-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-full px-4 py-2 text-sm focus:outline-none focus:border-[var(--echo-accent)]"
              />
              {!composerExpanded && images.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setComposerExpanded(true);
                    fileInputRef.current?.click();
                  }}
                  className="p-2 rounded-full text-[var(--echo-muted)] hover:text-[var(--echo-accent)] hover:bg-[var(--echo-elevated)] transition-colors"
                  title="Add photo"
                >
                  <ImageIcon className="w-4 h-4" />
                </button>
              )}
            </div>

            {quickType === 'QUESTION' && (
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Question title..."
                className="w-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-[10px] px-3.5 py-2 text-sm focus:outline-none focus:border-[var(--echo-accent)]"
              />
            )}

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="relative group rounded-xl overflow-hidden border border-[var(--echo-border)] bg-[var(--echo-elevated)] aspect-square"
                  >
                    <img
                      src={img.previewUrl}
                      alt={`Upload preview ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    {img.status === 'uploading' && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center text-white text-xs font-medium">
                        Uploading...
                      </div>
                    )}
                    {img.status === 'error' && (
                      <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-1 p-2 text-center">
                        <span className="text-[11px] text-white">{img.error || 'Failed'}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setImages((prev) =>
                              prev.map((i) => (i.id === img.id ? { ...i, status: 'uploading' } : i))
                            );
                            uploadImageItem(img.id, img.file);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--echo-surface)] text-[var(--echo-text)] text-[11px] font-medium"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Retry
                        </button>
                      </div>
                    )}
                    <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => moveImage(idx, -1)}
                          className="p-1 rounded-full bg-black/60 text-white hover:bg-black"
                          title="Move left"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                      )}
                      {idx < images.length - 1 && (
                        <button
                          type="button"
                          onClick={() => moveImage(idx, 1)}
                          className="p-1 rounded-full bg-black/60 text-white hover:bg-black"
                          title="Move right"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setImages((prev) => prev.filter((i) => i.id !== img.id))
                        }
                        className="p-1 rounded-full bg-black/60 text-white hover:bg-black"
                        title="Remove"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={handleSelectImages}
            />

            {(composerExpanded || images.length > 0 || quickBody.length > 0 || quickType !== 'TEXT') && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--echo-border)]/60">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={images.length >= 5}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] text-xs text-[var(--echo-muted)] hover:text-[var(--echo-text)] disabled:opacity-50"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--echo-accent)]" />
                  <span>Photo{images.length > 0 ? ` (${images.length}/5)` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuickType('TEXT')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] text-xs ${
                    quickType === 'TEXT' ? 'text-[var(--echo-text)] font-medium' : 'text-[var(--echo-muted)]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuickType('QUESTION')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] text-xs ${
                    quickType === 'QUESTION' ? 'text-[var(--echo-accent)] font-medium' : 'text-[var(--echo-muted)]'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Question</span>
                </button>
                <Link
                  href="/create"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] text-xs text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  <span>Poll</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setIsAnonymous(!isAnonymous)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] text-xs transition-colors ${
                    isAnonymous
                      ? 'bg-[var(--echo-text)] text-white'
                      : 'text-[var(--echo-muted)] hover:text-[var(--echo-text)]'
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Anonymous</span>
                </button>
              </div>

              <Button
                type="submit"
                size="sm"
                disabled={
                  posting ||
                  images.some((i) => i.status === 'uploading') ||
                  (!quickBody.trim() && !images.some((i) => i.status === 'done'))
                }
              >
                {posting ? 'Posting...' : 'Post'}
              </Button>
            </div>
            )}
          </form>
        </Card>

        {/* Feed Stream */}
        {loading ? (
          <div className="space-y-4">
            <PostSkeleton />
            <PostSkeleton />
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post, idx) => (
              <React.Fragment key={post.id}>
                <PostCard
                  post={post}
                  onUpdated={() => loadFeed(filter)}
                  onToast={showToast}
                />
                {idx === 1 && posts.length > 2 && (
                  <Card className="lg:hidden p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[var(--echo-text)]">Trending Discussions</h3>
                      <Link href="/discover" className="text-xs font-medium text-[var(--echo-accent)] hover:underline">
                        See all →
                      </Link>
                    </div>
                    <div className="space-y-2.5">
                      {posts.slice(0, 3).map((tp) => (
                        <Link
                          key={`mobile-trend-${tp.id}`}
                          href={`/posts/${tp.id}`}
                          className="block p-2.5 rounded-xl bg-[var(--echo-elevated)] border border-[var(--echo-border)]/70 hover:border-[var(--echo-accent)]/40 transition-colors"
                        >
                          <p className="text-xs font-medium text-[var(--echo-text)] line-clamp-1">
                            {tp.title || tp.body || 'Media post'}
                          </p>
                          <p className="text-[11px] text-[var(--echo-muted)] mt-0.5">
                            {tp.commentsCount ?? 0} replies
                          </p>
                        </Link>
                      ))}
                    </div>
                  </Card>
                )}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      <Toast message={toast} />
    </AppShell>
  );
}
