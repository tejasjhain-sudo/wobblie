'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { ProfileRelationshipList } from '@/components/ProfileRelationshipList';

export default function FollowersPage() {
  const params = useParams<{ username: string }>();
  return <ProfileRelationshipList username={params.username} kind="followers" title="Followers" />;
}
