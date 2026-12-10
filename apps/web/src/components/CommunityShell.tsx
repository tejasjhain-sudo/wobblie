'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Calendar, Info, MessageSquare, Share2, Shield, Sparkles, Users } from 'lucide-react';
import type { CommunityDTO } from '@echo/shared';
import { Button } from '@echo/ui';
import { AppShell } from './AppShell';
import { apiFetch } from '@/lib/api';

export function CommunityShell({
  slug,
  children,
}: {
  slug: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [community, setCommunity] = useState<CommunityDTO | null>(null);
  const [joining, setJoining] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch<{ community: CommunityDTO }>(`/api/communities/${slug}`)
      .then((res) => setCommunity(res.community))
      .catch(() => setCommunity(null));
  }, [slug]);

  async function toggleJoin() {
    if (!community || joining) return;
    setJoining(true);
    try {
      const endpoint = community.isMember
        ? `/api/communities/${slug}/leave`
        : `/api/communities/${slug}/join`;
      await apiFetch(endpoint, { method: 'POST' });
      const res = await apiFetch<{ community: CommunityDTO }>(`/api/communities/${slug}`);
      setCommunity(res.community);
    } catch (err: any) {
      alert(err.message || 'Please sign in to join.');
    } finally {
      setJoining(false);
    }
  }

  const nav = [
    { href: `/communities/${slug}`, label: 'Overview', icon: Sparkles },
    { href: `/communities/${slug}/discussions`, label: 'Discussions', icon: MessageSquare },
    { href: `/communities/${slug}/chat`, label: 'Live Chat', icon: MessageSquare },
    { href: `/communities/${slug}/events`, label: 'Events', icon: Calendar },
    { href: `/communities/${slug}/members`, label: 'Members', icon: Users },
    { href: `/communities/${slug}/about`, label: 'About', icon: Info },
  ];

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Community Header */}
        <div className="bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl overflow-hidden">
          <div className="h-32 sm:h-40 bg-[var(--echo-elevated)] border-b border-[var(--echo-border)] relative">
            <div className="absolute -bottom-6 left-5 w-14 h-14 rounded-2xl bg-[var(--echo-text)] text-white flex items-center justify-center text-xl font-bold border-4 border-[var(--echo-surface)]">
              {community?.name?.[0]?.toUpperCase() || 'C'}
            </div>
          </div>
          <div className="pt-9 px-5 pb-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-[var(--echo-text)]">
                  {community?.name || slug}
                </h1>
                <p className="text-sm text-[var(--echo-muted)] mt-0.5">
                  {community?.description || 'Interest-based online club on ECHO.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant={community?.isMember ? 'secondary' : 'primary'}
                  disabled={joining}
                  onClick={toggleJoin}
                >
                  {community?.isMember ? 'Joined' : 'Join Club'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    navigator.clipboard?.writeText(window.location.href);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                >
                  <Share2 className="w-3.5 h-3.5 mr-1.5" />
                  {copied ? 'Copied' : 'Share'}
                </Button>
                <Link href={`/communities/${slug}/manage`}>
                  <Button size="sm" variant="secondary" title="Manage">
                    <Shield className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs text-[var(--echo-muted)]">
              <span>
                <strong className="text-[var(--echo-text)]">{community?.memberCount ?? 0}</strong> members
              </span>
              <span>Public Club</span>
            </div>

            {/* Horizontal Navigation */}
            <nav className="flex items-center gap-1 overflow-x-auto pt-2 border-t border-[var(--echo-border)] -mx-1 px-1">
              {nav.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[var(--echo-text)] text-white'
                        : 'text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        {children}
      </div>
    </AppShell>
  );
}
