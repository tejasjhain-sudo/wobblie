'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import type { PostDTO } from '@echo/shared';
import { Avatar, Button, Card } from '@echo/ui';
import { CommunityShell } from '@/components/CommunityShell';
import { PostCard } from '@/components/PostCard';
import { apiFetch } from '@/lib/api';

export default function CommunityOverviewPage() {
  const params = useParams<{ slug: string }>();
  const [posts, setPosts] = useState<PostDTO[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [postBody, setPostBody] = useState('');
  const [posting, setPosting] = useState(false);

  async function load() {
    try {
      const [pRes, mRes] = await Promise.all([
        apiFetch<{ posts: PostDTO[] }>(`/api/posts?community=${params.slug}`),
        apiFetch<{ members: any[] }>(`/api/communities/${params.slug}/members`),
      ]);
      setPosts(pRes.posts || []);
      setMembers(mRes.members || []);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    load();
  }, [params.slug]);

  async function handleQuickPost(e: React.FormEvent) {
    e.preventDefault();
    if (!postBody.trim() || posting) return;
    setPosting(true);
    try {
      const cRes = await apiFetch<{ community: { id: string } }>(`/api/communities/${params.slug}`);
      await apiFetch('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          type: 'TEXT',
          body: postBody.trim(),
          communityId: cRes.community.id,
          visibility: 'COMMUNITY_ONLY',
        }),
      });
      setPostBody('');
      load();
    } catch (err: any) {
      alert(err.message || 'Please join the club to post.');
    } finally {
      setPosting(false);
    }
  }

  return (
    <CommunityShell slug={params.slug}>
      <div className="space-y-5">
        {/* Welcome & Quick Composer */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--echo-text)]">Welcome to the Club</h2>
            <Link
              href={`/communities/${params.slug}/discussions`}
              className="text-xs text-[var(--echo-accent)] hover:underline"
            >
              All discussions →
            </Link>
          </div>
          <form onSubmit={handleQuickPost} className="flex gap-2">
            <input
              type="text"
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              placeholder="Share something with this club..."
              className="flex-1 bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-[var(--echo-accent)]"
            />
            <Button type="submit" size="sm" disabled={!postBody.trim() || posting}>
              Post
            </Button>
          </form>
        </Card>

        {/* Active Members Strip */}
        {members.length > 0 && (
          <Card className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-xs font-semibold text-[var(--echo-muted)] shrink-0 mr-1">
                Active Members:
              </span>
              {members.slice(0, 8).map((m) => (
                <Link
                  key={m.username}
                  href={`/profile/${m.username}`}
                  className="shrink-0"
                  title={`@${m.username}`}
                >
                  <Avatar src={m.avatarUrl} alt={m.username} fallback={m.username} size="sm" />
                </Link>
              ))}
            </div>
            <Link
              href={`/communities/${params.slug}/members`}
              className="text-xs text-[var(--echo-accent)] hover:underline shrink-0"
            >
              Directory
            </Link>
          </Card>
        )}

        {/* Featured Discussions */}
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-[var(--echo-text)]">Featured Discussions</h2>
          {posts.length === 0 ? (
            <Card className="p-6 text-center text-sm text-[var(--echo-muted)]">
              No discussions yet. Start the first conversation above.
            </Card>
          ) : (
            posts.slice(0, 5).map((p) => <PostCard key={p.id} post={p} />)
          )}
        </div>
      </div>
    </CommunityShell>
  );
}
