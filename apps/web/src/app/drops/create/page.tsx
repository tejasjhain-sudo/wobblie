'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Type,
  Image as ImageIcon,
  Film,
  HelpCircle,
  Sparkles,
  UploadCloud,
  X,
  Clock,
  Send,
  Smile,
  AlertCircle,
} from 'lucide-react';
import { Avatar, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import {
  AudiencePicker,
  CharacterRing,
  MOOD_THEMES,
  MoodSelector,
  MoodSoundtrackPill,
  ReactiveWaveform,
  StudioSplitLayout,
  StudioSuccessModal,
} from '@/components/studio/StudioControls';
import { apiFetch } from '@/lib/api';
import { isAuthError, openAuthModal } from '@/lib/authPrompt';

type DropType = 'TEXT' | 'PHOTO' | 'VIDEO' | 'QUESTION' | 'MOOD';

const DROP_TYPES: Array<{
  id: DropType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'TEXT', label: 'Text', icon: Type },
  { id: 'PHOTO', label: 'Photo', icon: ImageIcon },
  { id: 'VIDEO', label: 'Video', icon: Film },
  { id: 'QUESTION', label: 'Question', icon: HelpCircle },
  { id: 'MOOD', label: 'Mood', icon: Sparkles },
];

const TEXT_BACKGROUNDS = [
  { id: 'violet', label: 'Signal', cls: 'from-[#6D28D9] via-[#EC4899] to-[#F97316]' },
  { id: 'ocean', label: 'Tide', cls: 'from-[#0EA5E9] via-[#6366F1] to-[#7C3AED]' },
  { id: 'sunset', label: 'Horizon', cls: 'from-[#F97316] via-[#EC4899] to-[#BE185D]' },
  { id: 'midnight', label: 'Obsidian', cls: 'from-[#1E1B4B] via-[#312E81] to-[#0F172A]' },
];

const QUESTION_PROMPTS = [
  "What's something you're proud of today?",
  'What song is stuck in your head?',
  'Hot take you actually believe?',
  'Best advice you received this year?',
];

const QUICK_EMOJIS = ['✨', '🔥', '💜', '🌊', '🎯', '🙌', '🎧', '🌙'];

