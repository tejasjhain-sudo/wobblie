import { Router } from 'express';
import crypto from 'node:crypto';
import { prisma } from '@echo/database';
import { requireAuth } from '../middleware/auth.js';
import type { Server as SocketIOServer } from 'socket.io';

export const voiceRouter = Router();

function signVoiceToken(payload: Record<string, unknown>) {
  const secret = process.env.JWT_SECRET || 'echo-voice-secret';
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 300 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

async function getRoomRole(roomId: string, userId: string) {
  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room) return { room: null, isOwner: false, isMod: false, role: 'GUEST' };
  if (room.ownerId === userId) return { room, isOwner: true, isMod: true, role: 'OWNER' };
  const member = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId, userId } },
  });
  const role = member?.role || 'GUEST';
  return { room, isOwner: false, isMod: role === 'MODERATOR', role };
}

async function hydrateChannels(roomId: string) {
  let channels = await prisma.voiceChannel.findMany({
    where: { roomId },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    include: {
      participants: true,
      stageRequests: { where: { status: 'PENDING' } },
    },
  });

  if (channels.length === 0) {
    await prisma.voiceChannel.createMany({
      data: [
        { roomId, name: 'General VC', type: 'VOICE', position: 0 },
        { roomId, name: 'Stage — Community Meeting', type: 'STAGE', position: 1 },
      ],
    });
    channels = await prisma.voiceChannel.findMany({
      where: { roomId },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      include: {
        participants: true,
        stageRequests: { where: { status: 'PENDING' } },
      },
    });
  }

  const userIds = Array.from(
    new Set(
      channels.flatMap((c) => [
        ...c.participants.map((p) => p.userId),
        ...c.stageRequests.map((r) => r.userId),
      ])
    )
  );
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
      })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u]));

  return channels.map((c) => ({
    ...c,
    participants: c.participants.map((p) => ({
      ...p,
      user: userMap.get(p.userId) || { id: p.userId, username: 'member', avatarUrl: null },
    })),
    stageRequests: c.stageRequests.map((r) => ({
      ...r,
      user: userMap.get(r.userId) || { id: r.userId, username: 'member', avatarUrl: null },
    })),
  }));
}

async function emitRoomVoiceUpdate(req: { app: { get: (k: string) => unknown } }, roomId: string) {
  const channels = await hydrateChannels(roomId);
  const io = req.app.get('io') as SocketIOServer | undefined;
  io?.to(`room:${roomId}`).emit('voice:update', { roomId, channels });
  return channels;
}

voiceRouter.get('/rooms/:roomId/voice-channels', requireAuth, async (req, res) => {
  const channels = await hydrateChannels(String(req.params.roomId));
  res.json({ channels });
});

voiceRouter.post('/rooms/:roomId/voice-channels', requireAuth, async (req, res) => {
  const roomId = String(req.params.roomId);
  const { room, isOwner, isMod } = await getRoomRole(roomId, req.user!.id);
  if (!room) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }
  if (!isOwner && !isMod) {
    res.status(403).json({ error: 'Only room owners or moderators can create voice channels' });
    return;
  }

  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ error: 'Channel name is required' });
    return;
  }

  const count = await prisma.voiceChannel.count({ where: { roomId } });
  const channel = await prisma.voiceChannel.create({
    data: {
      roomId,
      name,
      description: req.body?.description ? String(req.body.description) : null,
      type: req.body?.type === 'STAGE' ? 'STAGE' : 'VOICE',
      position: count,
      participantLimit: Math.max(0, Number(req.body?.participantLimit || 0)),
      isPrivate: Boolean(req.body?.isPrivate),
      pushToTalkRequired: Boolean(req.body?.pushToTalkRequired),
      allowSpeak: req.body?.allowSpeak !== false,
      allowVideo: req.body?.allowVideo !== false,
      allowScreenShare: req.body?.allowScreenShare !== false,
      allowedRoles: Array.isArray(req.body?.allowedRoles) ? req.body.allowedRoles.map(String) : [],
      allowedUserIds: Array.isArray(req.body?.allowedUserIds) ? req.body.allowedUserIds.map(String) : [],
    },
  });

  await emitRoomVoiceUpdate(req, roomId);
  res.status(201).json({ channel });
});

