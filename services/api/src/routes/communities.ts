import { Router } from 'express';
import { prisma } from '@echo/database';
import { createCommunitySchema } from '@echo/shared';
import { optionalAuth, requireAuth } from '../middleware/auth.js';

export const communitiesRouter = Router();

communitiesRouter.get('/', optionalAuth, async (req, res) => {
  const q = String(req.query.q || '').trim();

  const communities = await prisma.community.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        }
      : undefined,
    orderBy: { createdAt: 'desc' },
    include: {
      _count: { select: { memberships: true } },
      ...(req.user
        ? { memberships: { where: { userId: req.user.id }, select: { userId: true } } }
        : {}),
    },
  });

  res.json({
    communities: communities.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description,
      iconUrl: c.iconUrl,
      memberCount: c._count.memberships,
      topics: c.topics,
      rules: c.rules,
      isMember: req.user ? (c.memberships?.length ?? 0) > 0 : false,
      createdAt: c.createdAt.toISOString(),
    })),
  });
});

communitiesRouter.get('/:slug', optionalAuth, async (req, res) => {
  const community = await prisma.community.findUnique({
    where: { slug: String(req.params.slug) },
    include: {
      _count: { select: { memberships: true } },
      ...(req.user
        ? { memberships: { where: { userId: req.user.id }, select: { userId: true } } }
        : {}),
    },
  });

  if (!community) {
    res.status(404).json({ error: 'Community not found' });
    return;
  }

  res.json({
    community: {
      id: community.id,
      slug: community.slug,
      name: community.name,
      description: community.description,
      iconUrl: community.iconUrl,
      memberCount: community._count.memberships,
      topics: community.topics,
      rules: community.rules,
      isMember: req.user ? (community.memberships?.length ?? 0) > 0 : false,
      createdAt: community.createdAt.toISOString(),
    },
  });
});

communitiesRouter.post('/', requireAuth, async (req, res) => {
  const parsed = createCommunitySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid community data' });
    return;
  }

  const existing = await prisma.community.findUnique({
    where: { slug: parsed.data.slug },
    select: { id: true },
  });

  if (existing) {
    res.status(409).json({ error: 'A community with this slug already exists' });
    return;
  }

  const community = await prisma.community.create({
    data: {
      name: parsed.data.name,
      slug: parsed.data.slug,
      description: parsed.data.description,
      rules: parsed.data.rules,
      topics: parsed.data.topics,
      memberships: {
        create: { userId: req.user!.id },
      },
      moderators: {
        create: { userId: req.user!.id },
      },
    },
  });

  res.status(201).json({ community });
});

communitiesRouter.post('/:slug/join', requireAuth, async (req, res) => {
  const community = await prisma.community.findUnique({
    where: { slug: String(req.params.slug) },
    select: { id: true },
  });

  if (!community) {
    res.status(404).json({ error: 'Community not found' });
    return;
  }

  await prisma.communityMembership.upsert({
    where: { userId_communityId: { userId: req.user!.id, communityId: community.id } },
    update: {},
    create: { userId: req.user!.id, communityId: community.id },
  });

  res.json({ joined: true });
});

communitiesRouter.post('/:slug/leave', requireAuth, async (req, res) => {
  const community = await prisma.community.findUnique({
    where: { slug: String(req.params.slug) },
    select: { id: true },
  });

  if (!community) {
    res.status(404).json({ error: 'Community not found' });
    return;
  }

  await prisma.communityMembership.deleteMany({
    where: { userId: req.user!.id, communityId: community.id },
  });

  res.json({ joined: false });
});

communitiesRouter.get('/:slug/members', optionalAuth, async (req, res) => {
  const community = await prisma.community.findUnique({
    where: { slug: String(req.params.slug) },
    select: { id: true },
  });

  if (!community) {
    res.status(404).json({ error: 'Community not found' });
    return;
  }

  const memberships = await prisma.communityMembership.findMany({
    where: { communityId: community.id },
    orderBy: { joinedAt: 'desc' },
    take: 50,
    include: {
      user: {
        include: {
          profile: { select: { username: true, bio: true, avatarUrl: true } },
        },
      },
    },
  });

  res.json({
    members: memberships.map((m) => ({
      username: m.user.profile?.username ?? 'member',
      bio: m.user.profile?.bio ?? '',
      joinedAt: m.joinedAt.toISOString(),
    })),
  });
});
