const API_BASE =
  typeof window !== 'undefined'
    ? ''
    : process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

const STORAGE_KEYS = {
  USER: 'echo_local_user',
  POSTS: 'echo_local_posts',
  COMMUNITIES: 'echo_local_communities',
};

const DEFAULT_COMMUNITIES = [
  {
    id: 'c1',
    slug: 'builders-makers',
    name: 'Builders & Makers',
    description: 'Honest conversations about building products, shipping code, and navigating technical trade-offs.',
    iconUrl: null,
    memberCount: 1240,
    topics: ['software-engineering', 'product-design'],
    rules: ['Share real experiences.', 'Critique ideas, never people.'],
    isMember: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'c2',
    slug: 'quiet-reflections',
    name: 'Quiet Reflections',
    description: 'A thoughtful space for life transitions, burnout recovery, and personal clarity.',
    iconUrl: null,
    memberCount: 890,
    topics: ['mental-health', 'career-transitions'],
    rules: ['Lead with empathy.', 'Respect anonymous posters.'],
    isMember: false,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'c3',
    slug: 'independent-writers',
    name: 'Independent Writers',
    description: 'Discuss craft, essays, publishing, and developing an authentic voice.',
    iconUrl: null,
    memberCount: 640,
    topics: ['writing-essays'],
    rules: ['Give constructive feedback.'],
    isMember: false,
    createdAt: new Date().toISOString(),
  },
];

