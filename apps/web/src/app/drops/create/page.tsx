'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Image as ImageIcon, Sparkles } from 'lucide-react';
import { Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

const TYPES = ['TEXT', 'PHOTO', 'VIDEO', 'QUESTION', 'MOOD'] as const;
const AUDIENCES = [
  { id: 'EVERYONE', label: 'Everyone' },
  { id: 'FOLLOWERS', label: 'Followers' },
  { id: 'CONNECTIONS', label: 'Connections' },
  { id: 'CLOSE_FRIENDS', label: 'Close Friends' },
] as const;

const MOODS = ['Focused', 'Grateful', 'Curious', 'Relaxed', 'Inspired', 'Tired'];

export default function CreateDropPage() {
  const router = useRouter();
  const [type, setType] = useState<(typeof TYPES)[number]>('TEXT');
  const [body, setBody] = useState('');
  const [mood, setMood] = useState('Focused');
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]['id']>('EVERYONE');
  const [mediaKeys, setMediaKeys] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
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
      setMediaKeys([data.key]);
    } catch (err: any) {
      alert(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (publishing || uploading) return;
    setPublishing(true);
    try {
      await apiFetch('/api/drops', {
        method: 'POST',
        body: JSON.stringify({
          type,
          body: body.trim(),
          mood: type === 'MOOD' ? mood : undefined,
          audience,
          mediaKeys,
        }),
      });
      router.push('/');
    } catch (err: any) {
      alert(err.message || 'Could not publish Drop');
    } finally {
      setPublishing(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="p-2 rounded-lg border border-[#E5E5E1] bg-[#FFFFFF] text-[#777A76] hover:text-[#191A18]"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-[#191A18] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#3457D5]" />
              New ECHO Drop
            </h1>
            <p className="text-xs text-[#777A76]">Disappears automatically after 24 hours.</p>
          </div>
        </div>

        <Card className="p-5">
          <form onSubmit={handlePublish} className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                    type === t
                      ? 'bg-[#191A18] text-white'
                      : 'bg-[#F7F7F4] text-[#777A76] hover:text-[#191A18]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {type === 'MOOD' && (
              <div className="flex flex-wrap gap-1.5">
                {MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMood(m)}
                    className={`px-3 py-1 rounded-full text-xs border ${
                      mood === m
                        ? 'bg-[#3457D5] text-white border-[#3457D5]'
                        : 'bg-[#F7F7F4] text-[#191A18] border-[#E5E5E1]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}

            {(type === 'PHOTO' || type === 'VIDEO') && (
              <div>
                <input
                  ref={fileRef}
                  type="file"
                  accept={type === 'VIDEO' ? 'video/*' : 'image/jpeg,image/png,image/webp'}
                  className="hidden"
                  onChange={handleFile}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                >
                  <ImageIcon className="w-4 h-4 mr-1.5" />
                  {uploading ? 'Uploading...' : mediaKeys.length > 0 ? 'Media Ready' : `Upload ${type.toLowerCase()}`}
                </Button>
              </div>
            )}

            <textarea
              rows={4}
              maxLength={300}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={
                type === 'QUESTION'
                  ? 'Ask a question (replies go privately to Messages)...'
                  : 'Share a 24-hour moment...'
              }
              className="w-full bg-[#F7F7F4] border border-[#E5E5E1] rounded-xl p-3 text-sm text-[#191A18] focus:outline-none focus:border-[#3457D5]"
            />

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E5E5E1]">
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as any)}
                className="px-3 py-1.5 rounded-lg border border-[#E5E5E1] bg-[#F7F7F4] text-xs font-medium text-[#191A18]"
              >
                {AUDIENCES.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>

              <Button
                type="submit"
                size="sm"
                disabled={publishing || uploading || (!body.trim() && mediaKeys.length === 0 && type !== 'MOOD')}
              >
                {publishing ? 'Publishing...' : 'Publish Drop'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
