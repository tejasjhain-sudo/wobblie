import { Router } from 'express';
import { prisma } from '@echo/database';
import { updateSettingsSchema } from '@echo/shared';
import { resolveMediaUrl } from '../lib/s3.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { formatPost } from './posts.js';
import {
  getPresenceForViewer,
  getActivityVisibility,
  setActivityVisibility,
  type ActivityVisibility,
} from '../lib/presence.js';

export const usersRouter = Router();

usersRouter.get('/search/mentions', optionalAuth, async (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const profiles = await prisma.profile.findMany({
    where: {
      user: { status: 'ACTIVE' },
      ...(q ? { username: { startsWith: q } } : {}),
    },
    take: 8,
    select: { username: true, avatarUrl: true },
  });
  const users = await Promise.all(
    profiles.map(async (p) => ({
      username: p.username,
      avatarUrl: await resolveMediaUrl(p.avatarUrl),
    }))
  );
  res.json({ users });
});

usersRouter.get('/:username', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const profile = await prisma.profile.findUnique({
    where: { username },
    include: {
      user: {
        include: {
          interests: { include: { interest: true } },
          communityMemberships: {
            include: { community: { select: { id: true, slug: true, name: true } } },
          },
          posts: {
            where: { isAnonymous: false, isRemoved: false, visibility: 'PUBLIC' },
            orderBy: { createdAt: 'desc' },
            take: 20,
            include: {
              author: { include: { profile: true } },
              community: { select: { id: true, slug: true, name: true } },
              media: true,
              poll: {
                include: {
                  options: {
                    include: {
                      _count: { select: { votes: true } },
                      votes: req.user ? { where: { userId: req.user.id } } : false,
                    },
                  },
                },
              },
              reactions: req.user ? { where: { userId: req.user.id } } : false,
              savedBy: req.user ? { where: { userId: req.user.id } } : false,
              _count: { select: { reactions: true, comments: true } },
            },
          },
        },
      },
    },
  });

  if (!profile) {
    const held = await prisma.usernameHistory.findFirst({
      where: { oldUsername: username, heldUntil: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (held) {
      const currentProfile = await prisma.profile.findUnique({
        where: { userId: held.userId },
        select: { username: true },
      });
      if (currentProfile && currentProfile.username !== username) {
        res.status(200).json({ redirectToUsername: currentProfile.username });
        return;
      }
    }
    res.status(404).json({ error: 'Profile not found' });
    return;
  }
  if (profile.user.status === 'DELETED') {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const avatarUrl = await resolveMediaUrl(profile.avatarUrl);

  let connectionStatus: 'NONE' | 'PENDING_OUTGOING' | 'PENDING_INCOMING' | 'ACCEPTED' = 'NONE';
  let connectionId: string | null = null;

  if (req.user && req.user.id !== profile.userId) {
    const conn = await prisma.connection.findFirst({
      where: {
        OR: [
          { requesterId: req.user.id, addresseeId: profile.userId },
          { requesterId: profile.userId, addresseeId: req.user.id },
        ],
      },
    });
    if (conn) {
      connectionId = conn.id;
      if (conn.status === 'ACCEPTED') {
        connectionStatus = 'ACCEPTED';
      } else if (conn.status === 'PENDING') {
        connectionStatus =
          conn.requesterId === req.user.id ? 'PENDING_OUTGOING' : 'PENDING_INCOMING';
      }
    }
  }

  const [followersCount, followingCount, connectionsCount, postsCount, followRecord] =
    await Promise.all([
      prisma.follow.count({ where: { followingId: profile.userId } }),
      prisma.follow.count({ where: { followerId: profile.userId } }),
      prisma.connection.count({
        where: {
          status: 'ACCEPTED',
          OR: [{ requesterId: profile.userId }, { addresseeId: profile.userId }],
        },
      }),
      prisma.post.count({
        where: { authorId: profile.userId, isAnonymous: false, visibility: 'PUBLIC' },
      }),
      req.user
        ? prisma.follow.findUnique({
            where: {
              followerId_followingId: { followerId: req.user.id, followingId: profile.userId },
            },
          })
        : Promise.resolve(null),
    ]);

  const [avatarUrl, bannerUrl] = await Promise.all([
    resolveMediaUrl(profile.avatarUrl),
    resolveMediaUrl(profile.bannerUrl),
  ]);

  res.json({
    profile: {
      username: profile.username,
      displayName: profile.displayName ?? null,
      bio: profile.bio,
      avatarUrl,
      bannerUrl,
      connectionStatus,
      connectionId,
      isFollowing: Boolean(followRecord),
      presence: getPresenceForViewer({
        targetUserId: profile.userId,
        viewerUserId: req.user?.id,
        isConnected: connectionStatus === 'ACCEPTED',
      }),
      stats: {
        postsCount,
        followersCount,
        followingCount,
        connectionsCount,
      },
      createdAt: profile.createdAt.toISOString(),
      interests: profile.user.interests.map((ui) => ui.interest),
      communities: profile.user.communityMemberships.map((m) => m.community),
      publicPosts: await Promise.all(
        profile.user.posts.map((p) => formatPost(p, req.user?.id)),
      ),
    },
  });
});

usersRouter.post('/:username/block', requireAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target || target.userId === req.user!.id) {
    res.status(400).json({ error: 'Invalid user' });
    return;
  }

  await prisma.block.upsert({
    where: { blockerId_blockedId: { blockerId: req.user!.id, blockedId: target.userId } },
    update: {},
    create: { blockerId: req.user!.id, blockedId: target.userId },
  });
  res.json({ blocked: true });
});

usersRouter.post('/:username/mute', requireAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target || target.userId === req.user!.id) {
    res.status(400).json({ error: 'Invalid user' });
    return;
  }

  await prisma.mute.upsert({
    where: { muterId_mutedId: { muterId: req.user!.id, mutedId: target.userId } },
    update: {},
    create: { muterId: req.user!.id, mutedId: target.userId },
  });
  res.json({ muted: true });
});

