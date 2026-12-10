'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { io } from 'socket.io-client';
import {
  Home,
  Compass,
  Users,
  Plus,
  MessageCircle,
  Heart,
  User,
  Settings,
  Shield,
  LogOut,
  Search,
  Film,
  Feather,
  Sparkles,
  Menu,
  TrendingUp,
  Hash,
  Radio,
  Sun,
  Moon,
} from 'lucide-react';
import { Avatar, Button } from '@echo/ui';
import { CallProvider } from './CallProvider';
import { useTheme } from './ThemeProvider';
import { apiFetch } from '@/lib/api';
import { isAuthError, openAuthModal } from '@/lib/authPrompt';
import { initAudioUnlock, playNotificationChime } from '@/lib/sound';

interface MeUser {
  username: string | null;
  avatarUrl?: string | null;
  role: 'USER' | 'MODERATOR' | 'ADMIN';
  onboardingCompleted: boolean;
  emailVerified?: boolean;
}

function EchoLogo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="group flex items-center gap-2.5 shrink-0 focus:outline-none">
      <div className="w-9 h-9 rounded-xl echo-gradient-bg flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2" y="9" width="2.4" height="6" rx="1.2" fill="var(--echo-surface)" className="echo-wave-idle-1" />
          <rect x="6.5" y="5" width="2.4" height="14" rx="1.2" fill="var(--echo-surface)" className="echo-wave-idle-2" />
          <rect x="11" y="3" width="2.4" height="18" rx="1.2" fill="var(--echo-surface)" />
          <rect x="15.5" y="7" width="2.4" height="10" rx="1.2" fill="var(--echo-surface)" className="echo-wave-idle-3" />
          <rect x="20" y="10" width="2.4" height="4" rx="1.2" fill="var(--echo-surface)" className="echo-wave-idle-1" />
        </svg>
      </div>
      <span
        className={`text-[20px] font-extrabold tracking-tight echo-gradient-text ${
          compact ? 'hidden lg:inline' : ''
        }`}
      >
        ECHO
      </span>
    </Link>
  );
}

