import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { prisma } from '@echo/database';
import { hashSessionToken } from './crypto.js';
import { resolveMediaUrl } from './s3.js';
import { SESSION_COOKIE_NAME } from '../middleware/auth.js';
import { markUserOnline, markUserOffline, recordHeartbeat } from './presence.js';

let io: Server | null = null;

export function getIO(): Server | null {
  return io;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  return Object.fromEntries(
    cookieHeader.split(';').map((part) => {
      const idx = part.indexOf('=');
      if (idx === -1) return [part.trim(), ''];
      return [part.slice(0, idx).trim(), decodeURIComponent(part.slice(idx + 1).trim())];
    })
  );
}

export function initSocketServer(httpServer: HttpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const token = cookies[SESSION_COOKIE_NAME];
      if (!token) return next(new Error('Authentication required'));

      const session = await prisma.session.findUnique({
        where: { tokenHash: hashSessionToken(token) },
        include: { user: { include: { profile: { select: { username: true, avatarUrl: true } } } } },
      });

      if (!session || session.expiresAt < new Date() || session.user.status !== 'ACTIVE') {
        return next(new Error('Invalid session'));
      }

      socket.data.userId = session.user.id;
      socket.data.username = session.user.profile?.username ?? 'member';
      socket.data.avatarUrl = await resolveMediaUrl(session.user.profile?.avatarUrl);
      next();
    } catch {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    const username = socket.data.username as string;
    socket.join(`user:${userId}`);

    if (markUserOnline(userId, socket.id)) {
      io?.emit('presence:update', { username, isOnline: true });
    }

    socket.on('presence:heartbeat', () => {
      recordHeartbeat(userId);
    });

    socket.on('room:join', (roomId: string) => {
      if (roomId) socket.join(`room:${roomId}`);
    });

    socket.on('room:leave', (roomId: string) => {
      if (roomId) socket.leave(`room:${roomId}`);
    });

    socket.on('disconnect', () => {
      if (markUserOffline(userId, socket.id)) {
        io?.emit('presence:update', {
          username,
          isOnline: false,
          lastActiveAt: new Date().toISOString(),
        });
      }
    });

    socket.on('typing:start', async (payload: { conversationId?: string }) => {
      const conversationId = String(payload?.conversationId || '');
      if (!conversationId) return;
      const other = await prisma.conversationMember.findFirst({
        where: { conversationId, userId: { not: userId } },
        select: { userId: true },
      });
      if (other) {
        io?.to(`user:${other.userId}`).emit('typing:start', {
          conversationId,
          username: socket.data.username,
        });
      }
    });

    socket.on('typing:stop', async (payload: { conversationId?: string }) => {
      const conversationId = String(payload?.conversationId || '');
      if (!conversationId) return;
      const other = await prisma.conversationMember.findFirst({
        where: { conversationId, userId: { not: userId } },
        select: { userId: true },
      });
      if (other) {
        io?.to(`user:${other.userId}`).emit('typing:stop', {
          conversationId,
          username: socket.data.username,
        });
      }
    });

    for (const ev of ['call:offer', 'call:answer', 'call:ice', 'call:end', 'call:decline'] as const) {
      socket.on(ev, async (payload: { conversationId?: string; data?: any; mediaType?: 'audio' | 'video' }) => {
        const conversationId = String(payload?.conversationId || '');
        if (!conversationId) return;
        const other = await prisma.conversationMember.findFirst({
          where: { conversationId, userId: { not: userId } },
          select: { userId: true },
        });
        if (other) {
          io?.to(`user:${other.userId}`).emit(ev, {
            conversationId,
            fromUsername: socket.data.username,
            fromAvatarUrl: socket.data.avatarUrl ?? null,
            mediaType: payload?.mediaType,
            data: payload?.data,
          });
        }
      });
    }
  });

  return io;
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(`user:${userId}`).emit(event, payload);
}