usersRouter.patch('/me/settings', requireAuth, async (req, res) => {
  const parsed = updateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings' });
    return;
  }

  const settings = await prisma.userSettings.upsert({
    where: { userId: req.user!.id },
    update: parsed.data,
    create: { userId: req.user!.id, ...parsed.data },
  });

  res.json({ settings });
});

usersRouter.patch('/me/profile', requireAuth, async (req, res) => {
  const displayName =
    req.body?.displayName === null
      ? null
      : typeof req.body?.displayName === 'string'
      ? req.body.displayName.trim().slice(0, 60) || null
      : undefined;
  const bio = typeof req.body?.bio === 'string' ? req.body.bio.slice(0, 300) : undefined;
  const avatarUrl =
    req.body?.avatarUrl === null
      ? null
      : typeof req.body?.avatarUrl === 'string'
      ? req.body.avatarUrl
      : undefined;
  const bannerUrl =
    req.body?.bannerUrl === null
      ? null
      : typeof req.body?.bannerUrl === 'string'
      ? req.body.bannerUrl
      : undefined;

  const updated = await prisma.profile.update({
    where: { userId: req.user!.id },
    data: {
      ...(displayName !== undefined ? { displayName } : {}),
      ...(bio !== undefined ? { bio } : {}),
      ...(avatarUrl !== undefined ? { avatarUrl } : {}),
      ...(bannerUrl !== undefined ? { bannerUrl } : {}),
    },
  });

  const [resolvedAvatar, resolvedBanner] = await Promise.all([
    resolveMediaUrl(updated.avatarUrl),
    resolveMediaUrl(updated.bannerUrl),
  ]);
  res.json({
    profile: {
      username: updated.username,
      displayName: updated.displayName ?? null,
      bio: updated.bio,
      avatarUrl: resolvedAvatar,
      bannerUrl: resolvedBanner,
    },
  });
});

