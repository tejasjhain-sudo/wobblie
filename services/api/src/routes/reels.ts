import { Router } from 'express';
import { prisma } from '@echo/database';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { resolveMediaUrl } from '../lib/s3.js';

export const reelsRouter = Router();

reelsRouter.get('/', optionalAuth, async (req, res) => {
  const reels = await prisma.reel.findMany({
    where: { isDraft: false },
    orderBy: { createdAt: 'desc' },
    take: 20,
    include: {
      author: { include: { profile: { select: { username: true, displayName: true, avatarUrl: true } } } },
      _count: { select: { likes: true, comments: true } },
      ...(req.user ? { likes: { where: { userId: req.user.id } } } : {}),
    },
  });

  const formatted = await Promise.all(
    reels.map(async (r) => ({
      id: r.id,
      videoUrl: await resolveMediaUrl(r.videoKey),
      caption: r.caption,
      hashtags: r.hashtags,
      viewsCount: r.viewsCount,
      likesCount: r._count.likes,
      commentsCount: r._count.comments,
      allowComments: r.allowComments,
      hasLiked: req.user ? (r.likes || []).length > 0 : false,
      isOwner: req.user ? r.authorId === req.user.id : false,
      author: {
        username: r.author.profile?.username ?? 'member',
        displayName: r.author.profile?.displayName ?? null,
        avatarUrl: await resolveMediaUrl(r.author.profile?.avatarUrl),
      },
      createdAt: r.createdAt.toISOString(),
    }))
  );

  res.json({ reels: formatted });
});

reelsRouter.post('/', requireAuth, async (req, res) => {
  const videoKey = String(req.body?.videoKey || '');
  const caption = String(req.body?.caption || '').slice(0, 500);
  const hashtags = Array.isArray(req.body?.hashtags)
    ? req.body.hashtags.map((h: any) => String(h).trim().replace(/^#/, '')).filter(Boolean).slice(0, 8)
    : [];
  const isDraft = Boolean(req.body?.isDraft);
  const allowComments = req.body?.allowComments !== false;

  if (!videoKey.startsWith(`uploads/${req.user!.id}/reel/`)) {
    res.status(400).json({ error: 'Valid uploaded video key is required' });
    return;
  }

  const reel = await prisma.reel.create({
    data: {
      authorId: req.user!.id,
      videoKey,
      caption,
      hashtags,
      isDraft,
      allowComments,
    },
  });

  res.status(201).json({ reel });
});

reelsRouter.post('/:id/like', requireAuth, async (req, res) => {
  const reelId = String(req.params.id);
  const existing = await prisma.reelLike.findUnique({
    where: { userId_reelId: { userId: req.user!.id, reelId } },
  });

  if (existing) {
    await prisma.reelLike.delete({
      where: { userId_reelId: { userId: req.user!.id, reelId } },
    });
    res.json({ liked: false });
    return;
  }

  await prisma.reelLike.create({ data: { userId: req.user!.id, reelId } });
  res.json({ liked: true });
});

reelsRouter.post('/:id/view', async (req, res) => {
  const reelId = String(req.params.id);
  await prisma.reel.update({
    where: { id: reelId },
    data: { viewsCount: { increment: 1 } },
  });
  res.json({ ok: true });
});

reelsRouter.patch('/:id', requireAuth, async (req, res) => {
  const reel = await prisma.reel.findUnique({ where: { id: String(req.params.id) } });
  if (!reel) {
    res.status(404).json({ error: 'Reel not found' });
    return;
  }
  if (reel.authorId !== req.user!.id) {
    res.status(403).json({ error: 'Not authorized' });
    return;
  }
  const caption = String(req.body?.caption ?? '').slice(0, 500);
  const updated = await prisma.reel.update({
    where: { id: reel.id },
    data: { caption },
  });
  res.json({ reel: { id: updated.id, caption: updated.caption } });
});

reelsRouter.delete('/:id', requireAuth, async (req, res) => {
  const reel = await prisma.reel.findUnique({ where: { id: String(req.params.id) } });
  if (!reel) {
    res.status(404).json({ error: 'Reel not found' });
    return;
  }
  if (reel.authorId !== req.user!.id) {
    res.status(403).json({ error: 'Not authorized' });
    return;
  }
  await prisma.reel.delete({ where: { id: reel.id } });
  res.json({ ok: true });
});

reelsRouter.delete('/:id/comments/:commentId', requireAuth, async (req, res) => {
  const reelId = String(req.params.id);
  const commentId = String(req.params.commentId);
  const comment = await prisma.reelComment.findUnique({
    where: { id: commentId },
    include: { reel: { select: { authorId: true } } },
  });
  if (!comment || comment.reelId !== reelId) {
    res.status(404).json({ error: 'Comment not found' });
    return;
  }
  if (comment.authorId !== req.user!.id && comment.reel.authorId !== req.user!.id) {
    res.status(403).json({ error: 'Not authorized' });
    return;
  }
  await prisma.reelComment.delete({ where: { id: commentId } });
  res.json({ ok: true });
});

reelsRouter.get('/:id/comments', optionalAuth, async (req, res) => {
  const reelId = String(req.params.id);
  const comments = await prisma.reelComment.findMany({
    where: { reelId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      author: { include: { profile: { select: { username: true, displayName: true, avatarUrl: true } } } },
    },
  });

  res.json({
    comments: await Promise.all(
      comments.map(async (c) => ({
        id: c.id,
        body: c.body,
        createdAt: c.createdAt.toISOString(),
        author: {
          username: c.author.profile?.username ?? 'member',
          displayName: c.author.profile?.displayName ?? null,
          avatarUrl: await resolveMediaUrl(c.author.profile?.avatarUrl),
        },
      }))
    ),
  });
});

reelsRouter.post('/:id/comments', requireAuth, async (req, res) => {
  const reelId = String(req.params.id);
  const body = String(req.body?.body || '').trim().slice(0, 500);
  if (!body) {
    res.status(400).json({ error: 'Comment cannot be empty' });
    return;
  }

  const reel = await prisma.reel.findUnique({ where: { id: reelId } });
  if (!reel) {
    res.status(404).json({ error: 'Reel not found' });
    return;
  }
  if (!reel.allowComments) {
    res.status(403).json({ error: 'Comments are disabled for this reel' });
    return;
  }

  const comment = await prisma.reelComment.create({
    data: { reelId, authorId: req.user!.id, body },
    include: {
      author: { include: { profile: { select: { username: true, displayName: true, avatarUrl: true } } } },
    },
  });

  res.status(201).json({
    comment: {
      id: comment.id,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
      author: {
        username: comment.author.profile?.username ?? 'member',
        displayName: comment.author.profile?.displayName ?? null,
        avatarUrl: await resolveMediaUrl(comment.author.profile?.avatarUrl),
      },
    },
  });
});
