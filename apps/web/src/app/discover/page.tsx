'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Compass, Hash, Search, Sparkles, TrendingUp, Users, X } from 'lucide-react';
import { Avatar, Badge, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

const TABS = ['For You', 'People', 'Posts', 'Communities', 'Topics'] as const;

export default function DiscoverPage() {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>('For You');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [sentRequests, setSentRequests] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem('echo_recent_searches');
      if (saved) setRecentSearches(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  const loadDiscover = useCallback(async (q = '') => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/discover?q=${encodeURIComponent(q)}`);
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDiscover();
  }, [loadDiscover]);

  function handleSearch(e?: React.FormEvent, overrideQ?: string) {
    if (e) e.preventDefault();
    const term = (overrideQ ?? query).trim();
    if (term) {
      const next = [term, ...recentSearches.filter((s) => s !== term)].slice(0, 6);
      setRecentSearches(next);
      try {
        localStorage.setItem('echo_recent_searches', JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    loadDiscover(term);
  }

  function clearHistory() {
    setRecentSearches([]);
    try {
      localStorage.removeItem('echo_recent_searches');
    } catch {
      // ignore
    }
  }

  async function handleConnect(username: string) {
    try {
      await apiFetch(`/api/connections/request/${username}`, { method: 'POST' });
      setSentRequests((prev) => ({ ...prev, [username]: true }));
    } catch (err: any) {
      alert(err.message || 'Please sign in to connect.');
    }
  }

  const posts = data?.trendingPosts || [];
  const people = data?.people || [];
  const communities = data?.communities || [];
  const topics = data?.topics || [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-[var(--echo-text)] flex items-center gap-2">
              <Compass className="w-5 h-5 text-[var(--echo-accent)]" />
              Discover
            </h1>
            <p className="text-sm text-[var(--echo-muted)] mt-0.5">
              Find people, discussions, topics, and communities that match your interests.
            </p>
          </div>
          <Link href="/match">
            <Button size="sm" variant="secondary">
              <Sparkles className="w-3.5 h-3.5 mr-1.5 text-[var(--echo-accent)]" />
              Echo Match
            </Button>
          </Link>
        </div>

        {/* Global Search */}
        <div className="space-y-2">
          <form onSubmit={(e) => handleSearch(e)} className="relative flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--echo-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search people, posts, communities, or topics..."
                className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm text-[var(--echo-text)] placeholder-[var(--echo-muted)] focus:outline-none focus:border-[var(--echo-accent)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    loadDiscover('');
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <Button type="submit" variant="primary" size="sm" className="px-4">
              Search
            </Button>
          </form>

          {recentSearches.length > 0 && (
            <div className="flex items-center flex-wrap gap-1.5 text-xs">
              <span className="text-[var(--echo-muted)]">Recent:</span>
              {recentSearches.map((term) => (
                <button
                  key={term}
                  onClick={() => {
                    setQuery(term);
                    handleSearch(undefined, term);
                  }}
                  className="px-2.5 py-1 rounded-full bg-[var(--echo-surface)] border border-[var(--echo-border)] text-[var(--echo-text)] hover:border-[var(--echo-accent)]"
                >
                  {term}
                </button>
              ))}
              <button onClick={clearHistory} className="text-[var(--echo-muted)] hover:text-[var(--echo-text)] ml-1">
                Clear
              </button>
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-[var(--echo-border)] pb-3">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === tab
                  ? 'bg-[var(--echo-text)] text-[var(--echo-surface)]'
                  : 'text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-surface)]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="p-5 animate-pulse h-24 bg-[var(--echo-surface)]" />
            ))}
          </div>
        ) : (
          <div className="space-y-8">
            {/* People Discovery */}
            {(activeTab === 'For You' || activeTab === 'People') && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--echo-text)] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[var(--echo-accent)]" />
                    People You May Connect With
                  </h2>
                </div>
                {people.length === 0 ? (
                  <Card className="p-6 text-center text-sm text-[var(--echo-muted)]">
                    No people matched your search.
                  </Card>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {people.map((person: any) => (
                      <Card key={person.username} className="p-4 flex items-start justify-between gap-3">
                        <Link
                          href={`/profile/${person.username}`}
                          className="flex items-start gap-3 min-w-0 flex-1"
                        >
                          <Avatar
                            src={person.avatarUrl}
                            alt={person.username}
                            fallback={person.username}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[var(--echo-text)] truncate">
                              @{person.username}
                            </div>
                            {person.bio && (
                              <p className="text-xs text-[var(--echo-muted)] line-clamp-2 mt-0.5">
                                {person.bio}
                              </p>
                            )}
                          </div>
                        </Link>
                        <Button
                          size="sm"
                          variant={sentRequests[person.username] ? 'secondary' : 'primary'}
                          disabled={sentRequests[person.username]}
                          onClick={() => handleConnect(person.username)}
                        >
                          {sentRequests[person.username] ? 'Sent' : 'Connect'}
                        </Button>
                      </Card>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Posts Discovery */}
            {(activeTab === 'For You' || activeTab === 'Posts') && (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold text-[var(--echo-text)] flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[var(--echo-accent)]" />
                  Trending Discussions
                </h2>
                {posts.length === 0 ? (
                  <Card className="p-6 text-center text-sm text-[var(--echo-muted)]">
                    No discussions found.
                  </Card>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {posts.map((p: any) => (
                      <Link key={p.id} href={`/posts/${p.id}`} className="block">
                        <Card className="p-4 h-full flex flex-col justify-between hover:border-[var(--echo-accent)]/50 transition-colors space-y-2">
                          <div>
                            <h3 className="text-sm font-semibold text-[var(--echo-text)] line-clamp-2">
                              {p.title || p.body?.slice(0, 80) || 'Photo post'}
                            </h3>
                            <p className="text-xs text-[var(--echo-muted)] line-clamp-2 mt-1">{p.body}</p>
                          </div>
                          <div className="text-[11px] text-[var(--echo-muted)] flex items-center justify-between pt-2 border-t border-[var(--echo-border)]">
                            <span>@{p.author?.username || 'member'}</span>
                            <span>{p._count?.comments ?? 0} replies</span>
                          </div>
                        </Card>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Communities Discovery */}
            {(activeTab === 'For You' || activeTab === 'Communities') && (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold text-[var(--echo-text)] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[var(--echo-accent)]" />
                  Communities
                </h2>
                {communities.length === 0 ? (
                  <Card className="p-6 text-center text-sm text-[var(--echo-muted)]">
                    No communities found.
                  </Card>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {communities.map((c: any) => (
                      <Link key={c.id} href={`/communities/${c.slug}`} className="block">
                        <Card className="p-4 hover:border-[var(--echo-accent)]/50 transition-colors space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-[var(--echo-text)]">{c.name}</span>
                            <Badge>{c._count?.members ?? 0} members</Badge>
                          </div>
                          {c.description && (
                            <p className="text-xs text-[var(--echo-muted)] line-clamp-2">{c.description}</p>
                          )}
                        </Card>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Topics Discovery */}
            {(activeTab === 'For You' || activeTab === 'Topics') && (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold text-[var(--echo-text)] flex items-center gap-1.5">
                  <Hash className="w-4 h-4 text-[var(--echo-accent)]" />
                  Topics Worth Exploring
                </h2>
                {topics.length === 0 ? (
                  <Card className="p-6 text-center text-sm text-[var(--echo-muted)]">
                    No topics found.
                  </Card>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {topics.map((t: any) => (
                      <button
                        key={t.id || t.name}
                        onClick={() => {
                          setQuery(t.name);
                          handleSearch(undefined, t.name);
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[var(--echo-surface)] border border-[var(--echo-border)] text-xs font-medium text-[var(--echo-text)] hover:border-[var(--echo-accent)]"
                      >
                        #{t.name}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
