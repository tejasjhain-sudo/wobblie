'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

const CATEGORIES = [
  'Technology',
  'Gaming',
  'Relationships',
  'Life & Advice',
  'Education',
  'Business & Startups',
  'Entertainment',
  'Current Affairs',
  'Sports',
  'Anonymous Discussions',
];

export default function CreateRoomPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Technology');
  const [visibility, setVisibility] = useState('PUBLIC');
  const [allowAnonymous, setAllowAnonymous] = useState(false);
  const [rules, setRules] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ room: { id: string } }>('/api/rooms', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          category,
          visibility,
          allowAnonymous,
          rules,
        }),
      });
      router.push(`/rooms/${res.room.id}`);
    } catch (err: any) {
      setError(err.message || 'Failed to create room');
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#191A18]">Create a Room</h1>
          <p className="text-xs text-[#777A76]">Host a live topic-based text discussion.</p>
        </div>

        <Card className="p-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <p className="text-xs text-[#DC2626]">{error}</p>}
            <div>
              <label className="block text-sm font-medium mb-1">Room Name</label>
              <input
                type="text"
                required
                minLength={3}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Late Night Founders"
                className="w-full rounded-xl border border-[#E5E5E1] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Description</label>
              <textarea
                required
                minLength={5}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this room about?"
                className="w-full rounded-xl border border-[#E5E5E1] px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E5E1] bg-white px-3.5 py-2 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Visibility</label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E5E1] bg-white px-3.5 py-2 text-sm"
                >
                  <option value="PUBLIC">Public</option>
                  <option value="PRIVATE">Private</option>
                  <option value="INVITE_ONLY">Invite-only</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Room Rules (optional)</label>
              <textarea
                rows={2}
                value={rules}
                onChange={(e) => setRules(e.target.value)}
                placeholder="Be respectful, stay on topic..."
                className="w-full rounded-xl border border-[#E5E5E1] px-3.5 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-[#191A18] cursor-pointer">
              <input
                type="checkbox"
                checked={allowAnonymous}
                onChange={(e) => setAllowAnonymous(e.target.checked)}
              />
              <span>Allow anonymous participation</span>
            </label>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Room'}
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
