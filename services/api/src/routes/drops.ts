import { Router } from 'express';
import { prisma } from '@echo/database';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { resolveMediaUrl } from '../lib/s3.js';
import { emitToUser } from '../lib/socket.js';

export const dropsRouter = Router();

const DROP_TYPES = ['TEXT', 'PHOTO', 'VIDEO', 'QUESTION', 'MOOD'] as const;
const AUDIENCES = ['EVERYONE', 'FOLLOWERS', 'CONNECTIONS', 'CLOSE_FRIENDS'] as const;

dropsRouter.get('/', optionalAuth, async (req, res) => {
  const now = new Date();
  const userId = req.user?.id;

  const [drops, blocks, follows, connections, closeFriendOf] = await Promise.all([
    prisma.drop.findMany({
      where: { expiresAt: { gt: now }, archived: false },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: {
        views: userId ? { where: { viewerId: userId }, select: { id: true } } : false,
        reactions: { select: { emoji: true, userId: true } },
      },
    }),
    userId
      ? prisma.block.findMany({
          where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
          select: { blockerId: true, blockedId: true },
        })
      : Promise.resolve([]),
    userId
      ? prisma.follow.findMany({ where: { followerId: userId }, select: { followingId: true } })
      : Promise.resolve([]),
    userId
      ? prisma.connection.findMany({
          where: { status: 'ACCEPTED', OR: [{ requesterId: userId }, { addresseeId: userId }] },
          select: { requesterId: true, addresseeId: true },
        })
      : Promise.resolve([]),
    userId
      ? prisma.closeFriend.findMany({ where: { friendId: userId }, select: { userId: true } })
      : Promise.resolve([]),
  ]);

  const blockedSet = new Set(blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId)));
  const followingSet = new Set(follows.map((f) => f.followingId));
  const connSet = new Set(
    connections.map((c) => (c.requesterId === userId ? c.addresseeId : c.requesterId))
  );
  const closeFriendSet = new Set(closeFriendOf.map((cf) => cf.userId));

  const eligible = drops.filter((d) => {
    if (d.authorId === userId) return true;
    if (blockedSet.has(d.authorId)) return false;
    if (d.audience === 'EVERYONE') return true;
    if (!userId) return false;
    if (d.audience === 'FOLLOWERS') return followingSet.has(d.authorId) || connSet.has(d.authorId);
    if (d.audience === 'CONNECTIONS') return connSet.has(d.authorId);
    if (d.audience === 'CLOSE_FRIENDS') return closeFriendSet.has(d.authorId);
    return false;
  });

  const authorIds = Array.from(new Set(eligible.map((d) => d.authorId)));
  const profiles = await prisma.profile.findMany({
    where: { userId: { in: authorIds } },
    select: { userId: true, username: true, avatarUrl: true },
  });
  const profileMap = new Map<string, { username: string; avatarUrl: string | null }>();
  for (const p of profiles) {
    profileMap.set(p.userId, {
      username: p.username,
      avatarUrl: await resolveMediaUrl(p.avatarUrl),
    });
  }

  const grouped = new Map<string, { author: { username: string; avatarUrl: string | null; isOwn: boolean }; hasUnseen: boolean; drops: any[] }>();

  for (const d of eligible) {
    const author = profileMap.get(d.authorId) || { username: 'member', avatarUrl: null };
    const isOwn = d.authorId === userId;
    const seen = Array.isArray(d.views) && d.views.length > 0;
    const mediaUrls = (
      await Promise.all((d.mediaKeys || []).map((k) => resolveMediaUrl(k)))
    ).filter((u): u is string => Boolean(u));

    const myReaction = userId ? d.reactions.find((r) => r.userId === userId)?.emoji ?? null : null;

    const dto = {
      id: d.id,
      type: d.type,
      body: d.body,
      mood: d.mood,
      style: d.style,
      audience: d.audience,
      mediaUrls,
      expiresAt: d.expiresAt.toISOString(),
      createdAt: d.createdAt.toISOString(),
      seen,
      isOwn,
      reactionsCount: d.reactions.length,
      myReaction,
    };

    const existing = grouped.get(d.authorId);
    if (existing) {
      existing.drops.push(dto);
      if (!seen && !isOwn) existing.hasUnseen = true;
    } else {
      grouped.set(d.authorId, {
        author: { ...author, isOwn },
        hasUnseen: !seen && !isOwn,
        drops: [dto],
      });
    }
  }

  const groups = Array.from(grouped.values()).sort((a, b) => {
    if (a.author.isOwn) return -1;
    if (b.author.isOwn) return 1;
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    return 0;
  });

  res.json({ groups });
});

