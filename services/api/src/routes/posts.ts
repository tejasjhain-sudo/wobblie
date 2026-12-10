import { Router } from 'express';
import { prisma } from '@echo/database';
import { createPostSchema, createCommentSchema, toPublicAuthorDTO } from '@echo/shared';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { generateAnonymousAlias } from '../lib/crypto.js';
import { scoreForYouPost, applyCreatorDiversity } from '../lib/ranking.js';
import { resolveMediaUrl } from '../lib/s3.js';

export const postsRouter = Router();

export async function formatPost(post: any, currentUserId?: string) {
  const resolvedAvatar = post.isAnonymous
    ? null
    : await resolveMediaUrl(post.author?.profile?.avatarUrl);

  const resolvedMedia = (
    await Promise.all((post.media || []).map((m: any) => resolveMediaUrl(m.url)))
  ).filter((u): u is string => Boolean(u));

  return {
    id: post.id,
    type: post.type,
    title: post.title,
    body: post.body,
    visibility: post.visibility,
    isAnonymous: post.isAnonymous,
    author: toPublicAuthorDTO({
      isAnonymous: post.isAnonymous,
      anonymousAlias: post.anonymousAlias,
      username: post.author?.profile?.username,
      avatarUrl: resolvedAvatar,
    }),
    community: post.community
      ? { id: post.community.id, slug: post.community.slug, name: post.community.name }
      : null,
    topicTags: post.topicTags,
    mediaUrls: resolvedMedia,
    pollOptions: post.poll
      ? post.poll.options.map((opt: any) => ({
          id: opt.id,
          text: opt.text,
          votesCount: opt._count?.votes ?? 0,
          hasVoted: currentUserId
            ? opt.votes?.some((v: any) => v.userId === currentUserId)
            : false,
        }))
      : undefined,
    reactionsCount: post._count?.reactions ?? 0,
    commentsCount: post._count?.comments ?? 0,
    hasReacted: currentUserId
      ? (post.reactions || []).some((r: any) => r.userId === currentUserId)
      : false,
    hasSaved: currentUserId
      ? (post.savedBy || []).some((s: any) => s.userId === currentUserId)
      : false,
    createdAt: post.createdAt.toISOString(),
  };
}

