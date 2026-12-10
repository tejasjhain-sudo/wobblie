'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { Avatar, Badge, Button, Card } from '@echo/ui';
import { CommunityShell } from '@/components/CommunityShell';
import { apiFetch } from '@/lib/api';

export default function CommunityMembersPage() {
  const params = useParams<{ slug: string }>();
  const [members, setMembers] = useState<any[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    apiFetch<{ members: any[] }>(`/api/communities/${params.slug}/members`)
      .then((res) => setMembers(res.members || []))
      .catch(() => setMembers([]));
  }, [params.slug]);

  const filtered = members.filter((m) =>
    m.username?.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <CommunityShell slug={params.slug}>
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--echo-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search members..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm focus:outline-none focus:border-[var(--echo-accent)]"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {filtered.map((m) => (
            <Card key={m.username} className="p-4 flex items-center justify-between gap-3">
              <Link href={`/profile/${m.username}`} className="flex items-center gap-3 min-w-0">
                <Avatar src={m.avatarUrl} alt={m.username} fallback={m.username} size="md" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--echo-text)] truncate">
                    @{m.username}
                  </div>
                  {m.role && <Badge>{m.role}</Badge>}
                </div>
              </Link>
              <Link href={`/profile/${m.username}`}>
                <Button size="sm" variant="secondary">
                  Profile
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      </div>
    </CommunityShell>
  );
}
