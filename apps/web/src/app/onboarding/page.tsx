'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Camera, Check, Trash2, Users } from 'lucide-react';
import { Avatar, Button, Card } from '@echo/ui';
import { apiFetch } from '@/lib/api';

interface Interest {
  id: string;
  name: string;
  slug: string;
  category: string;
}

interface Community {
  id: string;
  slug: string;
  name: string;
  description: string;
  memberCount: number;
  isMember: boolean;
}

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [username, setUsername] = useState<string | null>(null);
  const [bio, setBio] = useState('');
  const [avatarKey, setAvatarKey] = useState('');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [interests, setInterests] = useState<Interest[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [joinedSlugs, setJoinedSlugs] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch<{ username: string | null; onboardingCompleted?: boolean }>('/api/auth/me')
      .then((me) => {
        if (me.onboardingCompleted) {
          router.replace('/');
          return;
        }
        if (me.username) setUsername(me.username);
      })
      .catch(() => {});

    apiFetch<{ interests: Interest[] }>('/api/discover/interests')
      .then((d) => setInterests(d.interests || []))
      .catch(() => {});

    apiFetch<{ communities: Community[] }>('/api/communities')
      .then((d) => setCommunities(d.communities || []))
      .catch(() => {});
  }, [router]);

  function toggleInterest(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function toggleCommunity(slug: string) {
    const isJoined = joinedSlugs.includes(slug);
    try {
      await apiFetch(`/api/communities/${slug}/${isJoined ? 'leave' : 'join'}`, {
        method: 'POST',
      });
      setJoinedSlugs((prev) =>
        isJoined ? prev.filter((s) => s !== slug) : [...prev, slug]
      );
    } catch {
      // ignore
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Please select a JPEG, PNG, WebP, or GIF image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Profile image must be 5 MB or smaller.');
      return;
    }

    setAvatarPreview(URL.createObjectURL(file));
    setUploading(true);

    try {
      const form = new FormData();
      form.append('file', file);
      form.append('purpose', 'avatar');
      const res = await fetch('/api/uploads/direct', {
        method: 'POST',
        credentials: 'include',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setAvatarKey(data.key);
    } catch {
      setError('Image upload could not complete, but you can still continue.');
    } finally {
      setUploading(false);
    }
  }

  async function handleComplete() {
    setError('');
    setLoading(true);
    try {
      await apiFetch('/api/auth/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          bio,
          avatarUrl: avatarKey,
          interestIds: selectedIds,
        }),
      });
      router.push('/');
    } catch (err: any) {
      setError(err.message || 'Could not complete onboarding');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--echo-elevated)] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-lg space-y-4">
        {/* Progress Indicator */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="2" y="9" width="2.2" height="6" rx="1.1" fill="var(--echo-accent)" />
              <rect x="6.5" y="5" width="2.2" height="14" rx="1.1" fill="var(--echo-accent)" />
              <rect x="11" y="3" width="2.2" height="18" rx="1.1" fill="var(--echo-text)" />
              <rect x="15.5" y="7" width="2.2" height="10" rx="1.1" fill="var(--echo-accent)" />
              <rect x="20" y="10" width="2.2" height="4" rx="1.1" fill="var(--echo-accent)" />
            </svg>
            <span className="text-sm font-bold tracking-tight text-[var(--echo-text)]">WOBELI</span>
          </div>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((s) => (
              <span
                key={s}
                className={`h-1.5 rounded-full transition-all ${
                  s === step
                    ? 'w-6 bg-[var(--echo-accent)]'
                    : s < step
                    ? 'w-3 bg-[var(--echo-accent)]/40'
                    : 'w-3 bg-[var(--echo-border)]'
                }`}
              />
            ))}
          </div>
        </div>

        <Card className="p-6 sm:p-8 space-y-6">
          {error && (
            <div className="p-3 rounded-[10px] bg-[var(--echo-danger)]/10 text-[var(--echo-danger)] text-sm">{error}</div>
          )}

          {/* SCREEN 1 — WELCOME */}
          {step === 1 && (
            <div className="space-y-6 py-4 text-center">
              <div className="space-y-2">
                <h1 className="text-2xl font-bold tracking-tight text-[var(--echo-text)]">
                  Let&apos;s make this feel like your space.
                </h1>
                <p className="text-sm text-[var(--echo-muted)] max-w-sm mx-auto leading-relaxed">
                  ECHO helps you discover honest conversations, communities, and people you
                  genuinely relate to{username ? `, @${username}` : ''}.
                </p>
              </div>
              <Button className="w-full" size="lg" onClick={() => setStep(2)}>
                Get started
              </Button>
            </div>
          )}

          {/* SCREEN 2 — INTERESTS */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-[var(--echo-text)]">What are you into?</h1>
                <p className="text-sm text-[var(--echo-muted)] mt-1">
                  We&apos;ll use this to find conversations worth joining. Pick at least 3.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {interests.map((interest) => {
                  const active = selectedIds.includes(interest.id);
                  return (
                    <button
                      type="button"
                      key={interest.id}
                      onClick={() => toggleInterest(interest.id)}
                      className={`p-3 rounded-[12px] border text-left transition-colors flex items-center justify-between ${
                        active
                          ? 'bg-[var(--echo-accent)]/10 border-[var(--echo-accent)] text-[var(--echo-accent)]'
                          : 'bg-[var(--echo-surface)] border-[var(--echo-border)] text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]'
                      }`}
                    >
                      <span className="text-sm font-medium">{interest.name}</span>
                      {active && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-sm text-[var(--echo-muted)] hover:text-[var(--echo-text)] flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-[var(--echo-muted)]">{selectedIds.length} / 3 selected</span>
                  <Button disabled={selectedIds.length < 3} onClick={() => setStep(3)}>
                    Continue
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* SCREEN 3 — PROFILE */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-[var(--echo-text)]">Make yourself at home.</h1>
                <p className="text-sm text-[var(--echo-muted)] mt-1">
                  Add a photo and a short bio for @{username || 'your_profile'}, or skip for now.
                </p>
              </div>

              <div className="flex flex-col items-center gap-3 py-2">
                <Avatar
                  src={avatarPreview}
                  alt={username || 'Profile'}
                  fallback={username || 'ME'}
                  size="lg"
                />
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-[var(--echo-surface)] border border-[var(--echo-border)] text-xs font-medium cursor-pointer hover:bg-[var(--echo-elevated)]">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{uploading ? 'Uploading...' : avatarPreview ? 'Change photo' : 'Upload photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleFileChange}
                      disabled={uploading}
                      className="hidden"
                    />
                  </label>
                  {avatarPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarKey('');
                        setAvatarPreview(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] text-xs text-[var(--echo-danger)] hover:bg-[var(--echo-danger)]/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--echo-muted)] mb-1">
                  Short bio (optional)
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm focus:outline-none focus:border-[var(--echo-accent)]"
                  placeholder="What brings you to ECHO?"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-sm text-[var(--echo-muted)] hover:text-[var(--echo-text)] flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={() => setStep(4)}>
                    Skip
                  </Button>
                  <Button disabled={uploading} onClick={() => setStep(4)}>
                    Continue
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* SCREEN 4 — DISCOVER */}
          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-[var(--echo-text)]">
                  There&apos;s already a conversation waiting.
                </h1>
                <p className="text-sm text-[var(--echo-muted)] mt-1">
                  Join a few communities to populate your feed.
                </p>
              </div>

              <div className="space-y-2.5">
                {communities.slice(0, 4).map((c) => {
                  const joined = joinedSlugs.includes(c.slug) || c.isMember;
                  return (
                    <div
                      key={c.id}
                      className="p-3.5 rounded-[12px] border border-[var(--echo-border)] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-[10px] bg-[var(--echo-elevated)] border border-[var(--echo-border)] flex items-center justify-center shrink-0">
                          <Users className="w-4 h-4 text-[var(--echo-accent)]" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--echo-text)] truncate">{c.name}</p>
                          <p className="text-xs text-[var(--echo-muted)] truncate">{c.memberCount} members</p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant={joined ? 'secondary' : 'primary'}
                        onClick={() => toggleCommunity(c.slug)}
                      >
                        {joined ? 'Joined' : 'Join'}
                      </Button>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="text-sm text-[var(--echo-muted)] hover:text-[var(--echo-text)] flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={() => setStep(5)}>
                    Skip
                  </Button>
                  <Button onClick={() => setStep(5)}>Continue</Button>
                </div>
              </div>
            </div>
          )}

          {/* SCREEN 5 — COMPLETE */}
          {step === 5 && (
            <div className="space-y-6 py-4 text-center">
              <div className="w-12 h-12 rounded-full bg-[var(--echo-accent)]/10 text-[var(--echo-accent)] flex items-center justify-center mx-auto">
                <Check className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-bold text-[var(--echo-text)]">You&apos;re all set.</h1>
                <p className="text-sm text-[var(--echo-muted)] max-w-sm mx-auto">
                  Your EchoMatch feed is ready. Jump into conversations or start your own.
                </p>
              </div>
              <Button className="w-full" size="lg" disabled={loading} onClick={handleComplete}>
                {loading ? 'Entering ECHO...' : 'Enter ECHO'}
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