usersRouter.get('/me/studio', requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const [posts, reels, connectionsCount] = await Promise.all([
    prisma.post.findMany({
      where: { authorId: userId, isRemoved: false },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { _count: { select: { reactions: true, comments: true } } },
    }),
    prisma.reel.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { _count: { select: { likes: true } } },
    }),
    prisma.connection.count({
      where: {
        status: 'ACCEPTED',
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
    }),
  ]);

  const totalReactions = posts.reduce((acc, p) => acc + p._count.reactions, 0);
  const totalComments = posts.reduce((acc, p) => acc + p._count.comments, 0);
  const totalReelViews = reels.reduce((acc, r) => acc + r.viewsCount, 0);
  const totalReelLikes = reels.reduce((acc, r) => acc + r._count.likes, 0);

  res.json({
    stats: {
      postsCount: posts.length,
      reelsCount: reels.length,
      totalReactions: totalReactions + totalReelLikes,
      totalComments,
      totalReelViews,
      connectionsCount,
    },
    posts: posts.map((p) => ({
      id: p.id,
      type: p.type,
      title: p.title,
      body: p.body,
      isAnonymous: p.isAnonymous,
      reactionsCount: p._count.reactions,
      commentsCount: p._count.comments,
      createdAt: p.createdAt.toISOString(),
    })),
    reels: reels.map((r) => ({
      id: r.id,
      caption: r.caption,
      viewsCount: r.viewsCount,
      likesCount: r._count.likes,
      isDraft: r.isDraft,
      createdAt: r.createdAt.toISOString(),
    })),
  });
});

usersRouter.post('/:username/follow', requireAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target || target.userId === req.user!.id) {
    res.status(400).json({ error: 'Cannot follow this user' });
    return;
  }

  const blocked = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: target.userId, blockedId: req.user!.id },
        { blockerId: req.user!.id, blockedId: target.userId },
      ],
    },
  });
  if (blocked) {
    res.status(403).json({ error: 'Cannot follow blocked user' });
    return;
  }

  const existing = await prisma.follow.findUnique({
    where: {
      followerId_followingId: { followerId: req.user!.id, followingId: target.userId },
    },
  });

  if (existing) {
    await prisma.follow.delete({ where: { id: existing.id } });
  } else {
    await prisma.follow.create({
      data: { followerId: req.user!.id, followingId: target.userId },
    });
    await prisma.notification.create({
      data: {
        userId: target.userId,
        type: 'CONNECTION_REQUEST',
        title: 'New follower',
        body: `@${req.user!.username ?? 'someone'} started following you`,
        linkUrl: req.user!.username ? `/profile/${req.user!.username}` : undefined,
      },
    });
  }

  const followersCount = await prisma.follow.count({ where: { followingId: target.userId } });
  res.json({ following: !existing, followersCount });
});

usersRouter.get('/:username/followers', optionalAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const follows = await prisma.follow.findMany({
    where: { followingId: target.userId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  const profiles = await prisma.profile.findMany({
    where: { userId: { in: follows.map((f) => f.followerId) } },
    select: { userId: true, username: true, bio: true, avatarUrl: true },
  });
  const users = await Promise.all(
    profiles.map(async (p) => ({
      username: p.username,
      bio: p.bio || '',
      avatarUrl: await resolveMediaUrl(p.avatarUrl),
    }))
  );
  res.json({ users });
});

usersRouter.get('/:username/posts', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 10, 30);
  const cursor = req.query.cursor ? String(req.query.cursor) : undefined;
  const tabType = String(req.query.type || 'ALL').toUpperCase();

  const target = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const typeFilter: any =
    tabType === 'REELS'
      ? { type: 'VIDEO' }
      : tabType === 'PHOTOS'
        ? { type: 'IMAGE' }
        : tabType === 'TEXT'
          ? { type: { in: ['TEXT', 'QUESTION', 'POLL'] }, media: { none: {} } }
          : {};

  const posts = await prisma.post.findMany({
    where: {
      authorId: target.userId,
      isAnonymous: false,
      isRemoved: false,
      visibility: 'PUBLIC',
      ...typeFilter,
    },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      author: { include: { profile: true } },
      community: { select: { id: true, slug: true, name: true } },
      media: true,
      poll: {
        include: {
          options: {
            include: {
              _count: { select: { votes: true } },
              votes: req.user ? { where: { userId: req.user.id } } : false,
            },
          },
        },
      },
      reactions: req.user ? { where: { userId: req.user.id } } : false,
      savedBy: req.user ? { where: { userId: req.user.id } } : false,
      _count: { select: { reactions: true, comments: true } },
    },
  });

  const hasMore = posts.length > limit;
  const items = hasMore ? posts.slice(0, limit) : posts;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  res.json({
    posts: await Promise.all(items.map((p) => formatPost(p, req.user?.id))),
    nextCursor,
  });
});

