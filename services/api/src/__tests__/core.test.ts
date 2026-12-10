import { describe, it, expect } from 'vitest';
import { scorePostForUser } from '../lib/echomatch.js';
import { hashPassword, verifyPassword } from '../lib/crypto.js';

describe('EchoMatch deterministic scoring', () => {
  it('scores posts higher when topics and community match user interests', () => {
    const now = new Date('2026-12-05T12:00:00Z');
    const matchingPost = {
      id: '1',
      topicTags: ['software-engineering', 'product-design'],
      communityId: 'comm-1',
      reactionsCount: 5,
      commentsCount: 2,
      createdAt: now,
    };
    const unrelatedPost = {
      id: '2',
      topicTags: ['cooking'],
      communityId: 'comm-99',
      reactionsCount: 5,
      commentsCount: 2,
      createdAt: now,
    };

    const user = {
      interestSlugs: ['software-engineering'],
      joinedCommunityIds: ['comm-1'],
    };

    expect(scorePostForUser(matchingPost, user, now)).toBeGreaterThan(
      scorePostForUser(unrelatedPost, user, now)
    );
  });
});

describe('Password hashing', () => {
  it('verifies matching password and rejects wrong password', () => {
    const hash = hashPassword('super-secret-123');
    expect(verifyPassword('super-secret-123', hash)).toBe(true);
    expect(verifyPassword('wrong-password', hash)).toBe(false);
  });
});
