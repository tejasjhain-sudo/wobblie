'use client';

import React, { useEffect, useState } from 'react';
import { Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export default function AdminPostsPage() {
  const [posts, setPosts] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<{ posts: any[] }>('/api/posts?limit=50')
      .then((d) => setPosts(d.posts))
      .catch(() => setPosts([]));
  }, []);

  return (
    <AppShell>
      <div className="space-y-4">
        <h1 className="text-lg font-semibold">Admin — Posts</h1>
        <div className="space-y-2">
          {posts.map((p) => (
            <Card key={p.id} className="p-4 space-y-1">
              <p className="text-sm font-medium">{p.title || p.body.slice(0, 80)}</p>
              <p className="text-xs text-[var(--echo-muted)]">
                Type: {p.type} · Anonymous: {p.isAnonymous ? 'Yes' : 'No'}
              </p>
            </Card>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