usersRouter.get('/:username/replies', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 10, 30);
  const cursor = req.query.cursor ? String(req.query.cursor) : undefined;

  const target = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const comments = await prisma.comment.findMany({
    where: {
      authorId: target.userId,
      isAnonymous: false,
      isRemoved: false,
      post: { isRemoved: false, visibility: 'PUBLIC' },
    },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      post: {
        select: {
          id: true,
          title: true,
          body: true,
          isAnonymous: true,
          createdAt: true,
          author: { select: { profile: { select: { username: true } } } },
        },
      },
    },
  });

  const hasMore = comments.length > limit;
  const items = hasMore ? comments.slice(0, limit) : comments;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  res.json({
    replies: items.map((c) => ({
      id: c.id,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
      post: {
        id: c.post.id,
        title: c.post.title,
        body: c.post.body,
        authorUsername: c.post.isAnonymous ? 'Anonymous' : c.post.author?.profile?.username || 'user',
        createdAt: c.post.createdAt.toISOString(),
      },
    })),
    nextCursor,
  });
});

usersRouter.get('/:username/media', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 18, 36);
  const cursor = req.query.cursor ? String(req.query.cursor) : undefined;

  const target = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const mediaItems = await prisma.postMedia.findMany({
    where: {
      post: {
        authorId: target.userId,
        isAnonymous: false,
        isRemoved: false,
        visibility: 'PUBLIC',
      },
    },
    orderBy: { post: { createdAt: 'desc' } },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      post: { select: { id: true, type: true, body: true, createdAt: true } },
    },
  });

  const hasMore = mediaItems.length > limit;
  const items = hasMore ? mediaItems.slice(0, limit) : mediaItems;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  const resolved = await Promise.all(
    items.map(async (m) => ({
      id: m.id,
      url: await resolveMediaUrl(m.url),
      postId: m.post.id,
      postType: m.post.type,
      caption: m.post.body,
      createdAt: m.post.createdAt.toISOString(),
    }))
  );

  res.json({
    media: resolved.filter((m) => Boolean(m.url)),
    nextCursor,
  });
});

usersRouter.get('/:username/liked', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 10, 30);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  const target = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const reactions = await prisma.reaction.findMany({
    where: {
      userId: target.userId,
      post: { isRemoved: false, visibility: 'PUBLIC' },
    },
    orderBy: { createdAt: 'desc' },
    skip: offset,
    take: limit + 1,
    include: {
      post: {
        include: {
          author: { include: { profile: true } },
          community: { select: { id: true, slug: true, name: true } },
          media: true,
          poll: {
            include: {
              options: {
                include: {
                  _count: { select: { votes: true } },
                  votes: req.user ? { where: { userId: req.user.id } } : false,
                },
              },
            },
          },
          reactions: req.user ? { where: { userId: req.user.id } } : false,
          savedBy: req.user ? { where: { userId: req.user.id } } : false,
          _count: { select: { reactions: true, comments: true } },
        },
      },
    },
  });

  const hasMore = reactions.length > limit;
  const items = hasMore ? reactions.slice(0, limit) : reactions;
  const nextCursor = hasMore ? String(offset + limit) : null;

  res.json({
    posts: await Promise.all(items.map((r) => formatPost(r.post, req.user?.id))),
    nextCursor,
  });
});

usersRouter.get('/me/activity-visibility', requireAuth, async (req, res) => {
  res.json({ visibility: getActivityVisibility(req.user!.id) });
});

usersRouter.patch('/me/activity-visibility', requireAuth, async (req, res) => {
  const v = String(req.body?.visibility || '').toUpperCase();
  if (v !== 'EVERYONE' && v !== 'CONNECTIONS' && v !== 'NOBODY') {
    res.status(400).json({ error: 'Invalid visibility option' });
    return;
  }
  setActivityVisibility(req.user!.id, v as ActivityVisibility);
  res.json({ visibility: v });
});

usersRouter.post('/:username/connect', requireAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target || target.userId === req.user!.id) {
    res.status(400).json({ error: 'Invalid user' });
    return;
  }

  const existing = await prisma.connection.findFirst({
    where: {
      OR: [
        { requesterId: req.user!.id, addresseeId: target.userId },
        { requesterId: target.userId, addresseeId: req.user!.id },
      ],
    },
  });

  if (existing) {
    res.json({ connection: existing });
    return;
  }

  const connection = await prisma.connection.create({
    data: {
      requesterId: req.user!.id,
      addresseeId: target.userId,
      status: 'PENDING',
    },
  });

  res.status(201).json({ connection });
});

