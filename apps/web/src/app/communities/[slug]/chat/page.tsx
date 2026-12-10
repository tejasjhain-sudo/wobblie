'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Send } from 'lucide-react';
import { Avatar, Button, Card } from '@echo/ui';
import { CommunityShell } from '@/components/CommunityShell';
import { apiFetch } from '@/lib/api';

export default function CommunityChatPage() {
  const params = useParams<{ slug: string }>();
  const [messages, setMessages] = useState<any[]>([]);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  async function load() {
    try {
      const res = await apiFetch<{ posts: any[] }>(`/api/posts?community=${params.slug}`);
      setMessages([...(res.posts || [])].reverse());
    } catch {
      setMessages([]);
    }
  }

  useEffect(() => {
    load();
  }, [params.slug]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || sending) return;
    setSending(true);
    try {
      const cRes = await apiFetch<{ community: { id: string } }>(`/api/communities/${params.slug}`);
      await apiFetch('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          type: 'TEXT',
          body: body.trim(),
          communityId: cRes.community.id,
          visibility: 'COMMUNITY_ONLY',
        }),
      });
      setBody('');
      load();
    } catch (err: any) {
      alert(err.message || 'Please join the club to chat.');
    } finally {
      setSending(false);
    }
  }

  return (
    <CommunityShell slug={params.slug}>
      <Card className="flex flex-col h-[60dvh] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--echo-border)] text-sm font-semibold text-[var(--echo-text)]">
          # general
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 ? (
            <div className="text-center text-sm text-[var(--echo-muted)] py-8">
              No chat messages yet. Say hello!
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="flex items-start gap-2.5">
                <Link href={`/profile/${m.author?.username || 'member'}`}>
                  <Avatar
                    src={m.author?.avatarUrl}
                    alt={m.author?.username || 'member'}
                    fallback={m.author?.username || 'M'}
                    size="sm"
                  />
                </Link>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/profile/${m.author?.username || 'member'}`}
                      className="text-xs font-semibold text-[var(--echo-text)] hover:underline"
                    >
                      @{m.author?.username || 'member'}
                    </Link>
                    <span className="text-[10px] text-[var(--echo-muted)]">
                      {new Date(m.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--echo-text)] whitespace-pre-wrap">{m.body}</p>
                </div>
              </div>
            ))
          )}
        </div>
        <form onSubmit={handleSend} className="p-3 border-t border-[var(--echo-border)] flex gap-2 bg-[var(--echo-surface)]">
          <input
            type="text"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Message #general..."
            className="flex-1 bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-[var(--echo-accent)]"
          />
          <Button type="submit" size="sm" disabled={!body.trim() || sending}>
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </Card>
    </CommunityShell>
  );
}
