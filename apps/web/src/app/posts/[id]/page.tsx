'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  Copy,
  EyeOff,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Reply,
  Send,
  Smile,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { CommentDTO, PostDTO } from '@echo/shared';
import { Avatar, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { ConfirmModal } from '@/components/studio/StudioControls';
import { PostCard, formatCompactNumber } from '@/components/PostCard';
import { MentionInput } from '@/components/MentionInput';
import { Toast } from '@/components/Feedback';
import { renderTextWithMentions } from '@/lib/mentions';
import { apiFetch } from '@/lib/api';
import { isAuthError, openAuthModal } from '@/lib/authPrompt';

const QUICK_EMOJIS = ['❤️', '🔥', '💡', '👏', '😮', '✨', '🥀'];

function normalizeShortcodes(text: string): string {
  return text
    .replace(/:wiltedflower:/gi, '🥀')
    .replace(/:fire:/gi, '🔥')
    .replace(/:heart:/gi, '❤️')
    .replace(/:sparkles:/gi, '✨');
}

function formatRelativeTime(iso: string) {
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

export default function PostDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [post, setPost] = useState<PostDTO | null>(null);
  const [authorPosts, setAuthorPosts] = useState<PostDTO[]>([]);
  const [comments, setComments] = useState<CommentDTO[]>([]);
  const [me, setMe] = useState<{ username: string | null; avatarUrl?: string | null } | null>(null);
  const [body, setBody] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [replyTo, setReplyTo] = useState<CommentDTO | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'top' | 'newest'>('top');
  const [visibleCount, setVisibleCount] = useState(12);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [collapsedThreads, setCollapsedThreads] = useState<Record<string, boolean>>({});
  const [likedComments, setLikedComments] = useState<Record<string, boolean>>({});
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [deleteCommentTarget, setDeleteCommentId] = useState<string | null>(null);
  const [deletingComment, setDeletingComment] = useState(false);
  const composerRef = useRef<HTMLDivElement | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }

  const loadPost = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ post: PostDTO; comments: CommentDTO[] }>(
        `/api/posts/${params.id}`
      );
      setPost(data.post);
      setComments(data.comments || []);

      if (data.post && !data.post.isAnonymous && data.post.author?.username) {
        apiFetch<{ posts: PostDTO[] }>(`/api/users/${data.post.author.username}/posts?limit=4`)
          .then((res) =>
            setAuthorPosts((res.posts || []).filter((item) => item.id !== data.post.id).slice(0, 3))
          )
          .catch(() => {});
      }
    } catch {
      setPost(null);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadPost();
    apiFetch<{ username: string | null; avatarUrl?: string | null }>('/api/auth/me')
      .then((u) => setMe(u))
      .catch(() => setMe(null));
  }, [loadPost]);

  async function submitComment(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || submitting) return;

    const tempId = `temp-${Date.now()}`;
    const optimistic: CommentDTO = {
      id: tempId,
      postId: params.id,
      parentId: replyTo?.id ?? null,
      body: trimmed,
      isAnonymous,
      isOwn: true,
      author: isAnonymous
        ? { isAnonymous: true, anonymousLabel: 'Anonymous', username: 'Anonymous', avatarUrl: null }
        : { isAnonymous: false, username: me?.username || 'you', avatarUrl: me?.avatarUrl ?? null },
      createdAt: new Date().toISOString(),
    };

    setSubmitting(true);
    setComments((prev) => [optimistic, ...prev]);
    setBody('');
    setReplyTo(null);
    setEmojiOpen(false);
    setHighlightedId(tempId);

    try {
      const res = await apiFetch<{ comment: CommentDTO }>(`/api/posts/${params.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          body: trimmed,
          parentId: optimistic.parentId,
          isAnonymous,
        }),
      });
      if (res?.comment) {
        setComments((prev) => prev.map((c) => (c.id === tempId ? { ...res.comment, isOwn: true } : c)));
        setHighlightedId(res.comment.id);
      } else {
        await loadPost();
      }
      setTimeout(() => setHighlightedId(null), 1600);
    } catch (err: any) {
      setComments((prev) => prev.filter((c) => c.id !== tempId));
      setBody(trimmed);
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in to join the discussion on ECHO.' });
      } else {
        showToast(err?.message || 'Could not post reply. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReportComment(commentId: string) {
    try {
      await apiFetch('/api/safety/reports', {
        method: 'POST',
        body: JSON.stringify({ targetType: 'COMMENT', targetId: commentId, reason: 'HARASSMENT' }),
      });
      showToast('Comment reported for moderation review');
    } catch (err: any) {
      if (isAuthError(err)) {
        openAuthModal({ reason: 'Sign in to report comments.' });
      }
    }
  }

  async function confirmDeleteComment() {
    if (!deleteCommentTarget) return;
    setDeletingComment(true);
    try {
      await apiFetch(`/api/posts/${params.id}/comments/${deleteCommentTarget}`, {
        method: 'DELETE',
      });
      setComments((prev) =>
        prev.filter((item) => item.id !== deleteCommentTarget && item.parentId !== deleteCommentTarget)
      );
      setDeleteCommentId(null);
      showToast('Comment deleted');
    } catch {
      showToast('Could not delete comment');
    } finally {
      setDeletingComment(false);
    }
  }

  const { topLevel, repliesByParent } = useMemo(() => {
    const top: CommentDTO[] = [];
    const map: Record<string, CommentDTO[]> = {};
    for (const c of comments) {
      if (!c.parentId) {
        top.push(c);
      } else {
        map[c.parentId] = map[c.parentId] || [];
        map[c.parentId].push(c);
      }
    }
    if (sortBy === 'newest') {
      top.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else {
      top.sort(
        (a, b) =>
          (map[b.id]?.length || 0) - (map[a.id]?.length || 0) ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return { topLevel: top, repliesByParent: map };
  }, [comments, sortBy]);

  function renderComment(c: CommentDTO, isReply = false) {
    const replies = repliesByParent[c.id] || [];
    const isCollapsed = Boolean(collapsedThreads[c.id]);
    const isPostAuthor = Boolean(post && !post.isAnonymous && !c.isAnonymous && c.author.username === post.author.username);
    const liked = Boolean(likedComments[c.id]);
    const isHighlighted = highlightedId === c.id;

    return (
      <div
        key={c.id}
        className={`space-y-3 rounded-xl transition-colors duration-500 ${
          isHighlighted ? 'bg-[var(--echo-accent-soft)] p-2 -mx-2' : ''
        }`}
      >
        <div className="flex items-start gap-3">
          <Avatar
            src={c.author.avatarUrl}
            alt={c.author.username}
            fallback={c.isAnonymous ? 'AN' : c.author.username}
            size="sm"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs flex-wrap">
                {c.isAnonymous ? (
                  <span className="font-semibold text-[var(--echo-text)]">Anonymous</span>
                ) : (
                  <Link
                    href={`/profile/${c.author.username}`}
                    className="font-semibold text-[var(--echo-text)] hover:text-[var(--echo-accent)] transition-colors inline-flex items-center gap-1"
                  >
                    <span>@{c.author.username}</span>
                    <BadgeCheck className="w-3.5 h-3.5 text-[var(--echo-accent)]" />
                  </Link>
                )}
                {isPostAuthor && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--echo-accent-soft)] text-[var(--echo-accent)]">
                    Author
                  </span>
                )}
                <span className="text-[var(--echo-muted)]" title={new Date(c.createdAt).toLocaleString()}>
                  {formatRelativeTime(c.createdAt)}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {c.isOwn && (
                  <button
                    type="button"
                    onClick={() => setDeleteCommentId(c.id)}
                    className="p-1.5 rounded-full text-[var(--echo-muted)] hover:text-[var(--echo-danger)] hover:bg-[var(--echo-elevated)] transition-colors"
                    title="Delete comment"
                    aria-label="Delete comment"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleReportComment(c.id)}
                  className="p-1.5 rounded-full text-[var(--echo-muted)] hover:text-[var(--echo-danger)] hover:bg-[var(--echo-elevated)] transition-colors"
                  title="Report comment"
                  aria-label="Report comment"
                >
                  <Flag className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <p className="text-[14.5px] text-[var(--echo-text)] mt-1 leading-relaxed whitespace-pre-wrap break-words">
              {renderTextWithMentions(normalizeShortcodes(c.body))}
            </p>

            <div className="flex items-center gap-4 mt-1.5 text-xs text-[var(--echo-muted)]">
              <button
                type="button"
                onClick={() => setLikedComments((prev) => ({ ...prev, [c.id]: !prev[c.id] }))}
                className={`inline-flex items-center gap-1 py-1 transition-colors ${
                  liked ? 'text-[#EC4899] font-semibold' : 'hover:text-[#EC4899]'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current animate-echo-heart-pop' : ''}`} />
                <span>{liked ? '1' : 'Like'}</span>
              </button>
              {!isReply && (
                <button
                  type="button"
                  onClick={() => {
                    setReplyTo(c);
                    requestAnimationFrame(() => composerRef.current?.querySelector('textarea')?.focus());
                  }}
                  className="inline-flex items-center gap-1 py-1 hover:text-[var(--echo-text)] transition-colors"
                >
                  <Reply className="w-3.5 h-3.5" />
                  <span>Reply</span>
                </button>
              )}
              {replies.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedThreads((prev) => ({ ...prev, [c.id]: !prev[c.id] }))
                  }
                  className="text-[var(--echo-accent)] hover:underline font-medium py-1"
                >
                  {isCollapsed ? `View ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}` : `Hide ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`}
                </button>
              )}
            </div>
          </div>
        </div>

        {replies.length > 0 && !isCollapsed && (
          <div className="ml-4 pl-4 border-l-2 border-[var(--echo-border)] space-y-3">
            {replies.map((r) => renderComment(r, true))}
          </div>
        )}
      </div>
    );
  }

  const moreFromAuthorWidget =
    post && !post.isAnonymous && authorPosts.length > 0 ? (
      <div className="bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">
            More from @{post.author.username}
          </h3>
          <Link
            href={`/profile/${post.author.username}`}
            className="text-xs font-semibold text-[var(--echo-accent)] hover:underline"
          >
            Profile
          </Link>
        </div>
        <div className="space-y-2.5">
          {authorPosts.map((item) => (
            <Link
              key={item.id}
              href={`/posts/${item.id}`}
              className="block p-2.5 rounded-xl bg-[var(--echo-elevated)] hover:border-[var(--echo-accent)] border border-transparent transition-all"
            >
              <p className="text-xs font-semibold text-[var(--echo-text)] line-clamp-1">
                {item.title?.trim() || item.body?.trim() || 'Shared media'}
              </p>
              <p className="text-[11px] text-[var(--echo-muted)] mt-0.5 tabular-nums">
                {formatCompactNumber(item.reactionsCount)} likes · {item.commentsCount}{' '}
                {item.commentsCount === 1 ? 'reply' : 'replies'}
              </p>
            </Link>
          ))}
        </div>
      </div>
    ) : null;

  const displayedTop = topLevel.slice(0, visibleCount);

  return (
    <AppShell
      excludeSuggestedUsername={post?.isAnonymous ? undefined : post?.author?.username}
      rightSidebarExtra={moreFromAuthorWidget}
    >
      <div className="space-y-3 pb-20 sm:pb-4">
        {/* Sticky Translucent Header */}
        <div className="sticky top-14 md:top-0 z-20 backdrop-blur-md bg-[var(--echo-surface)]/85 border border-[var(--echo-border)] rounded-2xl px-3.5 py-2.5 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? router.back() : router.push('/'))}
              aria-label="Go back"
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-[15px] font-bold text-[var(--echo-text)] leading-tight">Post</h1>
              {post && (
                <p className="text-[11px] text-[var(--echo-muted)]">
                  {comments.length} {comments.length === 1 ? 'reply' : 'replies'}
                </p>
              )}
            </div>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setHeaderMenuOpen((v) => !v)}
              aria-label="Post actions"
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
            {headerMenuOpen && (
              <div className="absolute right-0 top-11 w-48 bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-xl py-1.5 z-30 shadow-xl animate-echo-scale-in">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(window.location.href);
                    setCopiedLink(true);
                    showToast('Link copied');
                    setTimeout(() => {
                      setCopiedLink(false);
                      setHeaderMenuOpen(false);
                    }, 700);
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] flex items-center gap-2"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-[var(--echo-success)]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copy post link</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <Card className="p-6 space-y-4 animate-pulse">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[var(--echo-elevated)]" />
              <div className="space-y-2 flex-1">
                <div className="h-3.5 w-32 rounded bg-[var(--echo-elevated)]" />
                <div className="h-3 w-20 rounded bg-[var(--echo-elevated)]" />
              </div>
            </div>
            <div className="h-44 rounded-2xl bg-[var(--echo-elevated)]" />
            <div className="h-12 rounded-xl bg-[var(--echo-elevated)]" />
          </Card>
        ) : !post ? (
          <Card className="p-10 text-center space-y-3">
            <MessageCircle className="w-8 h-8 mx-auto text-[var(--echo-muted)]" />
            <p className="text-sm font-semibold text-[var(--echo-text)]">Discussion not found</p>
            <Button variant="secondary" size="sm" onClick={() => router.push('/')}>
              Return to Feed
            </Button>
          </Card>
        ) : (
          /* ONE Unified Thread Container */
          <Card className="overflow-hidden divide-y divide-[var(--echo-border)] shadow-[var(--echo-shadow-sm)]">
            <PostCard
              post={post}
              isDetail
              onReplyClick={() => composerRef.current?.querySelector('textarea')?.focus()}
              onUpdated={loadPost}
              onToast={showToast}
            />

            {/* Top Thread Composer (sticky at bottom on mobile) */}
            <div className="p-4 sm:p-5 bg-[var(--echo-surface-elevated)]/60">
              {replyTo && (
                <div className="mb-2.5 px-3 py-1.5 rounded-xl bg-[var(--echo-accent-soft)] text-xs text-[var(--echo-accent)] flex items-center justify-between">
                  <span>
                    Replying to {replyTo.isAnonymous ? 'Anonymous' : `@${replyTo.author.username}`}
                  </span>
                  <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={submitComment} className="flex items-start gap-3">
                <Avatar
                  src={isAnonymous ? null : me?.avatarUrl}
                  alt={me?.username || 'You'}
                  fallback={isAnonymous ? 'AN' : me?.username || 'ME'}
                  size="sm"
                />
                <div className="flex-1 min-w-0 space-y-2.5">
                  <div
                    ref={composerRef}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                        e.preventDefault();
                        submitComment();
                      }
                    }}
                  >
                    <MentionInput
                      multiline
                      rows={2}
                      value={body}
                      onChange={setBody}
                      placeholder={
                        replyTo
                          ? `Reply to @${replyTo.author.username}...`
                          : 'Add your voice to the discussion...'
                      }
                      className="w-full rounded-2xl border border-[var(--echo-border-strong)] bg-[var(--echo-surface)] px-4 py-2.5 text-[14.5px] text-[var(--echo-text)] placeholder:text-[var(--echo-muted)] focus:outline-none focus:border-[var(--echo-accent)] transition-colors"
                    />
                  </div>

                  {emojiOpen && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setBody((b) => `${b}${em}`)}
                          className="w-8 h-8 rounded-full bg-[var(--echo-surface)] border border-[var(--echo-border)] hover:scale-110 transition-transform flex items-center justify-center text-base"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEmojiOpen((v) => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[var(--echo-border)] bg-[var(--echo-surface)] text-xs text-[var(--echo-muted)] hover:text-[var(--echo-text)] transition-colors"
                        aria-label="Insert emoji"
                      >
                        <Smile className="w-3.5 h-3.5" />
                        <span>Emoji</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsAnonymous((v) => !v)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs border transition-colors ${
                          isAnonymous
                            ? 'border-[var(--echo-accent)] bg-[var(--echo-accent-soft)] text-[var(--echo-accent)] font-medium'
                            : 'border-[var(--echo-border)] bg-[var(--echo-surface)] text-[var(--echo-muted)] hover:text-[var(--echo-text)]'
                        }`}
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>{isAnonymous ? 'Anonymous' : 'Public'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-[var(--echo-muted)] tabular-nums">
                        {body.length}/2000
                      </span>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={!body.trim() || submitting}
                        className="rounded-full px-4"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{submitting ? 'Sending...' : 'Reply'}</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </form>
            </div>

            {/* Discussion Thread */}
            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--echo-text)]">
                  <MessageCircle className="w-4 h-4 text-[var(--echo-accent)]" />
                  <span>
                    Discussion ({comments.length} {comments.length === 1 ? 'reply' : 'replies'})
                  </span>
                </div>

                {topLevel.length > 0 && (
                  <div className="inline-flex rounded-full bg-[var(--echo-elevated)] p-0.5 border border-[var(--echo-border)] text-xs">
                    {(['top', 'newest'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSortBy(s)}
                        className={`px-3 py-1 rounded-full font-medium capitalize transition-all ${
                          sortBy === s
                            ? 'bg-[var(--echo-surface)] text-[var(--echo-text)] shadow-sm'
                            : 'text-[var(--echo-muted)] hover:text-[var(--echo-text)]'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {topLevel.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl bg-[var(--echo-accent-soft)] text-[var(--echo-accent)] flex items-center justify-center mx-auto">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-[var(--echo-text)]">Be the first to echo this</p>
                  <p className="text-xs text-[var(--echo-muted)]">
                    Start the conversation above — your reply sparks the thread.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {displayedTop.map((c) => renderComment(c))}
                  {topLevel.length > visibleCount && (
                    <div className="pt-2 flex justify-center">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setVisibleCount((n) => n + 12)}
                      >
                        View more replies ({topLevel.length - visibleCount} remaining)
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>
        )}
      </div>

      {toast && <Toast message={toast} />}

      <ConfirmModal
        open={Boolean(deleteCommentTarget)}
        title="Delete comment?"
        message="This will remove your comment from the discussion thread."
        confirmLabel={deletingComment ? 'Deleting...' : 'Delete comment'}
        onCancel={() => setDeleteCommentId(null)}
        onConfirm={confirmDeleteComment}
      />
    </AppShell>
  );
}
