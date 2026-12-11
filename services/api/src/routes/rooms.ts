import { Router } from 'express';
import { prisma } from '@echo/database';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { resolveMediaUrl } from '../lib/s3.js';
import { getIO } from '../lib/socket.js';
import { notifyMentionedUsers } from '../lib/mentions.js';

export const roomsRouter = Router();

roomsRouter.get('/', optionalAuth, async (req, res) => {
  const filter = String(req.query.filter || 'trending').toLowerCase();
  const category = req.query.category ? String(req.query.category) : undefined;
  const q = req.query.q ? String(req.query.q).trim() : undefined;

  const where: any = {
    isClosed: false,
    ...(category && category !== 'All' ? { category } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
            { category: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  if (filter === 'my_rooms' && req.user) {
    where.members = { some: { userId: req.user.id } };
  } else if (filter === 'following' && req.user) {
    where.follows = { some: { userId: req.user.id } };
  } else {
    where.visibility = 'PUBLIC';
  }

  const rooms = await prisma.room.findMany({
    where,
    orderBy: [{ members: { _count: 'desc' } }, { createdAt: 'desc' }],
    take: 30,
    include: {
      owner: { include: { profile: { select: { username: true, avatarUrl: true } } } },
      _count: { select: { members: true, messages: true, follows: true } },
    },
  });

  res.json({
    rooms: await Promise.all(
      rooms.map(async (r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        category: r.category,
        tagline: r.tagline,
        iconUrl: await resolveMediaUrl(r.iconUrl),
        bannerUrl: await resolveMediaUrl(r.bannerUrl),
        accentColor: r.accentColor,
        visibility: r.visibility,
        allowAnonymous: r.allowAnonymous,
        membersCount: r._count.members,
        messagesCount: r._count.messages,
        ownerUsername: r.owner.profile?.username || 'member',
        ownerAvatarUrl: await resolveMediaUrl(r.owner.profile?.avatarUrl),
        createdAt: r.createdAt.toISOString(),
      }))
    ),
  });
});

roomsRouter.post('/', requireAuth, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const description = String(req.body?.description || '').trim();
  const category = String(req.body?.category || 'Technology').trim();
  const visibility = String(req.body?.visibility || 'PUBLIC').toUpperCase();
  const allowAnonymous = Boolean(req.body?.allowAnonymous);
  const rules = req.body?.rules ? String(req.body.rules).trim() : null;

  if (name.length < 3 || description.length < 5) {
    res.status(400).json({ error: 'Room name and description are required' });
    return;
  }

  const room = await prisma.room.create({
    data: {
      name,
      description,
      category,
      visibility: ['PUBLIC', 'PRIVATE', 'INVITE_ONLY'].includes(visibility) ? visibility : 'PUBLIC',
      allowAnonymous,
      rules,
      ownerId: req.user!.id,
      members: {
        create: { userId: req.user!.id, role: 'OWNER' },
      },
    },
  });

  res.status(201).json({ room });
});

roomsRouter.patch('/:id', requireAuth, async (req, res) => {
  const id = String(req.params.id);
  const existing = await prisma.room.findUnique({ where: { id } });
  if (!existing || existing.isClosed) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }
  if (existing.ownerId !== req.user!.id) {
    res.status(403).json({ error: 'Only the room owner can update server settings' });
    return;
  }

  const data: any = {};
  if (req.body?.name !== undefined) data.name = String(req.body.name).trim();
  if (req.body?.description !== undefined) data.description = String(req.body.description).trim();
  if (req.body?.category !== undefined) data.category = String(req.body.category).trim();
  if (req.body?.tagline !== undefined) data.tagline = req.body.tagline ? String(req.body.tagline).trim() : null;
  if (req.body?.accentColor !== undefined) data.accentColor = String(req.body.accentColor).trim();
  if (req.body?.rules !== undefined) data.rules = req.body.rules ? String(req.body.rules).trim() : null;
  if (req.body?.welcomeMessage !== undefined) data.welcomeMessage = req.body.welcomeMessage ? String(req.body.welcomeMessage).trim() : null;
  if (req.body?.iconUrl !== undefined) data.iconUrl = req.body.iconUrl ? String(req.body.iconUrl) : null;
  if (req.body?.bannerUrl !== undefined) data.bannerUrl = req.body.bannerUrl ? String(req.body.bannerUrl) : null;
  if (req.body?.allowAnonymous !== undefined) data.allowAnonymous = Boolean(req.body.allowAnonymous);

  const updated = await prisma.room.update({ where: { id }, data });
  res.json({ room: updated });
});