dropsRouter.post('/', requireAuth, async (req, res) => {
  const type = DROP_TYPES.includes(req.body?.type) ? req.body.type : 'TEXT';
  const audience = AUDIENCES.includes(req.body?.audience) ? req.body.audience : 'EVERYONE';
  const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 300) : '';
  const mood = typeof req.body?.mood === 'string' ? req.body.mood.trim().slice(0, 40) : null;
  const style = typeof req.body?.style === 'string' ? req.body.style.trim().slice(0, 40) : null;
  const mediaKeys = Array.isArray(req.body?.mediaKeys)
    ? req.body.mediaKeys.map((k: unknown) => String(k).trim()).filter(Boolean).slice(0, 5)
    : [];

  if (!body && mediaKeys.length === 0 && !mood) {
    res.status(400).json({ error: 'Drop content cannot be empty' });
    return;
  }

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const drop = await prisma.drop.create({
    data: {
      authorId: req.user!.id,
      type,
      body,
      mood,
      style,
      audience,
      mediaKeys,
      expiresAt,
    },
  });

  res.status(201).json({ drop: { id: drop.id, expiresAt: drop.expiresAt.toISOString() } });
});

dropsRouter.post('/:id/view', requireAuth, async (req, res) => {
  const dropId = String(req.params.id);
  await prisma.dropView.upsert({
    where: { dropId_viewerId: { dropId, viewerId: req.user!.id } },
    update: { viewedAt: new Date() },
    create: { dropId, viewerId: req.user!.id },
  });
  res.json({ ok: true });
});

dropsRouter.post('/:id/react', requireAuth, async (req, res) => {
  const dropId = String(req.params.id);
  const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji.trim().slice(0, 16) : '';
  if (!emoji) {
    res.status(400).json({ error: 'Emoji required' });
    return;
  }

  const drop = await prisma.drop.findUnique({ where: { id: dropId } });
  if (!drop || drop.expiresAt < new Date()) {
    res.status(404).json({ error: 'Drop not found or expired' });
    return;
  }

  const existing = await prisma.dropReaction.findUnique({
    where: { dropId_userId: { dropId, userId: req.user!.id } },
  });

  if (existing && existing.emoji === emoji) {
    await prisma.dropReaction.delete({ where: { id: existing.id } });
    res.json({ myReaction: null });
    return;
  }

  await prisma.dropReaction.upsert({
    where: { dropId_userId: { dropId, userId: req.user!.id } },
    update: { emoji },
    create: { dropId, userId: req.user!.id, emoji },
  });

  if (drop.authorId !== req.user!.id) {
    await prisma.notification.create({
      data: {
        userId: drop.authorId,
        type: 'REACTION',
        title: 'Drop reaction',
        body: `@${req.user!.username ?? 'someone'} reacted ${emoji} to your Drop`,
        linkUrl: '/',
      },
    });
  }

  res.json({ myReaction: emoji });
});

dropsRouter.post('/:id/reply', requireAuth, async (req, res) => {
  const dropId = String(req.params.id);
  const text = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  if (!text || text.length > 1000) {
    res.status(400).json({ error: 'Reply must be between 1 and 1000 characters' });
    return;
  }

  const drop = await prisma.drop.findUnique({ where: { id: dropId } });
  if (!drop || drop.expiresAt < new Date() || drop.authorId === req.user!.id) {
    res.status(400).json({ error: 'Cannot reply to this Drop' });
    return;
  }

  let conversation = await prisma.conversation.findFirst({
    where: {
      isGroup: false,
      AND: [
        { members: { some: { userId: req.user!.id } } },
        { members: { some: { userId: drop.authorId } } },
      ],
    },
  });

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        members: { create: [{ userId: req.user!.id }, { userId: drop.authorId }] },
      },
    });
  }

  const messageBody = `Replied to your Drop: "${drop.body.slice(0, 60)}"\n\n${text}`;
  const message = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      senderId: req.user!.id,
      body: messageBody,
    },
  });

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { updatedAt: new Date() },
  });

  emitToUser(drop.authorId, 'message:new', {
    conversationId: conversation.id,
    message: {
      id: message.id,
      body: message.body,
      senderUsername: req.user!.username ?? 'member',
      isOwn: false,
      createdAt: message.createdAt.toISOString(),
    },
  });

  res.status(201).json({ ok: true, conversationId: conversation.id });
});

dropsRouter.delete('/:id', requireAuth, async (req, res) => {
  const drop = await prisma.drop.findUnique({ where: { id: String(req.params.id) } });
  if (!drop || drop.authorId !== req.user!.id) {
    res.status(403).json({ error: 'Cannot delete this Drop' });
    return;
  }
  await prisma.drop.delete({ where: { id: drop.id } });
  res.json({ ok: true });
});

dropsRouter.get('/archive', requireAuth, async (req, res) => {
  const drops = await prisma.drop.findMany({
    where: { authorId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ drops });
});
