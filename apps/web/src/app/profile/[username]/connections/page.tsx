'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { ProfileRelationshipList } from '@/components/ProfileRelationshipList';

export default function ConnectionsPage() {
  const params = useParams<{ username: string }>();
  return (
    <ProfileRelationshipList username={params.username} kind="connections" title="Connections" />
  );
}
