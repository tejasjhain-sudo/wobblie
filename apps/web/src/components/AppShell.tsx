'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { io } from 'socket.io-client';
import {
  Home,
  Compass,
  Users,
  Plus,
  MessageSquare,
  Bell,
  User,
  Settings,
  Shield,
  LogOut,
  Search,
  ChevronDown,
  Zap,
  Film,
  Feather,
  Sparkles,
  TrendingUp,
  Hash,
} from 'lucide-react';
import { Avatar, Button } from '@echo/ui';
import { CallProvider } from './CallProvider';
import { apiFetch } from '@/lib/api';

interface MeUser {
  username: string | null;
  avatarUrl?: string | null;
  role: 'USER' | 'MODERATOR' | 'ADMIN';
  onboardingCompleted: boolean;
  emailVerified?: boolean;
  email?: string;
}

function EchoLogo() {
  return (
    <Link href="/" className="flex items-center gap-2 shrink-0 focus:outline-none">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="2" y="9" width="2.2" height="6" rx="1.1" fill="#3457D5" />
        <rect x="6.5" y="5" width="2.2" height="14" rx="1.1" fill="#3457D5" />
        <rect x="11" y="3" width="2.2" height="18" rx="1.1" fill="#191A18" />
        <rect x="15.5" y="7" width="2.2" height="10" rx="1.1" fill="#3457D5" />
        <rect x="20" y="10" width="2.2" height="4" rx="1.1" fill="#3457D5" />
      </svg>
      <span className="text-[17px] font-bold tracking-tight text-[#191A18]">ECHO</span>
    </Link>
  );
}

