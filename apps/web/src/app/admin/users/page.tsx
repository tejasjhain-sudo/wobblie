'use client';

import React, { useEffect, useState } from 'react';
import { Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export default function AdminUsersPage() {
  const [users, setUsers] = useState<any[]>([]);

  async function load() {
    try {
      const res = await apiFetch<{ users: any[] }>('/api/admin/users');
      setUsers(res.users);
    } catch {
      setUsers([]);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleSuspend(id: string, currentlySuspended: boolean) {
    await apiFetch(`/api/admin/users/${id}/suspend`, {
      method: 'POST',
      body: JSON.stringify({ suspend: !currentlySuspended }),
    });
    load();
  }

  return (
    <AppShell>
      <div className="space-y-4">
        <h1 className="text-lg font-semibold">Admin — Users</h1>
        <div className="space-y-2">
          {users.map((u) => (
            <Card key={u.id} className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">@{u.username || 'unassigned'}</p>
                <p className="text-xs text-[var(--echo-muted)]">
                  Role: {u.role} · Status: {u.status}
                </p>
              </div>
              <Button
                size="sm"
                variant={u.status === 'SUSPENDED' ? 'secondary' : 'danger'}
                onClick={() => toggleSuspend(u.id, u.status === 'SUSPENDED')}
              >
                {u.status === 'SUSPENDED' ? 'Unsuspend' : 'Suspend'}
              </Button>
            </Card>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
