'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { EyeOff, User as UserIcon } from 'lucide-react';
import type { CommunityDTO } from '@echo/shared';
import { Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export default function CreatePostPage() {
  const router = useRouter();
  const [type, setType] = useState<'TEXT' | 'QUESTION' | 'POLL' | 'IMAGE'>('TEXT');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [communityId, setCommunityId] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [communities, setCommunities] = useState<CommunityDTO[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<{ communities: CommunityDTO[] }>('/api/communities')
      .then((d) => setCommunities(d.communities))
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const topicTags = tagsInput
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean);

      const res = await apiFetch<{ post: { id: string } }>('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          type,
          title: title.trim() || undefined,
          body,
          communityId: communityId || null,
          topicTags,
          isAnonymous,
          pollOptions: type === 'POLL' ? pollOptions.filter((o) => o.trim()) : undefined,
        }),
      });
      router.push(`/posts/${res.post.id}`);
    } catch (err: any) {
      setError(err.message || 'Could not publish post');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <Card className="p-6 space-y-5">
        <div>
          <h1 className="text-lg font-semibold">Start a conversation</h1>
          <p className="text-sm text-[#777A76] mt-0.5">
            Share a thought, ask a question, or open a poll.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-[10px] bg-[#DC2626]/10 text-[#DC2626] text-sm">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['TEXT', 'QUESTION', 'POLL', 'IMAGE'] as const).map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => setType(t)}
                className={`px-3 py-1.5 rounded-[10px] text-xs font-medium border transition-colors ${
                  type === t
                    ? 'bg-[#191A18] text-white border-[#191A18]'
                    : 'bg-[#FFFFFF] text-[#777A76] border-[#E5E5E1] hover:text-[#191A18]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Title (optional)</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] text-sm"
              placeholder="Give your discussion a clear headline"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Body</label>
            <textarea
              required
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] text-sm"
              placeholder="Write your thoughts..."
            />
          </div>

          {type === 'POLL' && (
            <div className="space-y-2">
              <label className="block text-sm font-medium">Poll options</label>
              {pollOptions.map((opt, idx) => (
                <input
                  key={idx}
                  type="text"
                  required
                  value={opt}
                  onChange={(e) => {
                    const next = [...pollOptions];
                    next[idx] = e.target.value;
                    setPollOptions(next);
                  }}
                  className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] text-sm"
                  placeholder={`Option ${idx + 1}`}
                />
              ))}
              {pollOptions.length < 6 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setPollOptions([...pollOptions, ''])}
                >
                  Add option
                </Button>
              )}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Community (optional)</label>
              <select
                value={communityId}
                onChange={(e) => setCommunityId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] bg-[#FFFFFF] text-sm"
              >
                <option value="">General feed</option>
                {communities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Topics (comma-separated)</label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] text-sm"
                placeholder="product-design, remote-work"
              />
            </div>
          </div>

          <div className="p-4 rounded-[12px] bg-[#F7F7F4] border border-[#E5E5E1] space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {isAnonymous ? (
                  <EyeOff className="w-4 h-4 text-[#191A18]" />
                ) : (
                  <UserIcon className="w-4 h-4 text-[#191A18]" />
                )}
                <span className="text-sm font-medium">
                  {isAnonymous ? 'Post anonymously' : 'Post with your public profile'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsAnonymous(!isAnonymous)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  isAnonymous
                    ? 'bg-[#191A18] text-white border-[#191A18]'
                    : 'bg-[#FFFFFF] text-[#191A18] border-[#E5E5E1]'
                }`}
              >
                {isAnonymous ? 'Anonymous ON' : 'Public'}
              </button>
            </div>
            <p className="text-xs text-[#777A76]">
              Anonymous posting hides your identity from other members. ECHO retains internal
              authorship records for platform safety, moderation, and abuse prevention.
            </p>
          </div>

          <Button type="submit" disabled={submitting}>
            {submitting ? 'Publishing...' : 'Publish post'}
          </Button>
        </form>
      </Card>
    </AppShell>
  );
}