postsRouter.get('/', optionalAuth, async (req, res) => {
  const filter = String(req.query.filter || 'recent');
  const limit = Math.min(Number(req.query.limit) || 20, 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : undefined;
  const communitySlug = req.query.community ? String(req.query.community) : undefined;

  let blockedIds: string[] = [];
  let mutedIds: string[] = [];
  let interestSlugs: string[] = [];
  let joinedCommunityIds: string[] = [];

  if (req.user) {
    const [blocks, mutes, interests, memberships] = await Promise.all([
      prisma.block.findMany({ where: { blockerId: req.user.id }, select: { blockedId: true } }),
      prisma.mute.findMany({ where: { muterId: req.user.id }, select: { mutedId: true } }),
      prisma.userInterest.findMany({
        where: { userId: req.user.id },
        include: { interest: { select: { slug: true } } },
      }),
      prisma.communityMembership.findMany({
        where: { userId: req.user.id },
        select: { communityId: true },
      }),
    ]);
    blockedIds = blocks.map((b) => b.blockedId);
    mutedIds = mutes.map((m) => m.mutedId);
    interestSlugs = interests.map((i) => i.interest.slug);
    joinedCommunityIds = memberships.map((m) => m.communityId);
  }

  const excludedAuthors = [...new Set([...blockedIds, ...mutedIds])];

  let followingIds: string[] | null = null;
  if (filter === 'following' && req.user) {
    const follows = await prisma.follow.findMany({
      where: { followerId: req.user.id },
      select: { followingId: true },
    });
    followingIds = follows.map((f) => f.followingId);
  }

  const posts = await prisma.post.findMany({
    where: {
      isRemoved: false,
      ...(process.env.NODE_ENV === 'production'
        ? {
            NOT: { title: { startsWith: 'QA E2E', mode: 'insensitive' } },
            author: { profile: { username: { not: { startsWith: 'qa_' } } } },
          }
        : {}),
      ...(excludedAuthors.length > 0 ? { authorId: { notIn: excludedAuthors } } : {}),
      ...(followingIds !== null ? { authorId: { in: followingIds }, isAnonymous: false } : {}),
      ...(communitySlug ? { community: { slug: communitySlug } } : { communityId: null }),
      ...(cursor ? { createdAt: { lt: new Date(cursor) } } : {}),
    },
    take: filter === 'relevant' ? 50 : limit,
    orderBy: { createdAt: 'desc' },
    include: {
      author: { include: { profile: { select: { username: true, avatarUrl: true } } } },
      community: { select: { id: true, slug: true, name: true } },
      media: true,
      poll: {
        include: {
          options: {
            include: {
              _count: { select: { votes: true } },
              ...(req.user ? { votes: { where: { userId: req.user.id } } } : {}),
            },
          },
        },
      },
      _count: { select: { reactions: true, comments: true } },
      ...(req.user
        ? {
            reactions: { where: { userId: req.user.id } },
            savedBy: { where: { userId: req.user.id } },
          }
        : {}),
    },
  });

  let result = posts;
  if (filter === 'relevant') {
    const ranked = [...posts].sort((a, b) => {
      const scoreA = scoreForYouPost(
        {
          id: a.id,
          authorId: a.authorId,
          type: a.type,
          topicTags: a.topicTags,
          communityId: a.communityId,
          reactionsCount: a._count.reactions,
          commentsCount: a._count.comments,
          createdAt: a.createdAt,
          hasMedia: (a.media?.length ?? 0) > 0,
        },
        {
          userId: req.user?.id,
          interestSlugs,
          joinedCommunityIds,
          followedAuthorIds: [],
        }
      );
      const scoreB = scoreForYouPost(
        {
          id: b.id,
          authorId: b.authorId,
          type: b.type,
          topicTags: b.topicTags,
          communityId: b.communityId,
          reactionsCount: b._count.reactions,
          commentsCount: b._count.comments,
          createdAt: b.createdAt,
          hasMedia: (b.media?.length ?? 0) > 0,
        },
        {
          userId: req.user?.id,
          interestSlugs,
          joinedCommunityIds,
          followedAuthorIds: [],
        }
      );
      return scoreB - scoreA;
    });
    result = applyCreatorDiversity(ranked, limit);
  }

  res.json({
    posts: await Promise.all(result.map((p) => formatPost(p, req.user?.id))),
    nextCursor: result.length === limit ? result[result.length - 1]?.createdAt.toISOString() : null,
  });
});

postsRouter.post('/', requireAuth, async (req, res) => {
  const parsed = createPostSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid post data' });
    return;
  }

  const data = parsed.data;
  const anonymousAlias = data.isAnonymous ? generateAnonymousAlias() : null;

  const post = await prisma.post.create({
    data: {
      authorId: req.user!.id,
      communityId: data.communityId || null,
      type: data.type,
      title: data.title || null,
      body: data.body,
      topicTags: data.topicTags,
      visibility: data.visibility,
      isAnonymous: data.isAnonymous,
      anonymousAlias,
      ...(data.mediaUrls.length > 0
        ? { media: { create: data.mediaUrls.map((url) => ({ url })) } }
        : {}),
      ...(data.type === 'POLL' && data.pollOptions
        ? {
            poll: {
              create: {
                options: {
                  create: data.pollOptions.map((text) => ({ text })),
                },
              },
            },
          }
        : {}),
    },
    include: {
      author: { include: { profile: { select: { username: true, avatarUrl: true } } } },
      community: { select: { id: true, slug: true, name: true } },
      media: true,
      poll: { include: { options: { include: { _count: { select: { votes: true } } } } } },
      _count: { select: { reactions: true, comments: true } },
    },
  });

  res.status(201).json({ post: await formatPost(post, req.user!.id) });
});

postsRouter.get('/:id', optionalAuth, async (req, res) => {
  const postId = String(req.params.id);
  const post = await prisma.post.findFirst({
    where: { id: postId, isRemoved: false },
    include: {
      author: { include: { profile: { select: { username: true, avatarUrl: true } } } },
      community: { select: { id: true, slug: true, name: true } },
      media: true,
      poll: {
        include: {
          options: {
            include: {
              _count: { select: { votes: true } },
              ...(req.user ? { votes: { where: { userId: req.user.id } } } : {}),
            },
          },
        },
      },
      _count: { select: { reactions: true, comments: true } },
      ...(req.user
        ? {
            reactions: { where: { userId: req.user.id } },
            savedBy: { where: { userId: req.user.id } },
          }
        : {}),
    },
  });

  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }

  const comments = await prisma.comment.findMany({
    where: { postId: post.id, isRemoved: false },
    orderBy: { createdAt: 'asc' },
    include: {
      author: { include: { profile: { select: { username: true, avatarUrl: true } } } },
    },
  });

  const formattedComments = await Promise.all(comments.map(async (c) => ({
    id: c.id,
    postId: c.postId,
    parentId: c.parentId,
    body: c.body,
    isAnonymous: c.isAnonymous,
    isOwn: Boolean(req.user && c.authorId === req.user.id),
    author: toPublicAuthorDTO({
      isAnonymous: c.isAnonymous,
      anonymousAlias: c.anonymousAlias,
      username: c.author.profile?.username,
      avatarUrl: c.isAnonymous ? null : await resolveMediaUrl(c.author.profile?.avatarUrl),
    }),
    createdAt: c.createdAt.toISOString(),
  })));

  res.json({
    post: await formatPost(post, req.user?.id),
    comments: formattedComments,
  });
});

postsRouter.delete('/:id', requireAuth, async (req, res) => {
  const postId = String(req.params.id);
  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }
  const isStaff = req.user!.role === 'ADMIN' || req.user!.role === 'MODERATOR';
  if (post.authorId !== req.user!.id && !isStaff) {
    res.status(403).json({ error: 'You do not have permission to delete this post' });
    return;
  }
  await prisma.post.delete({ where: { id: postId } });
  res.json({ ok: true });
});

