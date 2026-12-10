'use client';

import React, { useState } from 'react';
import { Globe, Lock, EyeOff, Radio, Send, AlertCircle } from 'lucide-react';
import { Badge, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import {
  AudiencePicker,
  CharacterRing,
  StudioSplitLayout,
  StudioSuccessModal,
} from '@/components/studio/StudioControls';
import { apiFetch } from '@/lib/api';
import { isAuthError, openAuthModal } from '@/lib/authPrompt';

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

const ROOM_VISIBILITY = [
  { id: 'PUBLIC', label: 'Public Room', desc: 'Anyone on ECHO can join & listen', icon: Globe },
  { id: 'PRIVATE', label: 'Invite Only', desc: 'Hidden from public discovery', icon: Lock },
];

export default function CreateRoomPage() {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Technology');
  const [visibility, setVisibility] = useState('PUBLIC');
  const [allowAnonymous, setAllowAnonymous] = useState(false);
  const [rules, setRules] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdRoomId, setCreatedRoomId] = useState<string | null>(null);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    if (name.trim().length < 3) {
      setError('Room name must be at least 3 characters.');
      return;
    }
    if (description.trim().length < 5) {
      setError('Add a short description (at least 5 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ room: { id: string } }>('/api/rooms', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          category,
          visibility,
          allowAnonymous,
          rules,
        }),
      });
      setCreatedRoomId(res.room.id);
    } catch (err: any) {
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in to host an ECHO Room.' });
      } else {
        setError(err?.message || 'Failed to create room');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const editor = (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div className="p-3.5 rounded-xl bg-[var(--echo-danger)]/10 border border-[#DC2626]/25 text-[var(--echo-danger)] text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Card className="p-5 space-y-4">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)] mb-1.5">
            Room Name
          </label>
          <input
            type="text"
            required
            minLength={3}
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Late Night Builders"
            className="w-full px-4 py-2.5 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-elevated)] text-sm font-semibold text-[var(--echo-text)] focus:outline-none focus:bg-[var(--echo-surface)] focus:border-[var(--echo-accent)]"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">
            Topic & Description
          </label>
          <textarea
            required
            minLength={5}
            maxLength={240}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What will people talk about in this room?"
            className="w-full px-4 py-2.5 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-elevated)] text-sm text-[var(--echo-text)] focus:outline-none focus:bg-[var(--echo-surface)] focus:border-[var(--echo-accent)]"
          />
          <div className="flex justify-end">
            <CharacterRing current={description.length} max={240} />
          </div>
        </div>
      </Card>

      <Card className="p-5 space-y-3">
        <span className="block text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">
          Category
        </span>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all min-h-[36px] ${
                category === c
                  ? 'echo-gradient-bg text-white border-transparent shadow-sm'
                  : 'bg-[var(--echo-elevated)] text-[var(--echo-muted)] border-[var(--echo-border)] hover:text-[var(--echo-text)]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <span className="block text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">
          Visibility & Safety
        </span>
        <AudiencePicker options={ROOM_VISIBILITY} value={visibility} onChange={setVisibility} />

        <div className="flex items-center justify-between gap-4 pt-2 border-t border-[var(--echo-border)]">
          <div className="flex items-center gap-2.5">
            <EyeOff className="w-4 h-4 text-[#EC4899]" />
            <div>
              <div className="text-sm font-semibold text-[var(--echo-text)]">Allow Anonymous Voices</div>
              <div className="text-xs text-[var(--echo-muted)]">Members can speak without revealing their handle</div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={allowAnonymous}
            onClick={() => setAllowAnonymous(!allowAnonymous)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              allowAnonymous ? 'bg-[#7C3AED]' : 'bg-[var(--echo-border)]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-[var(--echo-surface)] shadow transition ${
                allowAnonymous ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)] mb-1.5">
            Room Guidelines (optional)
          </label>
          <input
            type="text"
            value={rules}
            onChange={(e) => setRules(e.target.value)}
            placeholder="e.g. Be kind, stay on topic"
            className="w-full px-3.5 py-2 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-elevated)] text-sm text-[var(--echo-text)] focus:outline-none focus:border-[var(--echo-accent)]"
          />
        </div>
      </Card>
    </form>
  );

  const preview = (
    <Card className="p-5 space-y-4 border-t-4 border-t-[#7C3AED]">
      <div className="flex items-center justify-between">
        <Badge variant="accent">{category}</Badge>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full echo-gradient-bg text-white text-[10px] font-bold">
          <Radio className="w-3 h-3 animate-pulse" />
          LIVE ROOM
        </span>
      </div>
      <div className="space-y-1">
        <h3 className="text-lg font-bold text-[var(--echo-text)]">
          {name.trim() || 'Untitled Room'}
        </h3>
        <p className="text-xs text-[var(--echo-muted)] leading-relaxed">
          {description.trim() || 'Your room description will appear here for listeners.'}
        </p>
      </div>
      <div className="flex items-center justify-between pt-3 border-t border-[var(--echo-border)] text-xs text-[var(--echo-muted)]">
        <span>{visibility === 'PUBLIC' ? 'Public access' : 'Invite only'}</span>
        <span>{allowAnonymous ? 'Anonymous enabled' : 'Public handles only'}</span>
      </div>
    </Card>
  );

  return (
    <AppShell wide>
      <StudioSplitLayout
        title="Host a Room"
        subtitle="Launch a live conversation space with custom rules and atmosphere."
        editor={editor}
        preview={preview}
        actionBar={
          <>
            <span className="text-xs text-[var(--echo-muted)] hidden sm:block">
              Ready to open doors immediately
            </span>
            <Button type="button" variant="primary" disabled={submitting} onClick={() => handleSubmit()} className="w-full sm:w-auto">
              <Send className="w-4 h-4" />
              <span>Launch Room</span>
            </Button>
          </>
        }
      />

      <StudioSuccessModal
        open={Boolean(createdRoomId)}
        title="Room is open!"
        subtitle="Your live discussion room is ready for participants."
        primaryLabel="Enter Room"
        primaryHref={`/rooms/${createdRoomId}`}
        onSecondary={() => {
          setCreatedRoomId(null);
          setName('');
          setDescription('');
          setRules('');
        }}
      />
    </AppShell>
  );
}
