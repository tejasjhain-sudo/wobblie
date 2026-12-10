'use client';

import React, { useEffect, useState } from 'react';
import { Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export default function AdminModerationPage() {
  const [actions, setActions] = useState<any[]>([]);
  const [appeals, setAppeals] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<{ actions: any[]; appeals: any[] }>('/api/admin/moderation-history')
      .then((d) => {
        setActions(d.actions);
        setAppeals(d.appeals);
      })
      .catch(() => {});
  }, []);

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-lg font-semibold">Admin — Moderation History & Appeals</h1>

        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-semibold">Recent Moderation Actions</h2>
          {actions.length === 0 ? (
            <p className="text-sm text-[var(--echo-muted)]">No moderation actions recorded.</p>
          ) : (
            actions.map((a) => (
              <div key={a.id} className="text-xs border-b border-[var(--echo-border)] pb-2">
                <p className="font-medium text-[var(--echo-text)]">
                  {a.actionType} on {a.targetType}
                </p>
                <p className="text-[var(--echo-muted)]">{a.reason}</p>
              </div>
            ))
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-semibold">Appeals</h2>
          {appeals.length === 0 ? (
            <p className="text-sm text-[var(--echo-muted)]">No appeals submitted.</p>
          ) : (
            appeals.map((ap) => (
              <div key={ap.id} className="text-xs border-b border-[var(--echo-border)] pb-2">
                <p className="font-medium text-[var(--echo-text)]">Status: {ap.status}</p>
                <p className="text-[var(--echo-muted)]">{ap.reason}</p>
              </div>
            ))
          )}
        </Card>
      </div>
    </AppShell>
  );
}