usersRouter.delete('/:username/connect', requireAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  await prisma.connection.deleteMany({
    where: {
      OR: [
        { requesterId: req.user!.id, addresseeId: target.userId },
        { requesterId: target.userId, addresseeId: req.user!.id },
      ],
    },
  });

  res.json({ ok: true });
});

usersRouter.patch('/connections/:id', requireAuth, async (req, res) => {
  const id = String(req.params.id);
  const action = String(req.body?.action || '').toUpperCase();
  if (action !== 'ACCEPT' && action !== 'DECLINE') {
    res.status(400).json({ error: 'Invalid action' });
    return;
  }

  const conn = await prisma.connection.findUnique({ where: { id } });
  if (!conn || conn.addresseeId !== req.user!.id || conn.status !== 'PENDING') {
    res.status(404).json({ error: 'Connection request not found' });
    return;
  }

  if (action === 'DECLINE') {
    await prisma.connection.delete({ where: { id } });
    res.json({ ok: true, status: 'DECLINED' });
    return;
  }

  const updated = await prisma.connection.update({
    where: { id },
    data: { status: 'ACCEPTED' },
  });

  res.json({ ok: true, connection: updated });
});

usersRouter.get('/:username/following', optionalAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const follows = await prisma.follow.findMany({
    where: { followerId: target.userId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  const profiles = await prisma.profile.findMany({
    where: { userId: { in: follows.map((f) => f.followingId) } },
    select: { userId: true, username: true, bio: true, avatarUrl: true },
  });
  const users = await Promise.all(
    profiles.map(async (p) => ({
      username: p.username,
      bio: p.bio || '',
      avatarUrl: await resolveMediaUrl(p.avatarUrl),
    }))
  );
  res.json({ users });
});

usersRouter.get('/:username/posts', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 10, 30);
  const cursor = req.query.cursor ? String(req.query.cursor) : undefined;
  const tabType = String(req.query.type || 'ALL').toUpperCase();

  const target = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const typeFilter: any =
    tabType === 'REELS'
      ? { type: 'VIDEO' }
      : tabType === 'PHOTOS'
        ? { type: 'IMAGE' }
        : tabType === 'TEXT'
          ? { type: { in: ['TEXT', 'QUESTION', 'POLL'] }, media: { none: {} } }
          : {};

  const posts = await prisma.post.findMany({
    where: {
      authorId: target.userId,
      isAnonymous: false,
      isRemoved: false,
      visibility: 'PUBLIC',
      ...typeFilter,
    },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      author: { include: { profile: true } },
      community: { select: { id: true, slug: true, name: true } },
      media: true,
      poll: {
        include: {
          options: {
            include: {
              _count: { select: { votes: true } },
              votes: req.user ? { where: { userId: req.user.id } } : false,
            },
          },
        },
      },
      reactions: req.user ? { where: { userId: req.user.id } } : false,
      savedBy: req.user ? { where: { userId: req.user.id } } : false,
      _count: { select: { reactions: true, comments: true } },
    },
  });

  const hasMore = posts.length > limit;
  const items = hasMore ? posts.slice(0, limit) : posts;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  res.json({
    posts: await Promise.all(items.map((p) => formatPost(p, req.user?.id))),
    nextCursor,
  });
});

usersRouter.get('/:username/replies', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 10, 30);
  const cursor = req.query.cursor ? String(req.query.cursor) : undefined;

  const target = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const comments = await prisma.comment.findMany({
    where: {
      authorId: target.userId,
      isAnonymous: false,
      isRemoved: false,
      post: { isRemoved: false, visibility: 'PUBLIC' },
    },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      post: {
        select: {
          id: true,
          title: true,
          body: true,
          isAnonymous: true,
          createdAt: true,
          author: { select: { profile: { select: { username: true } } } },
        },
      },
    },
  });

  const hasMore = comments.length > limit;
  const items = hasMore ? comments.slice(0, limit) : comments;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  res.json({
    replies: items.map((c) => ({
      id: c.id,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
      post: {
        id: c.post.id,
        title: c.post.title,
        body: c.post.body,
        authorUsername: c.post.isAnonymous ? 'Anonymous' : c.post.author?.profile?.username || 'user',
        createdAt: c.post.createdAt.toISOString(),
      },
    })),
    nextCursor,
  });
});

