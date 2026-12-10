'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, LifeBuoy } from 'lucide-react';
import { Badge, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export default function AdminSupportPage() {
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadTickets() {
    setLoading(true);
    try {
      const res = await apiFetch<{ tickets: any[] }>('/api/admin/support/tickets');
      setTickets(res.tickets || []);
    } catch {
      setTickets([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTickets();
  }, []);

  async function updateStatus(id: string, status: string) {
    await apiFetch(`/api/admin/support/tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="p-2 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-surface)] text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-[var(--echo-text)] flex items-center gap-2">
              <LifeBuoy className="w-5 h-5 text-[var(--echo-accent)]" />
              Support Tickets
            </h1>
            <p className="text-xs text-[var(--echo-muted)]">Review and resolve user support requests.</p>
          </div>
        </div>

        {loading ? (
          <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">Loading tickets...</Card>
        ) : tickets.length === 0 ? (
          <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">No support tickets yet.</Card>
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => (
              <Card key={t.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--echo-text)]">{t.subject}</p>
                    <p className="text-xs text-[var(--echo-muted)]">
                      @{t.username} · {t.category} · {new Date(t.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <Badge variant="accent">{t.status}</Badge>
                </div>
                <p className="text-xs text-[var(--echo-text)] whitespace-pre-wrap">{t.message}</p>
                <div className="flex items-center gap-2 pt-1">
                  {['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateStatus(t.id, st)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                        t.status === st
                          ? 'bg-[var(--echo-accent)] text-white border-[var(--echo-accent)]'
                          : 'bg-[var(--echo-elevated)] text-[var(--echo-text)] border-[var(--echo-border)] hover:bg-[var(--echo-surface)]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
