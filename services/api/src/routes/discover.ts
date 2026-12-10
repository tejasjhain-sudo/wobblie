import { Router } from 'express';
import { prisma } from '@echo/database';
import { toPublicAuthorDTO } from '@echo/shared';
import { requireAuth } from '../middleware/auth.js';
import { resolveMediaUrl } from '../lib/s3.js';
import { optionalAuth } from '../middleware/auth.js';

export const discoverRouter = Router();

discoverRouter.get('/', optionalAuth, async (req, res) => {
  const q = String(req.query.q || '').trim();

  const [interests, communities, trendingPosts, people] = await Promise.all([
    prisma.interest.findMany({ take: 12, orderBy: { name: 'asc' } }),
    prisma.community.findMany({
      take: 6,
      where: q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
            ],
          }
        : undefined,
      include: { _count: { select: { memberships: true } } },
      orderBy: { memberships: { _count: 'desc' } },
    }),
    prisma.post.findMany({
      take: 10,
      where: {
        isRemoved: false,
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { body: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ reactions: { _count: 'desc' } }, { comments: { _count: 'desc' } }],
      include: {
        author: { include: { profile: { select: { username: true, avatarUrl: true } } } },
        community: { select: { id: true, slug: true, name: true } },
        _count: { select: { reactions: true, comments: true } },
      },
    }),
    q
      ? prisma.profile.findMany({
          take: 8,
          where: { username: { contains: q, mode: 'insensitive' } },
          select: { username: true, bio: true, avatarUrl: true },
        })
      : prisma.profile.findMany({
          take: 6,
          orderBy: { createdAt: 'desc' },
          select: { username: true, bio: true, avatarUrl: true },
        }),
  ]);

  res.json({
    interests,
    communities: communities.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description,
      memberCount: c._count.memberships,
      topics: c.topics,
    })),
    trendingPosts: trendingPosts.map((p) => ({
      id: p.id,
      type: p.type,
      title: p.title,
      body: p.body,
      isAnonymous: p.isAnonymous,
      author: toPublicAuthorDTO({
        isAnonymous: p.isAnonymous,
        anonymousAlias: p.anonymousAlias,
        username: p.author.profile?.username,
        avatarUrl: p.author.profile?.avatarUrl,
      }),
      community: p.community,
      reactionsCount: p._count.reactions,
      commentsCount: p._count.comments,
      createdAt: p.createdAt.toISOString(),
    })),
    people,
  });
});

discoverRouter.get('/interests', async (_req, res) => {
  const interests = await prisma.interest.findMany({ orderBy: { category: 'asc' } });
  res.json({ interests });
});

discoverRouter.get('/match', requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const [me, blocks, connections, candidates] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      include: {
        interests: { include: { interest: true } },
        communityMemberships: { select: { communityId: true } },
      },
    }),
    prisma.block.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    }),
    prisma.connection.findMany({
      where: { OR: [{ requesterId: userId }, { addresseeId: userId }] },
      select: { requesterId: true, addresseeId: true, status: true },
    }),
    prisma.user.findMany({
      where: { id: { not: userId }, status: 'ACTIVE', profile: { isNot: null } },
      take: 40,
      include: {
        profile: { select: { username: true, bio: true, avatarUrl: true } },
        interests: { include: { interest: true } },
        communityMemberships: { include: { community: { select: { id: true, name: true } } } },
      },
    }),
  ]);

  const blockedIds = new Set<string>();
  for (const b of blocks) {
    blockedIds.add(b.blockerId === userId ? b.blockedId : b.blockerId);
  }

  const connMap = new Map<string, string>();
  for (const c of connections) {
    const otherId = c.requesterId === userId ? c.addresseeId : c.requesterId;
    connMap.set(otherId, c.status);
  }

  const myInterestIds = new Set((me?.interests || []).map((i) => i.interestId));
  const myCommunityIds = new Set((me?.communityMemberships || []).map((m) => m.communityId));

  const scored = await Promise.all(
    candidates
      .filter((u) => !blockedIds.has(u.id) && u.profile?.username)
      .map(async (u) => {
        const sharedInterests = u.interests
          .filter((i) => myInterestIds.has(i.interestId))
          .map((i) => i.interest.name);
        const sharedCommunities = u.communityMemberships
          .filter((m) => myCommunityIds.has(m.communityId))
          .map((m) => m.community.name);

        const interestScore =
          myInterestIds.size > 0
            ? Math.min(1, sharedInterests.length / Math.max(1, myInterestIds.size)) * 55
            : 25;
        const communityScore =
          myCommunityIds.size > 0
            ? Math.min(1, sharedCommunities.length / Math.max(1, myCommunityIds.size)) * 30
            : 10;
        const baseScore = u.profile?.bio ? 15 : 5;
        const matchPercent = Math.min(99, Math.max(15, Math.round(interestScore + communityScore + baseScore)));

        const reasons: string[] = [];
        if (sharedInterests.length > 0) {
          reasons.push(`Shares ${sharedInterests.slice(0, 2).join(', ')}`);
        }
        if (sharedCommunities.length > 0) {
          reasons.push(`Member of ${sharedCommunities[0]}`);
        }
        if (reasons.length === 0) {
          reasons.push('Active in ECHO discussions');
        }

        return {
          username: u.profile!.username,
          bio: u.profile!.bio || '',
          avatarUrl: await resolveMediaUrl(u.profile!.avatarUrl),
          matchPercent,
          sharedInterests,
          sharedCommunities,
          reason: reasons.join(' · '),
          connectionStatus: connMap.get(u.id) || 'NONE',
        };
      })
  );

  scored.sort((a, b) => b.matchPercent - a.matchPercent);
  res.json({ matches: scored });
});
