import crypto from 'node:crypto';
import type { PrismaClient } from '@echo/database';

export const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_COOLDOWN_MS = 60 * 1000; // 1 per 60 seconds
export const OTP_HOURLY_LIMIT = 5; // 5 per hour per user
export const OTP_MAX_ATTEMPTS = 5; // 5 wrong attempts invalidates code
export const USERNAME_COOLDOWN_DAYS = 14;
export const USERNAME_HOLD_DAYS = 14;
export const PASSWORD_HISTORY_LIMIT = 3;

export const SENSITIVE_ACTIONS = [
  'USERNAME_CHANGE',
  'PASSWORD_CHANGE',
  'EMAIL_CHANGE',
  'LOGOUT_ALL',
  'DEACTIVATE_ACCOUNT',
  'DELETE_ACCOUNT',
  'PASSWORD_RESET',
  'DISABLE_2FA',
] as const;

export type SensitiveAction = (typeof SENSITIVE_ACTIONS)[number];

export const ACTION_LABELS: Record<SensitiveAction, string> = {
  USERNAME_CHANGE: 'Change username',
  PASSWORD_CHANGE: 'Change password',
  EMAIL_CHANGE: 'Change email address',
  LOGOUT_ALL: 'Log out all other devices',
  DEACTIVATE_ACCOUNT: 'Deactivate account',
  DELETE_ACCOUNT: 'Permanently delete account',
  PASSWORD_RESET: 'Reset password',
  DISABLE_2FA: 'Disable two-factor authentication',
};

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'support',
  'echo',
  'official',
  'mod',
  'moderator',
  'staff',
  'security',
  'help',
  'root',
  'system',
  'api',
  'www',
  'mail',
  'login',
  'signup',
  'register',
  'settings',
  'profile',
  'verified',
  'team',
  'flixstudios',
  'null',
  'undefined',
  'anonymous',
  'me',
]);

const COMMON_BREACHED_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'passw0rd',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyuiop',
  'letmein123',
  'welcome1',
  'admin123',
  'admin@123',
  'iloveyou',
  'sunshine',
  'princess',
  'football',
  'baseball',
  'dragon123',
  'monkey123',
  'abc12345',
  '00000000',
  '11111111',
  'echo1234',
]);

export const STRICT_USERNAME_REGEX = /^[a-z0-9_.]{3,20}$/;

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const maskedLocal =
    local.length <= 1
      ? '*'
      : `${local[0]}${'*'.repeat(Math.min(5, Math.max(2, local.length - 1)))}`;
  const domainParts = domain.split('.');
  const firstLabel = domainParts[0] || '';
  const restDomain = domainParts.slice(1).join('.');
  const maskedDomainLabel =
    firstLabel.length <= 1
      ? '*'
      : `${firstLabel[0]}${'*'.repeat(Math.min(6, Math.max(2, firstLabel.length - 1)))}`;
  return restDomain ? `${maskedLocal}@${maskedDomainLabel}.${restDomain}` : `${maskedLocal}@${maskedDomainLabel}`;
}

export function validateUsernameCandidate(raw: string): {
  valid: boolean;
  normalized: string;
  reason?: string;
} {
  const normalized = raw.trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 20) {
    return { valid: false, normalized, reason: 'Username must be 3 to 20 characters long' };
  }
  if (!STRICT_USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'Use only lowercase letters, numbers, underscores (_), and periods (.)',
    };
  }
  if (/^[._]|[._]$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'Username cannot start or end with a period or underscore',
    };
  }
  if (normalized.includes('..')) {
    return { valid: false, normalized, reason: 'Username cannot contain consecutive periods' };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return { valid: false, normalized, reason: 'This username is reserved' };
  }
  return { valid: true, normalized };
}