roomsRouter.get('/:id', optionalAuth, async (req, res) => {
  const id = String(req.params.id);
  const room = await prisma.room.findUnique({
    where: { id },
    include: {
      members: {
        take: 50,
        include: { user: { include: { profile: { select: { username: true, avatarUrl: true } } } } },
      },
      _count: { select: { members: true, messages: true, follows: true } },
    },
  });

  if (!room || room.isClosed) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }

  const isMember = req.user ? room.members.some((m) => m.userId === req.user!.id) : false;
  const isFollowing = req.user
    ? Boolean(
        await prisma.roomFollow.findUnique({
          where: { roomId_userId: { roomId: id, userId: req.user.id } },
        })
      )
    : false;

  res.json({
    room: {
      id: room.id,
      name: room.name,
      description: room.description,
      category: room.category,
      tagline: room.tagline,
      iconUrl: await resolveMediaUrl(room.iconUrl),
      bannerUrl: await resolveMediaUrl(room.bannerUrl),
      accentColor: room.accentColor,
      welcomeMessage: room.welcomeMessage,
      visibility: room.visibility,
      allowAnonymous: room.allowAnonymous,
      rules: room.rules,
      isOwner: req.user ? room.ownerId === req.user.id : false,
      membersCount: room._count.members,
      messagesCount: room._count.messages,
      isMember,
      isFollowing,
      members: await Promise.all(
        room.members.map(async (m) => ({
          username: m.user.profile?.username || 'member',
          avatarUrl: await resolveMediaUrl(m.user.profile?.avatarUrl),
          role: m.role,
        }))
      ),
    },
  });
});

roomsRouter.post('/:id/join', requireAuth, async (req, res) => {
  const roomId = String(req.params.id);
  await prisma.roomMember.upsert({
    where: { roomId_userId: { roomId, userId: req.user!.id } },
    update: {},
    create: { roomId, userId: req.user!.id, role: 'MEMBER' },
  });
  res.json({ ok: true });
});

roomsRouter.post('/:id/leave', requireAuth, async (req, res) => {
  const roomId = String(req.params.id);
  await prisma.roomMember.deleteMany({
    where: { roomId, userId: req.user!.id, role: { not: 'OWNER' } },
  });
  res.json({ ok: true });
});

roomsRouter.post('/:id/follow', requireAuth, async (req, res) => {
  const roomId = String(req.params.id);
  await prisma.roomFollow.upsert({
    where: { roomId_userId: { roomId, userId: req.user!.id } },
    update: {},
    create: { roomId, userId: req.user!.id },
  });
  res.json({ ok: true });
});

roomsRouter.delete('/:id/follow', requireAuth, async (req, res) => {
  const roomId = String(req.params.id);
  await prisma.roomFollow.deleteMany({ where: { roomId, userId: req.user!.id } });
  res.json({ ok: true });
});


async function resolveChannelPermission(roomId: string, channel: string, userId?: string) {
  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room) return { room: null, role: "VISITOR", canView: false, canSend: false, canUpload: false, canReact: false, canPin: false, canManage: false, isBanned: false, mutedUntil: null as Date | null };
  let role = "MEMBER";
  let isBanned = false;
  let mutedUntil: Date | null = null;
  if (userId && room.ownerId === userId) {
    role = "OWNER";
  } else if (userId) {
    const m = await prisma.roomMember.findUnique({ where: { roomId_userId: { roomId, userId } } });
    if (m) {
      role = m.role;
      isBanned = m.isBanned;
      mutedUntil = m.mutedUntil;
    }
  }
  if (role === "OWNER") {
    return { room, role, canView: true, canSend: true, canUpload: true, canReact: true, canPin: true, canManage: true, isBanned: false, mutedUntil: null };
  }
  const override = await prisma.roomChannelPermission.findUnique({
    where: { roomId_channel_role: { roomId, channel, role } },
  });
  if (override) {
    return { room, role, canView: override.canView, canSend: override.canSend, canUpload: override.canUpload, canReact: override.canReact, canPin: override.canPin, canManage: override.canManage, isBanned, mutedUntil };
  }
  const isAnnounce = channel === "announcements";
  return {
    room,
    role,
    canView: true,
    canSend: !isAnnounce,
    canUpload: !isAnnounce,
    canReact: true,
    canPin: false,
    canManage: false,
    isBanned,
    mutedUntil,
  };
}

