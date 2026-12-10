'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Feather,
  HelpCircle,
  BarChart2,
  Image as ImageIcon,
  Film,
  EyeOff,
  User as UserIcon,
  Plus,
  X,
  UploadCloud,
  Hash,
  Users,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
  Send,
  Heart,
  MessageCircle,
  Radio,
  AlertCircle,
} from 'lucide-react';
import type { CommunityDTO } from '@echo/shared';
import { Avatar, Badge, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import {
  CharacterRing,
  ReactiveWaveform,
  StudioSplitLayout,
  StudioSuccessModal,
} from '@/components/studio/StudioControls';
import { apiFetch } from '@/lib/api';
import { isAuthError, openAuthModal } from '@/lib/authPrompt';

type ComposerType = 'TEXT' | 'QUESTION' | 'POLL' | 'IMAGE' | 'REEL';

interface UploadedImg {
  id: string;
  file: File;
  previewUrl: string;
  key?: string;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

const POST_TYPES: Array<{
  id: ComposerType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'TEXT', label: 'Thought', icon: Feather },
  { id: 'QUESTION', label: 'Question', icon: HelpCircle },
  { id: 'POLL', label: 'Poll', icon: BarChart2 },
  { id: 'IMAGE', label: 'Photo', icon: ImageIcon },
  { id: 'REEL', label: 'Reel', icon: Film },
];

const SUGGESTED_TOPICS = ['builders', 'design', 'career', 'ai', 'mental-health', 'books'];

export default function CreatePostPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [type, setType] = useState<ComposerType>('TEXT');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [communityId, setCommunityId] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [images, setImages] = useState<UploadedImg[]>([]);
  const [dragOver, setDragOver] = useState(false);

  const [videoKey, setVideoKey] = useState('');
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoUploading, setVideoUploading] = useState(false);

  const [communities, setCommunities] = useState<CommunityDTO[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [typingActive, setTypingActive] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [createdPostId, setCreatedPostId] = useState<string | null>(null);
  const [createdReel, setCreatedReel] = useState(false);

  useEffect(() => {
    apiFetch<{ communities: CommunityDTO[] }>('/api/communities')
      .then((d) => setCommunities(d.communities || []))
      .catch(() => {});

    try {
      const saved = localStorage.getItem('echo_draft_post');
      if (saved) {
        const p = JSON.parse(saved);
        if (p.title) setTitle(p.title);
        if (p.body) setBody(p.body);
        if (Array.isArray(p.tags)) setTags(p.tags);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem('echo_draft_post', JSON.stringify({ title, body, tags }));
        if (body.trim() || title.trim()) setDraftSaved(true);
      } catch {
        // ignore
      }
    }, 500);
    return () => clearTimeout(t);
  }, [title, body, tags]);

  function onBodyInput(val: string) {
    setBody(val);
    setTypingActive(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => setTypingActive(false), 320);
  }

  async function uploadImageItem(id: string, file: File) {
    try {
      const presign = await apiFetch<{ uploadUrl: string; key: string }>('/api/uploads/presign', {
        method: 'POST',
        body: JSON.stringify({
          contentType: file.type,
          sizeBytes: file.size,
          purpose: 'post',
        }),
      });
      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putRes.ok) throw new Error('Upload failed');
      setImages((prev) =>
        prev.map((img) => (img.id === id ? { ...img, key: presign.key, status: 'done' } : img))
      );
    } catch (err: any) {
      if (isAuthError(err)) {
        setImages((prev) => prev.filter((img) => img.id !== id));
        openAuthModal({ reason: 'Sign in or create an account to upload photos.' });
        return;
      }
      setImages((prev) =>
        prev.map((img) =>
          img.id === id ? { ...img, status: 'error', error: err?.message || 'Upload failed' } : img
        )
      );
    }
  }

  function addFiles(files: FileList | File[]) {
    const valid = Array.from(files).filter((f) =>
      ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(f.type)
    );
    if (valid.length === 0) return;

    const remaining = Math.max(0, 5 - images.length);
    const slice = valid.slice(0, remaining);
    if (slice.length === 0) {
      setError('You can attach up to 5 images per post.');
      return;
    }

    const newItems: UploadedImg[] = slice.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      status: 'uploading',
    }));

    setImages((prev) => [...prev, ...newItems]);
    newItems.forEach((item) => uploadImageItem(item.id, item.file));
  }

  async function handleVideoSelect(file: File) {
    setError('');
    if (!['video/mp4', 'video/webm'].includes(file.type)) {
      setError('Supported Reel formats: MP4 and WebM.');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError('Reel video must be 50 MB or smaller.');
      return;
    }

    setVideoPreviewUrl(URL.createObjectURL(file));
    setVideoUploading(true);
    try {
      const { uploadUrl, key } = await apiFetch<{ uploadUrl: string; key: string }>(
        '/api/uploads/presign',
        {
          method: 'POST',
          body: JSON.stringify({
            contentType: file.type,
            sizeBytes: file.size,
            purpose: 'reel',
          }),
        }
      );
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putRes.ok) throw new Error('Video upload failed');
      setVideoKey(key);
    } catch (err: any) {
      setVideoPreviewUrl(null);
      setVideoKey('');
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in or create an account to upload Reels.' });
      } else {
        setError(err?.message || 'Video upload failed');
      }
    } finally {
      setVideoUploading(false);
    }
  }

  function moveImage(idx: number, dir: -1 | 1) {
    setImages((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  }

  function addTag(raw: string) {
    const clean = raw.trim().toLowerCase().replace(/^#/, '').replace(/[^a-z0-9-_]/g, '');
    if (!clean || tags.includes(clean) || tags.length >= 5) return;
    setTags((prev) => [...prev, clean]);
    setTagDraft('');
  }

  function handleTagKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagDraft);
    } else if (e.key === 'Backspace' && !tagDraft && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  }

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError('');

    if (type === 'REEL') {
      if (videoUploading) {
        setError('Please wait for your Reel video to finish uploading.');
        return;
      }
      if (!videoKey) {
        setError('Please select a video (MP4 or WebM) for your Reel.');
        return;
      }
      setSubmitting(true);
      try {
        await apiFetch('/api/reels', {
          method: 'POST',
          body: JSON.stringify({
            videoKey,
            caption: body.trim(),
            hashtags: tags,
          }),
        });
        localStorage.removeItem('echo_draft_post');
        setCreatedReel(true);
      } catch (err: any) {
        if (isAuthError(err)) {
          openAuthModal({ reason: 'Sign in or create an account to publish Reels on ECHO.' });
        } else {
          setError(err?.message || 'Could not publish Reel');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (images.some((i) => i.status === 'uploading')) {
      setError('Please wait for all images to finish uploading.');
      return;
    }

    const mediaUrls = images.filter((i) => i.status === 'done' && i.key).map((i) => i.key!);
    if (type === 'IMAGE' && mediaUrls.length === 0 && !body.trim()) {
      setError('Add at least one photo or write a caption.');
      return;
    }
    if (type !== 'IMAGE' && !body.trim()) {
      setError('Write something before publishing.');
      return;
    }

    setSubmitting(true);
    try {
      const resolvedType = mediaUrls.length > 0 && type === 'TEXT' ? 'IMAGE' : type;

      const res = await apiFetch<{ post: { id: string } }>('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          type: resolvedType,
          title: title.trim() || undefined,
          body: body.trim() || ' ',
          communityId: communityId || null,
          topicTags: tags,
          mediaUrls,
          isAnonymous,
          pollOptions: type === 'POLL' ? pollOptions.map((o) => o.trim()).filter(Boolean) : undefined,
        }),
      });
      localStorage.removeItem('echo_draft_post');
      setCreatedPostId(res.post.id);
    } catch (err: any) {
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in or create an account to publish posts on ECHO.' });
      } else {
        setError(err?.message || 'Could not publish post');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const selectedCommunity = communities.find((c) => c.id === communityId);

  const editor = (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Format Selector */}
      <Card className="p-2">
        <div className="grid grid-cols-5 gap-1.5">
          {POST_TYPES.map((item) => {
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
        <div className="p-3.5 rounded-xl bg-[var(--echo-danger)]/10 border border-[#DC2626]/25 text-[var(--echo-danger)] text-xs font-semibold flex items-center gap-2 animate-echo-scale-in">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Identity Cards (non-Reel) */}
      {type !== 'REEL' && (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setIsAnonymous(false)}
            className={`text-left p-3.5 rounded-xl border transition-all min-h-[44px] ${
              !isAnonymous
                ? 'border-[var(--echo-accent)] bg-[var(--echo-accent-soft)]'
                : 'border-[var(--echo-border)] bg-[var(--echo-surface)]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--echo-text)]">
              <UserIcon className="w-4 h-4 text-[var(--echo-accent)]" />
              <span>Public Profile</span>
            </div>
            <p className="text-[11px] text-[var(--echo-muted)] mt-0.5">Post as yourself</p>
          </button>
          <button
            type="button"
            onClick={() => setIsAnonymous(true)}
            className={`text-left p-3.5 rounded-xl border transition-all min-h-[44px] ${
              isAnonymous
                ? 'border-[var(--echo-accent)] bg-[var(--echo-accent-soft)]'
                : 'border-[var(--echo-border)] bg-[var(--echo-surface)]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--echo-text)]">
              <EyeOff className="w-4 h-4 text-[#EC4899]" />
              <span>Anonymous</span>
            </div>
            <p className="text-[11px] text-[var(--echo-muted)] mt-0.5">Hide your username</p>
          </button>
        </div>
      )}

      {/* Reel Video Uploader */}
      {type === 'REEL' && (
        <Card className="p-5 space-y-3 animate-echo-fade-up">
          {videoPreviewUrl ? (
            <div className="relative rounded-2xl overflow-hidden bg-black border border-[var(--echo-border)]">
              <video src={videoPreviewUrl} controls className="w-full max-h-80 object-contain mx-auto" />
              {videoUploading && (
                <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white text-xs font-bold">
                  Uploading video...
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setVideoPreviewUrl(null);
                  setVideoKey('');
                }}
                className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                aria-label="Remove video"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div
              onClick={() => videoInputRef.current?.click()}
              className="cursor-pointer rounded-2xl border-2 border-dashed border-[var(--echo-border)] bg-[var(--echo-elevated)] hover:border-[var(--echo-accent)] p-8 text-center transition-all"
            >
              <div className="w-12 h-12 rounded-2xl echo-gradient-bg text-white flex items-center justify-center mx-auto mb-3 shadow-md">
                <Film className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-[var(--echo-text)]">Select a video for your Reel</p>
              <p className="text-xs text-[var(--echo-muted)] mt-1">MP4 or WebM · up to 50 MB</p>
            </div>
          )}
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleVideoSelect(f);
              e.target.value = '';
            }}
          />
        </Card>
      )}

      {/* Main Editor Canvas */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">
            {type === 'REEL' ? 'Reel Caption' : 'Compose'}
          </span>
          <ReactiveWaveform active={typingActive} />
        </div>

        {type !== 'REEL' && (
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              type === 'QUESTION'
                ? 'Ask a clear, specific question...'
                : type === 'POLL'
                ? 'What should people vote on?'
                : 'Headline (optional)'
            }
            className="w-full px-0 py-1.5 border-0 border-b border-[var(--echo-border)] bg-transparent text-base font-bold text-[var(--echo-text)] placeholder:text-[var(--echo-muted)] focus:outline-none focus:border-[var(--echo-accent)] transition-colors"
          />
        )}

        <textarea
          rows={type === 'REEL' ? 3 : 5}
          value={body}
          onChange={(e) => onBodyInput(e.target.value)}
          placeholder={
            type === 'REEL'
              ? 'Describe your Reel...'
              : type === 'QUESTION'
              ? 'Add context so people can give thoughtful answers...'
              : "What's echoing in your mind?"
          }
          className="w-full p-4 rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-elevated)] text-sm text-[var(--echo-text)] placeholder:text-[var(--echo-muted)] leading-relaxed focus:outline-none focus:bg-[var(--echo-surface)] focus:border-[var(--echo-accent)] transition-all resize-y"
        />

        <div className="flex items-center justify-between text-xs text-[var(--echo-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-[var(--echo-accent)]" />
            <span>Est. Echo Reach: {Math.max(12, body.length * 2 + tags.length * 15)} people</span>
          </span>
          <CharacterRing current={body.length} max={500} />
        </div>
      </Card>

      {/* Poll Builder */}
      {type === 'POLL' && (
        <Card className="p-5 space-y-3 animate-echo-fade-up">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">Poll Options</span>
            <span className="text-[11px] text-[var(--echo-muted)]">{pollOptions.length}/6</span>
          </div>
          {pollOptions.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-xs font-bold text-[var(--echo-muted)] flex items-center justify-center shrink-0">
                {idx + 1}
              </span>
              <input
                type="text"
                required
                value={opt}
                onChange={(e) => {
                  const next = [...pollOptions];
                  next[idx] = e.target.value;
                  setPollOptions(next);
                }}
                placeholder={`Option ${idx + 1}`}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-elevated)] text-sm text-[var(--echo-text)] focus:outline-none focus:border-[var(--echo-accent)]"
              />
              {pollOptions.length > 2 && (
                <button
                  type="button"
                  onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--echo-muted)] hover:text-[var(--echo-danger)]"
                  aria-label="Remove option"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
          {pollOptions.length < 6 && (
            <button
              type="button"
              onClick={() => setPollOptions([...pollOptions, ''])}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--echo-accent)] hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add option</span>
            </button>
          )}
        </Card>
      )}

      {/* Photo Dropzone */}
      {type !== 'REEL' && (type === 'IMAGE' || images.length > 0) && (
        <Card className="p-5 space-y-3 animate-echo-fade-up">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-all ${
              dragOver
                ? 'border-[var(--echo-accent)] bg-[var(--echo-accent-soft)]'
                : 'border-[var(--echo-border)] bg-[var(--echo-elevated)] hover:border-[var(--echo-accent)]/60'
            }`}
          >
            <UploadCloud className="w-6 h-6 text-[var(--echo-accent)] mx-auto mb-1.5" />
            <p className="text-xs font-bold text-[var(--echo-text)]">Drop images or click to upload</p>
            <p className="text-[11px] text-[var(--echo-muted)] mt-0.5">Up to 5 images ({images.length}/5)</p>
          </div>

          {images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {images.map((img, idx) => (
                <div key={img.id} className="relative rounded-xl overflow-hidden border border-[var(--echo-border)] aspect-square">
                  <img src={img.previewUrl} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                  {img.status === 'uploading' && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white text-xs font-bold">
                      Uploading...
                    </div>
                  )}
                  {img.status === 'error' && (
                    <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center gap-1 p-2">
                      <span className="text-[11px] text-white">{img.error || 'Failed'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setImages((prev) => prev.map((i) => (i.id === img.id ? { ...i, status: 'uploading' } : i)));
                          uploadImageItem(img.id, img.file);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--echo-surface)] text-black text-[11px] font-bold"
                      >
                        <RotateCcw className="w-3 h-3" /> Retry
                      </button>
                    </div>
                  )}
                  <div className="absolute top-1.5 right-1.5 flex gap-1">
                    {idx > 0 && (
                      <button type="button" onClick={() => moveImage(idx, -1)} className="p-1 rounded-full bg-black/60 text-white" aria-label="Move left">
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                    )}
                    {idx < images.length - 1 && (
                      <button type="button" onClick={() => moveImage(idx, 1)} className="p-1 rounded-full bg-black/60 text-white" aria-label="Move right">
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    <button type="button" onClick={() => setImages((prev) => prev.filter((i) => i.id !== img.id))} className="p-1 rounded-full bg-black/60 text-white" aria-label="Remove">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Community Chips & Topic Tags */}
      <Card className="p-5 space-y-4">
        {type !== 'REEL' && communities.length > 0 && (
          <div className="space-y-2">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">
              <Users className="w-3.5 h-3.5 text-[var(--echo-accent)]" />
              <span>Destination</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCommunityId('')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                  communityId === ''
                    ? 'echo-gradient-bg text-white border-transparent'
                    : 'bg-[var(--echo-elevated)] text-[var(--echo-muted)] border-[var(--echo-border)]'
                }`}
              >
                General feed
              </button>
              {communities.slice(0, 8).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCommunityId(c.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                    communityId === c.id
                      ? 'echo-gradient-bg text-white border-transparent'
                      : 'bg-[var(--echo-elevated)] text-[var(--echo-muted)] border-[var(--echo-border)]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">
            <Hash className="w-3.5 h-3.5 text-[var(--echo-accent)]" />
            <span>{type === 'REEL' ? 'Hashtags' : 'Topics'} ({tags.length}/5)</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-elevated)] focus-within:border-[var(--echo-accent)]">
            {tags.map((tag) => (
              <Badge key={tag} variant="accent" className="gap-1 pr-1.5">
                <span>#{tag}</span>
                <button type="button" onClick={() => setTags(tags.filter((t) => t !== tag))} aria-label={`Remove ${tag}`}>
                  <X className="w-3 h-3" />
                </button>
              </Badge>
            ))}
            {tags.length < 5 && (
              <input
                type="text"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={handleTagKeyDown}
                onBlur={() => addTag(tagDraft)}
                placeholder={tags.length === 0 ? 'Add topic & press Enter' : 'Add...'}
                className="flex-1 min-w-[120px] py-0.5 text-sm bg-transparent text-[var(--echo-text)] focus:outline-none"
              />
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_TOPICS.filter((s) => !tags.includes(s)).slice(0, 4).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => addTag(s)}
                className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-[var(--echo-muted)] hover:text-[var(--echo-accent)]"
              >
                + #{s}
              </button>
            ))}
          </div>
        </div>
      </Card>
    </form>
  );

  const preview = (
    <Card className="p-5 space-y-3.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Avatar alt="Preview" fallback={isAnonymous ? 'AN' : 'YO'} size="md" />
          <div>
            <div className="text-sm font-bold text-[var(--echo-text)]">
              {isAnonymous ? 'Anonymous Voice' : '@you'}
              {selectedCommunity && (
                <span className="text-xs font-semibold text-[var(--echo-accent)] ml-1.5">
                  in {selectedCommunity.name}
                </span>
              )}
            </div>
            <div className="text-[11px] text-[var(--echo-muted)]">Just now</div>
          </div>
        </div>
        {type === 'QUESTION' && <Badge variant="accent">Question</Badge>}
        {type === 'POLL' && <Badge variant="neutral">Poll</Badge>}
        {type === 'REEL' && <Badge variant="accent">Reel</Badge>}
      </div>

      {title.trim() && type !== 'REEL' && (
        <h3 className="text-base font-bold text-[var(--echo-text)] leading-snug">{title}</h3>
      )}

      <p className="text-sm text-[var(--echo-text)]/90 leading-relaxed whitespace-pre-wrap">
        {body.trim() || 'Start typing on the left to preview your ECHO post in real time...'}
      </p>

      {type === 'REEL' && videoPreviewUrl && (
        <video src={videoPreviewUrl} controls className="w-full max-h-60 rounded-xl bg-black" />
      )}

      {type !== 'REEL' && images.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5 rounded-xl overflow-hidden">
          {images.slice(0, 4).map((img) => (
            <img key={img.id} src={img.previewUrl} alt="Preview" className="w-full h-32 object-cover" />
          ))}
        </div>
      )}

      {type === 'POLL' && (
        <div className="space-y-1.5">
          {pollOptions.map((opt, idx) => (
            <div key={idx} className="px-3 py-2 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-elevated)] text-xs font-medium text-[var(--echo-text)]">
              {opt.trim() || `Option ${idx + 1}`}
            </div>
          ))}
        </div>
      )}

      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {tags.map((t) => (
            <Badge key={t} variant="neutral">#{t}</Badge>
          ))}
        </div>
      )}

      <div className="flex items-center gap-4 pt-2.5 border-t border-[var(--echo-border)] text-xs text-[var(--echo-muted)]">
        <span className="inline-flex items-center gap-1"><Heart className="w-3.5 h-3.5" /> 0</span>
        <span className="inline-flex items-center gap-1"><MessageCircle className="w-3.5 h-3.5" /> 0</span>
      </div>
    </Card>
  );

  return (
    <AppShell wide>
      <StudioSplitLayout
        title={type === 'REEL' ? 'Reel Studio' : 'Post Studio'}
        subtitle="Create a thought, question, poll, photo set, or short Reel with live preview."
        draftSaved={draftSaved}
        editor={editor}
        preview={preview}
        actionBar={
          <>
            <div className="flex items-center gap-2">
              {type !== 'REEL' && (
                <Button type="button" variant="secondary" size="sm" onClick={() => { setType('IMAGE'); fileInputRef.current?.click(); }}>
                  <ImageIcon className="w-4 h-4" />
                  <span className="hidden sm:inline">Photos</span>
                </Button>
              )}
            </div>
            <Button type="button" variant="primary" disabled={submitting || videoUploading} onClick={() => handleSubmit()}>
              <Send className="w-4 h-4" />
              <span>{type === 'REEL' ? 'Publish Reel' : 'Publish Post'}</span>
            </Button>
          </>
        }
      />

      <StudioSuccessModal
        open={Boolean(createdPostId) || createdReel}
        title={createdReel ? 'Your Reel is live!' : 'Published to ECHO!'}
        subtitle={createdReel ? 'Your video is now streaming in ECHO Reels.' : 'Your post is live and ready for replies.'}
        primaryLabel={createdReel ? 'Open Reels' : 'View Post'}
        primaryHref={createdReel ? '/reels' : `/posts/${createdPostId}`}
        onSecondary={() => {
          setCreatedPostId(null);
          setCreatedReel(false);
          setTitle('');
          setBody('');
          setTags([]);
          setImages([]);
          setVideoKey('');
          setVideoPreviewUrl(null);
        }}
      />
    </AppShell>
  );
}