postsRouter.delete('/:id/comments/:commentId', requireAuth, async (req, res) => {
  const postId = String(req.params.id);
  const commentId = String(req.params.commentId);
  const comment = await prisma.comment.findUnique({ where: { id: commentId } });
  if (!comment || comment.postId !== postId || comment.isRemoved) {
    res.status(404).json({ error: 'Comment not found' });
    return;
  }
  const isStaff = req.user!.role === 'ADMIN' || req.user!.role === 'MODERATOR';
  if (comment.authorId !== req.user!.id && !isStaff) {
    res.status(403).json({ error: 'You do not have permission to delete this comment' });
    return;
  }
  await prisma.comment.update({
    where: { id: commentId },
    data: { isRemoved: true },
  });
  res.json({ ok: true });
});

postsRouter.post('/:id/react', requireAuth, async (req, res) => {
  const postId = String(req.params.id);
  const existing = await prisma.reaction.findUnique({
    where: { userId_postId: { userId: req.user!.id, postId } },
  });

  if (existing) {
    await prisma.reaction.delete({
      where: { userId_postId: { userId: req.user!.id, postId } },
    });
    res.json({ reacted: false });
    return;
  }

  await prisma.reaction.create({
    data: { userId: req.user!.id, postId },
  });

  const post = await prisma.post.findUnique({ where: { id: postId }, select: { authorId: true } });
  if (post && post.authorId !== req.user!.id) {
    await prisma.notification.create({
      data: {
        userId: post.authorId,
        type: 'REACTION',
        title: 'New reaction',
        body: 'Someone reacted to your post.',
        linkUrl: `/posts/${postId}`,
      },
    });
  }

  res.json({ reacted: true });
});

postsRouter.post('/:id/save', requireAuth, async (req, res) => {
  const postId = String(req.params.id);
  const existing = await prisma.savedPost.findUnique({
    where: { userId_postId: { userId: req.user!.id, postId } },
  });

  if (existing) {
    await prisma.savedPost.delete({
      where: { userId_postId: { userId: req.user!.id, postId } },
    });
    res.json({ saved: false });
    return;
  }

  await prisma.savedPost.create({
    data: { userId: req.user!.id, postId },
  });
  res.json({ saved: true });
});

postsRouter.post('/:id/comments', requireAuth, async (req, res) => {
  const parsed = createCommentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid comment' });
    return;
  }

  const postId = String(req.params.id);
  const post = await prisma.post.findFirst({
    where: { id: postId, isRemoved: false },
    select: { id: true, authorId: true },
  });

  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }

  const comment = await prisma.comment.create({
    data: {
      postId: post.id,
      authorId: req.user!.id,
      parentId: parsed.data.parentId || null,
      body: parsed.data.body,
      isAnonymous: parsed.data.isAnonymous,
      anonymousAlias: parsed.data.isAnonymous ? generateAnonymousAlias() : null,
    },
    include: {
      author: { include: { profile: { select: { username: true, avatarUrl: true } } } },
    },
  });

  if (post.authorId !== req.user!.id) {
    await prisma.notification.create({
      data: {
        userId: post.authorId,
        type: parsed.data.parentId ? 'REPLY' : 'COMMENT',
        title: parsed.data.parentId ? 'New reply' : 'New comment',
        body: 'Someone responded to your discussion.',
        linkUrl: `/posts/${post.id}`,
      },
    });
  }

  res.status(201).json({
    comment: {
      id: comment.id,
      postId: comment.postId,
      parentId: comment.parentId,
      body: comment.body,
      isAnonymous: comment.isAnonymous,
      author: toPublicAuthorDTO({
        isAnonymous: comment.isAnonymous,
        anonymousAlias: comment.anonymousAlias,
        username: comment.author.profile?.username,
        avatarUrl: comment.isAnonymous ? null : await resolveMediaUrl(comment.author.profile?.avatarUrl),
      }),
      createdAt: comment.createdAt.toISOString(),
    },
  });
});

postsRouter.post('/:id/poll/vote', requireAuth, async (req, res) => {
  const optionId = String(req.body?.optionId || '');
  if (!optionId) {
    res.status(400).json({ error: 'optionId is required' });
    return;
  }

  const option = await prisma.pollOption.findUnique({
    where: { id: optionId },
    include: { poll: true },
  });

  if (!option || option.poll.postId !== req.params.id) {
    res.status(404).json({ error: 'Poll option not found' });
    return;
  }

  // Remove any previous vote by this user on this poll
  const pollOptions = await prisma.pollOption.findMany({
    where: { pollId: option.pollId },
    select: { id: true },
  });

  await prisma.pollVote.deleteMany({
    where: {
      userId: req.user!.id,
      pollOptionId: { in: pollOptions.map((o) => o.id) },
    },
  });

  await prisma.pollVote.create({
    data: {
      userId: req.user!.id,
      pollOptionId: optionId,
    },
  });

  res.json({ ok: true });
});
