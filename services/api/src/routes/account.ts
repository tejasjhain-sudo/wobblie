import { Router, type Request } from 'express';
import { prisma } from '@echo/database';
import { updateSettingsSchema } from '@echo/shared';
import { requireAuth, SESSION_COOKIE_NAME } from '../middleware/auth.js';
import { hashPassword, verifyPassword, hashSessionToken } from '../lib/crypto.js';
import { resolveMediaUrl } from '../lib/s3.js';
import {
  ACTION_LABELS,
  PASSWORD_HISTORY_LIMIT,
  USERNAME_COOLDOWN_DAYS,
  USERNAME_HOLD_DAYS,
  buildOtpAuthUri,
  createLockAccountToken,
  encryptSecret,
  generateBackupCodes,
  generateTotpSecret,
  hashBackupCode,
  issueVerificationCode,
  maskEmail,
  parseDeviceLabel,
  validateNewPassword,
  validateUsernameCandidate,
  verifyAndConsumeCode,
  verifyTotpCode,
  type SensitiveAction,
} from '../lib/accountSecurity.js';
import {
  sendAccountActionCodeEmail,
  sendPasswordChangedEmail,
  sendUsernameChangedEmail,
} from '../lib/email.js';

export const accountRouter = Router();

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function getWebOrigin(req: Request): string {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.startsWith('http')) return origin;
  return process.env.CORS_ORIGIN?.split(',')[0]?.trim() || 'https://echo.flixstudios.in';
}

async function logAudit(
  userId: string,
  action: string,
  summary: string,
  req: Request,
  metadata?: Record<string, unknown>
) {
  await prisma.accountAuditLog.create({
    data: {
      userId,
      action,
      summary,
      ipAddress: getClientIp(req),
      userAgent: String(req.headers['user-agent'] || '').slice(0, 300) || null,
      metadata: (metadata as any) ?? undefined,
    },
  });
}

accountRouter.get('/overview', requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const currentToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const currentHash = currentToken ? hashSessionToken(currentToken) : null;

  const [user, sessions, auditLogs] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        settings: true,
      },
    }),
    prisma.session.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { lastActiveAt: 'desc' },
      take: 20,
    }),
    prisma.accountAuditLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
  ]);

  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const nextUsernameChangeAt = user.lastUsernameChangedAt
    ? new Date(user.lastUsernameChangedAt.getTime() + USERNAME_COOLDOWN_DAYS * 86400_000)
    : null;
  const canChangeUsername = !nextUsernameChangeAt || nextUsernameChangeAt.getTime() <= Date.now();

  const resolvedAvatar = await resolveMediaUrl(user.profile?.avatarUrl);

  // Security health score (0-100)
  const checks = [
    { key: 'emailVerified', label: 'Verified signup email', passed: user.emailVerified, points: 30 },
    { key: 'totpEnabled', label: 'Two-factor authentication (2FA)', passed: user.totpEnabled, points: 35 },
    {
      key: 'loginAlerts',
      label: 'New-device login alerts',
      passed: user.settings?.loginAlertsEnabled ?? true,
      points: 15,
    },
    {
      key: 'sessionHygiene',
      label: 'Clean active sessions (<= 3 devices)',
      passed: sessions.length <= 3,
      points: 20,
    },
  ];
  const score = checks.reduce((acc, item) => acc + (item.passed ? item.points : 0), 0);

  res.json({
    account: {
      id: user.id,
      maskedEmail: maskEmail(user.email),
      emailVerified: user.emailVerified,
      status: user.status,
      totpEnabled: user.totpEnabled,
      backupCodesRemaining: user.backupCodesHashes.length,
      lastUsernameChangedAt: user.lastUsernameChangedAt?.toISOString() ?? null,
      nextUsernameChangeAt:
        nextUsernameChangeAt && !canChangeUsername ? nextUsernameChangeAt.toISOString() : null,
      canChangeUsername,
      deactivatedAt: user.deactivatedAt?.toISOString() ?? null,
      deletionScheduledFor: user.deletionScheduledFor?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
    },
    profile: {
      username: user.profile?.username ?? '',
      displayName: user.profile?.displayName ?? '',
      bio: user.profile?.bio ?? '',
      avatarUrl: resolvedAvatar,
    },
    settings: {
      allowDirectMessages: user.settings?.allowDirectMessages ?? 'CONNECTIONS_ONLY',
      emailNotifications: user.settings?.emailNotifications ?? true,
      notifyComments: user.settings?.notifyComments ?? true,
      notifyReplies: user.settings?.notifyReplies ?? true,
      notifyReactions: user.settings?.notifyReactions ?? true,
      notifyConnections: user.settings?.notifyConnections ?? true,
      notifyMessages: user.settings?.notifyMessages ?? true,
      isPrivateAccount: user.settings?.isPrivateAccount ?? false,
      dropsVisibility: user.settings?.dropsVisibility ?? 'EVERYONE',
      loginAlertsEnabled: user.settings?.loginAlertsEnabled ?? true,
      themePreference: user.settings?.themePreference ?? 'system',
    },
    securityHealth: {
      score,
      checks,
    },
    sessions: sessions.map((s) => ({
      id: s.id,
      deviceLabel: s.deviceLabel || parseDeviceLabel(s.userAgent),
      ipAddress: s.ipAddress || 'Unknown',
      lastActiveAt: s.lastActiveAt.toISOString(),
      createdAt: s.createdAt.toISOString(),
      isCurrent: Boolean(currentHash && s.tokenHash === currentHash),
    })),
    recentActivity: auditLogs.map((a) => ({
      id: a.id,
      action: a.action,
      summary: a.summary,
      ipAddress: a.ipAddress || 'Unknown',
      createdAt: a.createdAt.toISOString(),
    })),
  });
});

