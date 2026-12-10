import { z } from 'zod';

export const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,24}$/;

export const signupSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
  username: z
    .string()
    .regex(USERNAME_REGEX, 'Username must be 3–24 characters (letters, numbers, underscores)'),
});

export const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const onboardingSchema = z.object({
  username: z
    .string()
    .regex(USERNAME_REGEX, 'Username must be 3–24 characters (letters, numbers, underscores)')
    .optional(),
  bio: z.string().max(300, 'Bio must be 300 characters or fewer').optional().default(''),
  avatarUrl: z.string().optional().or(z.literal('')),
  interestIds: z.array(z.string()).min(1, 'Select at least one interest').max(15),
});

export const postTypeEnum = z.enum(['TEXT', 'QUESTION', 'POLL', 'IMAGE']);
export const postVisibilityEnum = z.enum(['PUBLIC', 'COMMUNITY_ONLY']);

export const createPostSchema = z
  .object({
    type: postTypeEnum.default('TEXT'),
    title: z.string().max(180, 'Title must be 180 characters or fewer').optional(),
    body: z.string().min(1, 'Post content cannot be empty').max(5000, 'Post is too long'),
    communityId: z.string().optional().nullable(),
    topicTags: z.array(z.string().min(1).max(32)).max(5).optional().default([]),
    visibility: postVisibilityEnum.default('PUBLIC'),
    isAnonymous: z.boolean().default(false),
    pollOptions: z.array(z.string().min(1).max(100)).min(2).max(6).optional(),
    mediaUrls: z.array(z.string().min(1)).max(4).optional().default([]),
  })
  .refine(
    (data) => {
      if (data.type === 'POLL') {
        return Array.isArray(data.pollOptions) && data.pollOptions.length >= 2;
      }
      return true;
    },
    { message: 'Polls require at least 2 options', path: ['pollOptions'] }
  );

export const createCommentSchema = z.object({
  body: z.string().min(1, 'Comment cannot be empty').max(2000, 'Comment is too long'),
  parentId: z.string().optional().nullable(),
  isAnonymous: z.boolean().default(false),
});

export const createCommunitySchema = z.object({
  name: z.string().min(3, 'Name must be at least 3 characters').max(60),
  slug: z
    .string()
    .min(3)
    .max(40)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers, and hyphens'),
  description: z.string().min(10, 'Description must be at least 10 characters').max(500),
  rules: z.array(z.string().min(3).max(200)).max(10).optional().default([]),
  topics: z.array(z.string().min(1).max(32)).max(8).optional().default([]),
});

export const createReportSchema = z.object({
  targetType: z.enum(['POST', 'COMMENT', 'USER']),
  targetId: z.string().min(1),
  reason: z.enum([
    'HARASSMENT',
    'SPAM',
    'HATE_SPEECH',
    'SELF_HARM',
    'MISINFORMATION',
    'PRIVACY_VIOLATION',
    'OTHER',
  ]),
  details: z.string().max(1000).optional(),
});

export const sendMessageSchema = z.object({
  body: z.string().min(1, 'Message cannot be empty').max(2000),
});

export const updateSettingsSchema = z.object({
  allowDirectMessages: z.enum(['EVERYONE', 'CONNECTIONS_ONLY', 'NOBODY']).optional(),
  emailNotifications: z.boolean().optional(),
  notifyComments: z.boolean().optional(),
  notifyReplies: z.boolean().optional(),
  notifyReactions: z.boolean().optional(),
  notifyConnections: z.boolean().optional(),
  notifyMessages: z.boolean().optional(),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type OnboardingInput = z.infer<typeof onboardingSchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type CreateCommunityInput = z.infer<typeof createCommunitySchema>;
export type CreateReportInput = z.infer<typeof createReportSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
