'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  BadgeCheck,
  Camera,
  Calendar,
  MessageSquare,
  Film,
  Image as ImageIcon,
  FileText,
  Heart,
  Info,
  Play,
  Share2,
} from 'lucide-react';
import { Avatar, Badge, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { PostCard } from '@/components/PostCard';
import { apiFetch } from '@/lib/api';

const PROFILE_TABS = ['Posts', 'Reels', 'Photos', 'Text', 'Replies', 'Liked', 'About'] as const;
type ProfileTab = (typeof PROFILE_TABS)[number];

export default function ProfilePage() {
  const params = useParams<{ username: string }>();
  const router = useRouter();
  const [profile, setProfile] = useState<any>(null);
  const [currentUsername, setCurrentUsername] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>('Posts');
  const [editing, setEditing] = useState(false);
  const [bioDraft, setBioDraft] = useState('');
  const [avatarDraft, setAvatarDraft] = useState<string | null>(null);
  const [avatarKey, setAvatarKey] = useState<string | undefined>(undefined);
  const [bannerDraft, setBannerDraft] = useState<string | null>(null);
  const [bannerKey, setBannerKey] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);

  // Paginated tab states
  const [posts, setPosts] = useState<any[]>([]);
  const [postsCursor, setPostsCursor] = useState<string | null>(null);
  const [postsLoading, setPostsLoading] = useState(false);

  const [reels, setReels] = useState<any[]>([]);
  const [reelsCursor, setReelsCursor] = useState<string | null>(null);
  const [reelsLoaded, setReelsLoaded] = useState(false);
  const [reelsLoading, setReelsLoading] = useState(false);

  const [photos, setPhotos] = useState<any[]>([]);
  const [photosCursor, setPhotosCursor] = useState<string | null>(null);
  const [photosLoaded, setPhotosLoaded] = useState(false);
  const [photosLoading, setPhotosLoading] = useState(false);

  const [textPosts, setTextPosts] = useState<any[]>([]);
  const [textCursor, setTextCursor] = useState<string | null>(null);
  const [textLoaded, setTextLoaded] = useState(false);
  const [textLoading, setTextLoading] = useState(false);
  const [expandedTextIds, setExpandedTextIds] = useState<Record<string, boolean>>({});

  const [replies, setReplies] = useState<any[]>([]);
  const [repliesCursor, setRepliesCursor] = useState<string | null>(null);
  const [repliesLoaded, setRepliesLoaded] = useState(false);
  const [repliesLoading, setRepliesLoading] = useState(false);

  const [likedPosts, setLikedPosts] = useState<any[]>([]);
  const [likedCursor, setLikedCursor] = useState<string | null>(null);
  const [likedLoaded, setLikedLoaded] = useState(false);
  const [likedLoading, setLikedLoading] = useState(false);

  useEffect(() => {
    apiFetch<{ username: string | null }>('/api/auth/me')
      .then((me) => setCurrentUsername(me.username))
      .catch(() => setCurrentUsername(null));

    apiFetch<{ profile?: any; redirectToUsername?: string }>(`/api/users/${params.username}`)
      .then((d) => {
        if (d.redirectToUsername) {
          router.replace(`/profile/${d.redirectToUsername}`);
          return;
        }
        if (d.profile) {
          setProfile(d.profile);
          setBioDraft(d.profile.bio || '');
          setAvatarDraft(d.profile.avatarUrl || null);
        }
      })
      .catch(() => {});

    // Load initial paginated posts
    setPostsLoading(true);
    apiFetch<{ posts: any[]; nextCursor: string | null }>(`/api/users/${params.username}/posts?limit=10`)
      .then((d) => {
        setPosts(d.posts || []);
        setPostsCursor(d.nextCursor);
      })
      .catch(() => {})
      .finally(() => setPostsLoading(false));
  }, [params.username]);

  // Lazy-load tab data when selected
  useEffect(() => {
    if (activeTab === 'Reels' && !reelsLoaded) {
      setReelsLoading(true);
      apiFetch<{ posts: any[]; nextCursor: string | null }>(`/api/users/${params.username}/posts?type=REELS&limit=12`)
        .then((d) => {
          setReels(d.posts || []);
          setReelsCursor(d.nextCursor);
          setReelsLoaded(true);
        })
        .catch(() => {})
        .finally(() => setReelsLoading(false));
    }
    if (activeTab === 'Photos' && !photosLoaded) {
      setPhotosLoading(true);
      apiFetch<{ posts: any[]; nextCursor: string | null }>(`/api/users/${params.username}/posts?type=PHOTOS&limit=15`)
        .then((d) => {
          setPhotos(d.posts || []);
          setPhotosCursor(d.nextCursor);
          setPhotosLoaded(true);
        })
        .catch(() => {})
        .finally(() => setPhotosLoading(false));
    }
    if (activeTab === 'Text' && !textLoaded) {
      setTextLoading(true);
      apiFetch<{ posts: any[]; nextCursor: string | null }>(`/api/users/${params.username}/posts?type=TEXT&limit=10`)
        .then((d) => {
          setTextPosts(d.posts || []);
          setTextCursor(d.nextCursor);
          setTextLoaded(true);
        })
        .catch(() => {})
        .finally(() => setTextLoading(false));
    }
    if (activeTab === 'Replies' && !repliesLoaded) {
      setRepliesLoading(true);
      apiFetch<{ replies: any[]; nextCursor: string | null }>(`/api/users/${params.username}/replies?limit=10`)
        .then((d) => {
          setReplies(d.replies || []);
          setRepliesCursor(d.nextCursor);
          setRepliesLoaded(true);
        })
        .catch(() => {})
        .finally(() => setRepliesLoading(false));
    }
    if (activeTab === 'Liked' && !likedLoaded) {
      setLikedLoading(true);
      apiFetch<{ posts: any[]; nextCursor: string | null }>(`/api/users/${params.username}/liked?limit=10`)
        .then((d) => {
          setLikedPosts(d.posts || []);
          setLikedCursor(d.nextCursor);
          setLikedLoaded(true);
        })
        .catch(() => {})
        .finally(() => setLikedLoading(false));
    }
  }, [activeTab, params.username, reelsLoaded, photosLoaded, textLoaded, repliesLoaded, likedLoaded]);

  async function loadMorePosts() {
    if (!postsCursor || postsLoading) return;
    setPostsLoading(true);
    try {
      const d = await apiFetch<{ posts: any[]; nextCursor: string | null }>(
        `/api/users/${params.username}/posts?limit=10&cursor=${encodeURIComponent(postsCursor)}`
      );
      setPosts((prev) => [...prev, ...(d.posts || [])]);
      setPostsCursor(d.nextCursor);
    } finally {
      setPostsLoading(false);
    }
  }

  async function loadMoreReplies() {
    if (!repliesCursor || repliesLoading) return;
    setRepliesLoading(true);
    try {
      const d = await apiFetch<{ replies: any[]; nextCursor: string | null }>(
        `/api/users/${params.username}/replies?limit=10&cursor=${encodeURIComponent(repliesCursor)}`
      );
      setReplies((prev) => [...prev, ...(d.replies || [])]);
      setRepliesCursor(d.nextCursor);
    } finally {
      setRepliesLoading(false);
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('purpose', 'avatar');
      const res = await fetch('/api/uploads/direct', {
        method: 'POST',
        credentials: 'include',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to upload avatar');
      setAvatarKey(data.key);
      setAvatarDraft(URL.createObjectURL(file));
    } catch {
      alert('Failed to upload avatar');
    } finally {
      setUploading(false);
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/users/me/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        bio: bioDraft,
        ...(avatarKey ? { avatarUrl: avatarKey } : {}),
      }),
    });
    const d = await apiFetch<{ profile: any }>(`/api/users/${params.username}`);
    setProfile(d.profile);
    setEditing(false);
    setAvatarKey(undefined);
  }

  async function toggleFollow() {
    if (!profile) return;
    if (profile.isFollowing) {
      await apiFetch(`/api/users/${profile.username}/follow`, { method: 'DELETE' });
      setProfile((p: any) => ({
        ...p,
        isFollowing: false,
        stats: {
          ...p.stats,
          followersCount: Math.max(0, (p.stats?.followersCount ?? 1) - 1),
        },
      }));
    } else {
      await apiFetch(`/api/users/${profile.username}/follow`, { method: 'POST' });
      setProfile((p: any) => ({
        ...p,
        isFollowing: true,
        stats: {
          ...p.stats,
          followersCount: (p.stats?.followersCount ?? 0) + 1,
        },
      }));
    }
  }

  async function sendConnect() {
    await apiFetch(`/api/users/${params.username}/connect`, { method: 'POST' });
    setProfile((p: any) => ({ ...p, connectionStatus: 'PENDING_OUTGOING' }));
  }

  async function cancelConnect() {
    await apiFetch(`/api/users/${params.username}/connect`, { method: 'DELETE' });
    setProfile((p: any) => ({ ...p, connectionStatus: 'NONE', connectionId: null }));
  }

  async function acceptConnect() {
    if (!profile?.connectionId) return;
    await apiFetch(`/api/users/connections/${profile.connectionId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'ACCEPT' }),
    });
    setProfile((p: any) => ({
      ...p,
      connectionStatus: 'ACCEPTED',
      stats: { ...p.stats, connectionsCount: (p.stats?.connectionsCount ?? 0) + 1 },
    }));
  }

  async function declineConnect() {
    if (!profile?.connectionId) return;
    await apiFetch(`/api/users/connections/${profile.connectionId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'DECLINE' }),
    });
    setProfile((p: any) => ({ ...p, connectionStatus: 'NONE', connectionId: null }));
  }

  async function removeConnection() {
    if (!confirm(`Remove connection with @${params.username}?`)) return;
    await apiFetch(`/api/users/${params.username}/connect`, { method: 'DELETE' });
    setProfile((p: any) => ({
      ...p,
      connectionStatus: 'NONE',
      connectionId: null,
      stats: {
        ...p.stats,
        connectionsCount: Math.max(0, (p.stats?.connectionsCount ?? 1) - 1),
      },
    }));
  }

  async function startMessage() {
    const res = await apiFetch<{ conversation: { id: string } }>('/api/messages/conversations', {
      method: 'POST',
      body: JSON.stringify({ participantUsername: params.username }),
    });
    router.push(`/messages?conversationId=${res.conversation.id}`);
  }

  const isOwner = currentUsername && profile && currentUsername === profile.username;

  return (
    <AppShell>
      {!profile ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-32 rounded-xl bg-[var(--echo-border)]" />
          <div className="h-24 rounded-xl bg-[var(--echo-border)]" />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Compact Profile Header */}
          <Card className="overflow-hidden">
            {/* Compact Cover Banner */}
            <div className="relative h-28 sm:h-36 w-full echo-gradient-bg border-b border-[var(--echo-border)] overflow-hidden">
              {(bannerDraft || profile.bannerUrl) && (
                <img
                  src={bannerDraft || profile.bannerUrl}
                  alt={`${profile.displayName || profile.username} banner`}
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
              {isOwner && (
                <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-10">
                  {bannerKey ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await apiFetch<{ profile: any }>('/api/users/me/profile', {
                            method: 'PATCH',
                            body: JSON.stringify({ bannerUrl: bannerKey }),
                          });
                          setProfile((prev: any) => ({ ...prev, bannerUrl: res.profile.bannerUrl }));
                          setBannerDraft(null);
                          setBannerKey(undefined);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[var(--echo-accent)] text-white text-xs font-medium shadow-sm hover:opacity-95"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBannerDraft(null);
                          setBannerKey(undefined);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-black/60 text-white text-xs font-medium hover:bg-black/75"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <label className="px-2.5 py-1 rounded-lg bg-black/55 hover:bg-black/70 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer backdrop-blur-sm transition-colors">
                      <Camera className="w-3.5 h-3.5" />
                      <span>Change Cover</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setUploading(true);
                          try {
                            const form = new FormData();
                            form.append('file', file);
                            const up = await apiFetch<{ key: string; url: string }>('/api/uploads', {
                              method: 'POST',
                              body: form,
                            });
                            setBannerDraft(up.url);
                            setBannerKey(up.key);
                          } finally {
                            setUploading(false);
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
              )}
            </div>

            <div className="px-4 sm:px-6 pb-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 -mt-10 sm:-mt-12 mb-3">
                <div className="relative inline-block">
                  <div className="relative rounded-full ring-4 ring-[var(--echo-surface)] bg-[var(--echo-surface)] inline-block">
                    <Avatar
                      alt={profile.username}
                      fallback={profile.username}
                      src={avatarDraft || profile.avatarUrl}
                      size="lg"
                    />
                    {profile.presence?.isOnline && !editing && (
                      <span
                        className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-[var(--echo-surface)]"
                        title="Online now"
                      />
                    )}
                  </div>
                  {editing && (
                    <label className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full echo-gradient-bg text-white flex items-center justify-center cursor-pointer shadow-sm hover:opacity-95">
                      <Camera className="w-3.5 h-3.5" />
                      <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                    </label>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {isOwner ? (
                    <Button variant="secondary" size="sm" onClick={() => setEditing(!editing)}>
                      {editing ? 'Cancel' : 'Edit Profile'}
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant={profile.isFollowing ? 'secondary' : 'primary'}
                        size="sm"
                        onClick={toggleFollow}
                      >
                        {profile.isFollowing ? 'Following' : 'Follow'}
                      </Button>

                      {profile.connectionStatus === 'NONE' && (
                        <Button variant="secondary" size="sm" onClick={sendConnect}>
                          Connect
                        </Button>
                      )}
                      {profile.connectionStatus === 'PENDING_OUTGOING' && (
                        <Button variant="secondary" size="sm" onClick={cancelConnect}>
                          Request Sent
                        </Button>
                      )}
                      {profile.connectionStatus === 'PENDING_INCOMING' && (
                        <div className="flex items-center gap-1.5">
                          <Button variant="primary" size="sm" onClick={acceptConnect}>
                            Accept
                          </Button>
                          <Button variant="secondary" size="sm" onClick={declineConnect}>
                            Decline
                          </Button>
                        </div>
                      )}
                      {profile.connectionStatus === 'ACCEPTED' && (
                        <Button variant="secondary" size="sm" onClick={removeConnection}>
                          Connected
                        </Button>
                      )}

                      {profile.connectionStatus === 'ACCEPTED' && (
                        <Button variant="secondary" size="sm" onClick={startMessage}>
                          Message
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Identity */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-xl font-bold tracking-tight text-[var(--echo-text)]">
                    {profile.displayName || profile.username}
                  </h1>
                  <BadgeCheck className="w-4 h-4 text-[var(--echo-accent)]" aria-label="Verified profile" />
                </div>
                <p className="text-sm text-[var(--echo-muted)]">@{profile.username}</p>

                {editing ? (
                  <form onSubmit={saveProfile} className="space-y-2 pt-1 max-w-lg">
                    <textarea
                      value={bioDraft}
                      onChange={(e) => setBioDraft(e.target.value)}
                      rows={2}
                      maxLength={240}
                      placeholder="Write a short bio..."
                      className="w-full rounded-lg border border-[var(--echo-border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--echo-accent)]/20"
                    />
                    <div className="flex items-center gap-2">
                      <Button type="submit" size="sm" disabled={uploading}>
                        {uploading ? 'Uploading...' : 'Save'}
                      </Button>
                      <Button type="button" variant="secondary" size="sm" onClick={() => setEditing(false)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  profile.bio && (
                    <p className="text-sm text-[var(--echo-text)]/90 leading-relaxed max-w-2xl">{profile.bio}</p>
                  )
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--echo-muted)] pt-0.5">
                  {profile.presence?.isOnline ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-600 font-medium">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Online now
                    </span>
                  ) : profile.presence?.lastActiveAt ? (
                    <span>
                      Last active{' '}
                      {Math.max(
                        1,
                        Math.floor((Date.now() - new Date(profile.presence.lastActiveAt).getTime()) / 60000)
                      )}
                      m ago
                    </span>
                  ) : null}
                  {profile.createdAt && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      Joined {new Date(profile.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                    </span>
                  )}
                </div>

                {/* Clickable Stats */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-2 text-sm">
                  <button
                    type="button"
                    onClick={() => setActiveTab('Posts')}
                    className="hover:underline text-left"
                  >
                    <span className="font-semibold text-[var(--echo-text)]">
                      {profile.stats?.postsCount ?? posts.length}
                    </span>{' '}
                    <span className="text-[var(--echo-muted)]">Posts</span>
                  </button>
                  <Link href={`/profile/${profile.username}/followers`} className="hover:underline">
                    <span className="font-semibold text-[var(--echo-text)]">{profile.stats?.followersCount ?? 0}</span>{' '}
                    <span className="text-[var(--echo-muted)]">Followers</span>
                  </Link>
                  <Link href={`/profile/${profile.username}/following`} className="hover:underline">
                    <span className="font-semibold text-[var(--echo-text)]">{profile.stats?.followingCount ?? 0}</span>{' '}
                    <span className="text-[var(--echo-muted)]">Following</span>
                  </Link>
                  <Link href={`/profile/${profile.username}/connections`} className="hover:underline">
                    <span className="font-semibold text-[var(--echo-text)]">{profile.stats?.connectionsCount ?? 0}</span>{' '}
                    <span className="text-[var(--echo-muted)]">Connections</span>
                  </Link>
                </div>
              </div>
            </div>
          </Card>

          {/* Sticky Profile Navigation */}
          <div className="sticky top-14 z-20 bg-[var(--echo-surface)]/95 backdrop-blur-md border border-[var(--echo-border)] rounded-2xl px-2">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {PROFILE_TABS.map((tab) => {
                const isActive = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`relative shrink-0 px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'text-[var(--echo-text)] font-semibold'
                        : 'text-[var(--echo-muted)] hover:text-[var(--echo-text)]'
                    }`}
                  >
                    {tab}
                    {isActive && (
                      <span className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full echo-gradient-bg" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Posts Tab */}
          {activeTab === 'Posts' && (
            <div className="space-y-4">
              {postsLoading && posts.length === 0 ? (
                <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">Loading posts...</Card>
              ) : posts.length === 0 ? (
                <Card className="p-10 text-center space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-[var(--echo-accent-soft)] text-[var(--echo-accent)] flex items-center justify-center mx-auto">
                    <BadgeCheck className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-[var(--echo-text)]">No public posts yet</p>
                  <p className="text-xs text-[var(--echo-muted)] max-w-xs mx-auto">
                    {isOwner
                      ? 'Share your first thought, photo, or question with ECHO.'
                      : `When @${profile.username} shares public posts, they will appear here.`}
                  </p>
                  {isOwner && (
                    <div className="pt-1">
                      <Link href="/create">
                        <Button variant="primary" size="sm">Create your first post</Button>
                      </Link>
                    </div>
                  )}
                </Card>
              ) : (
                <>
                  {posts.map((p) => (
                    <PostCard key={p.id} post={p} />
                  ))}
                  {postsCursor && (
                    <div className="flex justify-center pt-2">
                      <Button variant="secondary" size="sm" onClick={loadMorePosts} disabled={postsLoading}>
                        {postsLoading ? 'Loading...' : 'Load more posts'}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Reels Tab */}
          {activeTab === 'Reels' && (
            <div className="space-y-4">
              {reelsLoading && reels.length === 0 ? (
                <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">Loading reels...</Card>
              ) : reels.length === 0 ? (
                <Card className="p-8 text-center space-y-2">
                  <Film className="w-6 h-6 text-[var(--echo-muted)] mx-auto" />
                  <p className="text-sm font-medium text-[var(--echo-text)]">No reels yet</p>
                  <p className="text-xs text-[var(--echo-muted)]">Video reels shared by @{profile.username} will appear here.</p>
                </Card>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {reels.map((r) => (
                    <Link
                      key={r.id}
                      href={`/posts/${r.id}`}
                      className="group relative aspect-[9/16] rounded-xl overflow-hidden bg-[var(--echo-text)] border border-[var(--echo-border)]"
                    >
                      {r.mediaUrls?.[0] ? (
                        <video
                          src={r.mediaUrls[0]}
                          className="w-full h-full object-cover"
                          muted
                          playsInline
                          preload="metadata"
                        />
                      ) : null}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                      <div className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/50 text-white flex items-center justify-center">
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </div>
                      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[11px] text-white font-medium">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="w-3 h-3" /> {r.reactionsCount ?? 0}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Photos Tab */}
          {activeTab === 'Photos' && (
            <div className="space-y-4">
              {photosLoading && photos.length === 0 ? (
                <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">Loading photos...</Card>
              ) : photos.length === 0 ? (
                <Card className="p-8 text-center space-y-2">
                  <ImageIcon className="w-6 h-6 text-[var(--echo-muted)] mx-auto" />
                  <p className="text-sm font-medium text-[var(--echo-text)]">No photos yet</p>
                  <p className="text-xs text-[var(--echo-muted)]">Image posts shared by @{profile.username} will appear here.</p>
                </Card>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {photos.map((p) => (
                    <Link
                      key={p.id}
                      href={`/posts/${p.id}`}
                      className="group relative aspect-square rounded-xl overflow-hidden bg-[var(--echo-border)] border border-[var(--echo-border)]"
                    >
                      {p.mediaUrls?.[0] && (
                        <img
                          src={p.mediaUrls[0]}
                          alt={p.body || 'Photo post'}
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                          loading="lazy"
                        />
                      )}
                      {p.mediaUrls?.length > 1 && (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px] font-medium">
                          1/{p.mediaUrls.length}
                        </span>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Text Tab */}
          {activeTab === 'Text' && (
            <div className="space-y-3">
              {textLoading && textPosts.length === 0 ? (
                <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">Loading text posts...</Card>
              ) : textPosts.length === 0 ? (
                <Card className="p-8 text-center space-y-2">
                  <FileText className="w-6 h-6 text-[var(--echo-muted)] mx-auto" />
                  <p className="text-sm font-medium text-[var(--echo-text)]">No text posts yet</p>
                  <p className="text-xs text-[var(--echo-muted)]">Text-only posts by @{profile.username} will appear here.</p>
                </Card>
              ) : (
                textPosts.map((p) => {
                  const isLong = (p.body || '').length > 260;
                  const expanded = Boolean(expandedTextIds[p.id]);
                  return (
                    <Card key={p.id} className="p-4 space-y-2">
                      {p.title && (
                        <Link href={`/posts/${p.id}`} className="block text-sm font-semibold text-[var(--echo-text)] hover:text-[var(--echo-accent)]">
                          {p.title}
                        </Link>
                      )}
                      <p className={`text-sm text-[var(--echo-text)]/90 whitespace-pre-wrap leading-relaxed ${!expanded && isLong ? 'line-clamp-4' : ''}`}>
                        {p.body}
                      </p>
                      {isLong && (
                        <button
                          type="button"
                          onClick={() => setExpandedTextIds((prev) => ({ ...prev, [p.id]: !expanded }))}
                          className="text-xs font-medium text-[var(--echo-accent)] hover:underline"
                        >
                          {expanded ? 'Show less' : 'Read more'}
                        </button>
                      )}
                      <div className="flex items-center justify-between pt-1 text-xs text-[var(--echo-muted)]">
                        <span>{new Date(p.createdAt).toLocaleDateString()}</span>
                        <Link href={`/posts/${p.id}`} className="hover:text-[var(--echo-text)]">
                          {p.reactionsCount ?? 0} reactions · {p.commentsCount ?? 0} replies
                        </Link>
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          )}

          {/* Replies Tab */}
          {activeTab === 'Replies' && (
            <div className="space-y-3">
              {repliesLoading && replies.length === 0 ? (
                <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">Loading replies...</Card>
              ) : replies.length === 0 ? (
                <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">
                  No public replies yet.
                </Card>
              ) : (
                <>
                  {replies.map((r) => (
                    <Link key={r.id} href={`/posts/${r.post.id}`} className="block">
                      <Card className="p-4 hover:border-[var(--echo-accent)]/40 transition-colors space-y-2">
                        <div className="text-xs text-[var(--echo-muted)] flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>
                            Replied to <span className="font-medium text-[var(--echo-text)]">@{r.post.authorUsername}</span>
                          </span>
                          <span>·</span>
                          <span>{new Date(r.createdAt).toLocaleDateString()}</span>
                        </div>
                        <p className="text-xs text-[var(--echo-muted)] bg-[var(--echo-elevated)] rounded-md px-3 py-2 line-clamp-2 border border-[var(--echo-border)]">
                          {r.post.title || r.post.body}
                        </p>
                        <p className="text-sm text-[var(--echo-text)] whitespace-pre-wrap">{r.body}</p>
                      </Card>
                    </Link>
                  ))}
                  {repliesCursor && (
                    <div className="flex justify-center pt-2">
                      <Button variant="secondary" size="sm" onClick={loadMoreReplies} disabled={repliesLoading}>
                        {repliesLoading ? 'Loading...' : 'Load more replies'}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Liked Tab */}
          {activeTab === 'Liked' && (
            <div className="space-y-4">
              {likedLoading && likedPosts.length === 0 ? (
                <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">Loading liked posts...</Card>
              ) : likedPosts.length === 0 ? (
                <Card className="p-8 text-center space-y-2">
                  <Heart className="w-6 h-6 text-[var(--echo-muted)] mx-auto" />
                  <p className="text-sm font-medium text-[var(--echo-text)]">No liked posts yet</p>
                  <p className="text-xs text-[var(--echo-muted)]">Public posts liked by @{profile.username} will appear here.</p>
                </Card>
              ) : (
                likedPosts.map((p) => <PostCard key={p.id} post={p} />)
              )}
            </div>
          )}

          {/* About Tab */}
          {activeTab === 'About' && (
            <Card className="p-5 space-y-5">
              <div className="space-y-1.5">
                <h2 className="text-sm font-semibold text-[var(--echo-text)]">Bio</h2>
                <p className="text-sm text-[var(--echo-muted)] whitespace-pre-wrap">
                  {profile.bio || 'No bio added yet.'}
                </p>
              </div>

              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-[var(--echo-text)]">Interests</h2>
                {profile.interests?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {profile.interests.map((interest: any) => (
                      <Badge key={interest.id} variant="accent">
                        {interest.name}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[var(--echo-muted)]">No interests listed.</p>
                )}
              </div>

              {profile.communities?.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-sm font-semibold text-[var(--echo-text)]">Communities</h2>
                  <div className="flex flex-wrap gap-2">
                    {profile.communities.map((c: any) => (
                      <Link key={c.id} href={`/communities/${c.slug}`}>
                        <Badge>{c.name}</Badge>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {profile.createdAt && (
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[var(--echo-text)]">Joined</h2>
                  <p className="text-sm text-[var(--echo-muted)]">
                    {new Date(profile.createdAt).toLocaleDateString('en-US', {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </p>
                </div>
              )}
            </Card>
          )}
        </div>
      )}
    </AppShell>
  );
}
