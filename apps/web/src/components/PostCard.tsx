'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Heart, MessageCircle, Bookmark, Share2, Flag, EyeOff, MoreHorizontal, BadgeCheck } from 'lucide-react';
import type { PostDTO } from '@echo/shared';
import { Avatar, Badge, Card } from '@echo/ui';
import { PostImageCarousel } from './PostImageCarousel';
import { apiFetch } from '@/lib/api';
import { renderTextWithMentions } from '@/lib/mentions';

export function PostCard({
  post,
  onUpdated,
  onToast,
}: {
  post: PostDTO;
  onUpdated?: () => void;
  onToast?: (msg: string) => void;
}) {
  const [reacted, setReacted] = useState(post.hasReacted);
  const [reactionsCount, setReactionsCount] = useState(post.reactionsCount);
  const [saved, setSaved] = useState(post.hasSaved);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  async function handleReact() {
    try {
      const res = await apiFetch<{ reacted: boolean }>(`/api/posts/${post.id}/react`, {
        method: 'POST',
      });
      setReacted(res.reacted);
      setReactionsCount((c) => (res.reacted ? c + 1 : Math.max(0, c - 1)));
    } catch {
      onToast?.('Sign in to react to posts');
    }
  }

  async function handleSave() {
    try {
      const res = await apiFetch<{ saved: boolean }>(`/api/posts/${post.id}/save`, {
        method: 'POST',
      });
      setSaved(res.saved);
      onToast?.(res.saved ? 'Saved to your bookmarks' : 'Removed from bookmarks');
    } catch {
      onToast?.('Sign in to save posts');
    }
  }

  async function handleVote(optionId: string) {
    try {
      await apiFetch(`/api/posts/${post.id}/poll/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      onUpdated?.();
    } catch {
      onToast?.('Sign in to vote in polls');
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
      onToast?.(err.message || 'Could not submit report');
    }
  }

  function handleShare() {
    setMenuOpen(false);
    const url = `${window.location.origin}/posts/${post.id}`;
    navigator.clipboard?.writeText(url);
    onToast?.('Link copied to clipboard');
  }

  const isQuestion = post.type === 'QUESTION';

  return (
    <Card
      className={`p-5 sm:p-6 space-y-3.5 transition-colors ${
        post.isAnonymous ? 'bg-[#FFFFFF] border-[#E5E5E1]' : 'bg-[#FFFFFF] border-[#E5E5E1]'
      }`}
    >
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
                <span className="text-sm font-semibold text-[#191A18] inline-flex items-center gap-1.5">
                  <EyeOff className="w-3.5 h-3.5 text-[#777A76]" />
                  <span>{post.author.username}</span>
                </span>
              ) : (
                <Link
                  href={`/profile/${post.author.username}`}
                  className="text-sm font-semibold text-[#191A18] hover:text-[#3457D5] transition-colors inline-flex items-center gap-1"
                >
                  <span>@{post.author.username}</span>
                  <BadgeCheck className="w-3.5 h-3.5 text-[#3457D5]" aria-label="Verified" />
                </Link>
              )}

              {post.community && (
                <Link
                  href={`/communities/${post.community.slug}`}
                  className="text-xs font-medium text-[#3457D5] hover:underline"
                >
                  in {post.community.name}
                </Link>
              )}
            </div>
            <p className="text-xs text-[#777A76]">
              {new Date(post.createdAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              })}
              {post.isAnonymous ? ' · Anonymous identity' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 relative">
          {isQuestion && <Badge variant="accent">Question</Badge>}
          {post.type === 'POLL' && <Badge variant="neutral">Poll</Badge>}
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            className="p-1.5 rounded-[8px] text-[#777A76] hover:text-[#191A18] hover:bg-[#F7F7F4] transition-colors"
            aria-label="More options"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-8 w-40 bg-[#FFFFFF] border border-[#E5E5E1] rounded-[10px] py-1 z-20">
              <button
                onClick={handleShare}
                className="w-full text-left px-3 py-1.5 text-xs text-[#191A18] hover:bg-[#F7F7F4] flex items-center gap-2"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Copy link</span>
              </button>
              <button
                onClick={handleReport}
                className="w-full text-left px-3 py-1.5 text-xs text-[#DC2626] hover:bg-[#F7F7F4] flex items-center gap-2"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report post</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="space-y-2">
        {post.title && (
          <Link href={`/posts/${post.id}`} className="block group">
            <h2 className="text-[17px] font-semibold text-[#191A18] leading-snug group-hover:text-[#3457D5] transition-colors">
              {post.title}
            </h2>
          </Link>
        )}

        {post.body && post.body.trim() !== '' && (
          <Link href={`/posts/${post.id}`} className="block">
            <p className="text-[15px] text-[#191A18]/90 leading-[1.6] whitespace-pre-wrap">
              {renderTextWithMentions(post.body)}
            </p>
          </Link>
        )}

        {post.mediaUrls && post.mediaUrls.length > 0 && (
          <PostImageCarousel
            urls={post.mediaUrls}
            postId={post.id}
            onImageClick={(url) => setLightboxUrl(url)}
          />
        )}
      </div>

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <img
            src={lightboxUrl}
            alt="Full screen"
            className="max-w-full max-h-[90vh] object-contain rounded-lg"
          />
        </div>
      )}

      {/* Poll Options */}
      {post.pollOptions && post.pollOptions.length > 0 && (
        <div className="space-y-2 pt-1">
          {post.pollOptions.map((opt) => (
            <button
              key={opt.id}
              onClick={() => handleVote(opt.id)}
              className={`w-full text-left px-3.5 py-2.5 rounded-[10px] border text-sm flex items-center justify-between transition-colors ${
                opt.hasVoted
                  ? 'border-[#3457D5] bg-[#3457D5]/5 text-[#3457D5] font-medium'
                  : 'border-[#E5E5E1] hover:bg-[#F7F7F4]'
              }`}
            >
              <span>{opt.text}</span>
              <span className="text-xs text-[#777A76] tabular-nums">{opt.votesCount} votes</span>
            </button>
          ))}
        </div>
      )}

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

      {/* Actions */}
      <div className="flex items-center justify-between pt-3 border-t border-[#E5E5E1]/70 text-xs text-[#777A76]">
        <div className="flex items-center gap-5">
          <button
            onClick={handleReact}
            className={`flex items-center gap-1.5 hover:text-[#191A18] transition-colors ${
              reacted ? 'text-[#3457D5] font-semibold' : ''
            }`}
          >
            <Heart className={`w-4 h-4 ${reacted ? 'fill-current' : ''}`} />
            <span className="tabular-nums">{reactionsCount}</span>
          </button>

          <Link
            href={`/posts/${post.id}`}
            className="flex items-center gap-1.5 hover:text-[#191A18] transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="tabular-nums">{post.commentsCount}</span>
          </Link>

          <button
            onClick={handleShare}
            className="flex items-center gap-1.5 hover:text-[#191A18] transition-colors"
          >
            <Share2 className="w-4 h-4" />
            <span>Share</span>
          </button>
        </div>

        <button
          onClick={handleSave}
          className={`flex items-center gap-1.5 hover:text-[#191A18] transition-colors ${
            saved ? 'text-[#3457D5] font-semibold' : ''
          }`}
          aria-label="Save post"
        >
          <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
          <span>{saved ? 'Saved' : 'Save'}</span>
        </button>
      </div>
    </Card>
  );
}
