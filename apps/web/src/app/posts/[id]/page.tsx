'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { EyeOff, Flag, MessageCircle, Reply, Trash2, X } from 'lucide-react';
import type { CommentDTO, PostDTO } from '@echo/shared';
import { Avatar, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { ConfirmModal } from '@/components/studio/StudioControls';
import { PostCard } from '@/components/PostCard';
import { MentionInput } from '@/components/MentionInput';
import { renderTextWithMentions } from '@/lib/mentions';
import { apiFetch } from '@/lib/api';

function formatRelativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

export default function PostDetailPage() {
  const params = useParams<{ id: string }>();
  const [post, setPost] = useState<PostDTO | null>(null);
  const [comments, setComments] = useState<CommentDTO[]>([]);
  const [body, setBody] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [replyTo, setReplyTo] = useState<CommentDTO | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [collapsedThreads, setCollapsedThreads] = useState<Record<string, boolean>>({});
  const [deleteCommentTarget, setDeleteCommentId] = useState<string | null>(null);
  const [deletingComment, setDeletingComment] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const loadPost = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ post: PostDTO; comments: CommentDTO[] }>(
        `/api/posts/${params.id}`
      );
      setPost(data.post);
      setComments(data.comments || []);
    } catch {
      setPost(null);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadPost();
  }, [loadPost]);

  async function handleComment(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || submitting) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/posts/${params.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          body: body.trim(),
          parentId: replyTo?.id ?? null,
          isAnonymous,
        }),
      });
      setBody('');
      setReplyTo(null);
      setExpanded(false);
      await loadPost();
    } catch (err: any) {
      alert(err.message || 'Sign in to comment');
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
      alert('Comment reported.');
    } catch {
      // ignore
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
    } catch {
      // ignore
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
        if (!map[c.parentId]) map[c.parentId] = [];
        map[c.parentId].push(c);
      }
    }
    return { topLevel: top, repliesByParent: map };
  }, [comments]);

  function renderComment(c: CommentDTO, isReply = false) {
    const replies = repliesByParent[c.id] || [];
    const isCollapsed = Boolean(collapsedThreads[c.id]);

    return (
      <div key={c.id} className="space-y-2.5">
        <div className="flex items-start gap-3">
          {c.isAnonymous ? (
            <div className="w-8 h-8 rounded-full bg-[#F7F7F4] border border-[#E5E5E1] flex items-center justify-center text-xs font-semibold text-[#777A76] shrink-0">
              ?
            </div>
          ) : (
            <Link href={`/profile/${c.author.username}`} className="shrink-0">
              <Avatar
                src={c.author.avatarUrl}
                alt={c.author.username}
                fallback={c.author.username}
                size="sm"
              />
            </Link>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                {c.isAnonymous ? (
                  <span className="font-semibold text-[#191A18]">Anonymous</span>
                ) : (
                  <Link
                    href={`/profile/${c.author.username}`}
                    className="font-semibold text-[#191A18] hover:underline"
                  >
                    @{c.author.username}
                  </Link>
                )}
                <span className="text-[#777A76]">{formatRelativeTime(c.createdAt)}</span>
              </div>
              <div className="flex items-center gap-1">
                {c.isOwn && (
                  <button
                    type="button"
                    onClick={() => setDeleteCommentId(c.id)}
                    className="p-1 text-[#777A76] hover:text-red-600 transition-colors"
                    title="Delete comment"
                    aria-label="Delete comment"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleReportComment(c.id)}
                  className="p-1 text-[#777A76] hover:text-red-600 transition-colors"
                  title="Report comment"
                  aria-label="Report comment"
                >
                  <Flag className="w-3 h-3" />
                </button>
              </div>
            </div>

            <p className="text-sm text-[#191A18] mt-1 leading-relaxed whitespace-pre-wrap break-words">
              {renderTextWithMentions(c.body)}
            </p>

            <div className="flex items-center gap-4 mt-1.5 text-xs text-[#777A76]">
              {!isReply && (
                <button
                  type="button"
                  onClick={() => {
                    setReplyTo(c);
                    setExpanded(true);
                    requestAnimationFrame(() => inputRef.current?.focus());
                  }}
                  className="inline-flex items-center gap-1 hover:text-[#191A18]"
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
                  className="text-[#3457D5] hover:underline font-medium"
                >
                  {isCollapsed ? `View replies (${replies.length})` : `Hide replies (${replies.length})`}
                </button>
              )}
            </div>
          </div>
        </div>

        {replies.length > 0 && !isCollapsed && (
          <div className="ml-4 pl-4 border-l-2 border-[#E5E5E1] space-y-3">
            {replies.map((r) => renderComment(r, true))}
          </div>
        )}
      </div>
    );
  }

  return (
    <AppShell>
      {loading ? (
        <div className="space-y-4">
          <Card className="p-6 animate-pulse h-40 bg-[#FFFFFF]" />
          <Card className="p-6 animate-pulse h-24 bg-[#FFFFFF]" />
        </div>
      ) : !post ? (
        <Card className="p-8 text-center text-sm text-[#777A76]">Discussion not found.</Card>
      ) : (
        <div className="space-y-4">
          <PostCard post={post} onUpdated={loadPost} />

          {/* Compact Expandable Reply Composer */}
          <Card className="p-4">
            {replyTo && (
              <div className="mb-2 px-3 py-1.5 rounded-lg bg-[#F7F7F4] text-xs text-[#3457D5] flex items-center justify-between">
                <span>
                  Replying to {replyTo.isAnonymous ? 'Anonymous' : `@${replyTo.author.username}`}
                </span>
                <button type="button" onClick={() => setReplyTo(null)}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <form onSubmit={handleComment} className="space-y-2.5">
              <MentionInput
                multiline
                rows={expanded ? 3 : 1}
                value={body}
                onFocus={() => setExpanded(true)}
                onChange={setBody}
                placeholder="Share your thoughts..."
                className="w-full resize-none px-3.5 py-2 rounded-xl border border-[#E5E5E1] bg-[#F7F7F4] text-sm text-[#191A18] focus:outline-none focus:border-[#3457D5]"
              />
              {(expanded || body.trim().length > 0) && (
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs text-[#777A76] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isAnonymous}
                      onChange={(e) => setIsAnonymous(e.target.checked)}
                    />
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Reply anonymously</span>
                  </label>
                  <Button type="submit" size="sm" disabled={!body.trim() || submitting}>
                    {submitting ? 'Replying...' : 'Reply'}
                  </Button>
                </div>
              )}
            </form>
          </Card>

          {/* Connected Discussion Thread */}
          <Card className="p-5 space-y-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#191A18] border-b border-[#E5E5E1] pb-3">
              <MessageCircle className="w-4 h-4 text-[#3457D5]" />
              <span>Discussion ({comments.length})</span>
            </div>

            {topLevel.length === 0 ? (
              <div className="py-6 text-center text-sm text-[#777A76]">
                No replies yet. Start the conversation above.
              </div>
            ) : (
              <div className="space-y-5">{topLevel.map((c) => renderComment(c))}</div>
            )}
          </Card>
        </div>
      )}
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