export function validateNewPassword(password: string): {
  valid: boolean;
  score: number;
  errors: string[];
} {
  const errors: string[] = [];
  if (password.length < 8) {
    errors.push('Must be at least 8 characters (10+ recommended)');
  }
  if (password.length > 128) {
    errors.push('Must be 128 characters or fewer');
  }
  const lower = /[a-z]/.test(password);
  const upper = /[A-Z]/.test(password);
  const digit = /[0-9]/.test(password);
  const symbol = /[^a-zA-Z0-9]/.test(password);
  const classes = [lower, upper, digit, symbol].filter(Boolean).length;
  if (classes < 3) {
    errors.push('Include at least 3 of: lowercase, uppercase, number, symbol');
  }
  if (COMMON_BREACHED_PASSWORDS.has(password.toLowerCase())) {
    errors.push('This password appears in common breach lists — choose something unique');
  }

  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (classes >= 3) score += 1;
  if (classes === 4 && password.length >= 10) score += 1;
  if (COMMON_BREACHED_PASSWORDS.has(password.toLowerCase())) score = 0;

  return { valid: errors.length === 0, score, errors };
}

function getHmacKey(): string {
  return process.env.JWT_SECRET || process.env.COOKIE_SECRET || 'echo-account-security-key';
}

export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpCode(userId: string, action: SensitiveAction, code: string): string {
  return crypto.createHmac('sha256', getHmacKey()).update(`${userId}:${action}:${code}`).digest('hex');
}

export function parseDeviceLabel(userAgent?: string | null): string {
  if (!userAgent) return 'Unknown device';
  const ua = userAgent.toLowerCase();
  let browser = 'Browser';
  if (ua.includes('edg/')) browser = 'Edge';
  else if (ua.includes('chrome/') && !ua.includes('edg/')) browser = 'Chrome';
  else if (ua.includes('firefox/')) browser = 'Firefox';
  else if (ua.includes('safari/') && !ua.includes('chrome/')) browser = 'Safari';
  else if (ua.includes('curl/')) browser = 'CLI';

  let os = 'Desktop';
  if (ua.includes('iphone')) os = 'iPhone';
  else if (ua.includes('ipad')) os = 'iPad';
  else if (ua.includes('android')) os = 'Android';
  else if (ua.includes('windows')) os = 'Windows';
  else if (ua.includes('mac os x') || ua.includes('macintosh')) os = 'macOS';
  else if (ua.includes('linux')) os = 'Linux';

  return `${browser} on ${os}`;
}

export async function issueVerificationCode(opts: {
  prisma: PrismaClient;
  userId: string;
  action: SensitiveAction;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<{ ok: true; otp: string; expiresAt: Date } | { ok: false; status: number; error: string; retryAfterSeconds: number }> {
  const { prisma, userId, action, ipAddress, metadata } = opts;
  const now = Date.now();

  const latest = await prisma.accountVerificationCode.findFirst({
    where: { userId, action },
    orderBy: { createdAt: 'desc' },
  });

  if (latest && now - latest.createdAt.getTime() < OTP_COOLDOWN_MS) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((OTP_COOLDOWN_MS - (now - latest.createdAt.getTime())) / 1000)
    );
    return {
      ok: false,
      status: 429,
      error: `Please wait ${retryAfterSeconds}s before requesting another code.`,
      retryAfterSeconds,
    };
  }

  const oneHourAgo = new Date(now - 60 * 60 * 1000);
  const recentCount = await prisma.accountVerificationCode.count({
    where: { userId, createdAt: { gte: oneHourAgo } },
  });
  if (recentCount >= OTP_HOURLY_LIMIT) {
    return {
      ok: false,
      status: 429,
      error: 'Too many verification codes requested this hour. Please try again later.',
      retryAfterSeconds: 600,
    };
  }

  // Invalidate any previous unconsumed codes for the same user + action
  await prisma.accountVerificationCode.updateMany({
    where: { userId, action, consumedAt: null },
    data: { consumedAt: new Date() },
  });

  const otp = generateSixDigitOtp();
  const expiresAt = new Date(now + OTP_EXPIRY_MS);
  await prisma.accountVerificationCode.create({
    data: {
      userId,
      action,
      codeHash: hashOtpCode(userId, action, otp),
      expiresAt,
      ipAddress: ipAddress || null,
      metadata: (metadata as any) ?? undefined,
    },
  });

  return { ok: true, otp, expiresAt };
}

