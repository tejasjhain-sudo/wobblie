import { Router } from 'express';
import { prisma } from '@echo/database';
import { sendMessageSchema } from '@echo/shared';
import { resolveMediaUrl } from '../lib/s3.js';
import { emitToUser } from '../lib/socket.js';
import { requireAuth } from '../middleware/auth.js';

export const connectionsRouter = Router();

connectionsRouter.get('/', requireAuth, async (req, res) => {
  const connections = await prisma.connection.findMany({
    where: {
      OR: [{ requesterId: req.user!.id }, { addresseeId: req.user!.id }],
    },
    include: {
      requester: { include: { profile: { select: { username: true, avatarUrl: true, bio: true } } } },
      addressee: { include: { profile: { select: { username: true, avatarUrl: true, bio: true } } } },
    },
    orderBy: { updatedAt: 'desc' },
  });

  res.json({
    connections: connections.map((c) => {
      const isRequester = c.requesterId === req.user!.id;
      const other = isRequester ? c.addressee : c.requester;
      return {
        id: c.id,
        status: c.status,
        direction: isRequester ? 'OUTGOING' : 'INCOMING',
        user: {
          username: other.profile?.username ?? 'member',
          avatarUrl: other.profile?.avatarUrl ?? null,
          bio: other.profile?.bio ?? '',
        },
        updatedAt: c.updatedAt.toISOString(),
      };
    }),
  });
});

connectionsRouter.post('/request/:username', requireAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });

  if (!target || target.userId === req.user!.id) {
    res.status(400).json({ error: 'Invalid user' });
    return;
  }

  const blocked = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: req.user!.id, blockedId: target.userId },
        { blockerId: target.userId, blockedId: req.user!.id },
      ],
    },
  });
  if (blocked) {
    res.status(403).json({ error: 'Cannot send connection request to this user' });
    return;
  }

  const existing = await prisma.connection.findFirst({
    where: {
      OR: [
        { requesterId: req.user!.id, addresseeId: target.userId },
        { requesterId: target.userId, addresseeId: req.user!.id },
      ],
    },
  });

  if (existing) {
    if (existing.status === 'ACCEPTED') {
      res.status(409).json({ error: 'You are already connected with this user' });
      return;
    }
    if (existing.status === 'PENDING') {
      res.status(409).json({ error: 'A connection request is already pending' });
      return;
    }
  }

  const connection = await prisma.connection.upsert({
    where: {
      requesterId_addresseeId: { requesterId: req.user!.id, addresseeId: target.userId },
    },
    update: { status: 'PENDING' },
    create: { requesterId: req.user!.id, addresseeId: target.userId, status: 'PENDING' },
  });

  await prisma.notification.create({
    data: {
      userId: target.userId,
      type: 'CONNECTION_REQUEST',
      title: 'Connection request',
      body: `@${req.user!.username || 'Someone'} sent you a connection request.`,
      linkUrl: '/messages',
    },
  });

  res.status(201).json({ connection });
});

connectionsRouter.post('/:id/respond', requireAuth, async (req, res) => {
  const action = req.body?.action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED';
  const connection = await prisma.connection.findUnique({ where: { id: String(req.params.id) } });

  if (!connection || connection.addresseeId !== req.user!.id) {
    res.status(404).json({ error: 'Connection request not found' });
    return;
  }

  const updated = await prisma.connection.update({
    where: { id: connection.id },
    data: { status: action },
  });

  if (action === 'ACCEPTED') {
    await prisma.notification.create({
      data: {
        userId: connection.requesterId,
        type: 'CONNECTION_ACCEPTED',
        title: 'Connection accepted',
        body: `@${req.user!.username || 'Someone'} accepted your connection request.`,
        linkUrl: '/messages',
      },
    });
  }

  res.json({ connection: updated });
});

connectionsRouter.get('/conversations', requireAuth, async (req, res) => {
  const memberships = await prisma.conversationMember.findMany({
    where: { userId: req.user!.id },
    include: {
      conversation: {
        include: {
          members: {
            where: { userId: { not: req.user!.id } },
            include: { user: { include: { profile: { select: { username: true, avatarUrl: true } } } } },
          },
          messages: {
            take: 1,
            orderBy: { createdAt: 'desc' },
          },
        },
      },
    },
    orderBy: { conversation: { updatedAt: 'desc' } },
  });

  const formatted = await Promise.all(
    memberships.map(async (m) => {
      const other = m.conversation.members[0]?.user.profile;
      const lastMessage = m.conversation.messages[0];
      const unread = lastMessage
        ? lastMessage.createdAt > m.lastReadAt && lastMessage.senderId !== req.user!.id
        : false;
      return {
        id: m.conversationId,
        participant: {
          username: other?.username ?? 'member',
          avatarUrl: await resolveMediaUrl(other?.avatarUrl),
        },
        lastMessage: lastMessage
          ? { body: lastMessage.body, createdAt: lastMessage.createdAt.toISOString() }
          : null,
        unread,
      };
    })
  );

  res.json({ conversations: formatted });
});

