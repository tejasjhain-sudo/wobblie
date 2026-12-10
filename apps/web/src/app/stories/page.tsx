'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Feather, Flag, Heart, MessageCircle, Send, Share2 } from 'lucide-react';
import { Badge, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

const TOPICS = [
  'All',
  'Relationships',
  'Friendship',
  'Family',
  'School & College',
  'Work',
  'Life Experiences',
  'Personal Growth',
  'Mental Health',
  'Unpopular Opinions',
  'Other',
];

const REACTIONS = [
  { kind: 'RELATABLE', label: 'Relatable' },
  { kind: 'UNDERSTAND', label: 'I Understand' },
  { kind: 'SUPPORT', label: 'Sending Support' },
  { kind: 'SURPRISED', label: 'Surprised' },
  { kind: 'DISAGREE', label: 'Disagree' },
] as const;

export default function AnonymousStoriesPage() {
  const [tab, setTab] = useState<'for_you' | 'trending' | 'latest' | 'questions' | 'confessions'>('for_you');
  const [topic, setTopic] = useState('All');
  const [stories, setStories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [showComposer, setShowComposer] = useState(false);
  const [body, setBody] = useState('');
  const [newTopic, setNewTopic] = useState('Life');
  const [contentWarning, setContentWarning] = useState('');
  const [preview, setPreview] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [openReplies, setOpenReplies] = useState<Record<string, any[]>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [revealedWarnings, setRevealedWarnings] = useState<Record<string, boolean>>({});

  const loadStories = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ stories: any[] }>(
        `/api/stories?tab=${tab}&topic=${encodeURIComponent(topic)}`
      );
      setStories(res.stories || []);
    } catch {
      setStories([]);
    } finally {
      setLoading(false);
    }
  }, [tab, topic]);

  useEffect(() => {
    loadStories();
  }, [loadStories]);

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || publishing) return;
    setPublishing(true);
    try {
      const res = await apiFetch<{ story: any }>('/api/stories', {
        method: 'POST',
        body: JSON.stringify({
          body: body.trim(),
          topic: newTopic,
          contentWarning: contentWarning.trim() || undefined,
        }),
      });
      setStories((prev) => [res.story, ...prev]);
      setBody('');
      setContentWarning('');
      setPreview(false);
      setShowComposer(false);
    } catch (err: any) {
      alert(err.message || 'Please sign in to share a story.');
    } finally {
      setPublishing(false);
    }
  }

  async function handleReact(storyId: string, kind: string) {
    try {
      const res = await apiFetch<{ reactions: any }>(`/api/stories/${storyId}/react`, {
        method: 'POST',
        body: JSON.stringify({ kind }),
      });
      setStories((prev) =>
        prev.map((s) => (s.id === storyId ? { ...s, reactions: res.reactions } : s))
      );
    } catch {
      // ignore
    }
  }

  async function toggleReplies(storyId: string) {
    if (openReplies[storyId]) {
      setOpenReplies((prev) => {
        const next = { ...prev };
        delete next[storyId];
        return next;
      });
      return;
    }
    try {
      const res = await apiFetch<{ replies: any[] }>(`/api/stories/${storyId}`);
      setOpenReplies((prev) => ({ ...prev, [storyId]: res.replies || [] }));
    } catch {
      // ignore
    }
  }

  async function handleReply(storyId: string) {
    const text = (replyDrafts[storyId] || '').trim();
    if (!text) return;
    try {
      const res = await apiFetch<{ reply: any }>(`/api/stories/${storyId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: text }),
      });
      setOpenReplies((prev) => ({
        ...prev,
        [storyId]: [...(prev[storyId] || []), res.reply],
      }));
      setStories((prev) =>
        prev.map((s) => (s.id === storyId ? { ...s, repliesCount: (s.repliesCount || 0) + 1 } : s))
      );
      setReplyDrafts((prev) => ({ ...prev, [storyId]: '' }));
    } catch (err: any) {
      alert(err.message || 'Please sign in to reply.');
    }
  }

  async function handleReport(storyId: string) {
    try {
      await apiFetch(`/api/stories/${storyId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'harmful_content' }),
      });
      alert('Story reported to ECHO moderation.');
    } catch {
      // ignore
    }
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[var(--echo-text)] flex items-center gap-2">
              <Feather className="w-5 h-5 text-[var(--echo-accent)]" />
              Anonymous Stories
            </h1>
            <p className="text-sm text-[var(--echo-muted)] mt-0.5">
              Share honestly without your public identity. Moderated for safety.
            </p>
          </div>
          <Button size="sm" variant="primary" onClick={() => setShowComposer((v) => !v)}>
            {showComposer ? 'Close' : 'Share anonymously'}
          </Button>
        </div>

        {/* Composer */}
        {showComposer && (
          <Card className="p-5 space-y-3">
            <form onSubmit={handlePublish} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <select
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-[var(--echo-border)] bg-[var(--echo-elevated)] text-xs font-medium text-[var(--echo-text)]"
                >
                  {TOPICS.filter((t) => t !== 'All').map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setPreview((p) => !p)}
                  className="inline-flex items-center gap-1 text-xs text-[var(--echo-accent)] hover:underline"
                >
                  {preview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {preview ? 'Edit' : 'Preview'}
                </button>
              </div>

              {preview ? (
                <div className="p-4 rounded-xl bg-[var(--echo-elevated)] border border-[var(--echo-border)] space-y-2">
                  <div className="flex items-center justify-between text-xs text-[var(--echo-muted)]">
                    <span className="font-semibold text-[var(--echo-text)]">Anonymous</span>
                    <Badge>{newTopic}</Badge>
                  </div>
                  {contentWarning && (
                    <div className="text-[11px] text-amber-700 font-medium">
                      Content warning: {contentWarning}
                    </div>
                  )}
                  <p className="text-sm text-[var(--echo-text)] whitespace-pre-wrap">{body}</p>
                </div>
              ) : (
                <>
                  <textarea
                    rows={4}
                    maxLength={2000}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="What's on your mind? Your username and profile will not be shown..."
                    className="w-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-xl p-3 text-sm text-[var(--echo-text)] focus:outline-none focus:border-[var(--echo-accent)]"
                  />
                  <input
                    type="text"
                    maxLength={120}
                    value={contentWarning}
                    onChange={(e) => setContentWarning(e.target.value)}
                    placeholder="Optional content warning (e.g. grief, burnout)..."
                    className="w-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-lg px-3 py-1.5 text-xs text-[var(--echo-text)] focus:outline-none focus:border-[var(--echo-accent)]"
                  />
                </>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[var(--echo-muted)]">
                  {body.length} / 2000 · Anonymous to other users
                </span>
                <Button type="submit" size="sm" disabled={!body.trim() || publishing}>
                  Publish Anonymously
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* Feed Tabs */}
        <div className="flex items-center gap-2 border-b border-[var(--echo-border)] pb-2.5">
          {(
            [
              { id: 'for_you', label: 'For You' },
              { id: 'latest', label: 'Latest' },
              { id: 'trending', label: 'Trending' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                tab === t.id
                  ? 'bg-[var(--echo-text)] text-white'
                  : 'text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-surface)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Topic Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {TOPICS.map((t) => (
            <button
              key={t}
              onClick={() => setTopic(t)}
              className={`px-3 py-1 rounded-full text-xs whitespace-nowrap border ${
                topic === t
                  ? 'bg-[var(--echo-accent)] text-white border-[var(--echo-accent)]'
                  : 'bg-[var(--echo-surface)] text-[var(--echo-muted)] border-[var(--echo-border)] hover:text-[var(--echo-text)]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Stories List */}
        {loading ? (
          <Card className="p-6 text-sm text-[var(--echo-muted)]">Loading stories...</Card>
        ) : stories.length === 0 ? (
          <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">
            No anonymous stories in this topic yet. Be the first to share.
          </Card>
        ) : (
          <div className="space-y-3">
            {stories.map((s) => {
              const cwBlocked = Boolean(s.contentWarning && !revealedWarnings[s.id]);
              return (
                <Card key={s.id} className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] flex items-center justify-center text-xs font-semibold text-[var(--echo-muted)]">
                        ?
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-[var(--echo-text)]">{s.alias}</div>
                        <div className="text-[11px] text-[var(--echo-muted)]">
                          {new Date(s.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    </div>
                    <Badge>{s.topic}</Badge>
                  </div>

                  {cwBlocked ? (
                    <div className="p-4 rounded-xl bg-[var(--echo-elevated)] border border-[var(--echo-border)] flex items-center justify-between gap-3">
                      <span className="text-xs text-[var(--echo-muted)]">
                        Content warning: {s.contentWarning}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setRevealedWarnings((p) => ({ ...p, [s.id]: true }))}
                      >
                        Reveal
                      </Button>
                    </div>
                  ) : (
                    <p className="text-sm text-[var(--echo-text)] leading-relaxed whitespace-pre-wrap">
                      {s.body}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--echo-border)]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {REACTIONS.map((r) => {
                        const count = s.reactions?.counts?.[r.kind] || 0;
                        const active = Boolean(s.reactions?.mine?.[r.kind]);
                        return (
                          <button
                            key={r.kind}
                            type="button"
                            onClick={() => handleReact(s.id, r.kind)}
                            className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
                              active
                                ? 'bg-[var(--echo-accent)]/10 border-[var(--echo-accent)] text-[var(--echo-accent)]'
                                : 'bg-[var(--echo-elevated)] border-[var(--echo-border)] text-[var(--echo-muted)] hover:text-[var(--echo-text)]'
                            }`}
                          >
                            {r.label} {count > 0 ? `· ${count}` : ''}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2 text-xs text-[var(--echo-muted)]">
                      <button
                        type="button"
                        onClick={() => toggleReplies(s.id)}
                        className="inline-flex items-center gap-1 hover:text-[var(--echo-text)]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{s.repliesCount || 0}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(window.location.href)}
                        className="p-1 hover:text-[var(--echo-text)]"
                        title="Share"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReport(s.id)}
                        className="p-1 hover:text-red-600"
                        title="Report"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {openReplies[s.id] && (
                    <div className="pt-3 border-t border-[var(--echo-border)] space-y-2.5">
                      {openReplies[s.id].map((rep) => (
                        <div key={rep.id} className="p-3 rounded-xl bg-[var(--echo-elevated)] text-xs space-y-1">
                          <div className="font-semibold text-[var(--echo-text)]">{rep.alias}</div>
                          <p className="text-[var(--echo-text)] whitespace-pre-wrap">{rep.body}</p>
                        </div>
                      ))}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={replyDrafts[s.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))
                          }
                          placeholder="Reply anonymously..."
                          className="flex-1 bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-[var(--echo-accent)]"
                        />
                        <Button size="sm" onClick={() => handleReply(s.id)}>
                          <Send className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
