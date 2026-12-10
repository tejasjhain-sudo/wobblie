export interface PublicAuthorDTO {
  username: string;
  avatarUrl: string | null;
  isAnonymous: false;
}

export interface AnonymousAuthorDTO {
  username: string;
  avatarUrl: null;
  isAnonymous: true;
  anonymousLabel: string;
}

export type PostAuthorDTO = PublicAuthorDTO | AnonymousAuthorDTO;

export interface PollOptionDTO {
  id: string;
  text: string;
  votesCount: number;
  hasVoted?: boolean;
}

export interface PostDTO {
  id: string;
  type: 'TEXT' | 'QUESTION' | 'POLL' | 'IMAGE';
  title: string | null;
  body: string;
  visibility: 'PUBLIC' | 'COMMUNITY_ONLY';
  isAnonymous: boolean;
  author: PostAuthorDTO;
  community: {
    id: string;
    slug: string;
    name: string;
  } | null;
  topicTags: string[];
  mediaUrls: string[];
  pollOptions?: PollOptionDTO[];
  reactionsCount: number;
  commentsCount: number;
  hasReacted: boolean;
  hasSaved: boolean;
  createdAt: string;
}

export interface CommentDTO {
  id: string;
  postId: string;
  parentId: string | null;
  body: string;
  isAnonymous: boolean;
  author: PostAuthorDTO;
  isOwn?: boolean;
  createdAt: string;
  replies?: CommentDTO[];
}

export interface CommunityDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  iconUrl: string | null;
  memberCount: number;
  topics: string[];
  rules: string[];
  isMember: boolean;
  createdAt: string;
}

/**
 * Sanitizes author identity for public API responses.
 * Never exposes internal userId or real profile when isAnonymous is true.
 */
export function toPublicAuthorDTO(params: {
  isAnonymous: boolean;
  anonymousAlias?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
}): PostAuthorDTO {
  if (params.isAnonymous) {
    return {
      username: params.anonymousAlias || 'Anonymous Member',
      avatarUrl: null,
      isAnonymous: true,
      anonymousLabel: 'Anonymous identity',
    };
  }
  return {
    username: params.username || 'member',
    avatarUrl: params.avatarUrl ?? null,
    isAnonymous: false,
  };
}
