'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { Calendar } from 'lucide-react';
import { Card } from '@echo/ui';
import { CommunityShell } from '@/components/CommunityShell';

export default function CommunityEventsPage() {
  const params = useParams<{ slug: string }>();

  return (
    <CommunityShell slug={params.slug}>
      <Card className="p-8 text-center space-y-2">
        <div className="w-10 h-10 rounded-full bg-[#F7F7F4] border border-[#E5E5E1] flex items-center justify-center mx-auto">
          <Calendar className="w-5 h-5 text-[#3457D5]" />
        </div>
        <h2 className="text-sm font-semibold text-[#191A18]">No upcoming events</h2>
        <p className="text-xs text-[#777A76]">
          Club organizers can schedule meetups and live sessions here.
        </p>
      </Card>
    </CommunityShell>
  );
}