accountRouter.post('/verification/request', requireAuth, async (req, res) => {
  const action = String(req.body?.action || '') as SensitiveAction;
  const allowedActions: SensitiveAction[] = [
    'USERNAME_CHANGE',
    'PASSWORD_CHANGE',
    'EMAIL_CHANGE',
    'LOGOUT_ALL',
    'DEACTIVATE_ACCOUNT',
    'DELETE_ACCOUNT',
    'DISABLE_2FA',
  ];

  if (!allowedActions.includes(action)) {
    res.status(400).json({ error: 'Invalid verification action' });
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  const ipAddress = getClientIp(req);
  const deviceLabel = parseDeviceLabel(req.headers['user-agent']);

  const issued = await issueVerificationCode({
    prisma,
    userId: user.id,
    action,
    ipAddress,
  });

  if (!issued.ok) {
    res.setHeader('Retry-After', String(issued.retryAfterSeconds));
    res.status(issued.status).json({
      error: issued.error,
      retryAfterSeconds: issued.retryAfterSeconds,
    });
    return;
  }

  try {
    await sendAccountActionCodeEmail({
      toEmail: user.email,
      otp: issued.otp,
      actionLabel: ACTION_LABELS[action],
      ipAddress,
      deviceLabel,
    });
  } catch (err) {
    console.error('[account] Failed sending action verification code:', (err as Error).message);
    res.status(503).json({ error: 'Could not send verification email right now. Please try again.' });
    return;
  }

  await logAudit(user.id, 'OTP_REQUESTED', `Verification code sent for ${ACTION_LABELS[action]}`, req, {
    action,
  });

  res.json({
    ok: true,
    maskedEmail: maskEmail(user.email),
    expiresAt: issued.expiresAt.toISOString(),
    cooldownSeconds: 60,
  });
});

accountRouter.get('/username/check', requireAuth, async (req, res) => {
  const raw = String(req.query.username || '');
  const validation = validateUsernameCandidate(raw);
  if (!validation.valid) {
    res.json({ available: false, normalized: validation.normalized, reason: validation.reason });
    return;
  }

  const currentProfile = await prisma.profile.findUnique({
    where: { userId: req.user!.id },
    select: { username: true },
  });

  if (currentProfile?.username === validation.normalized) {
    res.json({ available: false, normalized: validation.normalized, reason: 'This is already your handle' });
    return;
  }

  const [existing, held] = await Promise.all([
    prisma.profile.findUnique({
      where: { username: validation.normalized },
      select: { id: true },
    }),
    prisma.usernameHistory.findFirst({
      where: {
        oldUsername: validation.normalized,
        heldUntil: { gt: new Date() },
        userId: { not: req.user!.id },
      },
      select: { id: true },
    }),
  ]);

  if (existing || held) {
    res.json({ available: false, normalized: validation.normalized, reason: 'This username is already taken' });
    return;
  }

  res.json({ available: true, normalized: validation.normalized });
});

accountRouter.post('/username/change', requireAuth, async (req, res) => {
  const rawUsername = String(req.body?.newUsername || '');
  const code = String(req.body?.code || '');

  const validation = validateUsernameCandidate(rawUsername);
  if (!validation.valid) {
    res.status(400).json({ error: validation.reason });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: { profile: true },
  });
  if (!user || !user.profile) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  if (user.profile.username === validation.normalized) {
    res.status(400).json({ error: 'New username must be different from your current handle' });
    return;
  }

  if (user.lastUsernameChangedAt) {
    const nextAllowed = new Date(user.lastUsernameChangedAt.getTime() + USERNAME_COOLDOWN_DAYS * 86400_000);
    if (nextAllowed.getTime() > Date.now()) {
      res.status(429).json({
        error: `You can change your username again on ${nextAllowed.toLocaleDateString()}.`,
        nextUsernameChangeAt: nextAllowed.toISOString(),
      });
      return;
    }
  }

  const verified = await verifyAndConsumeCode({
    prisma,
    userId: user.id,
    action: 'USERNAME_CHANGE',
    code,
  });
  if (!verified.ok) {
    res.status(verified.status).json({
      error: verified.error,
      attemptsRemaining: verified.attemptsRemaining,
    });
    return;
  }

  const oldUsername = user.profile.username;
  const newUsername = validation.normalized;

  try {
    await prisma.$transaction(async (tx) => {
      const taken = await tx.profile.findUnique({
        where: { username: newUsername },
        select: { userId: true },
      });
      if (taken && taken.userId !== user.id) {
        throw new Error('USERNAME_TAKEN');
      }

      const held = await tx.usernameHistory.findFirst({
        where: {
          oldUsername: newUsername,
          heldUntil: { gt: new Date() },
          userId: { not: user.id },
        },
        select: { id: true },
      });
      if (held) {
        throw new Error('USERNAME_TAKEN');
      }

      await tx.usernameHistory.create({
        data: {
          userId: user.id,
          oldUsername,
          newUsername,
          heldUntil: new Date(Date.now() + USERNAME_HOLD_DAYS * 86400_000),
        },
      });

      await tx.profile.update({
        where: { userId: user.id },
        data: { username: newUsername },
      });

      await tx.user.update({
        where: { id: user.id },
        data: { lastUsernameChangedAt: new Date() },
      });
    });
  } catch (err: any) {
    if (err?.message === 'USERNAME_TAKEN' || err?.code === 'P2002') {
      res.status(409).json({ error: 'That username was just claimed. Try another one.' });
      return;
    }
    throw err;
  }

  await logAudit(user.id, 'USERNAME_CHANGED', `Changed handle from @${oldUsername} to @${newUsername}`, req, {
    oldUsername,
    newUsername,
  });

  await sendUsernameChangedEmail({
    toEmail: user.email,
    oldUsername,
    newUsername,
    ipAddress: getClientIp(req),
    deviceLabel: parseDeviceLabel(req.headers['user-agent']),
  });

  const nextUsernameChangeAt = new Date(Date.now() + USERNAME_COOLDOWN_DAYS * 86400_000).toISOString();
  res.json({ ok: true, username: newUsername, nextUsernameChangeAt });
});

