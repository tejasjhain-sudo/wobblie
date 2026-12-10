import { prisma } from '@echo/database';

/**
 * Extract unique lowercase usernames from @mention tokens in text.
 */
export function extractMentionUsernames(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9_]{2,30})/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}

/**
 * Notify valid mentioned users (excluding actor and blocked users).
 */
export async function notifyMentionedUsers(params: {
  actorId: string;
  actorUsername: string;
  text: string;
  title: string;
  linkUrl: string;
  isAnonymous?: boolean;
}): Promise<void> {
  const usernames = extractMentionUsernames(params.text);
  if (usernames.length === 0) return;

  const profiles = await prisma.profile.findMany({
    where: {
      username: { in: usernames },
      user: { status: 'ACTIVE' },
    },
    select: { userId: true, username: true },
  });

  if (profiles.length === 0) return;

  const blocks = await prisma.block.findMany({
    where: {
      OR: [
        { blockerId: params.actorId, blockedId: { in: profiles.map((p) => p.userId) } },
        { blockedId: params.actorId, blockerId: { in: profiles.map((p) => p.userId) } },
      ],
    },
    select: { blockerId: true, blockedId: true },
  });

  const blockedSet = new Set<string>();
  for (const b of blocks) {
    blockedSet.add(b.blockerId === params.actorId ? b.blockedId : b.blockerId);
  }

  const actorLabel = params.isAnonymous ? 'Someone' : `@${params.actorUsername}`;

  const targets = profiles.filter(
    (p) => p.userId !== params.actorId && !blockedSet.has(p.userId)
  );

  if (targets.length === 0) return;

  await prisma.notification.createMany({
    data: targets.map((t) => ({
      userId: t.userId,
      type: 'COMMENT',
      title: `${actorLabel} ${params.title}`,
      body: params.text.slice(0, 140),
      linkUrl: params.linkUrl,
    })),
  });
}