connectionsRouter.post('/conversations/:username', requireAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    include: { user: { include: { settings: true } } },
  });

  if (!target || target.userId === req.user!.id) {
    res.status(400).json({ error: 'Invalid user' });
    return;
  }

  const blocked = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: target.userId, blockedId: req.user!.id },
        { blockerId: req.user!.id, blockedId: target.userId },
      ],
    },
  });
  if (blocked) {
    res.status(403).json({ error: 'Messaging is unavailable with this user' });
    return;
  }

  const policy = target.user.settings?.allowDirectMessages ?? 'CONNECTIONS_ONLY';
  if (policy === 'NOBODY') {
    res.status(403).json({ error: 'This user has disabled direct messages' });
    return;
  }

  if (policy === 'CONNECTIONS_ONLY') {
    const connected = await prisma.connection.findFirst({
      where: {
        status: 'ACCEPTED',
        OR: [
          { requesterId: req.user!.id, addresseeId: target.userId },
          { requesterId: target.userId, addresseeId: req.user!.id },
        ],
      },
    });
    if (!connected) {
      res.status(403).json({ error: 'Only accepted connections can message this user' });
      return;
    }
  }

  const existing = await prisma.conversation.findFirst({
    where: {
      AND: [
        { members: { some: { userId: req.user!.id } } },
        { members: { some: { userId: target.userId } } },
      ],
    },
  });

  if (existing) {
    res.json({ conversationId: existing.id });
    return;
  }

  const conversation = await prisma.conversation.create({
    data: {
      members: {
        create: [{ userId: req.user!.id }, { userId: target.userId }],
      },
    },
  });

  res.status(201).json({ conversationId: conversation.id });
});

function aggregateReactions(
  reactions: Array<{ emoji: string; userId: string }>,
  currentUserId: string
) {
  const map = new Map<string, { emoji: string; count: number; reactedByMe: boolean }>();
  for (const r of reactions) {
    const existing = map.get(r.emoji);
    if (existing) {
      existing.count += 1;
      if (r.userId === currentUserId) existing.reactedByMe = true;
    } else {
      map.set(r.emoji, {
        emoji: r.emoji,
        count: 1,
        reactedByMe: r.userId === currentUserId,
      });
    }
  }
  return Array.from(map.values());
}

async function formatMessageDTO(m: any, currentUserId: string) {
  const resolvedAttachment = m.deletedAt ? null : await resolveMediaUrl(m.attachmentUrl);
  return {
    id: m.id,
    body: m.deletedAt ? '' : m.body,
    senderUsername: m.sender?.profile?.username ?? 'member',
    isOwn: m.senderId === currentUserId,
    createdAt: m.createdAt.toISOString(),
    editedAt: m.editedAt ? m.editedAt.toISOString() : null,
    deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
    attachmentUrl: resolvedAttachment,
    attachmentType: m.deletedAt ? null : m.attachmentType ?? null,
    replyTo: m.replyTo
      ? {
          id: m.replyTo.id,
          body: m.replyTo.deletedAt ? 'Message deleted' : m.replyTo.body,
          senderUsername: m.replyTo.sender?.profile?.username ?? 'member',
        }
      : null,
    reactions: aggregateReactions(m.reactions || [], currentUserId),
  };
}

connectionsRouter.get('/conversations/:id/messages', requireAuth, async (req, res) => {
  const convId = String(req.params.id);
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId: convId, userId: req.user!.id } },
  });

  if (!member) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  const messages = await prisma.message.findMany({
    where: { conversationId: convId },
    orderBy: { createdAt: 'asc' },
    include: {
      sender: { include: { profile: { select: { username: true } } } },
      reactions: { select: { emoji: true, userId: true } },
      replyTo: {
        include: { sender: { include: { profile: { select: { username: true } } } } },
      },
    },
  });

  const now = new Date();
  await prisma.conversationMember.update({
    where: { conversationId_userId: { conversationId: convId, userId: req.user!.id } },
    data: { lastReadAt: now },
  });

  const otherMember = await prisma.conversationMember.findFirst({
    where: { conversationId: convId, userId: { not: req.user!.id } },
    select: { userId: true, lastReadAt: true },
  });

  if (otherMember) {
    emitToUser(otherMember.userId, 'message:seen', {
      conversationId: convId,
      lastReadAt: now.toISOString(),
    });
  }

  const formatted = await Promise.all(messages.map((m) => formatMessageDTO(m, req.user!.id)));

  res.json({
    otherLastReadAt: otherMember?.lastReadAt?.toISOString() ?? null,
    messages: formatted,
  });
});

