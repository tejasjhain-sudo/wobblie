'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { PostCard } from '@/components/PostCard';
import { Avatar, Badge, Button, Card } from '@echo/ui';
import { Zap, Sparkles, Compass, MessageSquare } from 'lucide-react';

const DEMO_DROPS = [
  {
    id: 'drop-1',
    username: 'maya_lin',
    text: 'Morning coffee & sketching out the week ahead.',
    views: 42,
  },
  {
    id: 'drop-2',
    username: 'daniel_okafor',
    text: 'Quiet walk before the city wakes up.',
    views: 31,
  },
  {
    id: 'drop-3',
    username: 'claire_bennett',
    text: 'What are you reading this Sunday?',
    views: 58,
  },
];

const DEMO_POSTS = [
  {
    id: 'demo-post-1',
    type: 'TEXT' as const,
    title: null,
    body: 'Why small, quiet communities outlast loud algorithms.\n\nWhen people have space to think out loud without performing for a million strangers, conversations become deeper, kinder, and genuinely useful.',
    visibility: 'PUBLIC' as const,
    isAnonymous: false as const,
    author: { username: 'maya_lin', avatarUrl: null, isAnonymous: false as const, anonymousLabel: null },
    community: null,
    topicTags: ['community', 'design'],
    mediaUrls: [],
    reactionsCount: 24,
    commentsCount: 6,
    hasReacted: false,
    hasSaved: false,
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'demo-post-2',
    type: 'QUESTION' as const,
    title: 'What is a book or conversation that changed how you think about your work?',
    body: 'Looking for thoughtful recommendations — fiction, essays, or biographies.',
    visibility: 'PUBLIC' as const,
    isAnonymous: false as const,
    author: { username: 'daniel_okafor', avatarUrl: null, isAnonymous: false as const, anonymousLabel: null },
    community: null,
    topicTags: ['books', 'reflection'],
    mediaUrls: [],
    reactionsCount: 18,
    commentsCount: 9,
    hasReacted: true,
    hasSaved: false,
    createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
  },
];

export default function LaunchDemoPage() {
  const [view, setView] = useState<'feed' | 'discover' | 'match'>('feed');

  return (
    <AppShell>
      <div className="space-y-4">
        {/* Demo View Switcher */}
        <div className="flex items-center gap-2 border-b border-[var(--echo-border)] pb-2">
          <Button
            size="sm"
            variant={view === 'feed' ? 'primary' : 'secondary'}
            onClick={() => setView('feed')}
          >
            Feed & Drops
          </Button>
          <Button
            size="sm"
            variant={view === 'discover' ? 'primary' : 'secondary'}
            onClick={() => setView('discover')}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Discover</span>
          </Button>
          <Button
            size="sm"
            variant={view === 'match' ? 'primary' : 'secondary'}
            onClick={() => setView('match')}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Echo Match</span>
          </Button>
        </div>

        {view === 'feed' && (
          <div className="space-y-4">
            {/* WOBELI Drops Demo */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-[var(--echo-accent)]" />
                  <h2 className="text-sm font-semibold text-[var(--echo-text)]">WOBELI Drops</h2>
                </div>
                <span className="text-xs font-medium text-[var(--echo-accent)]">24h Moments</span>
              </div>
              <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                {DEMO_DROPS.map((d) => (
                  <div
                    key={d.id}
                    className="shrink-0 w-44 h-28 rounded-xl bg-[var(--echo-text)] text-white p-3 flex flex-col justify-between border border-[var(--echo-border)]"
                  >
                    <div className="flex items-center gap-1.5">
                      <Avatar alt={d.username} fallback={d.username} size="sm" />
                      <span className="text-[11px] font-medium">@{d.username}</span>
                    </div>
                    <p className="text-xs font-medium line-clamp-2 leading-snug">{d.text}</p>
                    <span className="text-[10px] text-white/75">{d.views} views</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Posts */}
            <div className="space-y-4">
              {DEMO_POSTS.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>

            {/* Sample Discussion Preview */}
            <Card className="p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--echo-text)]">
                <MessageSquare className="w-3.5 h-3.5 text-[var(--echo-accent)]" />
                <span>Discussion Replies</span>
              </div>
              <div className="pl-3 border-l-2 border-[var(--echo-border)] space-y-2">
                <p className="text-xs text-[var(--echo-text)]">
                  <span className="font-semibold">@claire_bennett:</span> Completely agree — intentional spaces make it much easier to share honest work.
                </p>
                <p className="text-xs text-[var(--echo-text)]">
                  <span className="font-semibold">@maya_lin:</span> That is exactly why we built around conversations first.
                </p>
              </div>
            </Card>
          </div>
        )}

        {view === 'discover' && (
          <Card className="p-5 space-y-4">
            <h2 className="text-base font-semibold text-[var(--echo-text)]">Discover Topics</h2>
            <div className="flex flex-wrap gap-2">
              {['Design', 'Technology', 'Books', 'Photography', 'Writing', 'Wellness'].map((t) => (
                <Badge key={t} variant="accent">#{t}</Badge>
              ))}
            </div>
          </Card>
        )}

        {view === 'match' && (
          <Card className="p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--echo-accent)]" />
              <h2 className="text-base font-semibold text-[var(--echo-text)]">Echo Match</h2>
            </div>
            <p className="text-sm text-[var(--echo-muted)]">
              People who share your interests in Design, Writing, and Photography.
            </p>
            <div className="flex items-center justify-between pt-2 border-t border-[var(--echo-border)]">
              <div className="flex items-center gap-2.5">
                <Avatar alt="claire_bennett" fallback="claire_bennett" size="md" />
                <div>
                  <p className="text-sm font-semibold text-[var(--echo-text)]">@claire_bennett</p>
                  <p className="text-xs text-[var(--echo-muted)]">Design · Photography · 3 shared topics</p>
                </div>
              </div>
              <Button size="sm">Connect</Button>
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
