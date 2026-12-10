import { Router } from 'express';
import { prisma } from '@echo/database';
import { createReportSchema } from '@echo/shared';
import { requireAuth } from '../middleware/auth.js';

export const safetyRouter = Router();

safetyRouter.post('/reports', requireAuth, async (req, res) => {
  const parsed = createReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid report' });
    return;
  }

  const report = await prisma.report.create({
    data: {
      reporterId: req.user!.id,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      reason: parsed.data.reason,
      details: parsed.data.details || null,
    },
  });

  res.status(201).json({ report: { id: report.id, status: report.status } });
});

safetyRouter.post('/appeals', requireAuth, async (req, res) => {
  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 10) {
    res.status(400).json({ error: 'Please provide a detailed appeal reason (at least 10 characters)' });
    return;
  }

  const appeal = await prisma.appeal.create({
    data: {
      userId: req.user!.id,
      reason,
    },
  });

  res.status(201).json({ appeal: { id: appeal.id, status: appeal.status } });
});
