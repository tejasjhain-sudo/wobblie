'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Globe,
  Users,
  UserCheck,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Music2,
  Radio,
  Eye,
  PenLine,
  X,
} from 'lucide-react';
import { Button } from '@echo/ui';

export interface MoodTheme {
  id: string;
  label: string;
  emoji: string;
  gradient: string;
  glow: string;
  soundtrack: string;
}

export const MOOD_THEMES: MoodTheme[] = [
  {
    id: 'Focused',
    label: 'Focused',
    emoji: '🎯',
    gradient: 'from-[#4F46E5] via-[#7C3AED] to-[#2563EB]',
    glow: 'rgba(109, 40, 217, 0.14)',
    soundtrack: 'Deep Synth Pulse · 76 BPM',
  },
  {
    id: 'Grateful',
    label: 'Grateful',
    emoji: '✨',
    gradient: 'from-[#EC4899] via-[#F97316] to-[#F59E0B]',
    glow: 'rgba(249, 115, 22, 0.14)',
    soundtrack: 'Warm Rhodes · 84 BPM',
  },
  {
    id: 'Curious',
    label: 'Curious',
    emoji: '🔭',
    gradient: 'from-[#06B6D4] via-[#6D28D9] to-[#EC4899]',
    glow: 'rgba(6, 182, 212, 0.14)',
    soundtrack: 'Ambient Modular · 92 BPM',
  },
  {
    id: 'Relaxed',
    label: 'Relaxed',
    emoji: '🌊',
    gradient: 'from-[#10B981] via-[#0EA5E9] to-[#6366F1]',
    glow: 'rgba(16, 185, 129, 0.14)',
    soundtrack: 'Soft Tide Pad · 68 BPM',
  },
  {
    id: 'Inspired',
    label: 'Inspired',
    emoji: '⚡',
    gradient: 'from-[#6D28D9] via-[#EC4899] to-[#F97316]',
    glow: 'rgba(236, 72, 153, 0.16)',
    soundtrack: 'Electric Horizon · 108 BPM',
  },
  {
    id: 'Tired',
    label: 'Tired',
    emoji: '🌙',
    gradient: 'from-[#334155] via-[#4C1D95] to-[#1E293B]',
    glow: 'rgba(76, 29, 149, 0.16)',
    soundtrack: 'Midnight Rain · 60 BPM',
  },
];

export function ReactiveWaveform({ active }: { active: boolean }) {
  const heights = [35, 70, 100, 55, 85, 45, 90, 60, 40];
  return (
    <div className="flex items-center gap-[3px] h-5" aria-hidden="true">
      {heights.map((h, idx) => (
        <span
          key={idx}
          style={{
            height: `${active ? Math.max(25, ((h + idx * 17) % 95) + 10) : h * 0.45}%`,
            transitionDelay: `${idx * 20}ms`,
          }}
          className="w-[2.5px] rounded-full echo-gradient-bg transition-all duration-150"
        />
      ))}
    </div>
  );
}

export function CharacterRing({ current, max }: { current: number; max: number }) {
  const pct = Math.min(1, current / max);
  const r = 10;
  const c = 2 * Math.PI * r;
  return (
    <div className="inline-flex items-center gap-2 text-xs text-[var(--echo-muted)] tabular-nums">
      <svg width="24" height="24" viewBox="0 0 26 26" className="-rotate-90" aria-hidden="true">
        <circle cx="13" cy="13" r={r} fill="none" stroke="var(--echo-border)" strokeWidth="2.5" />
        <circle
          cx="13"
          cy="13"
          r={r}
          fill="none"
          stroke={pct > 0.9 ? '#DC2626' : '#7C3AED'}
          strokeWidth="2.5"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          strokeLinecap="round"
        />
      </svg>
      <span>
        {current}/{max}
      </span>
    </div>
  );
}