connectionsRouter.post('/conversations/:id/messages', requireAuth, async (req, res) => {
  const rawBody = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  const attachmentUrl =
    typeof req.body?.attachmentUrl === 'string' && req.body.attachmentUrl.trim()
      ? req.body.attachmentUrl.trim()
      : null;
  const attachmentType =
    typeof req.body?.attachmentType === 'string' &&
    ['IMAGE', 'VIDEO', 'GIF', 'AUDIO', 'STICKER'].includes(req.body.attachmentType)
      ? req.body.attachmentType
      : null;
  const replyToId =
    typeof req.body?.replyToId === 'string' && req.body.replyToId.trim()
      ? req.body.replyToId.trim()
      : null;

  if (!rawBody && !attachmentUrl) {
    res.status(400).json({ error: 'Message cannot be empty' });
    return;
  }
  if (rawBody.length > 4000) {
    res.status(400).json({ error: 'Message is too long' });
    return;
  }

  const convId = String(req.params.id);
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId: convId, userId: req.user!.id } },
  });

  if (!member) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  const message = await prisma.message.create({
    data: {
      conversationId: convId,
      senderId: req.user!.id,
      body: rawBody,
      attachmentUrl,
      attachmentType,
      replyToId,
    },
    include: {
      sender: { include: { profile: { select: { username: true } } } },
      reactions: { select: { emoji: true, userId: true } },
      replyTo: {
        include: { sender: { include: { profile: { select: { username: true } } } } },
      },
    },
  });

  await prisma.conversation.update({
    where: { id: convId },
    data: { updatedAt: new Date() },
  });

  const otherMember = await prisma.conversationMember.findFirst({
    where: { conversationId: convId, userId: { not: req.user!.id } },
    select: { userId: true },
  });

  if (otherMember) {
    const otherDto = await formatMessageDTO(message, otherMember.userId);
    emitToUser(otherMember.userId, 'message:new', {
      conversationId: convId,
      message: otherDto,
    });
  }

  const ownDto = await formatMessageDTO(message, req.user!.id);
  res.status(201).json({ message: ownDto });
});

connectionsRouter.post('/messages/:messageId/reactions', requireAuth, async (req, res) => {
  const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji.trim() : '';
  if (!emoji || emoji.length > 16) {
    res.status(400).json({ error: 'Invalid emoji' });
    return;
  }

  const message = await prisma.message.findUnique({
    where: { id: String(req.params.messageId) },
    select: { id: true, conversationId: true },
  });
  if (!message) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }

  const member = await prisma.conversationMember.findUnique({
    where: {
      conversationId_userId: { conversationId: message.conversationId, userId: req.user!.id },
    },
  });
  if (!member) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  const existing = await prisma.messageReaction.findUnique({
    where: {
      messageId_userId_emoji: {
        messageId: message.id,
        userId: req.user!.id,
        emoji,
      },
    },
  });

  if (existing) {
    await prisma.messageReaction.delete({ where: { id: existing.id } });
  } else {
    await prisma.messageReaction.create({
      data: { messageId: message.id, userId: req.user!.id, emoji },
    });
  }

  const allReactions = await prisma.messageReaction.findMany({
    where: { messageId: message.id },
    select: { emoji: true, userId: true },
  });

  const members = await prisma.conversationMember.findMany({
    where: { conversationId: message.conversationId },
    select: { userId: true },
  });

  for (const m of members) {
    emitToUser(m.userId, 'message:reaction', {
      conversationId: message.conversationId,
      messageId: message.id,
      reactions: aggregateReactions(allReactions, m.userId),
    });
  }

  res.json({ reactions: aggregateReactions(allReactions, req.user!.id) });
});

connectionsRouter.patch('/messages/:messageId', requireAuth, async (req, res) => {
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  if (!body || body.length > 4000) {
    res.status(400).json({ error: 'Invalid message body' });
    return;
  }

  const message = await prisma.message.findUnique({
    where: { id: String(req.params.messageId) },
  });
  if (!message || message.senderId !== req.user!.id || message.deletedAt) {
    res.status(403).json({ error: 'Cannot edit this message' });
    return;
  }

  const updated = await prisma.message.update({
    where: { id: message.id },
    data: { body, editedAt: new Date() },
  });

  const members = await prisma.conversationMember.findMany({
    where: { conversationId: message.conversationId },
    select: { userId: true },
  });

  for (const m of members) {
    emitToUser(m.userId, 'message:updated', {
      conversationId: message.conversationId,
      messageId: message.id,
      body: updated.body,
      editedAt: updated.editedAt?.toISOString() ?? null,
    });
  }

  res.json({ ok: true, body: updated.body, editedAt: updated.editedAt?.toISOString() ?? null });
});

