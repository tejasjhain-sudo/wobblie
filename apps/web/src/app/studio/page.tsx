'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BarChart3, FileText, Film, Plus, Users } from 'lucide-react';
import { Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

const TABS = ['Overview', 'Content', 'Audience'] as const;

export default function CreatorStudioPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview');
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/api/users/me/studio')
      .then(setData)
      .catch((err) => setError(err.message || 'Sign in to view Creator Studio'));
  }, []);

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[var(--echo-text)]">Creator Studio</h1>
            <p className="text-xs text-[var(--echo-muted)]">
              Real-time performance and content management for your ECHO profile.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/create">
              <Button size="sm" variant="secondary">
                <Plus className="w-3.5 h-3.5" />
                <span>New Post</span>
              </Button>
            </Link>
            <Link href="/reels/create">
              <Button size="sm">
                <Film className="w-3.5 h-3.5" />
                <span>Upload Reel</span>
              </Button>
            </Link>
          </div>
        </div>

        <div className="flex gap-2 border-b border-[var(--echo-border)] pb-2.5">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-medium transition-colors ${
                tab === t ? 'bg-[var(--echo-text)] text-white' : 'text-[var(--echo-muted)] hover:text-[var(--echo-text)]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {error ? (
          <Card className="p-8 text-center text-sm text-[var(--echo-danger)]">{error}</Card>
        ) : !data ? (
          <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">Loading Creator Studio...</Card>
        ) : (
          <>
            {tab === 'Overview' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Card className="p-4">
                    <p className="text-xs text-[var(--echo-muted)]">Published Posts</p>
                    <p className="text-xl font-bold mt-1">{data.stats.postsCount}</p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs text-[var(--echo-muted)]">Reels</p>
                    <p className="text-xl font-bold mt-1">{data.stats.reelsCount}</p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs text-[var(--echo-muted)]">Total Reactions</p>
                    <p className="text-xl font-bold mt-1">{data.stats.totalReactions}</p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs text-[var(--echo-muted)]">Replies Received</p>
                    <p className="text-xl font-bold mt-1">{data.stats.totalComments}</p>
                  </Card>
                </div>

                <Card className="p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[var(--echo-accent)]" />
                    <h2 className="text-sm font-semibold">Recent Content</h2>
                  </div>
                  {data.posts.length === 0 && data.reels.length === 0 ? (
                    <p className="text-xs text-[var(--echo-muted)]">
                      No content published yet. Create a post or upload a Reel to see insights.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--echo-border)]">
                      {data.posts.slice(0, 5).map((p: any) => (
                        <Link
                          key={p.id}
                          href={`/posts/${p.id}`}
                          className="py-2.5 flex items-center justify-between gap-4 hover:bg-[var(--echo-elevated)] px-2 -mx-2 rounded-[8px]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="w-4 h-4 text-[var(--echo-muted)] shrink-0" />
                            <span className="text-sm truncate">{p.title || p.body}</span>
                          </div>
                          <span className="text-xs text-[var(--echo-muted)] shrink-0">
                            {p.reactionsCount} reactions · {p.commentsCount} replies
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            )}

            {tab === 'Content' && (
              <Card className="divide-y divide-[var(--echo-border)]">
                {data.posts.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[var(--echo-muted)]">No posts yet.</p>
                ) : (
                  data.posts.map((p: any) => (
                    <div key={p.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <Link href={`/posts/${p.id}`} className="text-sm font-medium hover:underline truncate block">
                          {p.title || p.body}
                        </Link>
                        <p className="text-xs text-[var(--echo-muted)]">
                          {p.type} · {new Date(p.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <span className="text-xs text-[var(--echo-muted)] shrink-0">
                        {p.reactionsCount} reactions
                      </span>
                    </div>
                  ))
                )}
              </Card>
            )}

            {tab === 'Audience' && (
              <Card className="p-6 space-y-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[var(--echo-accent)]" />
                  <h2 className="text-sm font-semibold">Connections</h2>
                </div>
                <p className="text-2xl font-bold">{data.stats.connectionsCount}</p>
                <p className="text-xs text-[var(--echo-muted)]">
                  Accepted mutual connections on ECHO.
                </p>
              </Card>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
