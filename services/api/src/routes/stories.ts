import { Router } from 'express';
import { prisma } from '@echo/database';
import { optionalAuth, requireAuth } from '../middleware/auth.js';

export const storiesRouter = Router();

const TOPICS = [
  'Life',
  'Relationships',
  'Family',
  'Friendship',
  'School',
  'Work',
  'Mental Health',
  'Personal Growth',
  'Other',
];

const ALIAS_WORDS = ['Quiet', 'Gentle', 'Thoughtful', 'Calm', 'Honest', 'Kind', 'Brave', 'Soft'];
const ALIAS_NOUNS = ['Owl', 'Fox', 'River', 'Pine', 'Cloud', 'Cedar', 'Sparrow', 'Lantern'];

function makeAlias() {
  const w = ALIAS_WORDS[Math.floor(Math.random() * ALIAS_WORDS.length)];
  const n = ALIAS_NOUNS[Math.floor(Math.random() * ALIAS_NOUNS.length)];
  return `${w} ${n}`;
}

function formatReactions(reactions: Array<{ kind: string; userId: string }>, currentUserId?: string) {
  const counts: Record<string, number> = {
    RELATABLE: 0,
    SUPPORT: 0,
    SAME_HERE: 0,
    HEART: 0,
  };
  const mine: Record<string, boolean> = {};
  for (const r of reactions) {
    counts[r.kind] = (counts[r.kind] || 0) + 1;
    if (currentUserId && r.userId === currentUserId) {
      mine[r.kind] = true;
    }
  }
  return { counts, mine };
}

storiesRouter.get('/', optionalAuth, async (req, res) => {
  const tab = String(req.query.tab || 'for_you');
  const topic = typeof req.query.topic === 'string' && req.query.topic !== 'All' ? req.query.topic : undefined;

  const stories = await prisma.anonymousStory.findMany({
    where: {
      hidden: false,
      ...(topic ? { topic } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 40,
    include: {
      reactions: { select: { kind: true, userId: true } },
      _count: { select: { replies: { where: { hidden: false } } } },
    },
  });

  const formatted = stories.map((s) => ({
    id: s.id,
    alias: 'Anonymous',
    topic: s.topic,
    contentWarning: s.contentWarning,
    body: s.body,
    reactions: formatReactions(s.reactions, req.user?.id),
    repliesCount: s._count.replies,
    isOwner: req.user ? s.authorId === req.user.id : false,
    createdAt: s.createdAt.toISOString(),
  }));

  if (tab === 'trending') {
    formatted.sort(
      (a, b) =>
        Object.values(b.reactions.counts).reduce((x, y) => x + y, 0) +
        b.repliesCount -
        (Object.values(a.reactions.counts).reduce((x, y) => x + y, 0) + a.repliesCount)
    );
  }

  res.json({ stories: formatted, topics: TOPICS });
});

storiesRouter.get('/:id', optionalAuth, async (req, res) => {
  const story = await prisma.anonymousStory.findUnique({
    where: { id: String(req.params.id) },
    include: {
      reactions: { select: { kind: true, userId: true } },
      replies: {
        where: { hidden: false },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!story || story.hidden) {
    res.status(404).json({ error: 'Story not found' });
    return;
  }

  res.json({
    story: {
      id: story.id,
      alias: 'Anonymous',
      topic: story.topic,
      contentWarning: story.contentWarning,
      body: story.body,
      reactions: formatReactions(story.reactions, req.user?.id),
      repliesCount: story.replies.length,
      createdAt: story.createdAt.toISOString(),
    },
    replies: story.replies.map((r) => ({
      id: r.id,
      alias: 'Anonymous',
      body: r.body,
      createdAt: r.createdAt.toISOString(),
    })),
  });
});

storiesRouter.post('/', requireAuth, async (req, res) => {
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  const topic = typeof req.body?.topic === 'string' && TOPICS.includes(req.body.topic)
    ? req.body.topic
    : 'Other';
  const contentWarning =
    typeof req.body?.contentWarning === 'string' && req.body.contentWarning.trim()
      ? req.body.contentWarning.trim().slice(0, 120)
      : null;

  if (!body || body.length > 2000) {
    res.status(400).json({ error: 'Story must be between 1 and 2000 characters' });
    return;
  }

  const story = await prisma.anonymousStory.create({
    data: {
      authorId: req.user!.id,
      alias: makeAlias(),
      topic,
      contentWarning,
      body,
    },
  });

  res.status(201).json({
    story: {
      id: story.id,
      alias: 'Anonymous',
      topic: story.topic,
      contentWarning: story.contentWarning,
      body: story.body,
      reactions: { counts: { RELATABLE: 0, SUPPORT: 0, SAME_HERE: 0, HEART: 0 }, mine: {} },
      repliesCount: 0,
      createdAt: story.createdAt.toISOString(),
    },
  });
});

storiesRouter.post('/:id/react', requireAuth, async (req, res) => {
  const kind = String(req.body?.kind || '');
  if (!['RELATABLE', 'SUPPORT', 'SAME_HERE', 'HEART'].includes(kind)) {
    res.status(400).json({ error: 'Invalid reaction' });
    return;
  }

  const storyId = String(req.params.id);
  const existing = await prisma.anonymousStoryReaction.findUnique({
    where: { storyId_userId_kind: { storyId, userId: req.user!.id, kind } },
  });

  if (existing) {
    await prisma.anonymousStoryReaction.delete({ where: { id: existing.id } });
  } else {
    await prisma.anonymousStoryReaction.create({
      data: { storyId, userId: req.user!.id, kind },
    });
  }

  const all = await prisma.anonymousStoryReaction.findMany({
    where: { storyId },
    select: { kind: true, userId: true },
  });

  res.json({ reactions: formatReactions(all, req.user!.id) });
});

storiesRouter.post('/:id/reply', requireAuth, async (req, res) => {
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  if (!body || body.length > 1000) {
    res.status(400).json({ error: 'Reply must be between 1 and 1000 characters' });
    return;
  }

  const story = await prisma.anonymousStory.findUnique({
    where: { id: String(req.params.id) },
  });
  if (!story || story.hidden) {
    res.status(404).json({ error: 'Story not found' });
    return;
  }

  const reply = await prisma.anonymousStoryReply.create({
    data: {
      storyId: story.id,
      authorId: req.user!.id,
      alias: makeAlias(),
      body,
    },
  });

  if (story.authorId !== req.user!.id) {
    await prisma.notification.create({
      data: {
        userId: story.authorId,
        type: 'COMMENT',
        title: 'New anonymous reply',
        body: 'Someone replied to your anonymous story.',
        linkUrl: `/stories`,
      },
    });
  }

  res.status(201).json({
    reply: {
      id: reply.id,
      alias: 'Anonymous',
      body: reply.body,
      createdAt: reply.createdAt.toISOString(),
    },
  });
});

storiesRouter.delete('/:id', requireAuth, async (req, res) => {
  const story = await prisma.anonymousStory.findUnique({ where: { id: String(req.params.id) } });
  if (!story) {
    res.status(404).json({ error: 'Story not found' });
    return;
  }
  if (story.authorId !== req.user!.id) {
    res.status(403).json({ error: 'Not authorized' });
    return;
  }
  await prisma.anonymousStory.delete({ where: { id: story.id } });
  res.json({ ok: true });
});

storiesRouter.post('/:id/report', requireAuth, async (req, res) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'other';
  await prisma.report.create({
    data: {
      reporterId: req.user!.id,
      targetType: 'POST',
      targetId: String(req.params.id),
      reason: 'OTHER',
    },
  });
  res.status(201).json({ ok: true });
});