usersRouter.get('/:username/media', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 18, 36);
  const cursor = req.query.cursor ? String(req.query.cursor) : undefined;

  const target = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const mediaItems = await prisma.postMedia.findMany({
    where: {
      post: {
        authorId: target.userId,
        isAnonymous: false,
        isRemoved: false,
        visibility: 'PUBLIC',
      },
    },
    orderBy: { post: { createdAt: 'desc' } },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      post: { select: { id: true, type: true, body: true, createdAt: true } },
    },
  });

  const hasMore = mediaItems.length > limit;
  const items = hasMore ? mediaItems.slice(0, limit) : mediaItems;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  const resolved = await Promise.all(
    items.map(async (m) => ({
      id: m.id,
      url: await resolveMediaUrl(m.url),
      postId: m.post.id,
      postType: m.post.type,
      caption: m.post.body,
      createdAt: m.post.createdAt.toISOString(),
    }))
  );

  res.json({
    media: resolved.filter((m) => Boolean(m.url)),
    nextCursor,
  });
});

usersRouter.get('/:username/liked', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 10, 30);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  const target = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const reactions = await prisma.reaction.findMany({
    where: {
      userId: target.userId,
      post: { isRemoved: false, visibility: 'PUBLIC' },
    },
    orderBy: { createdAt: 'desc' },
    skip: offset,
    take: limit + 1,
    include: {
      post: {
        include: {
          author: { include: { profile: true } },
          community: { select: { id: true, slug: true, name: true } },
          media: true,
          poll: {
            include: {
              options: {
                include: {
                  _count: { select: { votes: true } },
                  votes: req.user ? { where: { userId: req.user.id } } : false,
                },
              },
            },
          },
          reactions: req.user ? { where: { userId: req.user.id } } : false,
          savedBy: req.user ? { where: { userId: req.user.id } } : false,
          _count: { select: { reactions: true, comments: true } },
        },
      },
    },
  });

  const hasMore = reactions.length > limit;
  const items = hasMore ? reactions.slice(0, limit) : reactions;
  const nextCursor = hasMore ? String(offset + limit) : null;

  res.json({
    posts: await Promise.all(items.map((r) => formatPost(r.post, req.user?.id))),
    nextCursor,
  });
});

usersRouter.get('/me/activity-visibility', requireAuth, async (req, res) => {
  res.json({ visibility: getActivityVisibility(req.user!.id) });
});

usersRouter.patch('/me/activity-visibility', requireAuth, async (req, res) => {
  const v = String(req.body?.visibility || '').toUpperCase();
  if (v !== 'EVERYONE' && v !== 'CONNECTIONS' && v !== 'NOBODY') {
    res.status(400).json({ error: 'Invalid visibility option' });
    return;
  }
  setActivityVisibility(req.user!.id, v as ActivityVisibility);
  res.json({ visibility: v });
});

usersRouter.post('/:username/connect', requireAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target || target.userId === req.user!.id) {
    res.status(400).json({ error: 'Invalid user' });
    return;
  }

  const existing = await prisma.connection.findFirst({
    where: {
      OR: [
        { requesterId: req.user!.id, addresseeId: target.userId },
        { requesterId: target.userId, addresseeId: req.user!.id },
      ],
    },
  });

  if (existing) {
    res.json({ connection: existing });
    return;
  }

  const connection = await prisma.connection.create({
    data: {
      requesterId: req.user!.id,
      addresseeId: target.userId,
      status: 'PENDING',
    },
  });

  res.status(201).json({ connection });
});

usersRouter.delete('/:username/connect', requireAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  await prisma.connection.deleteMany({
    where: {
      OR: [
        { requesterId: req.user!.id, addresseeId: target.userId },
        { requesterId: target.userId, addresseeId: req.user!.id },
      ],
    },
  });

  res.json({ ok: true });
});

usersRouter.patch('/connections/:id', requireAuth, async (req, res) => {
  const id = String(req.params.id);
  const action = String(req.body?.action || '').toUpperCase();
  if (action !== 'ACCEPT' && action !== 'DECLINE') {
    res.status(400).json({ error: 'Invalid action' });
    return;
  }

  const conn = await prisma.connection.findUnique({ where: { id } });
  if (!conn || conn.addresseeId !== req.user!.id || conn.status !== 'PENDING') {
    res.status(404).json({ error: 'Connection request not found' });
    return;
  }

  if (action === 'DECLINE') {
    await prisma.connection.delete({ where: { id } });
    res.json({ ok: true, status: 'DECLINED' });
    return;
  }

  const updated = await prisma.connection.update({
    where: { id },
    data: { status: 'ACCEPTED' },
  });

  res.json({ ok: true, connection: updated });
});

