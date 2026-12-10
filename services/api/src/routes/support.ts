import { Router } from 'express';
import { prisma } from '@echo/database';
import { requireAuth } from '../middleware/auth.js';

export const supportRouter = Router();

supportRouter.get('/tickets', requireAuth, async (req, res) => {
  const tickets = await prisma.supportTicket.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ tickets });
});

supportRouter.post('/tickets', requireAuth, async (req, res) => {
  const subject = String(req.body?.subject || '').trim();
  const category = String(req.body?.category || 'General').trim();
  const message = String(req.body?.message || '').trim();
  if (!subject || !message) {
    res.status(400).json({ error: 'Subject and message are required' });
    return;
  }
  const ticket = await prisma.supportTicket.create({
    data: {
      userId: req.user!.id,
      subject: subject.slice(0, 140),
      category: category.slice(0, 60),
      message: message.slice(0, 4000),
      status: 'OPEN',
    },
  });
  res.status(201).json({ ticket });
});
