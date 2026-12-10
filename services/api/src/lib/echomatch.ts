export interface EchoMatchPostCandidate {
  id: string;
  topicTags: string[];
  communityId: string | null;
  reactionsCount: number;
  commentsCount: number;
  createdAt: Date;
}

export interface EchoMatchUserContext {
  interestSlugs: string[];
  joinedCommunityIds: string[];
}

/**
 * Deterministic EchoMatch scoring function.
 * Scores posts based on interest/topic overlap, community membership, engagement, and recency.
 * Kept isolated so it can be swapped or enhanced later without touching route handlers.
 */
export function scorePostForUser(
  post: EchoMatchPostCandidate,
  user: EchoMatchUserContext,
  now: Date = new Date()
): number {
  let score = 0;

  // 1. Topic / interest overlap
  const userInterests = new Set(user.interestSlugs.map((s) => s.toLowerCase()));
  for (const tag of post.topicTags) {
    if (userInterests.has(tag.toLowerCase())) {
      score += 15;
    }
  }

  // 2. Community membership boost
  if (post.communityId && user.joinedCommunityIds.includes(post.communityId)) {
    score += 20;
  }

  // 3. Engagement signal (capped to prevent runaway popularity bias)
  const engagement = Math.min(post.reactionsCount * 2 + post.commentsCount * 3, 40);
  score += engagement;

  // 4. Recency decay (posts within 24h get up to +25, decaying over 7 days)
  const ageHours = Math.max(0, (now.getTime() - post.createdAt.getTime()) / (1000 * 60 * 60));
  const recencyBoost = Math.max(0, 25 * (1 - ageHours / (24 * 7)));
  score += recencyBoost;

  return Math.round(score * 100) / 100;
}