export async function verifyAndConsumeCode(opts: {
  prisma: PrismaClient;
  userId: string;
  action: SensitiveAction;
  code: string;
}): Promise<{ ok: true; recordId: string } | { ok: false; status: number; error: string; attemptsRemaining?: number }> {
  const { prisma, userId, action, code } = opts;
  const cleanCode = code.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, status: 400, error: 'Enter the 6-digit verification code.' };
  }

  const record = await prisma.accountVerificationCode.findFirst({
    where: { userId, action, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });

  if (!record) {
    return { ok: false, status: 400, error: 'No active verification code found. Request a new code.' };
  }

  if (record.expiresAt.getTime() < Date.now()) {
    await prisma.accountVerificationCode.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
    return { ok: false, status: 400, error: 'This code has expired. Please request a new one.' };
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    await prisma.accountVerificationCode.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
    return {
      ok: false,
      status: 429,
      error: 'Too many incorrect attempts. This code was invalidated — request a new one.',
      attemptsRemaining: 0,
    };
  }

  const expectedHash = hashOtpCode(userId, action, cleanCode);
  const a = Buffer.from(record.codeHash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  const matches = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!matches) {
    const nextAttempts = record.attempts + 1;
    const exhausted = nextAttempts >= OTP_MAX_ATTEMPTS;
    await prisma.accountVerificationCode.update({
      where: { id: record.id },
      data: {
        attempts: nextAttempts,
        ...(exhausted ? { consumedAt: new Date() } : {}),
      },
    });
    return {
      ok: false,
      status: exhausted ? 429 : 400,
      error: exhausted
        ? 'Too many incorrect attempts. Code invalidated — please request a new one.'
        : `Incorrect code. ${OTP_MAX_ATTEMPTS - nextAttempts} attempts remaining.`,
      attemptsRemaining: Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts),
    };
  }

  await prisma.accountVerificationCode.update({
    where: { id: record.id },
    data: { consumedAt: new Date() },
  });

  return { ok: true, recordId: record.id };
}

// --- TOTP (RFC 6238) + AES-256-GCM ---
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

export function buildOtpAuthUri(accountLabel: string, secret: string): string {
  const issuer = encodeURIComponent('ECHO');
  const label = encodeURIComponent(`ECHO:${accountLabel}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export function computeTotpAt(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secret: string, token: string, nowMs = Date.now()): boolean {
  const clean = token.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  const step = Math.floor(nowMs / 1000 / 30);
  for (const delta of [-1, 0, 1]) {
    const expected = computeTotpAt(secret, step + delta);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(clean))) {
      return true;
    }
  }
  return false;
}

function getAesKey(): Buffer {
  return crypto.createHash('sha256').update(getHmacKey()).digest();
}

export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(':');
  if (!ivHex || !tagHex || !dataHex) throw new Error('Invalid encrypted payload');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getAesKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
}

export function generateBackupCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const a = crypto.randomBytes(2).toString('hex').toUpperCase();
    const b = crypto.randomBytes(2).toString('hex').toUpperCase();
    codes.push(`${a}-${b}`);
  }
  return codes;
}

export function hashBackupCode(userId: string, code: string): string {
  const normalized = code.trim().toUpperCase();
  return crypto.createHmac('sha256', getHmacKey()).update(`backup:${userId}:${normalized}`).digest('hex');
}

export function createLockAccountToken(userId: string): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24; // 24 hours
  const payload = `${userId}.${exp}`;
  const sig = crypto.createHmac('sha256', getHmacKey()).update(`lock:${payload}`).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyLockAccountToken(token: string): { valid: boolean; userId?: string } {
  const parts = token.split('.');
  if (parts.length !== 3) return { valid: false };
  const [userId, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!userId || !Number.isFinite(exp) || exp < Date.now()) return { valid: false };
  const expected = crypto.createHmac('sha256', getHmacKey()).update(`lock:${userId}.${expStr}`).digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { valid: false };
  return { valid: true, userId };
}