usersRouter.get('/:username/connections', optionalAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const conns = await prisma.connection.findMany({
    where: {
      status: 'ACCEPTED',
      OR: [{ requesterId: target.userId }, { addresseeId: target.userId }],
    },
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });
  const otherIds = conns.map((c) => (c.requesterId === target.userId ? c.addresseeId : c.requesterId));
  const profiles = await prisma.profile.findMany({
    where: { userId: { in: otherIds } },
    select: { userId: true, username: true, bio: true, avatarUrl: true },
  });
  const users = await Promise.all(
    profiles.map(async (p) => ({
      username: p.username,
      bio: p.bio || '',
      avatarUrl: await resolveMediaUrl(p.avatarUrl),
    }))
  );
  res.json({ users });
});

usersRouter.get('/:username/posts', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 10, 30);
  const cursor = req.query.cursor ? String(req.query.cursor) : undefined;
  const tabType = String(req.query.type || 'ALL').toUpperCase();

  const target = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const typeFilter: any =
    tabType === 'REELS'
      ? { type: 'VIDEO' }
      : tabType === 'PHOTOS'
        ? { type: 'IMAGE' }
        : tabType === 'TEXT'
          ? { type: { in: ['TEXT', 'QUESTION', 'POLL'] }, media: { none: {} } }
          : {};

  const posts = await prisma.post.findMany({
    where: {
      authorId: target.userId,
      isAnonymous: false,
      isRemoved: false,
      visibility: 'PUBLIC',
      ...typeFilter,
    },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      author: { include: { profile: true } },
      community: { select: { id: true, slug: true, name: true } },
      media: true,
      poll: {
        include: {
          options: {
            include: {
              _count: { select: { votes: true } },
              votes: req.user ? { where: { userId: req.user.id } } : false,
            },
          },
        },
      },
      reactions: req.user ? { where: { userId: req.user.id } } : false,
      savedBy: req.user ? { where: { userId: req.user.id } } : false,
      _count: { select: { reactions: true, comments: true } },
    },
  });

  const hasMore = posts.length > limit;
  const items = hasMore ? posts.slice(0, limit) : posts;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  res.json({
    posts: await Promise.all(items.map((p) => formatPost(p, req.user?.id))),
    nextCursor,
  });
});

usersRouter.get('/:username/replies', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 10, 30);
  const cursor = req.query.cursor ? String(req.query.cursor) : undefined;

  const target = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const comments = await prisma.comment.findMany({
    where: {
      authorId: target.userId,
      isAnonymous: false,
      isRemoved: false,
      post: { isRemoved: false, visibility: 'PUBLIC' },
    },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      post: {
        select: {
          id: true,
          title: true,
          body: true,
          isAnonymous: true,
          createdAt: true,
          author: { select: { profile: { select: { username: true } } } },
        },
      },
    },
  });

  const hasMore = comments.length > limit;
  const items = hasMore ? comments.slice(0, limit) : comments;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  res.json({
    replies: items.map((c) => ({
      id: c.id,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
      post: {
        id: c.post.id,
        title: c.post.title,
        body: c.post.body,
        authorUsername: c.post.isAnonymous ? 'Anonymous' : c.post.author?.profile?.username || 'user',
        createdAt: c.post.createdAt.toISOString(),
      },
    })),
    nextCursor,
  });
});

usersRouter.get('/:username/media', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 18, 36);
  const cursor = req.query.cursor ? String(req.query.cursor) : undefined;

  const target = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const mediaItems = await prisma.postMedia.findMany({
    where: {
      post: {
        authorId: target.userId,
        isAnonymous: false,
        isRemoved: false,
        visibility: 'PUBLIC',
      },
    },
    orderBy: { post: { createdAt: 'desc' } },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      post: { select: { id: true, type: true, body: true, createdAt: true } },
    },
  });

  const hasMore = mediaItems.length > limit;
  const items = hasMore ? mediaItems.slice(0, limit) : mediaItems;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  const resolved = await Promise.all(
    items.map(async (m) => ({
      id: m.id,
      url: await resolveMediaUrl(m.url),
      postId: m.post.id,
      postType: m.post.type,
      caption: m.post.body,
      createdAt: m.post.createdAt.toISOString(),
    }))
  );

  res.json({
    media: resolved.filter((m) => Boolean(m.url)),
    nextCursor,
  });
});

