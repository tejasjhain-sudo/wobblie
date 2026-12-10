import { Router } from 'express';
import { prisma } from '@echo/database';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { monitoringRouter } from './monitoring.js';
import { RANKING_CONFIG } from '../lib/ranking.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);
adminRouter.use('/monitoring', monitoringRouter);

adminRouter.get('/support/tickets', async (_req, res) => {
  const tickets = await prisma.supportTicket.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  const userIds = Array.from(new Set(tickets.map((t) => t.userId)));
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        include: { profile: { select: { username: true } } },
      })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u.profile?.username || u.email]));
  res.json({
    tickets: tickets.map((t) => ({ ...t, username: userMap.get(t.userId) || 'member' })),
  });
});

adminRouter.patch('/support/tickets/:id', async (req, res) => {
  const status = String(req.body?.status || 'RESOLVED').toUpperCase();
  const ticket = await prisma.supportTicket.update({
    where: { id: String(req.params.id) },
    data: { status },
  });
  res.json({ ticket });
});

adminRouter.get('/overview', async (_req, res) => {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [
    usersCount,
    newUsers7d,
    postsCount,
    reelsCount,
    commentsCount,
    reactionsCount,
    openReportsCount,
    suspendedUsersCount,
    communitiesCount,
    pendingAppealsCount,
  ] = await Promise.all([
    prisma.user.count({ where: { status: { not: 'DELETED' } } }),
    prisma.user.count({ where: { status: { not: 'DELETED' }, createdAt: { gte: sevenDaysAgo } } }),
    prisma.post.count({ where: { isRemoved: false } }),
    prisma.reel.count(),
    prisma.comment.count({ where: { isRemoved: false } }),
    prisma.reaction.count(),
    prisma.report.count({ where: { status: 'OPEN' } }),
    prisma.user.count({ where: { status: 'SUSPENDED' } }),
    prisma.community.count(),
    prisma.appeal.count({ where: { status: 'PENDING' } }),
  ]);

  res.json({
    stats: {
      usersCount,
      newUsers7d,
      postsCount,
      reelsCount,
      commentsCount,
      reactionsCount,
      openReportsCount,
      suspendedUsersCount,
      communitiesCount,
      pendingAppealsCount,
    },
    health: {
      api: 'healthy',
      database: 'healthy',
    },
  });
});

adminRouter.get('/reports', async (_req, res) => {
  const reports = await prisma.report.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      reporter: { include: { profile: { select: { username: true } } } },
    },
  });

  res.json({
    reports: reports.map((r) => ({
      id: r.id,
      targetType: r.targetType,
      targetId: r.targetId,
      reason: r.reason,
      details: r.details,
      status: r.status,
      reporterUsername: r.reporter.profile?.username ?? 'member',
      createdAt: r.createdAt.toISOString(),
    })),
  });
});

adminRouter.post('/reports/:id/resolve', async (req, res) => {
  const action = String(req.body?.action || 'DISMISS');
  const reason = String(req.body?.reason || 'Reviewed by moderation team');

  const report = await prisma.report.findUnique({ where: { id: req.params.id } });
  if (!report) {
    res.status(404).json({ error: 'Report not found' });
    return;
  }

  await prisma.$transaction(async (tx) => {
    if (action === 'REMOVE_CONTENT') {
      if (report.targetType === 'POST') {
        await tx.post.update({ where: { id: report.targetId }, data: { isRemoved: true } });
      } else if (report.targetType === 'COMMENT') {
        await tx.comment.update({ where: { id: report.targetId }, data: { isRemoved: true } });
      }
      await tx.moderationAction.create({
        data: {
          actorId: req.user!.id,
          actionType: report.targetType === 'POST' ? 'REMOVE_POST' : 'REMOVE_COMMENT',
          targetType: report.targetType,
          targetId: report.targetId,
          reason,
        },
      });
    } else if (action === 'SUSPEND_USER' && report.targetType === 'USER') {
      await tx.user.update({ where: { id: report.targetId }, data: { status: 'SUSPENDED' } });
      await tx.moderationAction.create({
        data: {
          actorId: req.user!.id,
          actionType: 'SUSPEND_USER',
          targetType: 'USER',
          targetId: report.targetId,
          reason,
        },
      });
    }

    await tx.report.update({
      where: { id: report.id },
      data: { status: action === 'DISMISS' ? 'DISMISSED' : 'RESOLVED' },
    });

    await tx.adminAuditLog.create({
      data: {
        adminId: req.user!.id,
        action: `REPORT_${action}`,
        metadata: { reportId: report.id, targetType: report.targetType, targetId: report.targetId },
      },
    });
  });

  res.json({ ok: true });
});

adminRouter.get('/users', async (_req, res) => {
  const users = await prisma.user.findMany({
    take: 50,
    orderBy: { createdAt: 'desc' },
    include: { profile: { select: { username: true } } },
  });

  res.json({
    users: users.map((u) => ({
      id: u.id,
      username: u.profile?.username ?? null,
      role: u.role,
      status: u.status,
      createdAt: u.createdAt.toISOString(),
    })),
  });
});

adminRouter.post('/users/:id/suspend', async (req, res) => {
  const status = req.body?.suspend === false ? 'ACTIVE' : 'SUSPENDED';
  await prisma.user.update({ where: { id: req.params.id }, data: { status } });
  await prisma.adminAuditLog.create({
    data: {
      adminId: req.user!.id,
      action: status === 'SUSPENDED' ? 'USER_SUSPENDED' : 'USER_UNSUSPENDED',
      metadata: { targetUserId: req.params.id },
    },
  });
  res.json({ ok: true, status });
});

adminRouter.get('/moderation-history', async (_req, res) => {
  const [actions, appeals] = await Promise.all([
    prisma.moderationAction.findMany({
      take: 30,
      orderBy: { createdAt: 'desc' },
      include: { actor: { include: { profile: { select: { username: true } } } } },
    }),
    prisma.appeal.findMany({
      take: 30,
      orderBy: { createdAt: 'desc' },
      include: { user: { include: { profile: { select: { username: true } } } } },
    }),
  ]);

  res.json({ actions, appeals });
});

adminRouter.post('/users/:id/restore', async (req, res) => {
  const userId = String(req.params.id);
  const user = await prisma.user.update({
    where: { id: userId },
    data: { status: 'ACTIVE' },
  });
  res.json({ user: { id: user.id, status: user.status } });
});

adminRouter.get('/ranking', async (_req, res) => {
  res.json({ config: RANKING_CONFIG });
});

adminRouter.patch('/ranking', async (req, res) => {
  const weights = req.body?.forYou?.weights;
  if (!weights || typeof weights !== 'object') {
    res.status(400).json({ error: 'forYou.weights object is required' });
    return;
  }
  const sum =
    Number(weights.topicInterestRelevance ?? 0) +
    Number(weights.meaningfulEngagement ?? 0) +
    Number(weights.freshness ?? 0) +
    Number(weights.qualityAndSafety ?? 0) +
    Number(weights.explorationNewCreator ?? 0);

  if (Math.abs(sum - 1) > 0.02) {
    res.status(400).json({ error: `Weights must sum to 1.0 (got ${sum.toFixed(2)})` });
    return;
  }

  Object.assign(RANKING_CONFIG.forYou.weights, {
    topicInterestRelevance: Number(weights.topicInterestRelevance),
    meaningfulEngagement: Number(weights.meaningfulEngagement),
    freshness: Number(weights.freshness),
    qualityAndSafety: Number(weights.qualityAndSafety),
    explorationNewCreator: Number(weights.explorationNewCreator),
  });

  res.json({ config: RANKING_CONFIG });
});
