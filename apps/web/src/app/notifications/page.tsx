'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Heart,
  MessageCircle,
  UserPlus,
  Users,
  UserCheck,
  AtSign,
  Reply,
  AlertTriangle,
} from 'lucide-react';
import { Avatar, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

const TABS = ['All', 'Following', 'Mentions', 'Requests'] as const;

function timeAgo(iso: string) {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export default function NotificationsPage() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<(typeof TABS)[number]>('All');

  async function load() {
    try {
      const res = await apiFetch<{ notifications: any[] }>('/api/notifications');
      setNotifications(res.notifications || []);
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function markOneRead(id: string) {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' }).catch(() => {});
  }

  async function markAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await apiFetch('/api/notifications/read-all', { method: 'POST' }).catch(() => {});
  }

  function getOverlayBadge(type: string, title = '') {
    const lower = title.toLowerCase();
    if (lower.includes('mentioned you') || type === 'MENTION') {
      return { icon: <AtSign className="w-3 h-3 text-white" />, bg: 'bg-[#3457D5]' };
    }
    if (type === 'REACTION') {
      return { icon: <Heart className="w-3 h-3 text-white fill-current" />, bg: 'bg-[#DC2626]' };
    }
    if (type === 'REPLY') {
      return { icon: <Reply className="w-3 h-3 text-white" />, bg: 'bg-[#3457D5]' };
    }
    if (type === 'COMMENT') {
      return { icon: <MessageCircle className="w-3 h-3 text-white" />, bg: 'bg-[#3457D5]' };
    }
    if (type === 'CONNECTION_REQUEST') {
      return { icon: <Users className="w-3 h-3 text-white" />, bg: 'bg-[#3457D5]' };
    }
    if (type === 'CONNECTION_ACCEPTED') {
      return { icon: <UserCheck className="w-3 h-3 text-white" />, bg: 'bg-emerald-600' };
    }
    if (type === 'FOLLOW' || type?.includes('FOLLOW')) {
      return { icon: <UserPlus className="w-3 h-3 text-white" />, bg: 'bg-[#3457D5]' };
    }
    if (type === 'MODERATION_UPDATE') {
      return { icon: <AlertTriangle className="w-3 h-3 text-white" />, bg: 'bg-[#DC2626]' };
    }
    return { icon: <Bell className="w-3 h-3 text-white" />, bg: 'bg-[#777A76]' };
  }

  const filtered = notifications.filter((n) => {
    if (tab === 'Following') return n.type?.includes('FOLLOW');
    if (tab === 'Mentions') return n.title?.toLowerCase().includes('mentioned you') || n.type === 'MENTION';
    if (tab === 'Requests') return n.type === 'CONNECTION_REQUEST' || n.type === 'FOLLOW_REQUEST';
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-[#191A18]">Activity</h1>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#3457D5]/10 text-[#3457D5] text-xs font-semibold">
                {unreadCount} unread
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <Button variant="secondary" size="sm" onClick={markAllRead}>
              Mark all as read
            </Button>
          )}
        </div>

        <div className="flex gap-2 border-b border-[#E5E5E1] pb-2.5 overflow-x-auto no-scrollbar">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                tab === t ? 'bg-[#191A18] text-white' : 'text-[#777A76] hover:text-[#191A18]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {loading ? (
          <Card className="p-8 text-center text-sm text-[#777A76]">Loading activity...</Card>
        ) : filtered.length === 0 ? (
          <Card className="p-10 text-center space-y-2">
            <Bell className="w-6 h-6 text-[#777A76] mx-auto" />
            <p className="text-sm font-medium text-[#191A18]">You&apos;re all caught up</p>
            <p className="text-xs text-[#777A76]">
              Replies, mentions, likes, and connection updates will appear here.
            </p>
          </Card>
        ) : (
          <Card className="divide-y divide-[#E5E5E1]">
            {filtered.map((n) => {
              const badge = getOverlayBadge(n.type, n.title);
              const actorName = n.title?.split(' ')?.[0]?.replace(/^@/, '') || 'ECHO';
              return (
                <div
                  key={n.id}
                  onClick={async () => {
                    if (!n.isRead) await markOneRead(n.id);
                    if (n.linkUrl) router.push(n.linkUrl);
                  }}
                  className={`p-3.5 sm:p-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#F7F7F4]/60 transition-colors ${
                    !n.isRead ? 'bg-[#3457D5]/[0.04]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <Avatar alt={actorName} fallback={actorName} size="md" />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full ${badge.bg} flex items-center justify-center ring-2 ring-white`}
                      >
                        {badge.icon}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm text-[#191A18] leading-snug">
                        <span className="font-medium">{n.title}</span>{' '}
                        <span className="text-xs text-[#777A76]">{timeAgo(n.createdAt)}</span>
                      </p>
                      {n.body && (
                        <p className="text-xs text-[#777A76] line-clamp-1 mt-0.5">{n.body}</p>
                      )}
                    </div>
                  </div>

                  {!n.isRead && (
                    <span className="w-2 h-2 rounded-full bg-[#3457D5] shrink-0" aria-label="Unread" />
                  )}
                </div>
              );
            })}
          </Card>
        )}
      </div>
    </AppShell>
  );
}