voiceRouter.patch('/voice-channels/:channelId', requireAuth, async (req, res) => {
  const channelId = String(req.params.channelId);
  const existing = await prisma.voiceChannel.findUnique({ where: { id: channelId } });
  if (!existing) {
    res.status(404).json({ error: 'Channel not found' });
    return;
  }
  const { isOwner, isMod } = await getRoomRole(existing.roomId, req.user!.id);
  if (!isOwner && !isMod) {
    res.status(403).json({ error: 'Insufficient permissions' });
    return;
  }

  const data: Record<string, unknown> = {};
  if (req.body?.name !== undefined) data.name = String(req.body.name).trim();
  if (req.body?.description !== undefined) data.description = req.body.description ? String(req.body.description) : null;
  if (req.body?.type !== undefined) data.type = req.body.type === 'STAGE' ? 'STAGE' : 'VOICE';
  if (req.body?.participantLimit !== undefined) data.participantLimit = Math.max(0, Number(req.body.participantLimit));
  if (req.body?.isPrivate !== undefined) data.isPrivate = Boolean(req.body.isPrivate);
  if (req.body?.stageActive !== undefined) data.stageActive = Boolean(req.body.stageActive);
  if (req.body?.pushToTalkRequired !== undefined) data.pushToTalkRequired = Boolean(req.body.pushToTalkRequired);
  if (req.body?.allowSpeak !== undefined) data.allowSpeak = Boolean(req.body.allowSpeak);
  if (req.body?.allowVideo !== undefined) data.allowVideo = Boolean(req.body.allowVideo);
  if (req.body?.allowScreenShare !== undefined) data.allowScreenShare = Boolean(req.body.allowScreenShare);

  const channel = await prisma.voiceChannel.update({ where: { id: channelId }, data });
  await emitRoomVoiceUpdate(req, existing.roomId);
  res.json({ channel });
});

voiceRouter.delete('/voice-channels/:channelId', requireAuth, async (req, res) => {
  const channelId = String(req.params.channelId);
  const existing = await prisma.voiceChannel.findUnique({ where: { id: channelId } });
  if (!existing) {
    res.status(404).json({ error: 'Channel not found' });
    return;
  }
  const { isOwner } = await getRoomRole(existing.roomId, req.user!.id);
  if (!isOwner) {
    res.status(403).json({ error: 'Only the room owner can delete voice channels' });
    return;
  }
  await prisma.voiceChannel.delete({ where: { id: channelId } });
  await emitRoomVoiceUpdate(req, existing.roomId);
  res.json({ ok: true });
});

voiceRouter.post('/voice-channels/:channelId/join', requireAuth, async (req, res) => {
  const channelId = String(req.params.channelId);
  const channel = await prisma.voiceChannel.findUnique({
    where: { id: channelId },
    include: { participants: true },
  });
  if (!channel) {
    res.status(404).json({ error: 'Channel not found' });
    return;
  }

  const userId = req.user!.id;
  const { isOwner, isMod, role } = await getRoomRole(channel.roomId, userId);

  if (channel.isPrivate && !isOwner && !isMod) {
    const allowedByRole = channel.allowedRoles.includes(role);
    const allowedByUser = channel.allowedUserIds.includes(userId);
    if (!allowedByRole && !allowedByUser) {
      res.status(403).json({ error: 'You do not have permission to join this private channel' });
      return;
    }
  }

  if (
    channel.participantLimit > 0 &&
    channel.participants.length >= channel.participantLimit &&
    !channel.participants.some((p) => p.userId === userId)
  ) {
    res.status(403).json({ error: 'Voice channel is full' });
    return;
  }

  // Remove user from any other voice channel in this room
  await prisma.voiceParticipant.deleteMany({
    where: { userId, channel: { roomId: channel.roomId }, NOT: { channelId } },
  });

  const participantRole =
    channel.type === 'STAGE' ? (isOwner || isMod ? 'HOST' : 'LISTENER') : 'SPEAKER';
  const canSpeak = channel.type === 'STAGE' ? isOwner || isMod : channel.allowSpeak;

  const participant = await prisma.voiceParticipant.upsert({
    where: { channelId_userId: { channelId, userId } },
    update: { role: participantRole, canSpeak },
    create: {
      channelId,
      userId,
      role: participantRole,
      canSpeak,
      canVideo: channel.allowVideo,
      canScreenShare: channel.allowScreenShare,
    },
  });

  const voiceToken = signVoiceToken({
    sub: userId,
    roomId: channel.roomId,
    channelId,
    role: participantRole,
    canSpeak,
  });

  const channels = await emitRoomVoiceUpdate(req, channel.roomId);
  res.json({
    participant,
    voiceToken,
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    channels,
  });
});

