'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { Avatar, Badge, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export default function EchoMatchPage() {
  const [matches, setMatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
  const [sent, setSent] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem('echo_match_dismissed');
      if (saved) setDismissed(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  const loadMatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ matches: any[] }>('/api/discover/match');
      setMatches(res.matches || []);
    } catch {
      setMatches([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  async function handleConnect(username: string) {
    try {
      await apiFetch(`/api/connections/request/${username}`, { method: 'POST' });
      setSent((prev) => ({ ...prev, [username]: true }));
    } catch (err: any) {
      alert(err.message || 'Could not send request');
    }
  }

  function handleDismiss(username: string) {
    const next = { ...dismissed, [username]: true };
    setDismissed(next);
    try {
      localStorage.setItem('echo_match_dismissed', JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const visibleMatches = matches.filter((m) => !dismissed[m.username]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-[#191A18] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#3457D5]" />
              ECHO Match
            </h1>
            <p className="text-sm text-[#777A76] mt-0.5">
              People recommended based on your shared interests, communities, and public discussions.
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={loadMatches} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="p-5 animate-pulse h-28 bg-[#FFFFFF]" />
            ))}
          </div>
        ) : visibleMatches.length === 0 ? (
          <Card className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-[#191A18]">No matches available right now.</p>
            <p className="text-xs text-[#777A76]">
              Add more interests in Settings or join communities to improve your recommendations.
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {visibleMatches.map((m) => {
              const isSent = sent[m.username] || m.connectionStatus === 'PENDING';
              const isConnected = m.connectionStatus === 'ACCEPTED';
              return (
                <Card key={m.username} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <Link href={`/profile/${m.username}`}>
                      <Avatar src={m.avatarUrl} alt={m.username} fallback={m.username} size="lg" />
                    </Link>
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/profile/${m.username}`}
                          className="text-sm font-semibold text-[#191A18] hover:underline"
                        >
                          @{m.username}
                        </Link>
                        <Badge>{m.matchPercent}% match</Badge>
                      </div>
                      <p className="text-xs text-[#3457D5] font-medium">{m.reason}</p>
                      {m.bio && <p className="text-xs text-[#777A76] line-clamp-2">{m.bio}</p>}
                      {m.sharedInterests?.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {m.sharedInterests.slice(0, 4).map((int: string) => (
                            <span
                              key={int}
                              className="px-2 py-0.5 rounded-full bg-[#F7F7F4] border border-[#E5E5E1] text-[11px] text-[#191A18]"
                            >
                              {int}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant={isConnected || isSent ? 'secondary' : 'primary'}
                      disabled={isConnected || isSent}
                      onClick={() => handleConnect(m.username)}
                    >
                      {isConnected ? 'Connected' : isSent ? 'Request Sent' : 'Connect'}
                    </Button>
                    <Link href={`/profile/${m.username}`}>
                      <Button size="sm" variant="secondary">
                        View Profile
                      </Button>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDismiss(m.username)}
                      className="p-2 text-[#777A76] hover:text-[#191A18] rounded-lg hover:bg-[#F7F7F4]"
                      title="Not interested"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
