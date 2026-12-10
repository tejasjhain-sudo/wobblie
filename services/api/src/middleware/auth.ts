import type { Request, Response, NextFunction } from 'express';
import { prisma } from '@echo/database';
import { hashSessionToken } from '../lib/crypto.js';

export const SESSION_COOKIE_NAME = 'echo_session';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: 'USER' | 'MODERATOR' | 'ADMIN';
  status: 'ACTIVE' | 'DEACTIVATED' | 'SUSPENDED' | 'DELETED';
  emailVerified: boolean;
  onboardingCompleted: boolean;
  username: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

async function resolveUserFromRequest(req: Request): Promise<AuthenticatedUser | undefined> {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  const token = bearerToken || (req.cookies?.[SESSION_COOKIE_NAME] as string | undefined);
  if (!token) return undefined;

  const tokenHash = hashSessionToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          profile: { select: { username: true } },
        },
      },
    },
  });

  if (!session || session.expiresAt < new Date()) {
    return undefined;
  }

  if (session.user.status === 'DELETED') {
    return undefined;
  }

  return {
    id: session.user.id,
    email: session.user.email,
    role: session.user.role,
    status: session.user.status,
    emailVerified: session.user.emailVerified,
    onboardingCompleted: session.user.onboardingCompleted,
    username: session.user.profile?.username ?? null,
  };
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    req.user = await resolveUserFromRequest(req);
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireSession(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (user.status === 'SUSPENDED') {
      res.status(403).json({ error: 'Account is suspended' });
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (user.status === 'SUSPENDED') {
      res.status(403).json({ error: 'Account is suspended' });
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (req.user.role !== 'ADMIN' && req.user.role !== 'MODERATOR') {
    res.status(403).json({ error: 'Admin or moderator access required' });
    return;
  }
  next();
}