voiceRouter.post('/voice-channels/:channelId/leave', requireAuth, async (req, res) => {
  const channelId = String(req.params.channelId);
  const channel = await prisma.voiceChannel.findUnique({ where: { id: channelId } });
  if (!channel) {
    res.status(404).json({ error: 'Channel not found' });
    return;
  }
  await prisma.voiceParticipant.deleteMany({
    where: { channelId, userId: req.user!.id },
  });
  await prisma.stageRequest.deleteMany({
    where: { channelId, userId: req.user!.id },
  });
  const channels = await emitRoomVoiceUpdate(req, channel.roomId);
  res.json({ ok: true, channels });
});

voiceRouter.patch('/voice-channels/:channelId/state', requireAuth, async (req, res) => {
  const channelId = String(req.params.channelId);
  const channel = await prisma.voiceChannel.findUnique({ where: { id: channelId } });
  if (!channel) {
    res.status(404).json({ error: 'Channel not found' });
    return;
  }
  const existing = await prisma.voiceParticipant.findUnique({
    where: { channelId_userId: { channelId, userId: req.user!.id } },
  });
  if (!existing) {
    res.status(404).json({ error: 'Not connected to channel' });
    return;
  }
  const isMuted = existing.serverMuted ? true : Boolean(req.body?.isMuted ?? existing.isMuted);
  const isDeafened = existing.serverDeafened ? true : Boolean(req.body?.isDeafened ?? existing.isDeafened);

  const participant = await prisma.voiceParticipant.update({
    where: { id: existing.id },
    data: { isMuted, isDeafened },
  });
  await emitRoomVoiceUpdate(req, channel.roomId);
  res.json({ participant });
});

voiceRouter.post('/voice-channels/:channelId/stage/request', requireAuth, async (req, res) => {
  const channelId = String(req.params.channelId);
  const channel = await prisma.voiceChannel.findUnique({ where: { id: channelId } });
  if (!channel || channel.type !== 'STAGE') {
    res.status(404).json({ error: 'Stage channel not found' });
    return;
  }
  const cancel = Boolean(req.body?.cancel);
  if (cancel) {
    await prisma.stageRequest.deleteMany({ where: { channelId, userId: req.user!.id } });
  } else {
    await prisma.stageRequest.upsert({
      where: { channelId_userId: { channelId, userId: req.user!.id } },
      update: { status: 'PENDING' },
      create: { channelId, userId: req.user!.id, status: 'PENDING' },
    });
  }
  const channels = await emitRoomVoiceUpdate(req, channel.roomId);
  res.json({ ok: true, channels });
});

voiceRouter.post('/voice-channels/:channelId/stage/respond', requireAuth, async (req, res) => {
  const channelId = String(req.params.channelId);
  const channel = await prisma.voiceChannel.findUnique({ where: { id: channelId } });
  if (!channel || channel.type !== 'STAGE') {
    res.status(404).json({ error: 'Stage channel not found' });
    return;
  }
  const { isOwner, isMod } = await getRoomRole(channel.roomId, req.user!.id);
  if (!isOwner && !isMod) {
    res.status(403).json({ error: 'Only Stage hosts can manage speakers' });
    return;
  }
  const targetUserId = String(req.body?.userId || '');
  const action = String(req.body?.action || ''); // APPROVE | REJECT | DEMOTE
  if (!targetUserId) {
    res.status(400).json({ error: 'userId is required' });
    return;
  }

  if (action === 'APPROVE') {
    await prisma.stageRequest.updateMany({
      where: { channelId, userId: targetUserId },
      data: { status: 'APPROVED' },
    });
    await prisma.voiceParticipant.updateMany({
      where: { channelId, userId: targetUserId },
      data: { role: 'SPEAKER', canSpeak: true },
    });
  } else if (action === 'REJECT') {
    await prisma.stageRequest.updateMany({
      where: { channelId, userId: targetUserId },
      data: { status: 'REJECTED' },
    });
  } else if (action === 'DEMOTE') {
    await prisma.voiceParticipant.updateMany({
      where: { channelId, userId: targetUserId },
      data: { role: 'LISTENER', canSpeak: false, isMuted: true },
    });
  }

  await prisma.voiceModerationLog.create({
    data: {
      roomId: channel.roomId,
      channelId,
      actorId: req.user!.id,
      targetId: targetUserId,
      action: `STAGE_${action}`,
    },
  });

  const channels = await emitRoomVoiceUpdate(req, channel.roomId);
  res.json({ ok: true, channels });
});