function MiniSparkline({ seed = 0 }: { seed?: number }) {
  const paths = [
    'M1 12 L7 9 L13 11 L19 5 L25 7 L31 2',
    'M1 10 L7 12 L13 7 L19 8 L25 4 L31 3',
    'M1 13 L7 8 L13 9 L19 6 L25 5 L31 1',
  ];
  return (
    <svg width="32" height="14" viewBox="0 0 32 14" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d={paths[seed % paths.length]}
        stroke="url(#echoSpark)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient id="echoSpark" x1="0" y1="0" x2="32" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6D28D9" />
          <stop offset="1" stopColor="#F97316" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function AppShell({
  children,
  rightSidebar,
  rightSidebarExtra,
  excludeSuggestedUsername,
  fullWidth = false,
  wide = false,
}: {
  children: React.ReactNode;
  rightSidebar?: React.ReactNode;
  rightSidebarExtra?: React.ReactNode;
  excludeSuggestedUsername?: string;
  fullWidth?: boolean;
  wide?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [me, setMe] = useState<MeUser | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [msgUnreadCount, setMsgUnreadCount] = useState(0);
  const prevUnreadRef = useRef<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [trendingPosts, setTrendingPosts] = useState<any[]>([]);
  const [suggestedUsers, setSuggestedUsers] = useState<any[]>([]);
  const [liveRooms, setLiveRooms] = useState<any[]>([]);
  const [followedMap, setFollowedMap] = useState<Record<string, boolean>>({});
  const [followingBusy, setFollowingBusy] = useState<Record<string, boolean>>({});

  useEffect(() => {
    initAudioUnlock();
    let timer: ReturnType<typeof setInterval> | null = null;
    let socket: ReturnType<typeof io> | null = null;

    function fetchUnread(playOnIncrease: boolean) {
      apiFetch<{ count: number }>('/api/notifications/unread-count')
        .then((r) => {
          const next = r.count || 0;
          if (playOnIncrease && prevUnreadRef.current !== null && next > prevUnreadRef.current) {
            playNotificationChime();
          }
          prevUnreadRef.current = next;
          setUnreadCount(next);
        })
        .catch(() => {});
    }

    function loadMe() {
      apiFetch<MeUser>('/api/auth/me')
        .then((u) => {
          setMe(u);
          fetchUnread(false);
          apiFetch<{ conversations?: any[] }>('/api/connections/conversations')
            .then((c) => {
              const total = (c.conversations || []).reduce((sum, item) => sum + (item.unread || 0), 0);
              setMsgUnreadCount(total);
            })
            .catch(() => {});

          if (timer) clearInterval(timer);
          timer = setInterval(() => fetchUnread(true), 20000);

          if (!socket && typeof window !== 'undefined') {
            const apiBase = process.env.NEXT_PUBLIC_API_URL || '';
            socket = io(apiBase, { withCredentials: true, transports: ['websocket', 'polling'] });
            socket.on('notification:new', () => {
              playNotificationChime();
              setUnreadCount((c) => c + 1);
            });
          }
        })
        .catch(() => {
          setMe(null);
          setMsgUnreadCount(0);
          prevUnreadRef.current = null;
          if (timer) clearInterval(timer);
          if (socket) {
            socket.disconnect();
            socket = null;
          }
        });
    }

    loadMe();
    apiFetch<{ posts: any[] }>('/api/posts?filter=relevant&limit=12')
      .then((d) => {
        const cleanList = (d.posts || []).filter(
          (p) =>
            !p.title?.startsWith('QA ') &&
            !p.body?.startsWith('QA ') &&
            !p.author?.username?.startsWith('qa_')
        );
        setTrendingPosts(cleanList);
        const seen = new Set<string>();
        const users: any[] = [];
        for (const p of cleanList) {
          if (!p.isAnonymous && p.author?.username && !seen.has(p.author.username)) {
            seen.add(p.author.username);
            users.push(p.author);
          }
          if (users.length >= 6) break;
        }
        setSuggestedUsers(users);
      })
      .catch(() => {});

    apiFetch<{ rooms?: any[] }>('/api/rooms')
      .then((r) =>
        setLiveRooms(
          (r.rooms || [])
            .filter((rm: any) => !String(rm.title || rm.name || '').toLowerCase().includes('isolation test'))
            .slice(0, 2)
        )
      )
      .catch(() => {});

    function handleNotifSync(e: Event) {
      const count = (e as CustomEvent<{ unreadCount?: number }>).detail?.unreadCount;
      if (typeof count === 'number') {
        prevUnreadRef.current = count;
        setUnreadCount(count);
      }
    }

    window.addEventListener('echo:auth-changed', loadMe);
    window.addEventListener('echo:notifications-updated', handleNotifSync);
    return () => {
      if (timer) clearInterval(timer);
      if (socket) socket.disconnect();
      window.removeEventListener('echo:auth-changed', loadMe);
      window.removeEventListener('echo:notifications-updated', handleNotifSync);
    };
  }, [pathname]);

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setMe(null);
    setMoreOpen(false);
    window.location.href = '/auth/login';
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/discover?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  }

  async function handleQuickFollow(username: string) {
    if (followingBusy[username]) return;
    setFollowingBusy((prev) => ({ ...prev, [username]: true }));
    const optimistic = !followedMap[username];
    setFollowedMap((prev) => ({ ...prev, [username]: optimistic }));
    try {
      const res = await apiFetch<{ following: boolean }>(`/api/users/${username}/follow`, {
        method: optimistic ? 'POST' : 'DELETE',
      });
      setFollowedMap((prev) => ({ ...prev, [username]: res.following }));
    } catch (err) {
      setFollowedMap((prev) => ({ ...prev, [username]: !optimistic }));
      if (isAuthError(err)) {
        openAuthModal({ reason: `Sign in to follow @${username}.` });
      }
    } finally {
      setFollowingBusy((prev) => ({ ...prev, [username]: false }));
    }
  }

  const navItems = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/discover', label: 'Explore', icon: Compass },
    { href: '/reels', label: 'Reels', icon: Film },
    { href: '/rooms', label: 'Rooms', icon: Radio },
    { href: '/messages', label: 'Messages', icon: MessageCircle, badge: msgUnreadCount },
    { href: '/notifications', label: 'Notifications', icon: Heart, badge: unreadCount },
    { href: '/stories', label: 'Stories', icon: Feather },
    { href: '/match', label: 'Echo Match', icon: Sparkles },
  ];

  const popularTags = Array.from(new Set(trendingPosts.flatMap((p) => p.topicTags || []))).slice(0, 6);

  return (
    <CallProvider>
      <div className="min-h-screen w-full overflow-x-clip bg-[var(--echo-bg)] text-[var(--echo-text)] flex flex-col md:flex-row">
        {/* Mobile Top Header */}
        <header className="md:hidden sticky top-0 z-30 h-14 bg-[var(--echo-surface)]/95 backdrop-blur-md border-b border-[var(--echo-border)] px-4 flex items-center justify-between gap-3">
          <EchoLogo />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleTheme}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] active:scale-90 transition-transform"
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <Link
              href="/notifications"
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] active:scale-90 transition-transform"
              aria-label="Notifications"
            >
              <Heart className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#EC4899] ring-2 ring-[var(--echo-surface)]" />
              )}
            </Link>
            <Link
              href="/messages"
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] active:scale-90 transition-transform"
              aria-label="Messages"
            >
              <MessageCircle className="w-5 h-5" />
              {msgUnreadCount > 0 && (
                <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#7C3AED] ring-2 ring-[var(--echo-surface)]" />
              )}
            </Link>
          </div>
        </header>

        {/* Desktop Signal & Resonance Left Sidebar Rail */}
        <aside className="hidden md:flex flex-col w-[76px] lg:w-[244px] shrink-0 sticky top-0 h-screen overflow-y-auto overflow-x-hidden bg-[var(--echo-surface)] border-r border-[var(--echo-border)] px-3 py-5 justify-between z-30">
          <div className="space-y-5">
            <div className="px-2">
              <EchoLogo compact />
            </div>

            <nav className="space-y-1" aria-label="Main navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    title={item.label}
                    className={`group flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-[15px] min-h-[44px] transition-all duration-150 active:scale-[0.98] ${
                      active
                        ? 'bg-[var(--echo-accent-soft)] text-[var(--echo-accent)] font-bold shadow-[inset_0_0_0_1px_rgba(124,58,237,0.18)]'
                        : 'text-[var(--echo-text)]/80 hover:bg-[var(--echo-elevated)] hover:text-[var(--echo-text)] font-medium'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <Icon
                        className={`w-5 h-5 transition-transform duration-150 group-hover:scale-110 ${
                          active ? 'stroke-[2.4]' : 'stroke-[1.9]'
                        }`}
                      />
                      {item.badge && item.badge > 0 ? (
                        <span className="absolute -top-1.5 -right-2 min-w-[18px] h-[18px] px-1 rounded-full echo-gradient-bg text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                          {item.badge > 9 ? '9+' : item.badge}
                        </span>
                      ) : null}
                    </div>
                    <span className="hidden lg:inline truncate">{item.label}</span>
                  </Link>
                );
              })}

              {/* Profile Link */}
              <Link
                href={me?.username ? `/profile/${me.username}` : '/auth/login'}
                title="Profile"
                className={`group flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-[15px] min-h-[44px] transition-all duration-150 active:scale-[0.98] ${
                  pathname.startsWith('/profile')
                    ? 'bg-[var(--echo-accent-soft)] text-[var(--echo-accent)] font-bold'
                    : 'text-[var(--echo-text)]/80 hover:bg-[var(--echo-elevated)] font-medium'
                }`}
              >
                {me ? (
                  <Avatar
                    src={me.avatarUrl}
                    alt={me.username || 'Profile'}
                    fallback={me.username || 'ME'}
                    size="sm"
                  />
                ) : (
                  <User className="w-5 h-5 stroke-[1.9]" />
                )}
                <span className="hidden lg:inline truncate">Profile</span>
              </Link>
            </nav>

            {/* Prominent Gradient Create Button */}
            <Link href="/create" className="block pt-1">
              <Button variant="primary" className="w-full justify-center rounded-xl min-h-[44px]">
                <Plus className="w-5 h-5 shrink-0" />
                <span className="hidden lg:inline">Create</span>
              </Button>
            </Link>
          </div>

          {/* Bottom Theme Toggle & More Menu */}
          <div className="space-y-1.5 relative">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-full flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] min-h-[44px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--echo-accent)]/40"
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-5 h-5 shrink-0 text-[#FB923C]" />
              ) : (
                <Moon className="w-5 h-5 shrink-0" />
              )}
              <span className="hidden lg:inline">
                {theme === 'dark' ? 'Light mode' : 'Dark mode'}
              </span>
            </button>

            {moreOpen && (
              <div className="absolute bottom-14 left-0 w-56 bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl py-2 z-50 shadow-xl animate-echo-scale-in">
                <Link
                  href="/communities"
                  onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-[var(--echo-elevated)]"
                >
                  <Users className="w-4 h-4 text-[var(--echo-muted)]" />
                  <span>Communities</span>
                </Link>
                <Link
                  href="/settings"
                  onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-[var(--echo-elevated)]"
                >
                  <Settings className="w-4 h-4 text-[var(--echo-muted)]" />
                  <span>Settings</span>
                </Link>
                {(me?.role === 'ADMIN' || me?.role === 'MODERATOR') && (
                  <Link
                    href="/admin"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-[var(--echo-elevated)]"
                  >
                    <Shield className="w-4 h-4 text-[var(--echo-accent)]" />
                    <span>Admin Panel</span>
                  </Link>
                )}
                <div className="my-1 border-t border-[var(--echo-border)]" />
                {me ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-left flex items-center gap-3 px-4 py-2.5 text-sm text-[var(--echo-danger)] hover:bg-[var(--echo-elevated)]"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Log out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      openAuthModal({ mode: 'login' });
                    }}
                    className="w-full text-left flex items-center gap-3 px-4 py-2.5 text-sm text-[var(--echo-accent)] font-semibold hover:bg-[var(--echo-elevated)]"
                  >
                    <User className="w-4 h-4" />
                    <span>Log in / Sign up</span>
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className="w-full flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-[15px] font-medium hover:bg-[var(--echo-elevated)] min-h-[44px] transition-colors"
              aria-label="More options"
            >
              <Menu className="w-5 h-5 shrink-0" />
              <span className="hidden lg:inline">More</span>
            </button>
          </div>
        </aside>

        {/* Main Content + Rich Sticky Right Column */}
        <div className="flex-1 min-w-0 flex justify-center">
          <div className={`w-full ${fullWidth ? '' : wide ? 'max-w-[960px] px-4 sm:px-8' : 'max-w-[1000px] px-3 sm:px-6 flex gap-8'}`}>
            <main
              className={
                fullWidth
                  ? 'flex-1 min-w-0 w-full h-[calc(100dvh-56px-64px)] md:h-[100dvh] overflow-hidden'
                  : wide
                  ? 'flex-1 min-w-0 py-6 pb-24 md:pb-12 w-full'
                  : 'flex-1 min-w-0 py-5 pb-24 md:pb-12 max-w-[580px] mx-auto w-full'
              }
            >
              {children}
            </main>

            {!fullWidth && !wide && (
              <aside className="hidden xl:block w-80 shrink-0 py-6">
                <div className="sticky top-6 space-y-4">
                  {rightSidebar || (
                    <>
                      {/* Search Pill */}
                      <form onSubmit={handleSearch} className="relative">
                        <Search className="w-4 h-4 text-[var(--echo-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search voices, topics..."
                          aria-label="Search ECHO"
                          className="w-full pl-9 pr-4 py-2.5 rounded-full bg-[var(--echo-surface)] border border-[var(--echo-border)] text-sm text-[var(--echo-text)] placeholder:text-[var(--echo-muted)] focus:outline-none focus:border-[var(--echo-accent)] transition-colors"
                        />
                      </form>

                      {rightSidebarExtra}

                      {/* Compact Profile Card (No Email Shown Publicly) */}
                      {me ? (
                        <div className="bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl p-3.5 flex items-center justify-between gap-3">
                          <Link
                            href={`/profile/${me.username || 'member'}`}
                            className="flex items-center gap-3 min-w-0"
                          >
                            <Avatar
                              src={me.avatarUrl}
                              alt={me.username || 'member'}
                              fallback={me.username || 'ME'}
                              size="md"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[var(--echo-text)] truncate">
                                @{me.username}
                              </p>
                              <p className="text-xs text-[var(--echo-muted)]">Active on ECHO</p>
                            </div>
                          </Link>
                          <Link
                            href="/settings"
                            className="text-xs font-semibold text-[var(--echo-accent)] hover:underline shrink-0"
                          >
                            Settings
                          </Link>
                        </div>
                      ) : (
                        <div className="bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl p-4 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold text-[var(--echo-text)]">Join ECHO</p>
                            <p className="text-xs text-[var(--echo-muted)]">Let your voice carry</p>
                          </div>
                          <Button variant="primary" size="sm" onClick={() => openAuthModal({ mode: 'login' })}>
                            Log in
                          </Button>
                        </div>
                      )}

                      {/* Live Rooms Widget */}
                      <div className="bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)] flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-[#EC4899] animate-pulse" />
                            <span>Live Rooms</span>
                          </h3>
                          <Link href="/rooms" className="text-xs font-semibold text-[var(--echo-accent)] hover:underline">
                            All Rooms
                          </Link>
                        </div>
                        {liveRooms.length === 0 ? (
                          <Link
                            href="/rooms/create"
                            className="block p-3 rounded-xl bg-[var(--echo-elevated)] border border-dashed border-[var(--echo-border)] text-xs text-[var(--echo-muted)] hover:border-[var(--echo-accent)] transition-colors"
                          >
                            No live rooms right now. <span className="text-[var(--echo-accent)] font-semibold">Start a room →</span>
                          </Link>
                        ) : (
                          <div className="space-y-2.5">
                            {liveRooms.map((room: any) => (
                              <Link
                                key={room.id}
                                href={`/rooms/${room.id}`}
                                className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[var(--echo-elevated)] hover:border-[var(--echo-accent)] border border-transparent transition-all"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="flex items-center gap-0.5 h-4 shrink-0" aria-hidden="true">
                                    <span className="w-0.5 h-3 rounded-full bg-[var(--echo-accent)] echo-wave-idle-1" />
                                    <span className="w-0.5 h-4 rounded-full bg-[#EC4899] echo-wave-idle-2" />
                                    <span className="w-0.5 h-2.5 rounded-full bg-[#F97316] echo-wave-idle-3" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[var(--echo-text)] truncate">
                                      {room.title || room.name || 'Audio Room'}
                                    </p>
                                    <p className="text-[11px] text-[var(--echo-muted)] tabular-nums">
                                      {room.participantCount ?? room._count?.participants ?? 1} listening
                                    </p>
                                  </div>
                                </div>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold echo-gradient-bg text-white shrink-0">
                                  LIVE
                                </span>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Suggested For You */}
                      {suggestedUsers.length > 0 && (
                        <div className="bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)]">
                              Suggested for you
                            </h3>
                            <Link href="/discover" className="text-xs font-semibold text-[var(--echo-text)] hover:text-[var(--echo-accent)]">
                              See All
                            </Link>
                          </div>
                          <div className="space-y-3">
                            {suggestedUsers
                              .filter((u) => u.username !== me?.username && u.username !== excludeSuggestedUsername)
                              .slice(0, 3)
                              .map((u) => {
                                const isFollowing = Boolean(followedMap[u.username]);
                                const busy = Boolean(followingBusy[u.username]);
                                return (
                                  <div key={u.username} className="flex items-center justify-between gap-2.5">
                                    <Link href={`/profile/${u.username}`} className="flex items-center gap-2.5 min-w-0">
                                      <Avatar src={u.avatarUrl} alt={u.username} fallback={u.username} size="sm" />
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-[var(--echo-text)] truncate hover:underline">
                                          @{u.username}
                                        </p>
                                        <p className="text-[11px] text-[var(--echo-muted)] truncate">
                                          Active in your topics
                                        </p>
                                      </div>
                                    </Link>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleQuickFollow(u.username)}
                                      className={`text-xs font-semibold px-3 py-1.5 rounded-full transition-all disabled:opacity-50 min-h-[32px] ${
                                        isFollowing
                                          ? 'bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-[var(--echo-text)]'
                                          : 'echo-gradient-bg text-white shadow-sm hover:opacity-95'
                                      }`}
                                    >
                                      {isFollowing ? 'Following' : 'Follow'}
                                    </button>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      )}

                      {/* Trending Topics & Discussions with Sparklines */}
                      <div className="bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--echo-muted)] flex items-center gap-1.5">
                            <TrendingUp className="w-3.5 h-3.5 text-[#EC4899]" />
                            <span>Trending Signals</span>
                          </h3>
                          <Link href="/discover" className="text-xs font-semibold text-[var(--echo-accent)] hover:underline">
                            Explore
                          </Link>
                        </div>
                        {trendingPosts.length === 0 ? (
                          <p className="text-xs text-[var(--echo-muted)]">No signals yet.</p>
                        ) : (
                          <div className="space-y-3">
                            {trendingPosts.slice(0, 3).map((p, idx) => {
                              const count = p.commentsCount ?? 0;
                              return (
                                <Link
                                  key={p.id}
                                  href={`/posts/${p.id}`}
                                  className="flex items-center justify-between gap-2.5 group"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <p className="text-xs font-semibold text-[var(--echo-text)] group-hover:text-[var(--echo-accent)] line-clamp-1">
                                      {p.title?.trim() || p.body?.trim() || 'Shared media'}
                                    </p>
                                    <p className="text-[11px] text-[var(--echo-muted)]">
                                      {p.isAnonymous ? 'Anonymous' : `@${p.author?.username || 'member'}`} · {count}{' '}
                                      {count === 1 ? 'reply' : 'replies'}
                                    </p>
                                  </div>
                                  <MiniSparkline seed={idx} />
                                </Link>
                              );
                            })}
                          </div>
                        )}
                        {popularTags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--echo-border)]">
                            {popularTags.map((tag: any) => (
                              <Link
                                key={tag}
                                href={`/discover?q=${encodeURIComponent(tag)}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-[11px] font-medium text-[var(--echo-text)] hover:border-[var(--echo-accent)] transition-colors"
                              >
                                <Hash className="w-3 h-3 text-[var(--echo-accent)]" />
                                <span>{tag}</span>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </aside>
            )}
          </div>
        </div>

        {/* Mobile Floating Gradient Create Button (when not inside /messages) */}
        {!fullWidth && (
          <Link
            href="/create"
            aria-label="Create post"
            className="md:hidden fixed bottom-20 right-4 z-40 w-12 h-12 rounded-full echo-gradient-bg text-white shadow-lg flex items-center justify-center active:scale-90 transition-transform"
          >
            <Plus className="w-6 h-6" />
          </Link>
        )}

        {/* Mobile Bottom Tab Bar */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 h-16 bg-[var(--echo-surface)]/95 backdrop-blur-md border-t border-[var(--echo-border)] flex justify-around items-center px-2 z-40"
        >
          {[
            { href: '/', label: 'Home', icon: Home },
            { href: '/discover', label: 'Explore', icon: Compass },
            { href: '/reels', label: 'Reels', icon: Film },
            { href: '/rooms', label: 'Rooms', icon: Radio },
            {
              href: me?.username ? `/profile/${me.username}` : '/auth/login',
              label: 'Profile',
              icon: User,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 text-[10px] transition-transform active:scale-90 ${
                  active ? 'text-[var(--echo-accent)] font-bold' : 'text-[var(--echo-muted)]'
                }`}
              >
                {item.label === 'Profile' && me ? (
                  <Avatar
                    src={me.avatarUrl}
                    alt={me.username || 'Profile'}
                    fallback={me.username || 'ME'}
                    size="sm"
                  />
                ) : (
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                )}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </CallProvider>
  );
}
