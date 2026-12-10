import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import type { Request, Response } from 'express';

function accountOrIpKey(req: Request): string {
  if (req.user?.id) return `user:${req.user.id}`;
  return `ip:${req.ip || 'unknown'}`;
}

function ipAndEmailKey(req: Request): string {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return email ? `ip:${req.ip || 'unknown'}:email:${email}` : `ip:${req.ip || 'unknown'}`;
}

function makeLimiter(opts: {
  windowMs: number;
  max: number;
  message: string;
  keyGenerator?: (req: Request) => string;
}): RateLimitRequestHandler {
  return rateLimit({
    windowMs: opts.windowMs,
    max: opts.max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: opts.keyGenerator || ((req) => `ip:${req.ip || 'unknown'}`),
    handler: (req: Request, res: Response) => {
      const resetTime = (req as any).rateLimit?.resetTime as Date | undefined;
      const retryAfterSeconds = resetTime
        ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
        : Math.ceil(opts.windowMs / 1000);
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        error: opts.message,
        retryAfterSeconds,
      });
    },
  });
}

export const globalApiLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  max: 1200,
  message: 'Too many requests. Please slow down and try again shortly.',
  keyGenerator: accountOrIpKey,
});

export const authLoginLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many login attempts. Please wait a few minutes before trying again.',
  keyGenerator: ipAndEmailKey,
});

export const authSignupLimiter = makeLimiter({
  windowMs: 60 * 60 * 1000,
  max: 8,
  message: 'Too many accounts created from this IP. Please try again later.',
});

export const authResetLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Too many password reset requests. Please wait before trying again.',
  keyGenerator: ipAndEmailKey,
});

export const authOtpLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  max: 8,
  message: 'Too many verification attempts. Please wait a few minutes.',
});

export const createContentLimiter = makeLimiter({
  windowMs: 10 * 60 * 1000,
  max: 25,
  message: 'You are posting too quickly. Please wait a moment.',
  keyGenerator: accountOrIpKey,
});

export const commentLimiter = makeLimiter({
  windowMs: 5 * 60 * 1000,
  max: 30,
  message: 'Too many comments in a short time. Please wait a moment.',
  keyGenerator: accountOrIpKey,
});

export const reactionLimiter = makeLimiter({
  windowMs: 60 * 1000,
  max: 90,
  message: 'Too many reactions. Please slow down.',
  keyGenerator: accountOrIpKey,
});

export const followLimiter = makeLimiter({
  windowMs: 10 * 60 * 1000,
  max: 40,
  message: 'Too many follow or connection requests. Please try again shortly.',
  keyGenerator: accountOrIpKey,
});

export const messageLimiter = makeLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: 'You are sending messages too quickly. Please pause briefly.',
  keyGenerator: accountOrIpKey,
});

export const searchLimiter = makeLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: 'Too many search requests. Please wait a moment.',
  keyGenerator: accountOrIpKey,
});
