import { Router } from 'express';
import { prisma } from '@echo/database';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

export const questionsRouter = Router();

questionsRouter.get('/today', async (_req, res) => {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  let question = await prisma.dailyQuestion.findFirst({
    where: { activeDate: { lte: today } },
    orderBy: { activeDate: 'desc' },
    include: {
      answers: {
        orderBy: { createdAt: 'desc' },
        take: 50,
      },
    },
  });

  if (!question) {
    res.json({ question: null, answers: [] });
    return;
  }

  const authorIds = Array.from(
    new Set(question.answers.filter((a) => !a.isAnonymous).map((a) => a.authorId))
  );
  const profiles = await prisma.profile.findMany({
    where: { userId: { in: authorIds } },
    select: { userId: true, username: true },
  });
  const usernameByUserId = new Map(profiles.map((p) => [p.userId, p.username]));

  res.json({
    question: {
      id: question.id,
      prompt: question.prompt,
      activeDate: question.activeDate.toISOString(),
    },
    answers: question.answers.map((a) => ({
      id: a.id,
      body: a.body,
      isAnonymous: a.isAnonymous,
      authorUsername: a.isAnonymous ? 'Anonymous' : usernameByUserId.get(a.authorId) ?? 'member',
      createdAt: a.createdAt.toISOString(),
    })),
  });
});

questionsRouter.get('/archive', async (_req, res) => {
  const questions = await prisma.dailyQuestion.findMany({
    orderBy: { activeDate: 'desc' },
    take: 30,
    include: { _count: { select: { answers: true } } },
  });
  res.json({
    questions: questions.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      activeDate: q.activeDate.toISOString(),
      answerCount: q._count.answers,
    })),
  });
});

questionsRouter.post('/:id/answer', requireAuth, async (req, res) => {
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  const isAnonymous = Boolean(req.body?.isAnonymous);
  if (!body || body.length > 2000) {
    res.status(400).json({ error: 'Answer must be between 1 and 2000 characters' });
    return;
  }

  const question = await prisma.dailyQuestion.findUnique({
    where: { id: String(req.params.id) },
  });
  if (!question) {
    res.status(404).json({ error: 'Question not found' });
    return;
  }

  const answer = await prisma.dailyQuestionAnswer.create({
    data: {
      questionId: question.id,
      authorId: req.user!.id,
      body,
      isAnonymous,
    },
  });

  res.status(201).json({
    answer: {
      id: answer.id,
      body: answer.body,
      isAnonymous: answer.isAnonymous,
      authorUsername: answer.isAnonymous ? 'Anonymous' : req.user!.username ?? 'member',
      createdAt: answer.createdAt.toISOString(),
    },
  });
});

questionsRouter.post('/', requireAuth, requireAdmin, async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  const activeDateRaw = typeof req.body?.activeDate === 'string' ? req.body.activeDate : '';
  if (!prompt || prompt.length > 500) {
    res.status(400).json({ error: 'Prompt is required (max 500 chars)' });
    return;
  }
  const activeDate = activeDateRaw ? new Date(activeDateRaw) : new Date();
  activeDate.setUTCHours(0, 0, 0, 0);

  const created = await prisma.dailyQuestion.upsert({
    where: { activeDate },
    update: { prompt },
    create: { prompt, activeDate, createdById: req.user!.id },
  });

  res.status(201).json({ question: created });
});