roomsRouter.get('/:id/messages', optionalAuth, async (req, res) => {
  const roomId = String(req.params.id);
  const channel = String(req.query.channel || 'general').trim().toLowerCase() || 'general';
  const perm = await resolveChannelPermission(roomId, channel, req.user?.id);
  if (!perm.canView || perm.isBanned) {
    res.status(403).json({ error: 'You do not have permission to view this channel' });
    return;
  }
  const messages = await prisma.roomMessage.findMany({
    where: { roomId, channel, isRemoved: false },
    orderBy: { createdAt: 'asc' },
    take: 80,
    include: {
      author: { include: { profile: { select: { username: true, avatarUrl: true } } } },
      reactions: true,
    },
  });

  res.json({
    messages: await Promise.all(
      messages.map(async (m) => ({
        id: m.id,
        channel: m.channel,
        body: m.body,
        mediaUrl: m.mediaUrl ? await resolveMediaUrl(m.mediaUrl) : null,
        isAnonymous: m.isAnonymous,
        authorId: m.isAnonymous ? null : m.authorId,
        authorUsername: m.isAnonymous ? m.anonymousAlias || 'Anonymous' : m.author.profile?.username || 'member',
        authorAvatarUrl: m.isAnonymous ? null : await resolveMediaUrl(m.author.profile?.avatarUrl),
        replyToId: m.replyToId,
        isPinned: m.isPinned,
        reactionsCount: m.reactions.length,
        createdAt: m.createdAt.toISOString(),
      }))
    ),
  });
});

roomsRouter.post('/:id/messages', requireAuth, async (req, res) => {
  const roomId = String(req.params.id);
  const channel = String(req.body?.channel || 'general').trim().toLowerCase() || 'general';
  const body = String(req.body?.body || '').trim();
  const mediaUrl = typeof req.body?.mediaUrl === 'string' && req.body.mediaUrl.trim() ? req.body.mediaUrl.trim() : null;
  const isAnonymous = Boolean(req.body?.isAnonymous);
  if (!body && !mediaUrl) {
    res.status(400).json({ error: 'Message body or media is required' });
    return;
  }

  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room || room.isClosed) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }

  const perm = await resolveChannelPermission(roomId, channel, req.user!.id);
  if (perm.isBanned) {
    res.status(403).json({ error: 'You are banned from this room' });
    return;
  }
  if (perm.mutedUntil && perm.mutedUntil > new Date()) {
    res.status(403).json({ error: `You are timed out until ${perm.mutedUntil.toLocaleTimeString()}` });
    return;
  }
  if (!perm.canSend) {
    res.status(403).json({ error: 'You do not have permission to send messages in this channel' });
    return;
  }

  const useAnon = room.allowAnonymous && isAnonymous;
  const msg = await prisma.roomMessage.create({
    data: {
      roomId,
      channel,
      authorId: req.user!.id,
      isAnonymous: useAnon,
      anonymousAlias: useAnon ? 'Anonymous Member' : null,
      body,
      mediaUrl,
      replyToId: req.body?.replyToId ? String(req.body.replyToId) : null,
    },
    include: {
      author: { include: { profile: { select: { username: true, avatarUrl: true } } } },
    },
  });

  const payload = {
    id: msg.id,
    channel: msg.channel,
    body: msg.body,
    mediaUrl: msg.mediaUrl ? await resolveMediaUrl(msg.mediaUrl) : null,
    isAnonymous: msg.isAnonymous,
    authorUsername: msg.isAnonymous ? msg.anonymousAlias || 'Anonymous' : msg.author.profile?.username || 'member',
    authorAvatarUrl: msg.isAnonymous ? null : await resolveMediaUrl(msg.author.profile?.avatarUrl),
    replyToId: msg.replyToId,
    isPinned: msg.isPinned,
    reactionsCount: 0,
    createdAt: msg.createdAt.toISOString(),
  };

  getIO()?.to(`room:${roomId}`).emit('room:message', payload);

  notifyMentionedUsers({
    actorId: req.user!.id,
    actorUsername: msg.author.profile?.username || 'member',
    text: body,
    title: `mentioned you in ${room.name}`,
    linkUrl: `/rooms/${roomId}`,
    isAnonymous: useAnon,
  }).catch(() => {});

  res.status(201).json({ message: payload });
});