export interface AudienceOption {
  id: string;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const DROP_AUDIENCES: AudienceOption[] = [
  { id: 'EVERYONE', label: 'Everyone', desc: 'Visible across WOBELI Drops', icon: Globe },
  { id: 'FOLLOWERS', label: 'Followers', desc: 'People who follow you', icon: Users },
  { id: 'CONNECTIONS', label: 'Connections', desc: 'Your mutual circle', icon: UserCheck },
  { id: 'CLOSE_FRIENDS', label: 'Close Friends', desc: 'Inner circle only', icon: Sparkles },
];

export function AudiencePicker({
  options = DROP_AUDIENCES,
  value,
  onChange,
}: {
  options?: AudienceOption[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`text-left p-3 rounded-xl border transition-all duration-150 active:scale-[0.98] min-h-[44px] ${
              active
                ? 'border-[var(--echo-accent)] bg-[var(--echo-accent-soft)] shadow-sm'
                : 'border-[var(--echo-border)] bg-[var(--echo-elevated)] hover:border-[var(--echo-accent)]/40'
            }`}
          >
            <div className="flex items-center gap-2">
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-[var(--echo-accent)]' : 'text-[var(--echo-muted)]'
                }`}
              />
              <span className="text-xs font-bold text-[var(--echo-text)]">{opt.label}</span>
            </div>
            <p className="text-[11px] text-[var(--echo-muted)] mt-1 leading-tight">{opt.desc}</p>
          </button>
        );
      })}
    </div>
  );
}

export function MoodSelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (mood: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {MOOD_THEMES.map((m) => {
        const active = value === m.id;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onChange(m.id)}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-left transition-all duration-150 active:scale-95 min-h-[44px] ${
              active
                ? `bg-gradient-to-r ${m.gradient} text-white border-transparent shadow-md`
                : 'bg-[var(--echo-elevated)] border-[var(--echo-border)] text-[var(--echo-text)] hover:border-[var(--echo-accent)]/50'
            }`}
          >
            <span className="text-base leading-none">{m.emoji}</span>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">{m.label}</div>
              <div className={`text-[10px] truncate ${active ? 'text-white/80' : 'text-[var(--echo-muted)]'}`}>
                {m.soundtrack.split('·')[0].trim()}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function StudioSplitLayout({
  title,
  subtitle,
  badge,
  ambientGlow,
  draftSaved,
  editor,
  preview,
  actionBar,
}: {
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
  ambientGlow?: string;
  draftSaved?: boolean;
  editor: React.ReactNode;
  preview: React.ReactNode;
  actionBar?: React.ReactNode;
}) {
  const [mobileTab, setMobileTab] = useState<'edit' | 'preview'>('edit');

  return (
    <div
      className="relative max-w-[1040px] mx-auto space-y-5 animate-echo-fade-up pb-24 md:pb-8"
      style={
        ambientGlow
          ? {
              backgroundImage: `radial-gradient(600px circle at 80% 0%, ${ambientGlow}, transparent 65%)`,
            }
          : undefined
      }
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--echo-text)]">{title}</h1>
            {badge}
          </div>
          <p className="text-xs text-[var(--echo-muted)] mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          {draftSaved && (
            <span className="text-[11px] font-medium text-[var(--echo-muted)] px-2.5 py-1 rounded-full bg-[var(--echo-surface)] border border-[var(--echo-border)]">
              Draft saved
            </span>
          )}
          {/* Mobile Edit / Preview Switcher */}
          <div className="lg:hidden inline-flex p-1 rounded-full bg-[var(--echo-surface)] border border-[var(--echo-border)]">
            <button
              type="button"
              onClick={() => setMobileTab('edit')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                mobileTab === 'edit' ? 'echo-gradient-bg text-white' : 'text-[var(--echo-muted)]'
              }`}
            >
              <PenLine className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('preview')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                mobileTab === 'preview' ? 'echo-gradient-bg text-white' : 'text-[var(--echo-muted)]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
          </div>
        </div>
      </div>

      {/* Split Workspace */}
      <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-6 items-start">
        <div className={mobileTab === 'edit' ? 'block space-y-5' : 'hidden lg:block space-y-5'}>
          {editor}
        </div>
        <div className={mobileTab === 'preview' ? 'block' : 'hidden lg:block lg:sticky lg:top-6'}>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--echo-muted)] flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-[var(--echo-accent)]" />
                <span>Live Preview</span>
              </span>
              <span className="text-[11px] text-[var(--echo-muted)]">Updates as you create</span>
            </div>
            {preview}
          </div>
        </div>
      </div>

      {actionBar && (
        <div className="sticky bottom-16 md:bottom-4 z-20 bg-[var(--echo-surface)]/95 backdrop-blur-md border border-[var(--echo-border)] rounded-2xl p-3.5 shadow-xl flex items-center justify-between gap-3">
          {actionBar}
        </div>
      )}
    </div>
  );
}

export function StudioSuccessModal({
  open,
  title,
  subtitle,
  primaryLabel,
  primaryHref,
  onSecondary,
  secondaryLabel = 'Create another',
}: {
  open: boolean;
  title: string;
  subtitle: string;
  primaryLabel: string;
  primaryHref: string;
  onSecondary: () => void;
  secondaryLabel?: string;
}) {
  const [particles, setParticles] = useState<number[]>([]);

  useEffect(() => {
    if (open) setParticles([0, 1, 2, 3, 4, 5, 6, 7]);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-echo-fade-up">
      <div className="relative w-full max-w-sm bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-3xl p-7 text-center space-y-5 shadow-2xl overflow-hidden animate-echo-scale-in">
        {/* Expanding Ripple Rings */}
        <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
          <span className="absolute inset-0 rounded-full border-2 border-[#EC4899]/50 animate-echo-ripple" />
          <span
            className="absolute inset-0 rounded-full border-2 border-[#6D28D9]/40 animate-echo-ripple"
            style={{ animationDelay: '160ms' }}
          />
          <div className="w-16 h-16 rounded-2xl echo-gradient-bg text-white flex items-center justify-center shadow-lg">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          {particles.map((p) => (
            <span
              key={p}
              style={{
                transform: `rotate(${p * 45}deg) translateY(-38px)`,
              }}
              className="absolute w-1.5 h-1.5 rounded-full bg-[#F97316] opacity-80"
            />
          ))}
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xl font-extrabold text-[var(--echo-text)]">{title}</h2>
          <p className="text-xs text-[var(--echo-muted)] leading-relaxed">{subtitle}</p>
        </div>

        <div className="space-y-2 pt-1">
          <Link href={primaryHref} className="block">
            <Button variant="primary" className="w-full">
              <span>{primaryLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
          <Button type="button" variant="secondary" className="w-full" onClick={onSecondary}>
            {secondaryLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function MoodSoundtrackPill({ soundtrack }: { soundtrack: string }) {
  return (
    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-[11px] font-medium text-[var(--echo-muted)]">
      <Music2 className="w-3.5 h-3.5 text-[#EC4899]" />
      <span>Suggested vibe: {soundtrack}</span>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onCancel}>
      <div
        className="w-full max-w-sm bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl p-6 space-y-4 shadow-2xl animate-echo-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[var(--echo-text)]">{title}</h3>
          <button type="button" onClick={onCancel} className="p-1 text-[var(--echo-muted)]">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-[var(--echo-muted)] leading-relaxed">{message}</p>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" variant="danger" size="sm" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