function localFallback<T>(path: string, options: RequestInit = {}): T {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(String(options.body)) : {};

  if (path === '/api/auth/signup' && method === 'POST') {
    const user = {
      username: body.username || 'member',
      email: body.email,
      role: 'USER',
      onboardingCompleted: false,
      emailVerified: false,
    };
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    return { user } as T;
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const existing = localStorage.getItem(STORAGE_KEYS.USER);
    const user = existing
      ? JSON.parse(existing)
      : {
          username: body.email?.split('@')[0] || 'member',
          email: body.email,
          role: 'USER',
          onboardingCompleted: true,
          emailVerified: true,
        };
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    return { user } as T;
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    localStorage.removeItem(STORAGE_KEYS.USER);
    return { ok: true } as T;
  }

  if (path === '/api/auth/me') {
    const raw = localStorage.getItem(STORAGE_KEYS.USER);
    if (!raw) throw new Error('Not signed in');
    return JSON.parse(raw) as T;
  }

  if (path === '/api/auth/onboarding' && method === 'POST') {
    const raw = localStorage.getItem(STORAGE_KEYS.USER);
    const user = raw ? JSON.parse(raw) : {};
    const updated = { ...user, ...body, onboardingCompleted: true };
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(updated));
    return { ok: true, username: updated.username } as T;
  }

  if (path.startsWith('/api/posts') && method === 'GET') {
    const stored = localStorage.getItem(STORAGE_KEYS.POSTS);
    if (stored) {
      return { posts: JSON.parse(stored), nextCursor: null } as T;
    }
    const devPosts = [
      {
        id: 'dev_post_1',
        type: 'TEXT',
        title: null,
        body: "What's your favourite productivity tool? I personally love Notion for everything.",
        visibility: 'PUBLIC',
        isAnonymous: false,
        author: { username: 'tejasjhain', avatarUrl: null, isAnonymous: false },
        community: { id: 'c1', slug: 'builders-makers', name: 'Builders & Makers' },
        topicTags: ['productivity', 'tools'],
        mediaUrls: [],
        reactionsCount: 243,
        commentsCount: 67,
        hasReacted: false,
        hasSaved: false,
        createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 'dev_post_2',
        type: 'POLL',
        title: 'Is it worth learning React in 2026?',
        body: 'With AI and new frameworks, is React still the best choice for frontend development?',
        visibility: 'PUBLIC',
        isAnonymous: true,
        author: {
          username: 'Anonymous',
          avatarUrl: null,
          isAnonymous: true,
          anonymousLabel: 'Anonymous identity',
        },
        community: null,
        topicTags: ['react', 'frontend'],
        mediaUrls: [],
        pollOptions: [
          { id: 'opt1', text: 'Yes, definitely', votesCount: 720, hasVoted: false },
          { id: 'opt2', text: 'Not really', votesCount: 280, hasVoted: false },
        ],
        reactionsCount: 184,
        commentsCount: 45,
        hasReacted: false,
        hasSaved: false,
        createdAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
      },
    ];
    return { posts: devPosts, nextCursor: null } as T;
  }

  if (path.match(/^\/api\/posts\/[^/]+$/) && method === 'GET') {
    const id = path.split('/').pop()!;
    const allPosts = localFallback<{ posts: any[] }>('/api/posts', { method: 'GET' }).posts;
    const post = allPosts.find((p) => p.id === id) || allPosts[0];
    const commentsMap = JSON.parse(localStorage.getItem('echo_local_comments') || '{}');
    const comments = commentsMap[id] || [
      {
        id: 'c_dev_1',
        postId: id,
        parentId: null,
        body: 'Great point — I use Notion for docs and Linear for tracking.',
        isAnonymous: false,
        author: { username: 'devrohit', avatarUrl: null, isAnonymous: false },
        createdAt: new Date(Date.now() - 3600000).toISOString(),
      },
    ];
    return { post, comments } as T;
  }

  if (path.match(/^\/api\/posts\/[^/]+\/comments$/) && method === 'POST') {
    const id = path.split('/')[3];
    const rawUser = localStorage.getItem(STORAGE_KEYS.USER);
    const user = rawUser ? JSON.parse(rawUser) : { username: 'member' };
    const newComment = {
      id: `c_${Date.now()}`,
      postId: id,
      parentId: body.parentId || null,
      body: body.body,
      isAnonymous: Boolean(body.isAnonymous),
      author: body.isAnonymous
        ? { username: 'Anonymous Member', avatarUrl: null, isAnonymous: true, anonymousLabel: 'Anonymous identity' }
        : { username: user.username || 'member', avatarUrl: user.avatarUrl || null, isAnonymous: false },
      createdAt: new Date().toISOString(),
    };
    const commentsMap = JSON.parse(localStorage.getItem('echo_local_comments') || '{}');
    commentsMap[id] = [...(commentsMap[id] || []), newComment];
    localStorage.setItem('echo_local_comments', JSON.stringify(commentsMap));
    return { comment: newComment } as T;
  }

  if (path.startsWith('/api/users/') && method === 'GET') {
    const username = path.split('/').pop()!;
    const rawUser = localStorage.getItem(STORAGE_KEYS.USER);
    const savedProfile = JSON.parse(localStorage.getItem(`echo_profile_${username}`) || 'null');
    const localUser = rawUser ? JSON.parse(rawUser) : null;
    const allPosts = localFallback<{ posts: any[] }>('/api/posts', { method: 'GET' }).posts;
    return {
      profile: {
        username,
        displayName: savedProfile?.displayName || username,
        bio: savedProfile?.bio || localUser?.bio || 'Building thoughtful products and communities on ECHO.',
        avatarUrl: savedProfile?.avatarUrl || localUser?.avatarUrl || null,
        verified: true,
        createdAt: new Date(Date.now() - 90 * 86400000).toISOString(),
        interests: [
          { id: 'i1', name: 'Software Engineering' },
          { id: 'i2', name: 'Product Design' },
        ],
        communities: DEFAULT_COMMUNITIES.slice(0, 2),
        publicPosts: allPosts.filter((p) => !p.isAnonymous),
      },
    } as T;
  }

  if (path === '/api/posts' && method === 'POST') {
    const rawUser = localStorage.getItem(STORAGE_KEYS.USER);
    const user = rawUser ? JSON.parse(rawUser) : { username: 'member' };
    const newPost = {
      id: `post_${Date.now()}`,
      type: body.type || 'TEXT',
      title: body.title || null,
      body: body.body,
      visibility: body.visibility || 'PUBLIC',
      isAnonymous: Boolean(body.isAnonymous),
      author: body.isAnonymous
        ? { username: 'Thoughtful Voice #402', avatarUrl: null, isAnonymous: true, anonymousLabel: 'Anonymous identity' }
        : { username: user.username || 'member', avatarUrl: null, isAnonymous: false },
      community: null,
      topicTags: body.topicTags || [],
      mediaUrls: body.mediaUrls || [],
      reactionsCount: 0,
      commentsCount: 0,
      hasReacted: false,
      hasSaved: false,
      createdAt: new Date().toISOString(),
    };
    const posts = JSON.parse(localStorage.getItem(STORAGE_KEYS.POSTS) || '[]');
    localStorage.setItem(STORAGE_KEYS.POSTS, JSON.stringify([newPost, ...posts]));
    return { post: newPost } as T;
  }

  if (path.startsWith('/api/communities')) {
    const communities = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.COMMUNITIES) || JSON.stringify(DEFAULT_COMMUNITIES)
    );
    return { communities } as T;
  }

  if (path.startsWith('/api/discover/interests')) {
    return {
      interests: [
        { id: 'i1', name: 'Software Engineering', slug: 'software-engineering', category: 'Tech' },
        { id: 'i2', name: 'Product Design', slug: 'product-design', category: 'Design' },
        { id: 'i3', name: 'Mental Health', slug: 'mental-health', category: 'Wellbeing' },
        { id: 'i4', name: 'Career Transitions', slug: 'career-transitions', category: 'Career' },
        { id: 'i5', name: 'Writing & Essays', slug: 'writing-essays', category: 'Creative' },
      ],
    } as T;
  }

  return {} as T;
}

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data as T;
  } catch (err: any) {
    // Fallback to local browser persistence ONLY in development when API server is not running
    if (
      process.env.NODE_ENV !== 'production' &&
      typeof window !== 'undefined' &&
      (err instanceof TypeError || err?.message === 'Load failed')
    ) {
      return localFallback<T>(path, options);
    }
    throw err;
  }
}