roomsRouter.delete('/:id/messages/:messageId', requireAuth, async (req, res) => {
  const roomId = String(req.params.id);
  const messageId = String(req.params.messageId);

  const msg = await prisma.roomMessage.findUnique({
    where: { id: messageId },
    include: { room: { select: { ownerId: true } } },
  });
  if (!msg || msg.roomId !== roomId || msg.isRemoved) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }

  const isAuthor = msg.authorId === req.user!.id;
  const isRoomOwner = msg.room.ownerId === req.user!.id;
  let isModerator = false;
  if (!isAuthor && !isRoomOwner) {
    const member = await prisma.roomMember.findUnique({
      where: { roomId_userId: { roomId, userId: req.user!.id } },
      select: { role: true },
    });
    isModerator = member?.role === 'OWNER' || member?.role === 'ADMIN' || member?.role === 'MODERATOR';
  }

  if (!isAuthor && !isRoomOwner && !isModerator) {
    res.status(403).json({ error: 'Not authorized to delete this message' });
    return;
  }

  await prisma.roomMessage.update({
    where: { id: messageId },
    data: { isRemoved: true },
  });

  getIO()?.to(`room:${roomId}`).emit('room:message_deleted', { id: messageId, channel: msg.channel });
  res.json({ ok: true });
});


roomsRouter.get('/:id/channel-permissions', optionalAuth, async (req, res) => {
  const roomId = String(req.params.id);
  const channel = String(req.query.channel || 'general').trim().toLowerCase() || 'general';
  const myPerm = await resolveChannelPermission(roomId, channel, req.user?.id);
  const permissions = await prisma.roomChannelPermission.findMany({ where: { roomId } });
  res.json({ myPermission: myPerm, permissions });
});

roomsRouter.put('/:id/channel-permissions', requireAuth, async (req, res) => {
  const roomId = String(req.params.id);
  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room || room.ownerId !== req.user!.id) {
    res.status(403).json({ error: 'Only the room owner can configure channel permissions' });
    return;
  }
  const channel = String(req.body?.channel || 'general').trim().toLowerCase();
  const role = String(req.body?.role || 'MEMBER').toUpperCase();
  const perm = await prisma.roomChannelPermission.upsert({
    where: { roomId_channel_role: { roomId, channel, role } },
    update: {
      canView: req.body?.canView ?? true,
      canSend: req.body?.canSend ?? true,
      canUpload: req.body?.canUpload ?? true,
      canReact: req.body?.canReact ?? true,
      canPin: req.body?.canPin ?? false,
      canManage: req.body?.canManage ?? false,
    },
    create: {
      roomId,
      channel,
      role,
      canView: req.body?.canView ?? true,
      canSend: req.body?.canSend ?? true,
      canUpload: req.body?.canUpload ?? true,
      canReact: req.body?.canReact ?? true,
      canPin: req.body?.canPin ?? false,
      canManage: req.body?.canManage ?? false,
    },
  });
  res.json({ permission: perm });
});

roomsRouter.post('/:id/members/:userId/moderate', requireAuth, async (req, res) => {
  const roomId = String(req.params.id);
  const targetUserId = String(req.params.userId);
  const action = String(req.body?.action || '').toUpperCase();
  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }
  if (targetUserId === room.ownerId) {
    res.status(403).json({ error: 'Cannot moderate the room owner' });
    return;
  }
  const isOwner = room.ownerId === req.user!.id;
  const actorMember = isOwner
    ? null
    : await prisma.roomMember.findUnique({ where: { roomId_userId: { roomId, userId: req.user!.id } } });
  const isStaff = isOwner || actorMember?.role === 'ADMIN' || actorMember?.role === 'MODERATOR';
  if (!isStaff) {
    res.status(403).json({ error: 'Insufficient permissions' });
    return;
  }
  if (action === 'TIMEOUT') {
    const minutes = Math.max(1, Number(req.body?.minutes || 5));
    const mutedUntil = new Date(Date.now() + minutes * 60 * 1000);
    await prisma.roomMember.updateMany({ where: { roomId, userId: targetUserId }, data: { isMuted: true, mutedUntil } });
  } else if (action === 'KICK') {
    await prisma.roomMember.deleteMany({ where: { roomId, userId: targetUserId } });
  } else if (action === 'BAN') {
    await prisma.roomMember.updateMany({ where: { roomId, userId: targetUserId }, data: { isBanned: true } });
  } else if (action === 'UNBAN' && isOwner) {
    await prisma.roomMember.updateMany({ where: { roomId, userId: targetUserId }, data: { isBanned: false } });
  } else if (action === 'ROLE' && isOwner) {
    const role = String(req.body?.role || 'MEMBER').toUpperCase();
    await prisma.roomMember.updateMany({ where: { roomId, userId: targetUserId }, data: { role } });
  }
  res.json({ ok: true });
});
