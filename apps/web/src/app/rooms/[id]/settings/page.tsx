'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Camera, Hash } from 'lucide-react';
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

export default function RoomSettingsPage() {
  const params = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Technology');
  const [accentColor, setAccentColor] = useState('var(--echo-accent)');
  const [rules, setRules] = useState('');
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [allowAnonymous, setAllowAnonymous] = useState(false);

  const [iconPreview, setIconPreview] = useState<string | null>(null);
  const [iconKey, setIconKey] = useState<string | undefined>(undefined);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [bannerKey, setBannerKey] = useState<string | undefined>(undefined);

  useEffect(() => {
    apiFetch<{ room: any }>(`/api/rooms/${params.id}`)
      .then((d) => {
        const r = d.room;
        setName(r.name || '');
        setTagline(r.tagline || '');
        setDescription(r.description || '');
        setCategory(r.category || 'Technology');
        setAccentColor(r.accentColor || 'var(--echo-accent)');
        setRules(r.rules || '');
        setWelcomeMessage(r.welcomeMessage || '');
        setAllowAnonymous(Boolean(r.allowAnonymous));
        setIconPreview(r.iconUrl || null);
        setBannerPreview(r.bannerUrl || null);
      })
      .catch((e) => setError(e.message || 'Failed to load room'))
      .finally(() => setLoading(false));
  }, [params.id]);

  async function uploadAsset(file: File, kind: 'icon' | 'banner') {
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('purpose', 'post');
      const res = await fetch('/api/uploads/direct', {
        method: 'POST',
        credentials: 'include',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      if (kind === 'icon') {
        setIconKey(data.key);
        setIconPreview(URL.createObjectURL(file));
      } else {
        setBannerKey(data.key);
        setBannerPreview(URL.createObjectURL(file));
      }
    } catch (err: any) {
      setError(err?.message || 'Upload failed');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await apiFetch(`/api/rooms/${params.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          tagline,
          description,
          category,
          accentColor,
          rules,
          welcomeMessage,
          allowAnonymous,
          ...(iconKey !== undefined ? { iconUrl: iconKey } : {}),
          ...(bannerKey !== undefined ? { bannerUrl: bannerKey } : {}),
        }),
      });
      setMessage('Server identity updated.');
    } catch (err: any) {
      setError(err.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href={`/rooms/${params.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Room</span>
          </Link>
          <h1 className="text-lg font-bold text-[var(--echo-text)]">Server Customization</h1>
        </div>

        {loading ? (
          <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">Loading settings...</Card>
        ) : (
          <Card className="overflow-hidden">
            {/* Live Banner & Logo Preview */}
            <div className="relative h-32 bg-[var(--echo-text)] overflow-hidden">
              {bannerPreview ? (
                <img src={bannerPreview} alt="Server banner" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full" style={{ backgroundColor: accentColor }} />
              )}
              <label className="absolute top-3 right-3 px-3 py-1.5 rounded-lg bg-black/60 text-white text-xs font-medium cursor-pointer inline-flex items-center gap-1.5 hover:bg-black/80">
                <Camera className="w-3.5 h-3.5" />
                <span>Change Banner</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && uploadAsset(e.target.files[0], 'banner')}
                />
              </label>
            </div>

            <div className="px-5 pb-6">
              <div className="relative -mt-8 mb-4 inline-block">
                <div className="w-16 h-16 rounded-2xl bg-[var(--echo-text)] text-white ring-4 ring-white overflow-hidden flex items-center justify-center">
                  {iconPreview ? (
                    <img src={iconPreview} alt="Server icon" className="w-full h-full object-cover" />
                  ) : (
                    <Hash className="w-7 h-7" />
                  )}
                </div>
                <label className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[var(--echo-accent)] text-white flex items-center justify-center cursor-pointer shadow">
                  <Camera className="w-3 h-3" />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && uploadAsset(e.target.files[0], 'icon')}
                  />
                </label>
              </div>

              {error && <p className="text-xs text-[var(--echo-danger)] mb-3">{error}</p>}
              {message && <p className="text-xs text-emerald-700 mb-3">{message}</p>}

              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Server Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-[var(--echo-border)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Tagline</label>
                    <input
                      type="text"
                      value={tagline}
                      onChange={(e) => setTagline(e.target.value)}
                      placeholder="Short tagline..."
                      className="w-full rounded-xl border border-[var(--echo-border)] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-xl border border-[var(--echo-border)] px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Category</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full rounded-xl border border-[var(--echo-border)] bg-[var(--echo-surface)] px-3 py-2 text-sm"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Accent Colour</label>
                    <input
                      type="color"
                      value={accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                      className="h-9 w-20 rounded-lg border border-[var(--echo-border)] cursor-pointer"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Welcome Message</label>
                  <textarea
                    rows={2}
                    value={welcomeMessage}
                    onChange={(e) => setWelcomeMessage(e.target.value)}
                    placeholder="Welcome to the server!"
                    className="w-full rounded-xl border border-[var(--echo-border)] px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Server Rules</label>
                  <textarea
                    rows={2}
                    value={rules}
                    onChange={(e) => setRules(e.target.value)}
                    className="w-full rounded-xl border border-[var(--echo-border)] px-3 py-2 text-sm"
                  />
                </div>

                <label className="flex items-center gap-2 text-sm text-[var(--echo-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowAnonymous}
                    onChange={(e) => setAllowAnonymous(e.target.checked)}
                  />
                  <span>Allow anonymous participation</span>
                </label>

                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
              </form>
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
