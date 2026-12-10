'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import type { CommunityDTO } from '@echo/shared';
import { Card } from '@echo/ui';
import { CommunityShell } from '@/components/CommunityShell';
import { apiFetch } from '@/lib/api';

export default function CommunityAboutPage() {
  const params = useParams<{ slug: string }>();
  const [community, setCommunity] = useState<CommunityDTO | null>(null);

  useEffect(() => {
    apiFetch<{ community: CommunityDTO }>(`/api/communities/${params.slug}`)
      .then((res) => setCommunity(res.community))
      .catch(() => setCommunity(null));
  }, [params.slug]);

  return (
    <CommunityShell slug={params.slug}>
      <Card className="p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-[#191A18]">About {community?.name || params.slug}</h2>
          <p className="text-sm text-[#777A76] mt-1">
            {community?.description || 'An interest-based online club on ECHO.'}
          </p>
        </div>
        <div className="pt-3 border-t border-[#E5E5E1] space-y-1.5 text-xs text-[#777A76]">
          <div className="font-semibold text-[#191A18]">Club Guidelines</div>
          <p>1. Be respectful and constructive in discussions.</p>
          <p>2. Keep posts relevant to the club&apos;s topics.</p>
          <p>3. No spam or unauthorized self-promotion.</p>
        </div>
      </Card>
    </CommunityShell>
  );
}
