'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Globe, Lock, Plus, Shield, Trash2 } from 'lucide-react';
import { Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

const CATEGORIES = [
  'Technology',
  'Gaming',
  'Education',
  'Entertainment',
  'Lifestyle',
  'Sports',
  'Art and Creativity',
  'Business',
  'Science',
  'General Discussion',
];

const TEMPLATES: Record<string, { label: string; channels: string[] }> = {
  TECH: {
    label: 'Tech Community',
    channels: ['#announcements', '#general-discussion', '#programming', '#ai-automation', '#help-support', '#projects'],
  },
  GAMING: {
    label: 'Gaming Community',
    channels: ['#announcements', '#introductions', '#general-chat', '#looking-for-players', '#screenshots-builds'],
  },
  STUDY: {
    label: 'Study Community',
    channels: ['#announcements', '#introductions', '#study-discussions', '#questions', '#resources'],
  },
  GENERAL: {
    label: 'General Community',
    channels: ['#announcements', '#introductions', '#general', '#questions', '#off-topic'],
  },
};

export default function CreateCommunityPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Technology');
  const [privacy, setPrivacy] = useState<'PUBLIC' | 'RESTRICTED' | 'PRIVATE'>('PUBLIC');
  const [channels, setChannels] = useState<string[]>(TEMPLATES.TECH.channels);
  const [newChannel, setNewChannel] = useState('');
  const [rules, setRules] = useState<string[]>([
    'Respect other members.',
    'No harassment, hate speech, or spam.',
    'Stay relevant to the community.',
  ]);
  const [newRule, setNewRule] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function handleNameChange(val: string) {
    setName(val);
    setSlug(
      val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40)
    );
  }

  function applyTemplate(key: string) {
    setChannels(TEMPLATES[key].channels);
  }

  function addChannel() {
    const clean = newChannel.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
    if (!clean) return;
    const formatted = clean.startsWith('#') ? clean : `#${clean}`;
    if (!channels.includes(formatted)) setChannels([...channels, formatted]);
    setNewChannel('');
  }

  function addRule() {
    if (newRule.trim().length < 3) return;
    setRules([...rules, newRule.trim()]);
    setNewRule('');
  }

  async function handleLaunch() {
    setError('');
    setSubmitting(true);
    try {
      await apiFetch('/api/communities', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim(),
          description: description.trim(),
          rules,
          topics: [category.toLowerCase().replace(/\s+/g, '-')],
        }),
      });
      router.push(`/communities/${slug.trim()}`);
    } catch (err: any) {
      setError(err.message || 'Could not create community');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-[var(--echo-text)]">Create your community</h1>
            <p className="text-xs text-[var(--echo-muted)]">Step {step} of 5</p>
          </div>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((s) => (
              <span
                key={s}
                className={`h-1.5 rounded-full transition-all ${
                  s === step ? 'w-6 bg-[var(--echo-accent)]' : s < step ? 'w-3 bg-[var(--echo-accent)]/40' : 'w-3 bg-[var(--echo-border)]'
                }`}
              />
            ))}
          </div>
        </div>

        <Card className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-[10px] bg-[var(--echo-danger)]/10 text-[var(--echo-danger)] text-sm">{error}</div>
          )}

          {/* STEP 1: Identity */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold">Choose your community identity</h2>
                <p className="text-xs text-[var(--echo-muted)]">Give your community a clear name, URL, and purpose.</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Community name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g. Indie Builders"
                    className="w-full px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Unique URL slug</label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase())}
                    placeholder="indie-builders"
                    className="w-full px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Short description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What brings members together here?"
                  className="w-full px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] text-sm"
                />
              </div>
              <div className="flex justify-end">
                <Button
                  disabled={name.trim().length < 3 || slug.trim().length < 3 || description.trim().length < 10}
                  onClick={() => setStep(2)}
                >
                  Continue
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2: Privacy */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold">Choose community privacy</h2>
                <p className="text-xs text-[var(--echo-muted)]">Control who can discover and join your space.</p>
              </div>
              <div className="space-y-2.5">
                {[
                  {
                    id: 'PUBLIC' as const,
                    title: 'Public',
                    desc: 'Anyone can discover, view public content, and join.',
                    icon: Globe,
                  },
                  {
                    id: 'RESTRICTED' as const,
                    title: 'Restricted',
                    desc: 'Anyone can discover and preview, but joining requires approval.',
                    icon: Shield,
                  },
                  {
                    id: 'PRIVATE' as const,
                    title: 'Private',
                    desc: 'Only approved members can access content, members, and resources.',
                    icon: Lock,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = privacy === opt.id;
                  return (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => setPrivacy(opt.id)}
                      className={`w-full p-4 rounded-[12px] border text-left flex items-start gap-3 transition-colors ${
                        active ? 'border-[var(--echo-accent)] bg-[var(--echo-accent)]/5' : 'border-[var(--echo-border)] hover:bg-[var(--echo-elevated)]'
                      }`}
                    >
                      <Icon className={`w-5 h-5 mt-0.5 ${active ? 'text-[var(--echo-accent)]' : 'text-[var(--echo-muted)]'}`} />
                      <div>
                        <p className="text-sm font-semibold text-[var(--echo-text)]">{opt.title}</p>
                        <p className="text-xs text-[var(--echo-muted)]">{opt.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-sm text-[var(--echo-muted)] hover:text-[var(--echo-text)] flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <Button onClick={() => setStep(3)}>Continue</Button>
              </div>
            </div>
          )}

          {/* STEP 3: Channels & Structure */}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold">Create community structure</h2>
                <p className="text-xs text-[var(--echo-muted)]">Pick a starter template or customize your channels.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(TEMPLATES).map(([key, tpl]) => (
                  <button
                    type="button"
                    key={key}
                    onClick={() => applyTemplate(key)}
                    className="px-3 py-1.5 rounded-full text-xs font-medium border border-[var(--echo-border)] bg-[var(--echo-surface)] hover:bg-[var(--echo-elevated)]"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                {channels.map((ch) => (
                  <div
                    key={ch}
                    className="flex items-center justify-between px-3 py-2 rounded-[8px] bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-sm"
                  >
                    <span className="font-mono text-xs">{ch}</span>
                    <button
                      type="button"
                      onClick={() => setChannels(channels.filter((c) => c !== ch))}
                      className="text-[var(--echo-muted)] hover:text-[var(--echo-danger)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newChannel}
                  onChange={(e) => setNewChannel(e.target.value)}
                  placeholder="Add channel (e.g. #showcase)"
                  className="flex-1 px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] text-sm"
                />
                <Button type="button" variant="secondary" size="sm" onClick={addChannel}>
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </Button>
              </div>
              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-sm text-[var(--echo-muted)] hover:text-[var(--echo-text)] flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <Button onClick={() => setStep(4)}>Continue</Button>
              </div>
            </div>
          )}

          {/* STEP 4: Rules */}
          {step === 4 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold">Community rules & safety</h2>
                <p className="text-xs text-[var(--echo-muted)]">Set clear expectations for new members.</p>
              </div>
              <div className="space-y-2">
                {rules.map((r, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-[10px] bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-sm"
                  >
                    <span>
                      {i + 1}. {r}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRules(rules.filter((_, idx) => idx !== i))}
                      className="text-[var(--echo-muted)] hover:text-[var(--echo-danger)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newRule}
                  onChange={(e) => setNewRule(e.target.value)}
                  placeholder="Add a rule..."
                  className="flex-1 px-3.5 py-2 rounded-[10px] border border-[var(--echo-border)] text-sm"
                />
                <Button type="button" variant="secondary" size="sm" onClick={addRule}>
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </Button>
              </div>
              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="text-sm text-[var(--echo-muted)] hover:text-[var(--echo-text)] flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <Button onClick={() => setStep(5)}>Review</Button>
              </div>
            </div>
          )}

          {/* STEP 5: Review & Launch */}
          {step === 5 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[var(--echo-accent)]">
                <Check className="w-5 h-5" />
                <h2 className="text-base font-semibold text-[var(--echo-text)]">Review & Launch</h2>
              </div>
              <div className="p-4 rounded-[12px] bg-[var(--echo-elevated)] border border-[var(--echo-border)] space-y-2 text-sm">
                <p>
                  <span className="font-semibold">Name:</span> {name}
                </p>
                <p>
                  <span className="font-semibold">URL:</span> /communities/{slug}
                </p>
                <p>
                  <span className="font-semibold">Category:</span> {category}
                </p>
                <p>
                  <span className="font-semibold">Privacy:</span> {privacy}
                </p>
                <p>
                  <span className="font-semibold">Channels:</span> {channels.length} configured
                </p>
                <p>
                  <span className="font-semibold">Rules:</span> {rules.length} rules
                </p>
              </div>
              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="text-sm text-[var(--echo-muted)] hover:text-[var(--echo-text)] flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <Button disabled={submitting} onClick={handleLaunch}>
                  {submitting ? 'Launching...' : 'Launch Community'}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
