'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Film } from 'lucide-react';
import { Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export default function CreateReelPage() {
  const router = useRouter();
  const [videoKey, setVideoKey] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [hashtagsInput, setHashtagsInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');

  async function handleVideoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    if (!['video/mp4', 'video/webm'].includes(file.type)) {
      setError('Supported formats: MP4 and WebM.');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError('Video must be 50 MB or smaller.');
      return;
    }

    setPreviewUrl(URL.createObjectURL(file));
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('purpose', 'reel');
      const res = await fetch('/api/uploads/direct', {
        method: 'POST',
        credentials: 'include',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Video upload failed');
      setVideoKey(data.key);
    } catch (err: any) {
      setError(err.message || 'Video upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!videoKey) {
      setError('Please upload a video first.');
      return;
    }
    setPublishing(true);
    setError('');
    try {
      const hashtags = hashtagsInput
        .split(',')
        .map((h) => h.trim().replace(/^#/, ''))
        .filter(Boolean);

      await apiFetch('/api/reels', {
        method: 'POST',
        body: JSON.stringify({
          videoKey,
          caption: caption.trim(),
          hashtags,
        }),
      });
      router.push('/reels');
    } catch (err: any) {
      setError(err.message || 'Could not publish Reel');
    } finally {
      setPublishing(false);
    }
  }

  return (
    <AppShell>
      <Card className="p-6 space-y-5">
        <div>
          <h1 className="text-lg font-semibold text-[var(--echo-text)]">Upload Reel</h1>
          <p className="text-xs text-[var(--echo-muted)]">MP4 or WebM, up to 50 MB.</p>
        </div>

        {error && (
          <div className="p-3 rounded-[10px] bg-[var(--echo-danger)]/10 text-[var(--echo-danger)] text-sm">{error}</div>
        )}

        <form onSubmit={handlePublish} className="space-y-4">
          {previewUrl ? (
            <video src={previewUrl} controls className="w-full max-h-80 rounded-[10px] bg-black" />
          ) : (
            <label className="flex flex-col items-center justify-center gap-2 p-8 rounded-[12px] border border-dashed border-[var(--echo-border)] bg-[var(--echo-elevated)] cursor-pointer hover:border-[var(--echo-accent)]">
              <Film className="w-6 h-6 text-[var(--echo-muted)]" />
              <span className="text-sm font-medium text-[var(--echo-text)]">
                {uploading ? 'Uploading to S3...' : 'Select video file'}
              </span>
              <input
                type="file"
                accept="video/mp4,video/webm"
                onChange={handleVideoChange}
                disabled={uploading}
                className="hidden"
              />
            </label>
          )}

          <div>
            <label className="block text-sm font-medium mb-1">Caption</label>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Describe your Reel..."
              className="w-full px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Hashtags (comma-separated)</label>
            <input
              type="text"
              value={hashtagsInput}
              onChange={(e) => setHashtagsInput(e.target.value)}
              placeholder="design, coding, echo"
              className="w-full px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] text-sm"
            />
          </div>

          <Button type="submit" disabled={uploading || publishing || !videoKey}>
            {publishing ? 'Publishing...' : 'Publish Reel'}
          </Button>
        </form>
      </Card>
    </AppShell>
  );
}
