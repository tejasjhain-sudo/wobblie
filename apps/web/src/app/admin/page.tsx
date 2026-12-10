'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '@echo/ui';
import { AdminShell } from '@/components/AdminShell';
import { apiFetch } from '@/lib/api';

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<any>(null);
  const [health, setHealth] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ stats: any; health: any }>('/api/admin/overview')
      .then((d) => {
        setStats(d.stats);
        setHealth(d.health);
      })
      .catch((e) => setError(e.message || 'Admin access required'));
  }, []);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#191A18]">Admin Control Center</h1>
          <p className="text-sm text-[#777A76]">
            Live platform metrics, moderation queues, and system health.
          </p>
        </div>

        {error ? (
          <Card className="p-6 text-sm text-[#DC2626]">{error}</Card>
        ) : !stats ? (
          <Card className="p-6 text-sm text-[#777A76]">Loading platform metrics...</Card>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Registered Users', value: stats.usersCount },
                { label: 'New Users (7d)', value: stats.newUsers7d },
                { label: 'Total Posts', value: stats.postsCount },
                { label: 'Total Reels', value: stats.reelsCount },
                { label: 'Comments', value: stats.commentsCount },
                { label: 'Reactions', value: stats.reactionsCount },
                { label: 'Open Reports', value: stats.openReportsCount },
                { label: 'Suspended Accounts', value: stats.suspendedUsersCount },
              ].map((m) => (
                <Card key={m.label} className="p-4 space-y-1">
                  <p className="text-xs font-medium text-[#777A76]">{m.label}</p>
                  <p className="text-2xl font-bold text-[#191A18]">{m.value ?? 0}</p>
                </Card>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <Card className="p-4 space-y-2">
                <h2 className="text-sm font-semibold text-[#191A18]">System Health</h2>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#777A76]">API Service</span>
                  <span className="font-medium text-emerald-600 uppercase">{health?.api || 'healthy'}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#777A76]">PostgreSQL Database</span>
                  <span className="font-medium text-emerald-600 uppercase">{health?.database || 'healthy'}</span>
                </div>
              </Card>

              <Card className="p-4 space-y-2">
                <h2 className="text-sm font-semibold text-[#191A18]">Quick Actions</h2>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link href="/admin/reports" className="text-xs font-medium text-[#3457D5] hover:underline">
                    Review Open Reports ({stats.openReportsCount}) →
                  </Link>
                  <Link href="/admin/ranking" className="text-xs font-medium text-[#3457D5] hover:underline">
                    Configure Feed Ranking →
                  </Link>
                </div>
              </Card>
            </div>
          </>
        )}
      </div>
    </AdminShell>
  );
}