accountRouter.post('/password/change', requireAuth, async (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  const code = String(req.body?.code || '');

  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: { profile: { select: { username: true } } },
  });
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  if (!verifyPassword(currentPassword, user.passwordHash)) {
    res.status(401).json({ error: 'Current password is incorrect' });
    return;
  }

  const strength = validateNewPassword(newPassword);
  if (!strength.valid) {
    res.status(400).json({ error: strength.errors[0] || 'Password does not meet security requirements' });
    return;
  }

  // Prevent reuse of current password or last N passwords
  if (verifyPassword(newPassword, user.passwordHash)) {
    res.status(400).json({ error: 'New password must be different from your current password' });
    return;
  }
  const previousPasswords = await prisma.passwordHistory.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: PASSWORD_HISTORY_LIMIT,
  });
  if (previousPasswords.some((p) => verifyPassword(newPassword, p.passwordHash))) {
    res.status(400).json({ error: 'Cannot reuse one of your recent passwords' });
    return;
  }

  const verified = await verifyAndConsumeCode({
    prisma,
    userId: user.id,
    action: 'PASSWORD_CHANGE',
    code,
  });
  if (!verified.ok) {
    res.status(verified.status).json({
      error: verified.error,
      attemptsRemaining: verified.attemptsRemaining,
    });
    return;
  }

  const nextHash = hashPassword(newPassword);
  const currentToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const currentHash = currentToken ? hashSessionToken(currentToken) : null;

  await prisma.$transaction(async (tx) => {
    await tx.passwordHistory.create({
      data: { userId: user.id, passwordHash: user.passwordHash },
    });
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash: nextHash },
    });
    await tx.session.deleteMany({
      where: {
        userId: user.id,
        ...(currentHash ? { tokenHash: { not: currentHash } } : {}),
      },
    });
  });

  await logAudit(user.id, 'PASSWORD_CHANGED', 'Password updated and other sessions signed out', req);

  const lockUrl = `${getWebOrigin(req)}/auth/login?lockToken=${encodeURIComponent(
    createLockAccountToken(user.id)
  )}`;
  await sendPasswordChangedEmail({
    toEmail: user.email,
    username: user.profile?.username,
    ipAddress: getClientIp(req),
    deviceLabel: parseDeviceLabel(req.headers['user-agent']),
    lockUrl,
  });

  res.json({ ok: true });
});

