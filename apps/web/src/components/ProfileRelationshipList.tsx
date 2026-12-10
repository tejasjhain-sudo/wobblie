'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Search } from 'lucide-react';
import { Avatar, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export function ProfileRelationshipList({
  username,
  kind,
  title,
}: {
  username: string;
  kind: 'followers' | 'following' | 'connections';
  title: string;
}) {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    setLoading(true);
    apiFetch<{ users: any[] }>(`/api/users/${username}/${kind}`)
      .then((res) => setUsers(res.users || []))
      .catch(() => setUsers([]))
      .finally(() => setLoading(false));
  }, [username, kind]);

  const filtered = users.filter((u) =>
    u.username.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Link
            href={`/profile/${username}`}
            className="p-2 rounded-lg border border-[var(--echo-border)] bg-[var(--echo-surface)] text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-[var(--echo-text)]">{title}</h1>
            <p className="text-xs text-[var(--echo-muted)]">@{username}</p>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[var(--echo-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${title.toLowerCase()}...`}
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm focus:outline-none focus:border-[var(--echo-accent)]"
          />
        </div>

        {loading ? (
          <Card className="p-6 text-sm text-[var(--echo-muted)]">Loading...</Card>
        ) : filtered.length === 0 ? (
          <Card className="p-6 text-center text-sm text-[var(--echo-muted)]">No users found.</Card>
        ) : (
          <div className="space-y-2">
            {filtered.map((u) => (
              <Card key={u.username} className="p-4 flex items-center justify-between gap-3">
                <Link href={`/profile/${u.username}`} className="flex items-center gap-3 min-w-0">
                  <Avatar src={u.avatarUrl} alt={u.username} fallback={u.username} size="md" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--echo-text)] truncate">
                      @{u.username}
                    </div>
                    {u.bio && <p className="text-xs text-[var(--echo-muted)] truncate">{u.bio}</p>}
                  </div>
                </Link>
                <Link href={`/profile/${u.username}`}>
                  <Button size="sm" variant="secondary">
                    View Profile
                  </Button>
                </Link>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
