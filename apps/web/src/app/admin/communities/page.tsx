'use client';

import React, { useEffect, useState } from 'react';
import { Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export default function AdminCommunitiesPage() {
  const [communities, setCommunities] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<{ communities: any[] }>('/api/communities')
      .then((d) => setCommunities(d.communities))
      .catch(() => setCommunities([]));
  }, []);

  return (
    <AppShell>
      <div className="space-y-4">
        <h1 className="text-lg font-semibold">Admin — Communities</h1>
        <div className="space-y-2">
          {communities.map((c) => (
            <Card key={c.id} className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">{c.name}</p>
                <p className="text-xs text-[var(--echo-muted)]">{c.memberCount} members</p>
              </div>
              <span className="text-xs text-[var(--echo-muted)]">/{c.slug}</span>
            </Card>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
