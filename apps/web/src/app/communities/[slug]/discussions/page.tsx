'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Search } from 'lucide-react';
import type { PostDTO } from '@echo/shared';
import { Button, Card } from '@echo/ui';
import { CommunityShell } from '@/components/CommunityShell';
import { PostCard } from '@/components/PostCard';
import { apiFetch } from '@/lib/api';

export default function CommunityDiscussionsPage() {
  const params = useParams<{ slug: string }>();
  const [posts, setPosts] = useState<PostDTO[]>([]);
  const [search, setSearch] = useState('');
  const [postBody, setPostBody] = useState('');
  const [posting, setPosting] = useState(false);

  async function load() {
    try {
      const res = await apiFetch<{ posts: PostDTO[] }>(`/api/posts?community=${params.slug}`);
      setPosts(res.posts || []);
    } catch {
      setPosts([]);
    }
  }

  useEffect(() => {
    load();
  }, [params.slug]);

  async function handlePost(e: React.FormEvent) {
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

  const filtered = posts.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.body?.toLowerCase().includes(q) ||
      p.title?.toLowerCase().includes(q) ||
      p.author?.username?.toLowerCase().includes(q)
    );
  });

  return (
    <CommunityShell slug={params.slug}>
      <div className="space-y-4">
        <Card className="p-4">
          <form onSubmit={handlePost} className="flex gap-2">
            <input
              type="text"
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              placeholder="Start a discussion..."
              className="flex-1 bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-[var(--echo-accent)]"
            />
            <Button type="submit" size="sm" disabled={!postBody.trim() || posting}>
              Publish
            </Button>
          </form>
        </Card>

        <div className="relative">
          <Search className="w-4 h-4 text-[var(--echo-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search discussions..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm focus:outline-none focus:border-[var(--echo-accent)]"
          />
        </div>

        {filtered.length === 0 ? (
          <Card className="p-6 text-center text-sm text-[var(--echo-muted)]">No discussions found.</Card>
        ) : (
          filtered.map((p) => <PostCard key={p.id} post={p} />)
        )}
      </div>
    </CommunityShell>
  );
}
