import { describe, it, expect } from 'vitest';
import {
  OTP_MAX_ATTEMPTS,
  buildOtpAuthUri,
  computeTotpAt,
  hashOtpCode,
  issueVerificationCode,
  maskEmail,
  validateNewPassword,
  validateUsernameCandidate,
  verifyAndConsumeCode,
  verifyTotpCode,
  generateTotpSecret,
} from '../../lib/accountSecurity.js';

interface FakeCodeRow {
  id: string;
  userId: string;
  action: string;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  consumedAt: Date | null;
  ipAddress: string | null;
  metadata?: unknown;
  createdAt: Date;
}

function createFakePrisma(initialRows: FakeCodeRow[] = []) {
  const rows: FakeCodeRow[] = [...initialRows];
  let seq = 1;

  return {
    rows,
    accountVerificationCode: {
      findFirst: async ({ where }: any) => {
        const filtered = rows
          .filter((r) => {
            if (where.userId && r.userId !== where.userId) return false;
            if (where.action && r.action !== where.action) return false;
            if (where.consumedAt === null && r.consumedAt !== null) return false;
            return true;
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return filtered[0] ?? null;
      },
      count: async ({ where }: any) => {
        return rows.filter((r) => {
          if (where.userId && r.userId !== where.userId) return false;
          if (where.createdAt?.gte && r.createdAt < where.createdAt.gte) return false;
          return true;
        }).length;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const r of rows) {
          if (
            (!where.userId || r.userId === where.userId) &&
            (!where.action || r.action === where.action) &&
            (where.consumedAt !== null || r.consumedAt === null)
          ) {
            Object.assign(r, data);
            count++;
          }
        }
        return { count };
      },
      create: async ({ data }: any) => {
        const row: FakeCodeRow = {
          id: `code_${seq++}`,
          userId: data.userId,
          action: data.action,
          codeHash: data.codeHash,
          expiresAt: data.expiresAt,
          attempts: 0,
          consumedAt: null,
          ipAddress: data.ipAddress ?? null,
          metadata: data.metadata,
          createdAt: new Date(),
        };
        rows.push(row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const found = rows.find((r) => r.id === where.id);
        if (!found) throw new Error('Not found');
        Object.assign(found, data);
        return found;
      },
    },
  } as any;
}

describe('Account Security & Verification', () => {
  it('masks signup email cleanly without exposing full local or domain name', () => {
    expect(maskEmail('kamal@costcrown.com')).toBe('k****@c******.com');
  });

  it('enforces strict username rules and reserved blocklist', () => {
    expect(validateUsernameCandidate('valid.user_1').valid).toBe(true);
    expect(validateUsernameCandidate('ab').valid).toBe(false);
    expect(validateUsernameCandidate('.leading').valid).toBe(false);
    expect(validateUsernameCandidate('trailing_').valid).toBe(false);
    expect(validateUsernameCandidate('two..dots').valid).toBe(false);
    expect(validateUsernameCandidate('admin').valid).toBe(false);
    expect(validateUsernameCandidate('official').valid).toBe(false);
  });

  it('rejects weak and commonly breached passwords', () => {
    expect(validateNewPassword('password123').valid).toBe(false);
    expect(validateNewPassword('admin@123').valid).toBe(false);
    expect(validateNewPassword('onlylowercase').valid).toBe(false);
    expect(validateNewPassword('S!gnalResonance99').valid).toBe(true);
  });

  it('rejects expired verification codes and marks them consumed', async () => {
    const prisma = createFakePrisma([
      {
        id: 'exp_1',
        userId: 'user_1',
        action: 'PASSWORD_CHANGE',
        codeHash: hashOtpCode('user_1', 'PASSWORD_CHANGE', '123456'),
        expiresAt: new Date(Date.now() - 1000),
        attempts: 0,
        consumedAt: null,
        ipAddress: '127.0.0.1',
        createdAt: new Date(Date.now() - 600_000),
      },
    ]);

    const res = await verifyAndConsumeCode({
      prisma,
      userId: 'user_1',
      action: 'PASSWORD_CHANGE',
      code: '123456',
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('expired');
    }
    expect(prisma.rows[0].consumedAt).not.toBeNull();
  });

  it('invalidates code after 5 wrong attempts and prevents reuse', async () => {
    const prisma = createFakePrisma();
    const issued = await issueVerificationCode({
      prisma,
      userId: 'user_1',
      action: 'USERNAME_CHANGE',
      ipAddress: '127.0.0.1',
    });
    expect(issued.ok).toBe(true);

    for (let i = 1; i <= OTP_MAX_ATTEMPTS; i++) {
      const attempt = await verifyAndConsumeCode({
        prisma,
        userId: 'user_1',
        action: 'USERNAME_CHANGE',
        code: '000000',
      });
      expect(attempt.ok).toBe(false);
      if (i === OTP_MAX_ATTEMPTS && !attempt.ok) {
        expect(attempt.status).toBe(429);
        expect(attempt.attemptsRemaining).toBe(0);
      }
    }

    // Even the real code cannot be used once invalidated
    if (issued.ok) {
      const afterExhausted = await verifyAndConsumeCode({
        prisma,
        userId: 'user_1',
        action: 'USERNAME_CHANGE',
        code: issued.otp,
      });
      expect(afterExhausted.ok).toBe(false);
    }
  });

  it('binds codes strictly to user + action and blocks single-use replay', async () => {
    const prisma = createFakePrisma();
    const issued = await issueVerificationCode({
      prisma,
      userId: 'user_2',
      action: 'PASSWORD_CHANGE',
    });
    expect(issued.ok).toBe(true);
    if (!issued.ok) return;

    const wrongAction = await verifyAndConsumeCode({
      prisma,
      userId: 'user_2',
      action: 'USERNAME_CHANGE',
      code: issued.otp,
    });
    expect(wrongAction.ok).toBe(false);

    const valid = await verifyAndConsumeCode({
      prisma,
      userId: 'user_2',
      action: 'PASSWORD_CHANGE',
      code: issued.otp,
    });
    expect(valid.ok).toBe(true);

    // Single-use replay must fail
    const replay = await verifyAndConsumeCode({
      prisma,
      userId: 'user_2',
      action: 'PASSWORD_CHANGE',
      code: issued.otp,
    });
    expect(replay.ok).toBe(false);
  });

  it('enforces 60-second cooldown and 5-per-hour OTP rate limit', async () => {
    const prisma = createFakePrisma();
    const first = await issueVerificationCode({
      prisma,
      userId: 'user_rate',
      action: 'PASSWORD_CHANGE',
    });
    expect(first.ok).toBe(true);

    const secondImmediate = await issueVerificationCode({
      prisma,
      userId: 'user_rate',
      action: 'PASSWORD_CHANGE',
    });
    expect(secondImmediate.ok).toBe(false);
    if (!secondImmediate.ok) {
      expect(secondImmediate.status).toBe(429);
    }

    // Backdate existing entries to bypass cooldown and hit 5/hour cap
    const prismaHourly = createFakePrisma(
      [1, 2, 3, 4, 5].map((n) => ({
        id: `h_${n}`,
        userId: 'user_hour',
        action: 'USERNAME_CHANGE',
        codeHash: 'abc',
        expiresAt: new Date(Date.now() + 60_000),
        attempts: 0,
        consumedAt: new Date(),
        ipAddress: '127.0.0.1',
        createdAt: new Date(Date.now() - 120_000 * n),
      }))
    );

    const sixth = await issueVerificationCode({
      prisma: prismaHourly,
      userId: 'user_hour',
      action: 'USERNAME_CHANGE',
    });
    expect(sixth.ok).toBe(false);
    if (!sixth.ok) {
      expect(sixth.status).toBe(429);
    }
  });

  it('generates and verifies RFC 6238 TOTP secrets', () => {
    const secret = generateTotpSecret();
    expect(buildOtpAuthUri('kamal', secret)).toContain('otpauth://totp/');
    const now = Date.now();
    const token = computeTotpAt(secret, Math.floor(now / 1000 / 30));
    expect(verifyTotpCode(secret, token, now)).toBe(true);
    expect(verifyTotpCode(secret, '000000', now)).toBe(false);
  });
});