accountRouter.patch('/profile', requireAuth, async (req, res) => {
  const displayName =
    typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 50) : undefined;
  const bio = typeof req.body?.bio === 'string' ? req.body.bio.slice(0, 300) : undefined;
  const avatarUrl =
    req.body?.avatarUrl === null
      ? null
      : typeof req.body?.avatarUrl === 'string'
      ? req.body.avatarUrl
      : undefined;

  const updated = await prisma.profile.update({
    where: { userId: req.user!.id },
    data: {
      ...(displayName !== undefined ? { displayName: displayName || null } : {}),
      ...(bio !== undefined ? { bio } : {}),
      ...(avatarUrl !== undefined ? { avatarUrl } : {}),
    },
  });

  await logAudit(req.user!.id, 'PROFILE_UPDATED', 'Updated profile details', req);

  res.json({
    profile: {
      username: updated.username,
      displayName: updated.displayName ?? '',
      bio: updated.bio,
      avatarUrl: await resolveMediaUrl(updated.avatarUrl),
    },
  });
});

accountRouter.patch('/preferences', requireAuth, async (req, res) => {
  const baseParsed = updateSettingsSchema.safeParse(req.body);
  if (!baseParsed.success) {
    res.status(400).json({ error: 'Invalid settings payload' });
    return;
  }

  const extra: Record<string, unknown> = {};
  if (typeof req.body?.isPrivateAccount === 'boolean') {
    extra.isPrivateAccount = req.body.isPrivateAccount;
  }
  if (['EVERYONE', 'FOLLOWERS', 'CLOSE_FRIENDS'].includes(req.body?.dropsVisibility)) {
    extra.dropsVisibility = req.body.dropsVisibility;
  }
  if (typeof req.body?.loginAlertsEnabled === 'boolean') {
    extra.loginAlertsEnabled = req.body.loginAlertsEnabled;
  }
  if (['light', 'dark', 'system'].includes(req.body?.themePreference)) {
    extra.themePreference = req.body.themePreference;
  }

  const settings = await prisma.userSettings.upsert({
    where: { userId: req.user!.id },
    update: { ...baseParsed.data, ...extra },
    create: { userId: req.user!.id, ...baseParsed.data, ...extra },
  });

  await logAudit(req.user!.id, 'PREFERENCES_UPDATED', 'Updated privacy, notification, or theme settings', req);

  res.json({ settings });
});

accountRouter.post('/sessions/:id/revoke', requireAuth, async (req, res) => {
  const sessionId = String(req.params.id);
  const deleted = await prisma.session.deleteMany({
    where: { id: sessionId, userId: req.user!.id },
  });
  if (deleted.count === 0) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  await logAudit(req.user!.id, 'SESSION_REVOKED', 'Signed out a device session', req, { sessionId });
  res.json({ ok: true });
});

accountRouter.post('/sessions/revoke-all', requireAuth, async (req, res) => {
  const code = String(req.body?.code || '');
  const verified = await verifyAndConsumeCode({
    prisma,
    userId: req.user!.id,
    action: 'LOGOUT_ALL',
    code,
  });
  if (!verified.ok) {
    res.status(verified.status).json({ error: verified.error, attemptsRemaining: verified.attemptsRemaining });
    return;
  }

  const currentToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const currentHash = currentToken ? hashSessionToken(currentToken) : null;
  const result = await prisma.session.deleteMany({
    where: {
      userId: req.user!.id,
      ...(currentHash ? { tokenHash: { not: currentHash } } : {}),
    },
  });

  await logAudit(
    req.user!.id,
    'SESSIONS_REVOKED_ALL',
    `Signed out ${result.count} other active session(s)`,
    req
  );
  res.json({ ok: true, revokedCount: result.count });
});

