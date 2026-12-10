/**
 * Configurable Content Distribution & Recommendation Engine
 * Deterministic multi-signal ranking for For You, Following, and Reels feeds.
 */

export const RANKING_CONFIG = {
  forYou: {
    weights: {
      topicInterestRelevance: 0.30,
      meaningfulEngagement: 0.25,
      freshness: 0.20,
      qualityAndSafety: 0.15,
      explorationNewCreator: 0.10,
    },
    freshnessHalfLifeHours: 24,
    maxConsecutiveSameCreator: 1,
    maxPostsPerCreatorInPage: 3,
  },
  reels: {
    weights: {
      interestRelevance: 0.25,
      watchAndCompletion: 0.35,
      meaningfulEngagement: 0.20,
      freshness: 0.10,
      explorationNewCreator: 0.10,
    },
    freshnessHalfLifeHours: 36,
  },
} as const;

export interface ForYouCandidate {
  id: string;
  authorId: string;
  type: string;
  topicTags: string[];
  communityId: string | null;
  reactionsCount: number;
  commentsCount: number;
  authorFollowersCount?: number;
  createdAt: Date;
  hasMedia?: boolean;
  isReported?: boolean;
}

export interface ViewerContext {
  userId?: string;
  interestSlugs: string[];
  joinedCommunityIds: string[];
  followedAuthorIds: string[];
  hiddenTopics?: string[];
}

/**
 * Compute deterministic For You score (0..100) using configurable weights.
 */
export function scoreForYouPost(
  post: ForYouCandidate,
  viewer: ViewerContext,
  now: Date = new Date()
): number {
  const w = RANKING_CONFIG.forYou.weights;

  // 1. Topic & Interest Relevance (0..1)
  const matchingTopics = post.topicTags.filter((t) =>
    viewer.interestSlugs.includes(t.toLowerCase())
  ).length;
  const topicScore = Math.min(1, matchingTopics * 0.45);
  const communityBoost =
    post.communityId && viewer.joinedCommunityIds.includes(post.communityId) ? 0.35 : 0;
  const followBoost = viewer.followedAuthorIds.includes(post.authorId) ? 0.2 : 0;
  const relevance = Math.min(1, topicScore + communityBoost + followBoost);

  // 2. Predicted Meaningful Engagement (comments weighted higher than passive reactions)
  const rawEngagement = post.commentsCount * 2.5 + post.reactionsCount * 1.0;
  const engagement = Math.min(1, Math.log1p(rawEngagement) / Math.log1p(50));

  // 3. Freshness (exponential decay)
  const ageHours = Math.max(0, (now.getTime() - post.createdAt.getTime()) / (1000 * 60 * 60));
  const freshness = Math.exp(-ageHours / RANKING_CONFIG.forYou.freshnessHalfLifeHours);

  // 4. Content Quality & Safety (penalize reported/empty, reward media/discussion)
  let quality = 0.7;
  if (post.hasMedia) quality += 0.2;
  if (post.commentsCount > 0) quality += 0.1;
  if (post.isReported) quality -= 0.5;
  quality = Math.max(0, Math.min(1, quality));

  // 5. Exploration & New Creator Discovery (boost creators with fewer followers)
  const followers = post.authorFollowersCount ?? 0;
  const exploration = followers < 10 ? 1.0 : followers < 50 ? 0.6 : 0.25;

  const total =
    relevance * w.topicInterestRelevance +
    engagement * w.meaningfulEngagement +
    freshness * w.freshness +
    quality * w.qualityAndSafety +
    exploration * w.explorationNewCreator;

  return Number((total * 100).toFixed(4));
}

/**
 * Enforce creator diversity so no single creator dominates consecutive feed slots.
 */
export function applyCreatorDiversity<T extends { authorId: string }>(
  ranked: T[],
  limit: number
): T[] {
  const result: T[] = [];
  const deferred: T[] = [];
  const creatorCounts = new Map<string, number>();

  for (const item of ranked) {
    if (result.length >= limit) break;
    const count = creatorCounts.get(item.authorId) ?? 0;
    const lastAuthor = result.length > 0 ? result[result.length - 1].authorId : null;

    if (
      count < RANKING_CONFIG.forYou.maxPostsPerCreatorInPage &&
      item.authorId !== lastAuthor
    ) {
      result.push(item);
      creatorCounts.set(item.authorId, count + 1);
    } else {
      deferred.push(item);
    }
  }

  for (const item of deferred) {
    if (result.length >= limit) break;
    result.push(item);
  }

  return result;
}