connectionsRouter.delete('/messages/:messageId', requireAuth, async (req, res) => {
  const message = await prisma.message.findUnique({
    where: { id: String(req.params.messageId) },
  });
  if (!message || message.senderId !== req.user!.id) {
    res.status(403).json({ error: 'Cannot delete this message' });
    return;
  }

  const deletedAt = new Date();
  await prisma.message.update({
    where: { id: message.id },
    data: { deletedAt, body: '', attachmentUrl: null, attachmentType: null },
  });

  const members = await prisma.conversationMember.findMany({
    where: { conversationId: message.conversationId },
    select: { userId: true },
  });

  for (const m of members) {
    emitToUser(m.userId, 'message:deleted', {
      conversationId: message.conversationId,
      messageId: message.id,
      deletedAt: deletedAt.toISOString(),
    });
  }

  res.json({ ok: true });
});

connectionsRouter.get('/gifs', requireAuth, async (req, res) => {
  const giphyKey = process.env.GIPHY_API_KEY;
  const tenorKey = process.env.TENOR_API_KEY;
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  if (giphyKey) {
    try {
      const endpoint = q
        ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(giphyKey)}&q=${encodeURIComponent(q)}&limit=24&rating=pg-13`
        : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(giphyKey)}&limit=24&rating=pg-13`;
      const resp = await fetch(endpoint);
      const data: any = await resp.json();
      const gifs = (data.data || []).map((g: any) => ({
        id: g.id,
        title: g.title || 'GIF',
        previewUrl: g.images?.fixed_width_small?.url || g.images?.fixed_width?.url,
        url: g.images?.fixed_width?.url || g.images?.original?.url,
      }));
      res.json({ configured: true, provider: 'GIPHY', gifs });
      return;
    } catch {
      res.status(502).json({ error: 'Failed to fetch GIFs' });
      return;
    }
  }

  if (tenorKey) {
    try {
      const endpoint = q
        ? `https://tenor.googleapis.com/v2/search?key=${encodeURIComponent(tenorKey)}&q=${encodeURIComponent(q)}&limit=24`
        : `https://tenor.googleapis.com/v2/featured?key=${encodeURIComponent(tenorKey)}&limit=24`;
      const resp = await fetch(endpoint);
      const data: any = await resp.json();
      const gifs = (data.results || []).map((g: any) => ({
        id: g.id,
        title: g.content_description || 'GIF',
        previewUrl: g.media_formats?.tinygif?.url || g.media_formats?.gif?.url,
        url: g.media_formats?.gif?.url,
      }));
      res.json({ configured: true, provider: 'Tenor', gifs });
      return;
    } catch {
      res.status(502).json({ error: 'Failed to fetch GIFs' });
      return;
    }
  }

  res.json({ configured: false, provider: null, gifs: [] });
});

connectionsRouter.post('/groups', requireAuth, async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const memberUsernames = Array.isArray(req.body?.memberUsernames)
    ? req.body.memberUsernames.map((u: unknown) => String(u).toLowerCase())
    : [];

  if (!name || name.length > 80) {
    res.status(400).json({ error: 'Group name is required (max 80 chars)' });
    return;
  }

  const profiles = await prisma.profile.findMany({
    where: { username: { in: memberUsernames } },
    select: { userId: true },
  });

  const memberIds = Array.from(new Set(profiles.map((p) => p.userId).filter((id) => id !== req.user!.id)));
  const group = await prisma.conversation.create({
    data: {
      isGroup: true,
      name,
      description: description || null,
      members: {
        create: [
          { userId: req.user!.id, role: 'OWNER' },
          ...memberIds.map((userId) => ({ userId, role: 'MEMBER' })),
        ],
      },
    },
  });

  res.status(201).json({ conversationId: group.id });
});

