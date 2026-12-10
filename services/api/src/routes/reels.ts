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
      author: { include: { profile: { select: { username: true, avatarUrl: true } } } },
      _count: { select: { likes: true } },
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
      hasLiked: req.user ? (r.likes || []).length > 0 : false,
      author: {
        username: r.author.profile?.username ?? 'member',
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

reelsRouter.delete('/:id', requireAuth, async (req, res) => {
  const reel = await prisma.reel.findUnique({ where: { id: String(req.params.id) } });
  if (!reel || reel.authorId !== req.user!.id) {
    res.status(403).json({ error: 'Not authorized' });
    return;
  }
  await prisma.reel.delete({ where: { id: reel.id } });
  res.json({ ok: true });
});