accountRouter.post('/2fa/setup', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: { profile: { select: { username: true } } },
  });
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const secret = generateTotpSecret();
  const label = user.profile?.username || maskEmail(user.email);
  const otpauthUri = buildOtpAuthUri(label, secret);

  // Store pending encrypted secret until confirmed via /2fa/enable
  await prisma.user.update({
    where: { id: user.id },
    data: { totpSecretEncrypted: encryptSecret(secret) },
  });

  res.json({ secret, otpauthUri });
});

accountRouter.post('/2fa/enable', requireAuth, async (req, res) => {
  const token = String(req.body?.token || '');
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user || !user.totpSecretEncrypted) {
    res.status(400).json({ error: 'Start 2FA setup first' });
    return;
  }

  const { decryptSecret } = await import('../lib/accountSecurity.js');
  const secret = decryptSecret(user.totpSecretEncrypted);
  if (!verifyTotpCode(secret, token)) {
    res.status(400).json({ error: 'Invalid 6-digit authenticator code' });
    return;
  }

  const backupCodes = generateBackupCodes(8);
  const hashes = backupCodes.map((c) => hashBackupCode(user.id, c));

  await prisma.user.update({
    where: { id: user.id },
    data: {
      totpEnabled: true,
      backupCodesHashes: hashes,
    },
  });

  await logAudit(user.id, '2FA_ENABLED', 'Enabled authenticator two-factor authentication', req);
  res.json({ ok: true, backupCodes });
});

accountRouter.post('/2fa/disable', requireAuth, async (req, res) => {
  const password = String(req.body?.password || '');
  const code = String(req.body?.code || '');
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (!verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Incorrect password' });
    return;
  }

  const verified = await verifyAndConsumeCode({
    prisma,
    userId: user.id,
    action: 'DISABLE_2FA',
    code,
  });
  if (!verified.ok) {
    res.status(verified.status).json({ error: verified.error, attemptsRemaining: verified.attemptsRemaining });
    return;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      totpEnabled: false,
      totpSecretEncrypted: null,
      backupCodesHashes: [],
    },
  });

  await logAudit(user.id, '2FA_DISABLED', 'Disabled two-factor authentication', req);
  res.json({ ok: true });
});

accountRouter.get('/export', requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const [user, posts, comments, auditLogs] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        profile: true,
        settings: true,
      },
    }),
    prisma.post.findMany({
      where: { authorId: userId },
      select: { id: true, type: true, title: true, body: true, visibility: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.comment.findMany({
      where: { authorId: userId },
      select: { id: true, postId: true, body: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.accountAuditLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ]);

  await logAudit(userId, 'DATA_EXPORTED', 'Downloaded personal ECHO data archive', req);

  res.setHeader('Content-Disposition', 'attachment; filename="echo-account-data.json"');
  res.json({
    exportedAt: new Date().toISOString(),
    account: user,
    posts,
    comments,
    securityActivity: auditLogs,
  });
});

accountRouter.post('/deactivate', requireAuth, async (req, res) => {
  const mode = req.body?.mode === 'DELETE' ? 'DELETE' : 'DEACTIVATE';
  const password = String(req.body?.password || '');
  const code = String(req.body?.code || '');
  const action: SensitiveAction = mode === 'DELETE' ? 'DELETE_ACCOUNT' : 'DEACTIVATE_ACCOUNT';

  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  if (!verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Incorrect password' });
    return;
  }

  const verified = await verifyAndConsumeCode({
    prisma,
    userId: user.id,
    action,
    code,
  });
  if (!verified.ok) {
    res.status(verified.status).json({ error: verified.error, attemptsRemaining: verified.attemptsRemaining });
    return;
  }

  const now = new Date();
  const deletionDate = mode === 'DELETE' ? new Date(now.getTime() + 14 * 86400_000) : null;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        status: 'DEACTIVATED',
        deactivatedAt: now,
        ...(deletionDate ? { deletionScheduledFor: deletionDate } : {}),
      },
    });
    await tx.session.deleteMany({ where: { userId: user.id } });
  });

  await logAudit(
    user.id,
    mode === 'DELETE' ? 'ACCOUNT_DELETION_SCHEDULED' : 'ACCOUNT_DEACTIVATED',
    mode === 'DELETE'
      ? `Scheduled permanent deletion for ${deletionDate?.toISOString()}`
      : 'Deactivated account',
    req
  );

  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({
    ok: true,
    mode,
    deletionScheduledFor: deletionDate?.toISOString() ?? null,
  });
});