connectionsRouter.patch('/conversations/:id/settings', requireAuth, async (req, res) => {
  const convId = String(req.params.id);
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId: convId, userId: req.user!.id } },
  });
  if (!member) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  const convUpdates: any = {};
  if (typeof req.body?.theme === 'string') convUpdates.theme = req.body.theme;
  if (req.body?.disappearingTtlSeconds === null || typeof req.body?.disappearingTtlSeconds === 'number') {
    convUpdates.disappearingTtlSeconds = req.body.disappearingTtlSeconds;
  }
  if (Object.keys(convUpdates).length > 0) {
    await prisma.conversation.update({ where: { id: convId }, data: convUpdates });
  }

  const memberUpdates: any = {};
  if (typeof req.body?.pinned === 'boolean') memberUpdates.pinned = req.body.pinned;
  if (typeof req.body?.archived === 'boolean') memberUpdates.archived = req.body.archived;
  if (Object.keys(memberUpdates).length > 0) {
    await prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId: convId, userId: req.user!.id } },
      data: memberUpdates,
    });
  }

  res.json({ ok: true });
});

connectionsRouter.post('/messages/:messageId/pin', requireAuth, async (req, res) => {
  const msg = await prisma.message.findUnique({ where: { id: String(req.params.messageId) } });
  if (!msg) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId: msg.conversationId, userId: req.user!.id } },
  });
  if (!member) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  const updated = await prisma.message.update({
    where: { id: msg.id },
    data: { isPinned: !msg.isPinned },
  });
  const members = await prisma.conversationMember.findMany({
    where: { conversationId: msg.conversationId },
    select: { userId: true },
  });
  for (const m of members) {
    emitToUser(m.userId, 'message:pinned', {
      conversationId: msg.conversationId,
      messageId: msg.id,
      isPinned: updated.isPinned,
    });
  }
  res.json({ isPinned: updated.isPinned });
});

connectionsRouter.post('/messages/:messageId/forward', requireAuth, async (req, res) => {
  const targetConversationId = String(req.body?.targetConversationId || '');
  const orig = await prisma.message.findUnique({ where: { id: String(req.params.messageId) } });
  if (!orig || orig.deletedAt) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }
  const targetMember = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId: targetConversationId, userId: req.user!.id } },
  });
  if (!targetMember) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  const forwarded = await prisma.message.create({
    data: {
      conversationId: targetConversationId,
      senderId: req.user!.id,
      body: orig.body,
      attachmentUrl: orig.attachmentUrl,
      attachmentType: orig.attachmentType,
      forwardedFromId: orig.id,
    },
    include: {
      sender: { include: { profile: { select: { username: true } } } },
      reactions: { select: { emoji: true, userId: true } },
    },
  });
  const members = await prisma.conversationMember.findMany({
    where: { conversationId: targetConversationId, userId: { not: req.user!.id } },
    select: { userId: true },
  });
  for (const m of members) {
    const dto = await formatMessageDTO(forwarded, m.userId);
    emitToUser(m.userId, 'message:new', { conversationId: targetConversationId, message: dto });
  }
  res.status(201).json({ message: await formatMessageDTO(forwarded, req.user!.id) });
});

connectionsRouter.post('/messages/:messageId/vote', requireAuth, async (req, res) => {
  const optionId = String(req.body?.optionId || '');
  const msg = await prisma.message.findUnique({ where: { id: String(req.params.messageId) } });
  if (!msg || !msg.pollOptions) {
    res.status(404).json({ error: 'Poll not found' });
    return;
  }
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId: msg.conversationId, userId: req.user!.id } },
  });
  if (!member) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  const poll: any = msg.pollOptions;
  const options = (poll.options || []).map((opt: any) => {
    const votes: string[] = Array.isArray(opt.votes) ? opt.votes : [];
    if (opt.id === optionId) {
      const hasVoted = votes.includes(req.user!.id);
      return {
        ...opt,
        votes: hasVoted ? votes.filter((id) => id !== req.user!.id) : [...votes, req.user!.id],
      };
    }
    return poll.multiple ? opt : { ...opt, votes: votes.filter((id) => id !== req.user!.id) };
  });
  const updatedPoll = { ...poll, options };
  await prisma.message.update({ where: { id: msg.id }, data: { pollOptions: updatedPoll } });
  const members = await prisma.conversationMember.findMany({
    where: { conversationId: msg.conversationId },
    select: { userId: true },
  });
  for (const m of members) {
    emitToUser(m.userId, 'message:poll', {
      conversationId: msg.conversationId,
      messageId: msg.id,
      pollOptions: updatedPoll,
    });
  }
  res.json({ pollOptions: updatedPoll });
});

connectionsRouter.delete('/:username', requireAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  await prisma.connection.deleteMany({
    where: {
      OR: [
        { requesterId: req.user!.id, addresseeId: target.userId },
        { requesterId: target.userId, addresseeId: req.user!.id },
      ],
    },
  });
  res.json({ ok: true });
});