usersRouter.get('/:username/liked', optionalAuth, async (req, res) => {
  const username = String(req.params.username).toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 10, 30);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  const target = await prisma.profile.findUnique({
    where: { username },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const reactions = await prisma.reaction.findMany({
    where: {
      userId: target.userId,
      post: { isRemoved: false, visibility: 'PUBLIC' },
    },
    orderBy: { createdAt: 'desc' },
    skip: offset,
    take: limit + 1,
    include: {
      post: {
        include: {
          author: { include: { profile: true } },
          community: { select: { id: true, slug: true, name: true } },
          media: true,
          poll: {
            include: {
              options: {
                include: {
                  _count: { select: { votes: true } },
                  votes: req.user ? { where: { userId: req.user.id } } : false,
                },
              },
            },
          },
          reactions: req.user ? { where: { userId: req.user.id } } : false,
          savedBy: req.user ? { where: { userId: req.user.id } } : false,
          _count: { select: { reactions: true, comments: true } },
        },
      },
    },
  });

  const hasMore = reactions.length > limit;
  const items = hasMore ? reactions.slice(0, limit) : reactions;
  const nextCursor = hasMore ? String(offset + limit) : null;

  res.json({
    posts: await Promise.all(items.map((r) => formatPost(r.post, req.user?.id))),
    nextCursor,
  });
});

usersRouter.get('/me/activity-visibility', requireAuth, async (req, res) => {
  res.json({ visibility: getActivityVisibility(req.user!.id) });
});

usersRouter.patch('/me/activity-visibility', requireAuth, async (req, res) => {
  const v = String(req.body?.visibility || '').toUpperCase();
  if (v !== 'EVERYONE' && v !== 'CONNECTIONS' && v !== 'NOBODY') {
    res.status(400).json({ error: 'Invalid visibility option' });
    return;
  }
  setActivityVisibility(req.user!.id, v as ActivityVisibility);
  res.json({ visibility: v });
});

usersRouter.post('/:username/connect', requireAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target || target.userId === req.user!.id) {
    res.status(400).json({ error: 'Invalid user' });
    return;
  }

  const existing = await prisma.connection.findFirst({
    where: {
      OR: [
        { requesterId: req.user!.id, addresseeId: target.userId },
        { requesterId: target.userId, addresseeId: req.user!.id },
      ],
    },
  });

  if (existing) {
    res.json({ connection: existing });
    return;
  }

  const connection = await prisma.connection.create({
    data: {
      requesterId: req.user!.id,
      addresseeId: target.userId,
      status: 'PENDING',
    },
  });

  res.status(201).json({ connection });
});

usersRouter.delete('/:username/connect', requireAuth, async (req, res) => {
  const target = await prisma.profile.findUnique({
    where: { username: String(req.params.username).toLowerCase() },
    select: { userId: true },
  });
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  await prisma.connection.deleteMany({
    where: {
      OR: [
        { requesterId: req.user!.id, addresseeId: target.userId },
        { requesterId: target.userId, addresseeId: req.user!.id },
      ],
    },
  });

  res.json({ ok: true });
});

usersRouter.patch('/connections/:id', requireAuth, async (req, res) => {
  const id = String(req.params.id);
  const action = String(req.body?.action || '').toUpperCase();
  if (action !== 'ACCEPT' && action !== 'DECLINE') {
    res.status(400).json({ error: 'Invalid action' });
    return;
  }

  const conn = await prisma.connection.findUnique({ where: { id } });
  if (!conn || conn.addresseeId !== req.user!.id || conn.status !== 'PENDING') {
    res.status(404).json({ error: 'Connection request not found' });
    return;
  }

  if (action === 'DECLINE') {
    await prisma.connection.delete({ where: { id } });
    res.json({ ok: true, status: 'DECLINED' });
    return;
  }

  const updated = await prisma.connection.update({
    where: { id },
    data: { status: 'ACCEPTED' },
  });

  res.json({ ok: true, connection: updated });
});
