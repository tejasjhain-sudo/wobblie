import { describe, it, expect } from 'vitest';
import { toPublicAuthorDTO, createPostSchema } from './index.js';

describe('toPublicAuthorDTO', () => {
  it('hides real username and avatar when isAnonymous is true', () => {
    const author = toPublicAuthorDTO({
      isAnonymous: true,
      anonymousAlias: 'Quiet Voice #412',
      username: 'real_tejas',
      avatarUrl: 'https://example.com/avatar.png',
    });

    expect(author.isAnonymous).toBe(true);
    expect(author.username).toBe('Quiet Voice #412');
    expect(author.avatarUrl).toBeNull();
  });

  it('returns public username when isAnonymous is false', () => {
    const author = toPublicAuthorDTO({
      isAnonymous: false,
      username: 'real_tejas',
      avatarUrl: null,
    });

    expect(author.isAnonymous).toBe(false);
    expect(author.username).toBe('real_tejas');
  });
});

describe('createPostSchema', () => {
  it('requires at least 2 options for POLL posts', () => {
    const res = createPostSchema.safeParse({
      type: 'POLL',
      body: 'Which is better?',
      pollOptions: ['Only one'],
    });
    expect(res.success).toBe(false);
  });

  it('accepts valid TEXT post', () => {
    const res = createPostSchema.safeParse({
      type: 'TEXT',
      body: 'Hello ECHO',
      isAnonymous: true,
    });
    expect(res.success).toBe(true);
  });
});