export default function CreateDropPage() {
  const [type, setType] = useState<DropType>('TEXT');
  const [body, setBody] = useState('');
  const [mood, setMood] = useState('Inspired');
  const [textBg, setTextBg] = useState(TEXT_BACKGROUNDS[0]);
  const [audience, setAudience] = useState('EVERYONE');
  const [mediaKeys, setMediaKeys] = useState<string[]>([]);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [typingActive, setTypingActive] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [error, setError] = useState('');
  const [published, setPublished] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('echo_draft_drop');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.body) setBody(parsed.body);
        if (parsed.type) setType(parsed.type);
        if (parsed.mood) setMood(parsed.mood);
        if (parsed.audience) setAudience(parsed.audience);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem('echo_draft_drop', JSON.stringify({ type, body, mood, audience }));
        if (body.trim()) {
          setDraftSaved(true);
        }
      } catch {
        // ignore
      }
    }, 500);
    return () => clearTimeout(t);
  }, [type, body, mood, audience]);

  function handleBodyChange(val: string) {
    setBody(val);
    setTypingActive(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => setTypingActive(false), 320);
  }

  async function uploadFile(file: File) {
    setError('');
    setUploading(true);
    setMediaPreview(URL.createObjectURL(file));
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
      if (!res.ok) {
        if (res.status === 401) {
          openAuthModal({ reason: 'Sign in to upload media for your Drop.' });
          setMediaPreview(null);
          return;
        }
        throw new Error(data.error || 'Upload failed');
      }
      setMediaKeys([data.key]);
    } catch (err: any) {
      setMediaPreview(null);
      setMediaKeys([]);
      setError(err?.message || 'Upload failed — please retry');
    } finally {
      setUploading(false);
    }
  }

  async function handlePublish(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError('');
    if (publishing || uploading) return;

    if ((type === 'TEXT' || type === 'QUESTION') && !body.trim()) {
      setError(type === 'QUESTION' ? 'Write a question prompt for your friends.' : 'Write something to share in your Drop.');
      return;
    }
    if ((type === 'PHOTO' || type === 'VIDEO') && mediaKeys.length === 0) {
      setError(`Please upload a ${type.toLowerCase()} first.`);
      return;
    }

    setPublishing(true);
    try {
      await apiFetch('/api/drops', {
        method: 'POST',
        body: JSON.stringify({
          type,
          body: body.trim(),
          mood: type === 'MOOD' ? mood : undefined,
          audience,
          mediaKeys,
        }),
      });
      localStorage.removeItem('echo_draft_drop');
      setPublished(true);
    } catch (err: any) {
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in or create an account to publish an ECHO Drop.' });
      } else {
        setError(err?.message || 'Could not publish Drop');
      }
    } finally {
      setPublishing(false);
    }
  }

  const activeMood = MOOD_THEMES.find((m) => m.id === mood) || MOOD_THEMES[0];
  const previewGradient = type === 'MOOD' ? activeMood.gradient : textBg.cls;

  const editor = (
    <form onSubmit={handlePublish} className="space-y-5">
      {/* Type Switcher */}
      <Card className="p-2">
        <div className="grid grid-cols-5 gap-1.5">
          {DROP_TYPES.map((item) => {
            const Icon = item.icon;
            const active = type === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setType(item.id);
                  setError('');
                }}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition-all duration-150 min-h-[44px] active:scale-95 ${
                  active
                    ? 'echo-gradient-bg text-white shadow-sm'
                    : 'text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {error && (
        <div className="p-3.5 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/25 text-[#DC2626] text-xs font-semibold flex items-center gap-2 animate-echo-scale-in">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Mood Picker (Mood Type) */}
      {type === 'MOOD' && (
        <Card className="p-5 space-y-3.5 animate-echo-fade-up">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">
              Current Frequency
            </span>
            <MoodSoundtrackPill soundtrack={activeMood.soundtrack} />
          </div>
          <MoodSelector value={mood} onChange={setMood} />
        </Card>
      )}

      {/* Canvas Background Picker (Text / Question) */}
      {(type === 'TEXT' || type === 'QUESTION') && (
        <Card className="p-4 flex items-center justify-between gap-3 flex-wrap">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">
            Canvas Atmosphere
          </span>
          <div className="flex items-center gap-2">
            {TEXT_BACKGROUNDS.map((bg) => (
              <button
                key={bg.id}
                type="button"
                onClick={() => setTextBg(bg)}
                title={bg.label}
                aria-label={`${bg.label} background`}
                className={`w-8 h-8 rounded-full bg-gradient-to-br ${bg.cls} transition-transform ${
                  textBg.id === bg.id ? 'ring-2 ring-offset-2 ring-[#7C3AED] scale-110' : 'opacity-75 hover:opacity-100'
                }`}
              />
            ))}
          </div>
        </Card>
      )}

      {/* Drag & Drop Uploader (Photo / Video) */}
      {(type === 'PHOTO' || type === 'VIDEO') && (
        <Card className="p-5 space-y-3 animate-echo-fade-up">
          {mediaPreview ? (
            <div className="relative rounded-2xl overflow-hidden bg-black border border-[var(--echo-border)]">
              {type === 'VIDEO' ? (
                <video src={mediaPreview} controls className="w-full max-h-72 object-contain mx-auto" />
              ) : (
                <img src={mediaPreview} alt="Preview" className="w-full max-h-72 object-cover" />
              )}
              {uploading && (
                <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white text-xs font-bold">
                  Uploading media...
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setMediaPreview(null);
                  setMediaKeys([]);
                }}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                aria-label="Remove media"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) uploadFile(f);
              }}
              onClick={() => fileRef.current?.click()}
              className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition-all ${
                dragOver
                  ? 'border-[#7C3AED] bg-[#7C3AED]/5'
                  : 'border-[var(--echo-border)] bg-[var(--echo-elevated)] hover:border-[#7C3AED]/60'
              }`}
            >
              <div className="w-12 h-12 rounded-2xl echo-gradient-bg text-white flex items-center justify-center mx-auto mb-3 shadow-md">
                <UploadCloud className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-[var(--echo-text)]">
                Drop a {type === 'VIDEO' ? 'video' : 'photo'} or click to browse
              </p>
              <p className="text-xs text-[var(--echo-muted)] mt-1">
                {type === 'VIDEO' ? 'MP4 or WebM · Disappears in 24h' : 'PNG, JPG, WebP · Disappears in 24h'}
              </p>
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept={type === 'VIDEO' ? 'video/mp4,video/webm' : 'image/*'}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) uploadFile(f);
              e.target.value = '';
            }}
          />
        </Card>
      )}

      {/* Expressive Editor Canvas */}
      <Card className="p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">
            {type === 'QUESTION' ? 'Question Prompt' : type === 'MOOD' ? 'Add a note (optional)' : 'Message'}
          </span>
          <ReactiveWaveform active={typingActive} />
        </div>

        <textarea
          rows={4}
          maxLength={280}
          value={body}
          onChange={(e) => handleBodyChange(e.target.value)}
          placeholder={
            type === 'QUESTION'
              ? 'Ask something real that sparks replies...'
              : type === 'MOOD'
              ? `Feeling ${mood.toLowerCase()} today because...`
              : "What's echoing in your mind right now?"
          }
          className="w-full p-4 rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-elevated)] text-base font-medium text-[var(--echo-text)] placeholder:text-[var(--echo-muted)] focus:outline-none focus:bg-[var(--echo-surface)] focus:border-[var(--echo-accent)] transition-all resize-none"
        />

        {type === 'QUESTION' && (
          <div className="flex flex-wrap gap-1.5">
            {QUESTION_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => handleBodyChange(qp)}
                className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-[var(--echo-muted)] hover:text-[var(--echo-accent)] hover:border-[var(--echo-accent)] transition-colors"
              >
                {qp}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
          <div className="flex items-center gap-1">
            <Smile className="w-4 h-4 text-[var(--echo-muted)] mr-1" />
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => handleBodyChange(`${body}${em}`)}
                className="w-8 h-8 rounded-full hover:bg-[var(--echo-elevated)] text-sm flex items-center justify-center transition-transform active:scale-125"
              >
                {em}
              </button>
            ))}
          </div>
          <CharacterRing current={body.length} max={280} />
        </div>
      </Card>

      {/* Audience Picker */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">
            Who can tune in
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--echo-muted)]">
            <Clock className="w-3.5 h-3.5 text-[#EC4899]" />
            24h lifespan
          </span>
        </div>
        <AudiencePicker value={audience} onChange={setAudience} />
      </Card>
    </form>
  );

  const preview = (
    <div className="mx-auto w-full max-w-[300px] aspect-[9/16] rounded-[28px] overflow-hidden border border-[var(--echo-border)] shadow-2xl relative flex flex-col justify-between p-5 text-white bg-[#0B0B0F]">
      {/* Background */}
      {mediaPreview && (type === 'PHOTO' || type === 'VIDEO') ? (
        type === 'VIDEO' ? (
          <video src={mediaPreview} muted loop autoPlay className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <img src={mediaPreview} alt="Drop preview" className="absolute inset-0 w-full h-full object-cover" />
        )
      ) : (
        <div className={`absolute inset-0 bg-gradient-to-br ${previewGradient}`} />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/40" />

      {/* Top Bar */}
      <div className="relative z-10 space-y-2.5">
        <div className="h-1 w-full rounded-full bg-white/30 overflow-hidden">
          <div className="h-full w-2/3 bg-white rounded-full" />
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Avatar alt="You" fallback="YO" size="sm" />
            <div>
              <div className="text-xs font-bold">Your Drop</div>
              <div className="text-[10px] text-white/75">24h left · {audience.toLowerCase().replace('_', ' ')}</div>
            </div>
          </div>
          {type === 'MOOD' && (
            <span className="px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-semibold">
              {activeMood.emoji} {activeMood.label}
            </span>
          )}
        </div>
      </div>

      {/* Center Content */}
      <div className="relative z-10 my-auto text-center space-y-3 px-2">
        {type === 'QUESTION' ? (
          <div className="bg-white text-[#141413] rounded-2xl p-4 shadow-xl space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#7C3AED]">Ask me anything</p>
            <p className="text-sm font-bold leading-snug">
              {body.trim() || "What's something you're proud of today?"}
            </p>
            <div className="bg-[#F6F6F3] rounded-xl py-2 px-3 text-xs text-[#6E6E6A] text-left">
              Type a reply...
            </div>
          </div>
        ) : (
          <p className="text-lg font-bold leading-snug drop-shadow">
            {body.trim() || (type === 'MOOD' ? `${activeMood.emoji} Feeling ${activeMood.label.toLowerCase()}` : 'Your moment appears here...')}
          </p>
        )}
      </div>

      {/* Bottom Reactions */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex-1 rounded-full bg-white/15 backdrop-blur-md px-3.5 py-2 text-[11px] text-white/80">
          Reply to Drop...
        </div>
        <span className="text-base">❤️</span>
        <span className="text-base">🔥</span>
      </div>
    </div>
  );

  return (
    <AppShell wide>
      <StudioSplitLayout
        title="New ECHO Drop"
        subtitle="Express a 24-hour moment with live atmosphere & preview."
        badge={
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold echo-gradient-bg text-white">
            24H SIGNAL
          </span>
        }
        ambientGlow={type === 'MOOD' ? activeMood.glow : 'rgba(124, 58, 237, 0.12)'}
        draftSaved={draftSaved}
        editor={editor}
        preview={preview}
        actionBar={
          <>
            <div className="text-xs text-[var(--echo-muted)] hidden sm:block">
              Expires automatically in 24 hours
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <Button
                type="button"
                variant="primary" disabled={publishing || uploading}
                onClick={() => handlePublish()}
                className="w-full sm:w-auto"
              >
                <Send className="w-4 h-4" />
                <span>Publish Drop</span>
              </Button>
            </div>
          </>
        }
      />

      <StudioSuccessModal
        open={published}
        title="Your Drop is live!"
        subtitle="It's now pulsing in the WOBELI Drops bar for the next 24 hours."
        primaryLabel="Go to Home Feed"
        primaryHref="/"
        secondaryLabel="Create another Drop"
        onSecondary={() => {
          setPublished(false);
          setBody('');
          setMediaKeys([]);
          setMediaPreview(null);
        }}
      />
    </AppShell>
  );
}
