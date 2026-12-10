'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  MoreHorizontal,
  Flag,
  EyeOff,
  BadgeCheck,
  Radio,
  Copy,
  Check,
  X,
  Send,
  Sparkles,
} from 'lucide-react';
import type { PostDTO } from '@echo/shared';
import { Avatar, Badge, Card } from '@echo/ui';
import { apiFetch } from '@/lib/api';
import { isAuthError, openAuthModal } from '@/lib/authPrompt';
import { renderTextWithMentions } from '@/lib/mentions';
import { PostImageCarousel } from './PostImageCarousel';
import { Lightbox } from './Lightbox';

const REACTION_CHOICES = [
  { emoji: '❤️', label: 'Echo' },
  { emoji: '🔥', label: 'Fire' },
  { emoji: '💡', label: 'Insight' },
  { emoji: '👏', label: 'Clap' },
  { emoji: '😮', label: 'Wow' },
];

export function formatCompactNumber(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(num);
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function PostCardInner({
  post,
  isDetail = false,
  onReplyClick,
  onUpdated,
  onToast,
}: {
  post: PostDTO;
  isDetail?: boolean;
  onReplyClick?: () => void;
  onUpdated?: () => void;
  onToast?: (msg: string) => void;
}) {
  const [reacted, setReacted] = useState(post.hasReacted);
  const [selectedEmoji, setSelectedEmoji] = useState<string>('❤️');
  const [reactionsCount, setReactionsCount] = useState(post.reactionsCount);
  const [saved, setSaved] = useState(post.hasSaved);
  const [followingAuthor, setFollowingAuthor] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [rippleKey, setRippleKey] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [showDoubleTapHeart, setShowDoubleTapHeart] = useState(false);
  const [reacting, setReacting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [voting, setVoting] = useState(false);

  async function handleReact(emoji = '❤️') {
    if (reacting) return;
    setReacting(true);
    const prevReacted = reacted;
    const prevCount = reactionsCount;
    setSelectedEmoji(emoji);
    setReacted(!prevReacted);
    setReactionsCount(!prevReacted ? prevCount + 1 : Math.max(0, prevCount - 1));
    if (!prevReacted) setRippleKey((k) => k + 1);
    setPickerOpen(false);

    try {
      const res = await apiFetch<{ reacted: boolean }>(`/api/posts/${post.id}/react`, {
        method: 'POST',
      });
      setReacted(res.reacted);
      setReactionsCount(res.reacted ? prevCount + 1 : Math.max(0, prevCount - (prevReacted ? 1 : 0)));
    } catch (err: any) {
      setReacted(prevReacted);
      setReactionsCount(prevCount);
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in or create an account to react to posts.' });
      } else {
        onToast?.(err?.message || 'Could not update reaction');
      }
    } finally {
      setReacting(false);
    }
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    const prev = saved;
    setSaved(!prev);
    try {
      const res = await apiFetch<{ saved: boolean }>(`/api/posts/${post.id}/save`, {
        method: 'POST',
      });
      setSaved(res.saved);
      onToast?.(res.saved ? 'Saved to your bookmarks' : 'Removed from bookmarks');
    } catch (err: any) {
      setSaved(prev);
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in or create an account to save posts.' });
      } else {
        onToast?.(err?.message || 'Could not save post');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleFollowAuthor() {
    if (followBusy || post.isAnonymous) return;
    setFollowBusy(true);
    const prev = followingAuthor;
    setFollowingAuthor(!prev);
    try {
      await apiFetch(`/api/users/${post.author.username}/follow`, {
        method: prev ? 'DELETE' : 'POST',
      });
      onToast?.(!prev ? `Following @${post.author.username}` : `Unfollowed @${post.author.username}`);
    } catch (err: any) {
      setFollowingAuthor(prev);
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in to follow creators on ECHO.' });
      }
    } finally {
      setFollowBusy(false);
    }
  }

  async function handleVote(optionId: string) {
    if (voting) return;
    setVoting(true);
    try {
      await apiFetch(`/api/posts/${post.id}/poll/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      onUpdated?.();
    } catch (err: any) {
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in or create an account to vote in polls.' });
      } else {
        onToast?.(err?.message || 'Could not submit vote');
      }
    } finally {
      setVoting(false);
    }
  }

  async function handleReport() {
    setMenuOpen(false);
    const reason = window.prompt(
      'Report reason (HARASSMENT, SPAM, HATE_SPEECH, SELF_HARM, MISINFORMATION, PRIVACY_VIOLATION, OTHER):',
      'SPAM'
    );
    if (!reason) return;
    try {
      await apiFetch('/api/safety/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'POST',
          targetId: post.id,
          reason: reason.toUpperCase(),
        }),
      });
      onToast?.('Report submitted for moderation review');
    } catch (err: any) {
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in to report posts.' });
      } else {
        onToast?.(err?.message || 'Could not submit report');
      }
    }
  }

  function copyShareLink() {
    setCopied(true);
    navigator.clipboard?.writeText(`${window.location.origin}/posts/${post.id}`);
    onToast?.('Link copied to clipboard');
    setTimeout(() => {
      setCopied(false);
      setShareOpen(false);
    }, 900);
  }

  const isQuestion = post.type === 'QUESTION';
  const echoReach = Math.max(1, reactionsCount * 3 + (post.commentsCount || 0) * 5);
  const exactTimestamp = new Date(post.createdAt).toLocaleString();

  const innerContent = (
    <>
      {/* Author & Meta */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar
            src={post.author.avatarUrl}
            alt={post.author.username}
            fallback={post.isAnonymous ? 'AN' : post.author.username}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {post.isAnonymous ? (
                <span className="text-[15px] font-bold text-[var(--echo-text)] inline-flex items-center gap-1.5">
                  <EyeOff className="w-3.5 h-3.5 text-[var(--echo-muted)]" />
                  <span>{post.author.username}</span>
                </span>
              ) : (
                <Link
                  href={`/profile/${post.author.username}`}
                  className="text-[15px] font-bold text-[var(--echo-text)] hover:text-[var(--echo-accent)] transition-colors inline-flex items-center gap-1"
                >
                  <span>@{post.author.username}</span>
                  <BadgeCheck className="w-4 h-4 text-[var(--echo-accent)]" aria-label="Verified" />
                </Link>
              )}

              {post.community && (
                <Link
                  href={`/communities/${post.community.slug}`}
                  className="text-xs font-semibold text-[var(--echo-accent)] hover:underline"
                >
                  in {post.community.name}
                </Link>
              )}
            </div>
            <p className="text-xs text-[var(--echo-muted)]" title={exactTimestamp}>
              {formatRelativeTime(post.createdAt)}
              {post.isAnonymous ? ' · Anonymous identity' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 relative">
          {isDetail && !post.isAnonymous && (
            <button
              type="button"
              disabled={followBusy}
              onClick={handleFollowAuthor}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all min-h-[34px] ${
                followingAuthor
                  ? 'border border-[var(--echo-border)] bg-[var(--echo-elevated)] text-[var(--echo-text)]'
                  : 'echo-gradient-bg text-white shadow-sm hover:opacity-95'
              }`}
            >
              {followingAuthor ? 'Following' : 'Follow'}
            </button>
          )}
          {isQuestion && <Badge variant="accent">Question</Badge>}
          {post.type === 'POLL' && <Badge variant="neutral">Poll</Badge>}
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] transition-colors"
            aria-label="More options"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-10 w-44 bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-xl py-1.5 z-20 shadow-xl animate-echo-scale-in">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setShareOpen(true);
                }}
                className="w-full text-left px-3.5 py-2 text-xs text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] flex items-center gap-2"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share post</span>
              </button>
              <button
                type="button"
                onClick={handleReport}
                className="w-full text-left px-3.5 py-2 text-xs text-[var(--echo-danger)] hover:bg-[var(--echo-elevated)] flex items-center gap-2"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report post</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="space-y-3">
        {post.title && (
          isDetail ? (
            <h1 className="text-xl sm:text-[22px] font-bold text-[var(--echo-text)] leading-snug tracking-tight">
              {post.title}
            </h1>
          ) : (
            <Link href={`/posts/${post.id}`} className="block group">
              <h2 className="text-[18px] font-bold text-[var(--echo-text)] leading-snug group-hover:text-[var(--echo-accent)] transition-colors">
                {post.title}
              </h2>
            </Link>
          )
        )}

        {post.body && post.body.trim() !== '' && (
          isDetail ? (
            <p className="text-[15.5px] sm:text-[16px] text-[var(--echo-text)] leading-[1.68] whitespace-pre-wrap break-words">
              {renderTextWithMentions(post.body)}
            </p>
          ) : (
            <Link href={`/posts/${post.id}`} className="block">
              <p className="text-[15px] text-[var(--echo-text)]/90 leading-[1.65] whitespace-pre-wrap break-words">
                {renderTextWithMentions(post.body)}
              </p>
            </Link>
          )
        )}

        {post.mediaUrls && post.mediaUrls.length > 0 && (
          <div
            className="relative select-none rounded-2xl overflow-hidden"
            onDoubleClick={() => {
              if (!reacted) handleReact('❤️');
              setShowDoubleTapHeart(true);
              setTimeout(() => setShowDoubleTapHeart(false), 750);
            }}
          >
            <PostImageCarousel
              urls={post.mediaUrls}
              postId={post.id}
              alt={post.title || `Post by @${post.author.username}`}
              onImageClick={(_, idx) => setLightboxIndex(idx)}
            />
            {showDoubleTapHeart && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
                <Heart className="w-20 h-20 text-white fill-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.45)] animate-echo-heart-pop" />
              </div>
            )}
          </div>
        )}
      </div>

      {lightboxIndex !== null && post.mediaUrls && (
        <Lightbox
          urls={post.mediaUrls}
          initialIndex={lightboxIndex}
          alt={post.title || `Post by @${post.author.username}`}
          onClose={() => setLightboxIndex(null)}
        />
      )}

      {/* Poll Options */}
      {post.pollOptions && post.pollOptions.length > 0 && (() => {
        const totalVotes = post.pollOptions.reduce((sum, o) => sum + (o.votesCount || 0), 0);
        return (
          <div className="space-y-2 pt-1">
            {post.pollOptions.map((opt) => {
              const pct = totalVotes > 0 ? Math.round(((opt.votesCount || 0) / totalVotes) * 100) : 0;
              const votes = opt.votesCount || 0;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={voting}
                  onClick={() => handleVote(opt.id)}
                  className={`relative overflow-hidden w-full text-left px-3.5 py-2.5 rounded-xl border text-sm flex items-center justify-between transition-all duration-150 active:scale-[0.99] disabled:opacity-70 ${
                    opt.hasVoted
                      ? 'border-[var(--echo-accent)] text-[var(--echo-accent)] font-semibold'
                      : 'border-[var(--echo-border)] hover:border-[var(--echo-accent)]/50'
                  }`}
                >
                  <span
                    className={`absolute inset-y-0 left-0 transition-all duration-500 ease-out ${
                      opt.hasVoted ? 'bg-[var(--echo-accent-soft)]' : 'bg-[var(--echo-text)]/[0.04]'
                    }`}
                    style={{ width: `${pct}%` }}
                    aria-hidden="true"
                  />
                  <span className="relative z-10">{opt.text}</span>
                  <span className="relative z-10 text-xs text-[var(--echo-muted)] tabular-nums">
                    {formatCompactNumber(votes)} {votes === 1 ? 'vote' : 'votes'}
                    {totalVotes > 0 ? ` · ${pct}%` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        );
      })()}

      {/* Tags */}
      {post.topicTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {post.topicTags.map((tag) => (
            <Link key={tag} href={`/discover?q=${encodeURIComponent(tag)}`}>
              <Badge variant="neutral">#{tag}</Badge>
            </Link>
          ))}
        </div>
      )}

      {/* Actions + Echo Reach Chip */}
      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--echo-border)]/70 text-[13px] text-[var(--echo-muted)]">
        <div className="flex items-center gap-1 sm:gap-2 relative">
          {/* Expressive Reaction Picker on Hover / Focus */}
          <div
            className="relative"
            onMouseEnter={() => setPickerOpen(true)}
            onMouseLeave={() => setPickerOpen(false)}
          >
            {pickerOpen && (
              <div className="absolute bottom-11 left-0 bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-full px-2 py-1 shadow-xl flex items-center gap-1 z-30 animate-echo-scale-in">
                {REACTION_CHOICES.map((r) => (
                  <button
                    key={r.emoji}
                    type="button"
                    onClick={() => handleReact(r.emoji)}
                    title={r.label}
                    className="w-8 h-8 rounded-full hover:bg-[var(--echo-elevated)] hover:scale-125 transition-transform flex items-center justify-center text-base"
                  >
                    {r.emoji}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={reacting}
              onClick={() => handleReact(selectedEmoji)}
              className={`relative min-h-[44px] min-w-[44px] flex items-center justify-center gap-1.5 px-3 rounded-full transition-all duration-150 active:scale-90 ${
                reacted
                  ? 'text-[#EC4899] bg-[#EC4899]/10 font-semibold'
                  : 'hover:text-[#EC4899] hover:bg-[#EC4899]/10'
              }`}
              aria-label={`React to post (${reactionsCount})`}
            >
              {rippleKey > 0 && reacted && (
                <span
                  key={rippleKey}
                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#EC4899] animate-echo-ripple"
                  aria-hidden="true"
                />
              )}
              {reacted && selectedEmoji !== '❤️' ? (
                <span className="text-sm leading-none animate-echo-heart-pop">{selectedEmoji}</span>
              ) : (
                <Heart
                  className={`w-[18px] h-[18px] stroke-[1.9] transition-transform ${
                    reacted ? 'fill-current animate-echo-heart-pop' : ''
                  }`}
                />
              )}
              <span className="tabular-nums">{formatCompactNumber(reactionsCount)}</span>
            </button>
          </div>

          {isDetail && onReplyClick ? (
            <button
              type="button"
              onClick={onReplyClick}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center gap-1.5 px-3 rounded-full hover:text-[var(--echo-accent)] hover:bg-[var(--echo-accent-soft)] transition-colors"
              aria-label={`Reply (${post.commentsCount})`}
            >
              <MessageCircle className="w-[18px] h-[18px] stroke-[1.9]" />
              <span className="tabular-nums">{formatCompactNumber(post.commentsCount)}</span>
            </button>
          ) : (
            <Link
              href={`/posts/${post.id}`}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center gap-1.5 px-3 rounded-full hover:text-[var(--echo-accent)] hover:bg-[var(--echo-accent-soft)] transition-colors"
              aria-label={`View comments (${post.commentsCount})`}
            >
              <MessageCircle className="w-[18px] h-[18px] stroke-[1.9]" />
              <span className="tabular-nums">{formatCompactNumber(post.commentsCount)}</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center gap-1.5 px-3 rounded-full hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] transition-colors"
            aria-label="Share post"
          >
            <Share2 className="w-[18px] h-[18px] stroke-[1.9]" />
            <span className="hidden sm:inline">Share</span>
          </button>

          <span
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-[12px] font-medium text-[var(--echo-text-secondary)]"
            title="Echo Reach estimates how far this post travelled across feeds, reactions, and replies."
          >
            <Radio className="w-3.5 h-3.5 text-[var(--echo-accent)]" />
            <span className="tabular-nums">{formatCompactNumber(echoReach)} reach</span>
          </span>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className={`min-h-[44px] min-w-[44px] flex items-center justify-center gap-1.5 px-3 rounded-full transition-all duration-150 active:scale-90 ${
            saved
              ? 'text-[var(--echo-accent)] bg-[var(--echo-accent-soft)] font-semibold'
              : 'hover:text-[var(--echo-accent)] hover:bg-[var(--echo-accent-soft)]'
          }`}
          aria-label="Save post"
        >
          <Bookmark className={`w-[18px] h-[18px] stroke-[1.9] transition-transform ${saved ? 'fill-current scale-110' : ''}`} />
          <span className="hidden sm:inline">{saved ? 'Saved' : 'Save'}</span>
        </button>
      </div>

      {/* Inline Comment Preview CTA (Feed only — never shown on Detail page) */}
      {!isDetail && post.commentsCount > 0 && (
        <Link
          href={`/posts/${post.id}`}
          className="block text-xs font-medium text-[var(--echo-muted)] hover:text-[var(--echo-accent)] transition-colors"
        >
          View all {post.commentsCount} {post.commentsCount === 1 ? 'reply' : 'replies'} →
        </Link>
      )}

      {/* Share Sheet Modal */}
      {shareOpen && (
        <div
          className="fixed inset-0 z-[110] bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
          onClick={() => setShareOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl p-5 space-y-4 shadow-2xl animate-echo-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--echo-text)]">Share this Echo</h3>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="p-1.5 rounded-full text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                aria-label="Close share dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--echo-elevated)] border border-[var(--echo-border)]">
              <input
                type="text"
                readOnly
                value={`${typeof window !== 'undefined' ? window.location.origin : ''}/posts/${post.id}`}
                className="flex-1 bg-transparent text-xs text-[var(--echo-muted)] focus:outline-none truncate"
              />
              <button
                type="button"
                onClick={copyShareLink}
                className="px-3 py-1.5 rounded-lg echo-gradient-bg text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link
                href={`/messages?share=${encodeURIComponent(`/posts/${post.id}`)}`}
                onClick={() => setShareOpen(false)}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-elevated)] text-xs font-semibold text-[var(--echo-text)] hover:border-[var(--echo-accent)] transition-colors"
              >
                <Send className="w-3.5 h-3.5 text-[var(--echo-accent)]" />
                <span>Send in message</span>
              </Link>
              <Link
                href={`/drops/create?quote=${encodeURIComponent(post.title || post.body.slice(0, 80))}`}
                onClick={() => setShareOpen(false)}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-elevated)] text-xs font-semibold text-[var(--echo-text)] hover:border-[var(--echo-accent)] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--echo-accent-coral)]" />
                <span>Share to Drop</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (isDetail) {
    return <div className="p-5 sm:p-6 space-y-4">{innerContent}</div>;
  }

  return (
    <Card className="p-5 sm:p-6 space-y-3.5 animate-echo-fade-up hover:shadow-[var(--echo-shadow-lift)] hover:-translate-y-[1px]">
      {innerContent}
    </Card>
  );
}

export const PostCard = React.memo(PostCardInner);
