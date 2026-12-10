'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CommunityDTO } from '@echo/shared';
import { Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

const CATEGORIES = ['All', 'software-engineering', 'product-design', 'mental-health', 'writing-essays'];

export default function CommunitiesPage() {
  const [communities, setCommunities] = useState<CommunityDTO[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');

  async function load() {
    try {
      const res = await apiFetch<{ communities: CommunityDTO[] }>('/api/communities');
      setCommunities(res.communities);
    } catch {
      setCommunities([]);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleJoin(slug: string, isMember: boolean) {
    try {
      await apiFetch(`/api/communities/${slug}/${isMember ? 'leave' : 'join'}`, {
        method: 'POST',
      });
      load();
    } catch (err: any) {
      alert(err.message || 'Sign in to join communities');
    }
  }

  const filtered =
    selectedCategory === 'All'
      ? communities
      : communities.filter((c) => c.topics.includes(selectedCategory));

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Explore Communities</h1>
            <p className="text-sm text-[var(--echo-muted)]">
              Find communities that match your interests.
            </p>
          </div>
          <Link href="/communities/create">
            <Button size="sm">Create Community</Button>
          </Link>
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                selectedCategory === cat
                  ? 'bg-[var(--echo-accent)] text-white border-[var(--echo-accent)]'
                  : 'bg-[var(--echo-surface)] text-[var(--echo-muted)] border-[var(--echo-border)] hover:text-[var(--echo-text)]'
              }`}
            >
              {cat === 'All' ? 'All' : cat.replace('-', ' ')}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          {filtered.map((c) => (
            <Card key={c.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/communities/${c.slug}`} className="text-base font-semibold hover:underline">
                    {c.name}
                  </Link>
                  <span className="text-xs text-[var(--echo-muted)] shrink-0">{c.memberCount} members</span>
                </div>
                <p className="text-xs text-[var(--echo-muted)] leading-relaxed line-clamp-2">{c.description}</p>
              </div>
              <Button
                variant={c.isMember ? 'secondary' : 'primary'}
                size="sm"
                className="w-full"
                onClick={() => toggleJoin(c.slug, c.isMember)}
              >
                {c.isMember ? 'Joined' : 'Join →'}
              </Button>
            </Card>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
