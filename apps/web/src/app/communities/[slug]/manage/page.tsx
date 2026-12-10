'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { Shield } from 'lucide-react';
import { Card } from '@echo/ui';
import { CommunityShell } from '@/components/CommunityShell';

export default function CommunityManagePage() {
  const params = useParams<{ slug: string }>();

  return (
    <CommunityShell slug={params.slug}>
      <Card className="p-6 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--echo-text)]">
          <Shield className="w-4 h-4 text-[var(--echo-accent)]" />
          <span>Club Management</span>
        </div>
        <p className="text-xs text-[var(--echo-muted)]">
          Owners and moderators can manage club roles, channels, and moderation queues here.
        </p>
      </Card>
    </CommunityShell>
  );
}