export function AppShell({
  children,
  rightSidebar,
  fullWidth = false,
}: {
  children: React.ReactNode;
  rightSidebar?: React.ReactNode;
  fullWidth?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<MeUser | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [trendingPosts, setTrendingPosts] = useState<any[]>([]);
  const [suggestedUsers, setSuggestedUsers] = useState<any[]>([]);
  const [promoDismissed, setPromoDismissed] = useState(false);

  // Email verification modal state
  const [otpInput, setOtpInput] = useState('');
  const [showChangeEmail, setShowChangeEmail] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState('');
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<MeUser>('/api/auth/me')
      .then((u) => {
        setMe(u);
        apiFetch<{ count: number }>('/api/notifications/unread-count')
          .then((r) => setUnreadCount(r.count || 0))
          .catch(() => {});
      })
      .catch(() => setMe(null));
    apiFetch<{ posts: any[] }>('/api/posts?filter=relevant&limit=6')
      .then((d) => {
        const list = d.posts || [];
        setTrendingPosts(list);
        const seen = new Set<string>();
        const users: any[] = [];
        for (const p of list) {
          if (!p.isAnonymous && p.author?.username && p.author.username !== me?.username && !seen.has(p.author.username)) {
            seen.add(p.author.username);
            users.push(p.author);
          }
          if (users.length >= 3) break;
        }
        setSuggestedUsers(users);
      })
      .catch(() => {});
  }, [pathname]);

  useEffect(() => {
    if (!me) return;
    const apiBase = process.env.NEXT_PUBLIC_API_URL || '';
    const socket = io(apiBase, { withCredentials: true });
    socket.on('notification:new', () => {
      setUnreadCount((c) => c + 1);
    });
    return () => {
      socket.disconnect();
    };
  }, [me]);

  const navItems = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/discover', label: 'Discover', icon: Compass },
    { href: '/reels', label: 'Reels', icon: Film },
    { href: '/rooms', label: 'Rooms', icon: Users },
    { href: '/match', label: 'Echo Match', icon: Sparkles },
    { href: '/stories', label: 'Stories', icon: Feather },
    { href: '/messages', label: 'Messages', icon: MessageSquare },
    { href: '/notifications', label: 'Notifications', icon: Bell },
    {
      href: me?.username ? `/profile/${me.username}` : '/auth/login',
      label: 'Profile',
      icon: User,
    },
    { href: '/settings', label: 'Settings', icon: Settings },
  ];

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setMe(null);
    setMenuOpen(false);
    window.location.href = '/auth/login';
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/discover?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  }

  return (
    <CallProvider>
      <div className="min-h-screen bg-[#F7F7F4] text-[#191A18]">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#FFFFFF] border-b border-[#E5E5E1]">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="w-52 shrink-0 flex items-center">
            <EchoLogo />
          </div>

          <form onSubmit={handleSearch} className="hidden sm:block flex-1 max-w-[640px] relative">
            <Search className="w-4 h-4 text-[#777A76] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ECHO..."
              aria-label="Search ECHO"
              className="w-full pl-9 pr-4 py-1.5 rounded-full bg-[#F7F7F4] border border-[#E5E5E1] text-sm text-[#191A18] placeholder:text-[#777A76] focus:outline-none focus:border-[#3457D5]"
            />
          </form>

          <div className="w-72 shrink-0 flex items-center justify-end gap-2">
            {me ? (
              <div className="relative flex items-center gap-1.5">
                <Link
                  href="/notifications"
                  className="relative p-2 rounded-full hover:bg-[#F7F7F4] text-[#777A76] hover:text-[#191A18]"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#3457D5] text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={() => setMenuOpen(!menuOpen)}
                  className="flex items-center gap-1 p-1 rounded-full hover:bg-[#F7F7F4]"
                >
                  <Avatar
                    src={me.avatarUrl}
                    alt={me.username || 'member'}
                    fallback={me.username || 'ME'}
                    size="sm"
                  />
                  <ChevronDown className="w-3.5 h-3.5 text-[#777A76]" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 top-11 w-44 bg-[#FFFFFF] border border-[#E5E5E1] rounded-[12px] py-1.5 z-50">
                    <Link
                      href={`/profile/${me.username || 'member'}`}
                      onClick={() => setMenuOpen(false)}
                      className="block px-3 py-1.5 text-sm hover:bg-[#F7F7F4]"
                    >
                      Profile
                    </Link>
                    <Link
                      href="/settings"
                      onClick={() => setMenuOpen(false)}
                      className="block px-3 py-1.5 text-sm hover:bg-[#F7F7F4]"
                    >
                      Settings
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="w-full text-left px-3 py-1.5 text-sm text-[#DC2626] hover:bg-[#F7F7F4] flex items-center gap-2"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <Link href="/auth/login" className="shrink-0">
                  <Button variant="secondary" size="sm" className="whitespace-nowrap">
                    Log in
                  </Button>
                </Link>
                <Link href="/auth/signup" className="hidden sm:inline-flex shrink-0">
                  <Button size="sm" className="whitespace-nowrap">Sign up</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 3-Column Body */}
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 flex gap-6">
        {/* Left Navigation */}
        <aside className="hidden md:flex flex-col w-52 shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] py-5 justify-between">
          <div className="space-y-4">
            <nav className="space-y-0.5" aria-label="Main navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/'
                    ? pathname === '/'
                    : pathname.startsWith(item.href.split('/').slice(0, 2).join('/'));
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={`flex items-center gap-3 px-3 py-2 rounded-[10px] text-sm transition-colors ${
                      active
                        ? 'bg-[#3457D5]/10 text-[#3457D5] font-semibold'
                        : 'text-[#777A76] font-medium hover:text-[#191A18] hover:bg-[#FFFFFF]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              {(me?.role === 'ADMIN' || me?.role === 'MODERATOR') && (
                <Link
                  href="/admin"
                  className={`flex items-center gap-3 px-3 py-2 rounded-[10px] text-sm transition-colors ${
                    pathname.startsWith('/admin')
                      ? 'bg-[#3457D5]/10 text-[#3457D5] font-semibold'
                      : 'text-[#777A76] font-medium hover:text-[#191A18]'
                  }`}
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>Admin</span>
                </Link>
              )}
            </nav>

            <Link href="/create" className="block pt-2">
              <Button className="w-full justify-center rounded-full" size="md">
                <Plus className="w-4 h-4" />
                <span>Create Post</span>
              </Button>
            </Link>

            {!promoDismissed && (
              <div className="relative bg-[#FFFFFF] border border-[#E5E5E1] rounded-2xl p-3.5 space-y-2">
                <button
                  type="button"
                  onClick={() => setPromoDismissed(true)}
                  className="absolute top-2.5 right-2.5 text-[#777A76] hover:text-[#191A18] text-xs leading-none"
                  aria-label="Dismiss"
                >
                  ×
                </button>
                <div className="w-7 h-7 rounded-lg bg-[#EEF2FF] text-[#3457D5] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <p className="text-xs font-semibold text-[#191A18]">ECHO Drops</p>
                <p className="text-[11px] text-[#777A76] leading-snug">
                  Share moments that disappear in 24h
                </p>
                <Link
                  href="/drops/create"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5E5E1] text-[11px] font-medium text-[#191A18] hover:border-[#3457D5] transition-colors"
                >
                  Create a Drop →
                </Link>
              </div>
            )}
          </div>

          <div className="pt-4 space-y-1 text-[11px] text-[#777A76]">
            <div className="flex flex-wrap gap-x-2.5 gap-y-1">
              <Link href="/discover" className="hover:underline">About</Link>
              <Link href="/stories" className="hover:underline">Help</Link>
              <Link href="/settings" className="hover:underline">Privacy</Link>
              <Link href="/settings" className="hover:underline">Terms</Link>
            </div>
            <p>© 2025 ECHO</p>
          </div>
        </aside>

        {/* Center Feed */}
        <main
          className={
            fullWidth
              ? 'flex-1 min-w-0 w-full h-[calc(100dvh-56px)] overflow-hidden'
              : 'flex-1 min-w-0 py-5 pb-24 md:pb-12 max-w-[640px] mx-auto w-full'
          }
        >
          {children}
        </main>

        {/* Right Sidebar */}
        {!fullWidth && (
          <aside className="hidden lg:block w-72 shrink-0 py-5">
          <div className="sticky top-20 space-y-3">
            {rightSidebar || (
              <>
                {/* Trending Discussions */}
                <div className="bg-[#FFFFFF] border border-[#E5E5E1] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#3457D5]" />
                    <h3 className="text-sm font-semibold text-[#191A18]">Trending Discussions</h3>
                  </div>
                  {trendingPosts.length === 0 ? (
                    <p className="text-xs text-[#777A76]">No discussions yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {trendingPosts.slice(0, 4).map((p) => (
                        <Link
                          key={p.id}
                          href={`/posts/${p.id}`}
                          className="flex items-start justify-between gap-2 group"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#191A18] group-hover:text-[#3457D5] line-clamp-2 leading-snug">
                              {p.title || p.body || 'Media post'}
                            </p>
                            <p className="text-[11px] text-[#777A76] mt-0.5">
                              {p.commentsCount ?? 0} replies
                            </p>
                          </div>
                          <TrendingUp className="w-3.5 h-3.5 text-[#3457D5] shrink-0 mt-0.5" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                {/* Popular Topics — hide when empty */}
                {Array.from(new Set(trendingPosts.flatMap((p) => p.topicTags || []))).length > 0 && (
                  <div className="bg-[#FFFFFF] border border-[#E5E5E1] rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Hash className="w-4 h-4 text-[#3457D5]" />
                      <h3 className="text-sm font-semibold text-[#191A18]">Popular Topics</h3>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(new Set(trendingPosts.flatMap((p) => p.topicTags || [])))
                        .slice(0, 6)
                        .map((tag: any) => (
                          <Link
                            key={tag}
                            href={`/discover?q=${encodeURIComponent(tag)}`}
                            className="px-2.5 py-1 rounded-full bg-[#F7F7F4] border border-[#E5E5E1] text-xs text-[#191A18] hover:border-[#3457D5] transition-colors"
                          >
                            {tag}
                          </Link>
                        ))}
                    </div>
                    <Link href="/discover" className="inline-block text-xs font-medium text-[#3457D5] hover:underline">
                      See more →
                    </Link>
                  </div>
                )}

                {/* People You May Know — exclude current user */}
                {suggestedUsers.filter((u) => u.username !== me?.username).length > 0 && (
                  <div className="bg-[#FFFFFF] border border-[#E5E5E1] rounded-2xl p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#3457D5]" />
                      <h3 className="text-sm font-semibold text-[#191A18]">People You May Know</h3>
                    </div>
                    <div className="space-y-2.5">
                      {suggestedUsers
                        .filter((u) => u.username !== me?.username)
                        .map((u) => (
                          <div key={u.username} className="flex items-center justify-between gap-2">
                            <Link href={`/profile/${u.username}`} className="flex items-center gap-2 min-w-0">
                              <Avatar src={u.avatarUrl} alt={u.username} fallback={u.username} size="sm" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#191A18] truncate">@{u.username}</p>
                              </div>
                            </Link>
                            <Link href={`/profile/${u.username}`}>
                              <Button variant="secondary" size="sm">
                                Follow
                              </Button>
                            </Link>
                          </div>
                        ))}
                    </div>
                    <Link href="/discover" className="inline-block text-xs font-medium text-[#3457D5] hover:underline">
                      See more →
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
          </aside>
        )}
      </div>

      {/* Blocking Email Verification Modal */}
      {me && me.emailVerified === false && !pathname.startsWith('/auth') && pathname !== '/verify-email' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#FFFFFF] border border-[#E5E5E1] rounded-2xl p-6 sm:p-7 space-y-5 shadow-2xl">
            <div className="text-center space-y-2">
              <div className="w-11 h-11 rounded-xl bg-[#3457D5] text-white font-bold text-lg flex items-center justify-center mx-auto">
                E
              </div>
              <h2 className="text-xl font-bold tracking-tight text-[#191A18]">Verify your email</h2>
              <p className="text-xs text-[#777A76] leading-relaxed">
                We sent a 6-digit code to{' '}
                <span className="font-semibold text-[#191A18]">{me.email || 'your email'}</span>
              </p>
            </div>

            {verifyError && (
              <p className="text-xs text-[#DC2626] bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {verifyError}
              </p>
            )}
            {verifyMessage && (
              <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                {verifyMessage}
              </p>
            )}

            {showChangeEmail ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setVerifyLoading(true);
                  setVerifyError(null);
                  setVerifyMessage(null);
                  try {
                    await apiFetch('/api/auth/change-email', {
                      method: 'PATCH',
                      body: JSON.stringify({ newEmail: newEmailInput.trim() }),
                    });
                    setMe((prev) => (prev ? { ...prev, email: newEmailInput.trim() } : prev));
                    setShowChangeEmail(false);
                    setVerifyMessage('Verification code sent to your new email.');
                  } catch (err: any) {
                    setVerifyError(err.message || 'Failed to change email');
                  } finally {
                    setVerifyLoading(false);
                  }
                }}
                className="space-y-3"
              >
                <input
                  type="email"
                  required
                  value={newEmailInput}
                  onChange={(e) => setNewEmailInput(e.target.value)}
                  placeholder="Enter new email address"
                  className="w-full rounded-xl border border-[#E5E5E1] bg-[#F7F7F4] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#3457D5]"
                />
                <div className="flex items-center gap-2">
                  <Button type="submit" size="sm" disabled={verifyLoading}>
                    {verifyLoading ? 'Sending...' : 'Update & Send Code'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowChangeEmail(false)}
                  >
                    Back
                  </Button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setVerifyLoading(true);
                  setVerifyError(null);
                  setVerifyMessage(null);
                  try {
                    await apiFetch('/api/auth/verify-email', {
                      method: 'POST',
                      body: JSON.stringify({ email: me.email, otp: otpInput.trim() }),
                    });
                    setMe((prev) => (prev ? { ...prev, emailVerified: true } : prev));
                  } catch (err: any) {
                    setVerifyError(err.message || 'Invalid or expired code');
                  } finally {
                    setVerifyLoading(false);
                  }
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className="w-full rounded-xl border border-[#E5E5E1] bg-[#F7F7F4] px-3.5 py-2.5 text-sm tracking-widest text-center font-semibold focus:outline-none focus:border-[#3457D5]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button type="submit" size="sm" disabled={verifyLoading || otpInput.trim().length < 6}>
                    {verifyLoading ? 'Verifying...' : 'Verify Email'}
                  </Button>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={async () => {
                        setVerifyError(null);
                        setVerifyMessage(null);
                        try {
                          await apiFetch('/api/auth/resend-verification', {
                            method: 'POST',
                            body: JSON.stringify({ email: me.email }),
                          });
                          setVerifyMessage('A new verification code has been sent.');
                        } catch (err: any) {
                          setVerifyError(err.message || 'Failed to resend code');
                        }
                      }}
                      className="text-[#3457D5] hover:underline font-medium"
                    >
                      Resend code
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowChangeEmail(true)}
                      className="text-[#777A76] hover:text-[#191A18] font-medium"
                    >
                      Change email
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="pt-2 border-t border-[#E5E5E1] flex justify-end">
              <button
                type="button"
                onClick={handleLogout}
                className="text-xs text-[#DC2626] hover:underline"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-[#FFFFFF] border-t border-[#E5E5E1] flex items-center justify-around py-1.5 px-2 pb-[max(0.375rem,env(safe-area-inset-bottom))] z-40">
        {[
          { href: '/', label: 'Home', icon: Home },
          { href: '/discover', label: 'Discover', icon: Compass },
          { href: '/create', label: 'Create', icon: Plus, isCreate: true },
          { href: '/messages', label: 'Messages', icon: MessageSquare },
          {
            href: me?.username ? `/profile/${me.username}` : '/auth/login',
            label: 'Profile',
            icon: User,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          if (item.isCreate) {
            return (
              <Link
                key={item.label}
                href={item.href}
                aria-label="Create Post"
                className="flex items-center justify-center w-11 h-11 rounded-full bg-[#3457D5] text-white -mt-4 shadow-sm hover:bg-[#2B48B3] transition-colors"
              >
                <Plus className="w-5 h-5" />
              </Link>
            );
          }
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] ${
                active ? 'text-[#3457D5] font-semibold' : 'text-[#777A76]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
    </CallProvider>
  );
}