voiceRouter.post('/voice-channels/:channelId/moderate', requireAuth, async (req, res) => {
  const channelId = String(req.params.channelId);
  const channel = await prisma.voiceChannel.findUnique({ where: { id: channelId } });
  if (!channel) {
    res.status(404).json({ error: 'Channel not found' });
    return;
  }
  const { room, isOwner, isMod } = await getRoomRole(channel.roomId, req.user!.id);
  if (!room || (!isOwner && !isMod)) {
    res.status(403).json({ error: 'Insufficient permissions' });
    return;
  }

  const targetUserId = String(req.body?.userId || '');
  const action = String(req.body?.action || '');
  if (!targetUserId || !action) {
    res.status(400).json({ error: 'userId and action are required' });
    return;
  }
  if (targetUserId === room.ownerId && req.user!.id !== room.ownerId) {
    res.status(403).json({ error: 'Cannot moderate the room owner' });
    return;
  }

  if (action === 'SERVER_MUTE') {
    await prisma.voiceParticipant.updateMany({
      where: { channelId, userId: targetUserId },
      data: { serverMuted: true, isMuted: true },
    });
  } else if (action === 'SERVER_UNMUTE') {
    await prisma.voiceParticipant.updateMany({
      where: { channelId, userId: targetUserId },
      data: { serverMuted: false },
    });
  } else if (action === 'SERVER_DEAFEN') {
    await prisma.voiceParticipant.updateMany({
      where: { channelId, userId: targetUserId },
      data: { serverDeafened: true, isDeafened: true },
    });
  } else if (action === 'SERVER_UNDEAFEN') {
    await prisma.voiceParticipant.updateMany({
      where: { channelId, userId: targetUserId },
      data: { serverDeafened: false },
    });
  } else if (action === 'DISCONNECT') {
    await prisma.voiceParticipant.deleteMany({ where: { channelId, userId: targetUserId } });
  } else if (action === 'RESTRICT_SPEAK') {
    await prisma.voiceParticipant.updateMany({
      where: { channelId, userId: targetUserId },
      data: { canSpeak: false, isMuted: true },
    });
  } else if (action === 'RESTRICT_VIDEO') {
    await prisma.voiceParticipant.updateMany({
      where: { channelId, userId: targetUserId },
      data: { canVideo: false },
    });
  } else if (action === 'RESTRICT_SCREEN') {
    await prisma.voiceParticipant.updateMany({
      where: { channelId, userId: targetUserId },
      data: { canScreenShare: false },
    });
  }

  await prisma.voiceModerationLog.create({
    data: {
      roomId: channel.roomId,
      channelId,
      actorId: req.user!.id,
      targetId: targetUserId,
      action,
    },
  });

  const channels = await emitRoomVoiceUpdate(req, channel.roomId);
  res.json({ ok: true, channels });
});

voiceRouter.get('/rooms/:roomId/voice-audit', requireAuth, async (req, res) => {
  const roomId = String(req.params.roomId);
  const { isOwner, isMod } = await getRoomRole(roomId, req.user!.id);
  if (!isOwner && !isMod) {
    res.status(403).json({ error: 'Insufficient permissions' });
    return;
  }
  const logs = await prisma.voiceModerationLog.findMany({
    where: { roomId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ logs });
});
