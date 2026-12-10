import { Router } from 'express';
import crypto from 'node:crypto';
import { prisma } from '@echo/database';
import { signupSchema, loginSchema, onboardingSchema, USERNAME_REGEX } from '@echo/shared';
import { hashPassword, verifyPassword, generateSessionToken, hashSessionToken } from '../lib/crypto.js';
import { resolveMediaUrl } from '../lib/s3.js';
import {
  sendVerificationOtpEmail,
  sendAccountRecoveryEmail,
  sendNewLoginAlertEmail,
  sendPasswordChangedEmail,
} from '../lib/email.js';
import {
  createLockAccountToken,
  issueVerificationCode,
  parseDeviceLabel,
  validateNewPassword,
  verifyAndConsumeCode,
  verifyLockAccountToken,
} from '../lib/accountSecurity.js';
import { requireAuth, requireSession, SESSION_COOKIE_NAME } from '../middleware/auth.js';

export const authRouter = Router();

function getAuthState(user: { emailVerified: boolean; onboardingCompleted: boolean }) {
  if (!user.emailVerified) return 'AUTHENTICATED_UNVERIFIED';
  if (!user.onboardingCompleted) return 'AUTHENTICATED_VERIFIED_ONBOARDING_INCOMPLETE';
  return 'AUTHENTICATED_VERIFIED';
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(1, local.length - 2))}@${domain}`;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const OTP_TTL_MS = 1000 * 60 * 10; // 10 minutes
const OTP_COOLDOWN_MS = 1000 * 60; // 60 seconds

function generateOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtp(otp: string): string {
  return crypto.createHash('sha256').update(otp).digest('hex');
}

function setSessionCookie(req: any, res: any, token: string) {
  const origin = String(req.headers.origin || req.headers.referer || '');
  const isHttps =
    origin.startsWith('https://') ||
    (!origin.startsWith('http://') &&
      (req.secure || req.headers['x-forwarded-proto'] === 'https'));
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

authRouter.get('/username-available', async (req, res) => {
  const username = String(req.query.username || '').trim();
  if (!USERNAME_REGEX.test(username)) {
    res.json({ available: false, reason: 'Invalid username format' });
    return;
  }
  const existing = await prisma.profile.findUnique({
    where: { username: username.toLowerCase() },
    select: { id: true },
  });
  res.json({ available: !existing });
});

authRouter.post('/signup', async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid input' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const username = parsed.data.username.toLowerCase();

  const [existingEmail, existingUsername] = await Promise.all([
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
    prisma.profile.findUnique({ where: { username }, select: { id: true } }),
  ]);

  if (existingEmail) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }
  if (existingUsername) {
    res.status(409).json({ error: 'This username is already taken' });
    return;
  }

  const passwordHash = hashPassword(parsed.data.password);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      profile: {
        create: {
          username,
          bio: '',
        },
      },
      settings: {
        create: {},
      },
    },
    include: {
      profile: { select: { username: true, avatarUrl: true, bio: true } },
    },
  });

  const otp = generateOtp();
  await prisma.emailVerification.create({
    data: {
      userId: user.id,
      email,
      otpHash: hashOtp(otp),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
    },
  });

  try {
    await sendVerificationOtpEmail(email, otp);
  } catch (err) {
    console.error('SES verification email failed:', (err as Error).message);
    res.status(503).json({
      error: 'Account created, but verification email could not be sent. Please check SES configuration or retry.',
      email,
      requiresVerification: true,
    });
    return;
  }

  res.status(201).json({
    ok: true,
    email,
    requiresVerification: true,
  });
});

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid email or password' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    include: { profile: { select: { username: true, avatarUrl: true, bio: true } } },
  });

  if (!user || user.status === 'DELETED' || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  if (user.status === 'SUSPENDED') {
    res.status(403).json({ error: 'Account is suspended' });
    return;
  }

  if (user.status === 'DEACTIVATED') {
    await prisma.user.update({
      where: { id: user.id },
      data: { status: 'ACTIVE', deactivatedAt: null, deletionScheduledFor: null },
    });
  }

  const fwd = req.headers['x-forwarded-for'];
  const clientIp = typeof fwd === 'string' && fwd.length > 0 ? fwd.split(',')[0].trim() : req.ip || 'unknown';
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);
  const deviceLabel = parseDeviceLabel(userAgent);

  const priorSessionFromDevice = await prisma.session.findFirst({
    where: { userId: user.id, ipAddress: clientIp, deviceLabel },
    select: { id: true },
  });

  const token = generateSessionToken();
  await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: hashSessionToken(token),
      userAgent: userAgent || null,
      ipAddress: clientIp,
      deviceLabel,
      lastActiveAt: new Date(),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    },
  });

  if (!priorSessionFromDevice) {
    const settings = await prisma.userSettings.findUnique({
      where: { userId: user.id },
      select: { loginAlertsEnabled: true },
    });
    if (settings?.loginAlertsEnabled !== false) {
      void sendNewLoginAlertEmail({
        toEmail: user.email,
        username: user.profile?.username,
        ipAddress: clientIp,
        deviceLabel,
      });
    }
  }

  setSessionCookie(req, res, token);
  res.json({
    token,
    user: {
      username: user.profile?.username ?? null,
      role: user.role,
      onboardingCompleted: user.onboardingCompleted,
      emailVerified: user.emailVerified,
      authState: getAuthState(user),
      email: user.email,
      maskedEmail: maskEmail(user.email),
    },
  });
});

authRouter.post('/logout', async (req, res) => {
  const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
  }
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

authRouter.get('/me', requireSession, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: {
      profile: { select: { username: true, bio: true, avatarUrl: true, createdAt: true } },
      interests: { include: { interest: true } },
      settings: true,
    },
  });

  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const avatarUrl = await resolveMediaUrl(user.profile?.avatarUrl);

  res.json({
    username: user.profile?.username ?? null,
    bio: user.profile?.bio ?? '',
    avatarUrl,
    role: user.role,
    onboardingCompleted: user.onboardingCompleted,
    emailVerified: user.emailVerified,
    authState: getAuthState(user),
    email: user.email,
    maskedEmail: maskEmail(user.email),
    interests: user.interests.map((ui) => ui.interest),
    settings: user.settings,
  });
});

authRouter.post('/onboarding', requireAuth, async (req, res) => {
  const parsed = onboardingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid onboarding data' });
    return;
  }

  const existingProfile = await prisma.profile.findUnique({
    where: { userId: req.user!.id },
    select: { username: true },
  });

  const username = (parsed.data.username || existingProfile?.username || '').toLowerCase();
  if (!username) {
    res.status(400).json({ error: 'Username is required' });
    return;
  }

  const existing = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });

  if (existing && existing.userId !== req.user!.id) {
    res.status(409).json({ error: 'This username is already taken' });
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.profile.upsert({
      where: { userId: req.user!.id },
      update: {
        username,
        bio: parsed.data.bio,
        avatarUrl: parsed.data.avatarUrl || null,
      },
      create: {
        userId: req.user!.id,
        username,
        bio: parsed.data.bio,
        avatarUrl: parsed.data.avatarUrl || null,
      },
    });

    await tx.userInterest.deleteMany({ where: { userId: req.user!.id } });
    if (parsed.data.interestIds.length > 0) {
      await tx.userInterest.createMany({
        data: parsed.data.interestIds.map((interestId) => ({
          userId: req.user!.id,
          interestId,
        })),
        skipDuplicates: true,
      });
    }

    await tx.user.update({
      where: { id: req.user!.id },
      data: { onboardingCompleted: true },
    });
  });

  res.json({ ok: true, username });
});

authRouter.post('/verify-email', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const otp = String(req.body?.otp || '').trim();

  if (!email || !/^\d{6}$/.test(otp)) {
    res.status(400).json({ error: 'Valid email and 6-digit code are required' });
    return;
  }

  const record = await prisma.emailVerification.findFirst({
    where: { email, usedAt: null },
    orderBy: { createdAt: 'desc' },
    include: { user: { include: { profile: { select: { username: true } } } } },
  });

  if (!record) {
    res.status(400).json({ error: 'No active verification code found. Please request a new one.' });
    return;
  }

  if (record.expiresAt < new Date()) {
    res.status(400).json({ error: 'Verification code has expired. Please request a new one.' });
    return;
  }

  if (record.attempts >= 5) {
    res.status(429).json({ error: 'Too many incorrect attempts. Please request a new code.' });
    return;
  }

  const providedHash = Buffer.from(hashOtp(otp), 'hex');
  const storedHash = Buffer.from(record.otpHash, 'hex');
  const matches =
    providedHash.length === storedHash.length && crypto.timingSafeEqual(providedHash, storedHash);

  if (!matches) {
    await prisma.emailVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    res.status(400).json({ error: 'Invalid verification code' });
    return;
  }

  await prisma.$transaction([
    prisma.emailVerification.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: record.userId },
      data: { emailVerified: true },
    }),
  ]);

  const token = generateSessionToken();
  await prisma.session.create({
    data: {
      userId: record.userId,
      tokenHash: hashSessionToken(token),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    },
  });

  setSessionCookie(req, res, token);
  res.json({
    ok: true,
    user: {
      username: record.user.profile?.username ?? null,
      role: record.user.role,
      onboardingCompleted: record.user.onboardingCompleted,
      emailVerified: true,
    },
  });
});

authRouter.post('/resend-verification', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Email is required' });
    return;
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.emailVerified) {
    res.json({ ok: true });
    return;
  }

  const latest = await prisma.emailVerification.findFirst({
    where: { email },
    orderBy: { createdAt: 'desc' },
  });

  if (latest && Date.now() - latest.createdAt.getTime() < OTP_COOLDOWN_MS) {
    res.status(429).json({ error: 'Please wait 60 seconds before requesting a new code.' });
    return;
  }

  await prisma.emailVerification.updateMany({
    where: { email, usedAt: null },
    data: { usedAt: new Date() },
  });

  const otp = generateOtp();
  await prisma.emailVerification.create({
    data: {
      userId: user.id,
      email,
      otpHash: hashOtp(otp),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
    },
  });

  try {
    await sendVerificationOtpEmail(email, otp);
    res.json({ ok: true });
  } catch (err) {
    console.error('SES resend failed:', (err as Error).message);
    res.status(503).json({ error: 'Could not send verification email. Please check SES configuration.' });
  }
});

authRouter.post('/change-pending-email', async (req, res) => {
  const currentEmail = String(req.body?.currentEmail || '').trim().toLowerCase();
  const newEmail = String(req.body?.newEmail || '').trim().toLowerCase();

  if (!currentEmail || !newEmail) {
    res.status(400).json({ error: 'Both current and new email are required' });
    return;
  }

  const user = await prisma.user.findUnique({ where: { email: currentEmail } });
  if (!user || user.emailVerified) {
    res.status(400).json({ error: 'Pending unverified account not found' });
    return;
  }

  const taken = await prisma.user.findUnique({ where: { email: newEmail } });
  if (taken) {
    res.status(409).json({ error: 'This email is already in use' });
    return;
  }

  await prisma.user.update({ where: { id: user.id }, data: { email: newEmail } });
  const otp = generateOtp();
  await prisma.emailVerification.create({
    data: {
      userId: user.id,
      email: newEmail,
      otpHash: hashOtp(otp),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
    },
  });

  try {
    await sendVerificationOtpEmail(newEmail, otp);
    res.json({ ok: true, email: newEmail });
  } catch (err) {
    console.error('SES change-email failed:', (err as Error).message);
    res.status(503).json({ error: 'Email updated, but verification email could not be sent.' });
  }
});

authRouter.post('/password-reset/request', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const genericResponse = {
    ok: true,
    message: 'If an account exists for that email, a 6-digit recovery code has been sent.',
  };

  if (!email) {
    res.json(genericResponse);
    return;
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status === 'DELETED' || user.status === 'SUSPENDED') {
    res.json(genericResponse);
    return;
  }

  const fwd = req.headers['x-forwarded-for'];
  const clientIp = typeof fwd === 'string' && fwd.length > 0 ? fwd.split(',')[0].trim() : req.ip || 'unknown';
  const deviceLabel = parseDeviceLabel(req.headers['user-agent']);

  const issued = await issueVerificationCode({
    prisma,
    userId: user.id,
    action: 'PASSWORD_RESET',
    ipAddress: clientIp,
  });

  if (issued.ok) {
    try {
      await sendAccountRecoveryEmail({
        toEmail: user.email,
        otp: issued.otp,
        ipAddress: clientIp,
        deviceLabel,
      });
    } catch (err) {
      console.error('[auth] password reset email failed:', (err as Error).message);
    }
  }

  res.json(genericResponse);
});

authRouter.post('/password-reset/confirm', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = String(req.body?.code || '');
  const newPassword = String(req.body?.newPassword || '');

  const strength = validateNewPassword(newPassword);
  if (!strength.valid) {
    res.status(400).json({ error: strength.errors[0] || 'Password does not meet requirements' });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { email },
    include: { profile: { select: { username: true } } },
  });
  if (!user || user.status === 'DELETED') {
    res.status(400).json({ error: 'Invalid email or verification code.' });
    return;
  }

  if (verifyPassword(newPassword, user.passwordHash)) {
    res.status(400).json({ error: 'Choose a password you have not used recently.' });
    return;
  }
  const prev = await prisma.passwordHistory.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 3,
  });
  if (prev.some((item) => verifyPassword(newPassword, item.passwordHash))) {
    res.status(400).json({ error: 'Choose a password you have not used recently.' });
    return;
  }

  const verified = await verifyAndConsumeCode({
    prisma,
    userId: user.id,
    action: 'PASSWORD_RESET',
    code,
  });
  if (!verified.ok) {
    res.status(verified.status).json({ error: verified.error, attemptsRemaining: verified.attemptsRemaining });
    return;
  }

  const nextHash = hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.passwordHistory.create({
      data: { userId: user.id, passwordHash: user.passwordHash },
    });
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash: nextHash, status: 'ACTIVE', deactivatedAt: null },
    });
    await tx.session.deleteMany({ where: { userId: user.id } });
  });

  const fwd = req.headers['x-forwarded-for'];
  const clientIp = typeof fwd === 'string' && fwd.length > 0 ? fwd.split(',')[0].trim() : req.ip || 'unknown';
  const deviceLabel = parseDeviceLabel(req.headers['user-agent']);

  await prisma.accountAuditLog.create({
    data: {
      userId: user.id,
      action: 'PASSWORD_RESET_COMPLETED',
      summary: 'Password reset via email verification code',
      ipAddress: clientIp,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 300) || null,
    },
  });

  const origin =
    typeof req.headers.origin === 'string' && req.headers.origin.startsWith('http')
      ? req.headers.origin
      : process.env.CORS_ORIGIN?.split(',')[0]?.trim() || 'https://echo.flixstudios.in';
  await sendPasswordChangedEmail({
    toEmail: user.email,
    username: user.profile?.username,
    ipAddress: clientIp,
    deviceLabel,
    lockUrl: `${origin}/auth/login?lockToken=${encodeURIComponent(createLockAccountToken(user.id))}`,
  });

  res.json({ ok: true });
});

authRouter.post('/account-lock', async (req, res) => {
  const lockToken = String(req.body?.lockToken || '');
  const verified = verifyLockAccountToken(lockToken);
  if (!verified.valid || !verified.userId) {
    res.status(400).json({ error: 'This security lock link is invalid or has expired.' });
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: verified.userId },
      data: { status: 'DEACTIVATED', deactivatedAt: new Date() },
    });
    await tx.session.deleteMany({ where: { userId: verified.userId } });
    await tx.accountAuditLog.create({
      data: {
        userId: verified.userId!,
        action: 'ACCOUNT_LOCKED_BY_LINK',
        summary: 'Account locked via "This wasn\'t me" security email link',
      },
    });
  });

  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({
    ok: true,
    message: 'Your account has been locked and all sessions signed out. Use Forgot Password to regain access.',
  });
});

authRouter.delete('/account', requireSession, async (req, res) => {
  await prisma.user.update({
    where: { id: req.user!.id },
    data: { status: 'DELETED', email: `deleted_${req.user!.id}@echo.local` },
  });
  await prisma.session.deleteMany({ where: { userId: req.user!.id } });
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});
