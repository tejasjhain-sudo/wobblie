'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { io } from 'socket.io-client';
import {
  Users,
  Send,
  EyeOff,
  Hash,
  Bell,
  Share2,
  UserPlus,
  Plus,
  Megaphone,
  Search,
  PanelRightClose,
  PanelRightOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Globe,
  Lock,
  Image as ImageIcon,
  Video,
  Smile,
  BarChart2,
  Settings,
  ArrowLeft,
  Volume2,
  Mic,
  MicOff,
  PhoneOff,
} from 'lucide-react';
import { Avatar, Badge, Button } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { MentionInput } from '@/components/MentionInput';
import { renderTextWithMentions } from '@/lib/mentions';
import { apiFetch } from '@/lib/api';

export default function RoomDetailPage() {
  const params = useParams<{ id: string }>();
  const [room, setRoom] = useState<any>(null);
  const [roomsList, setRoomsList] = useState<any[]>([]);
  const [roomSearch, setRoomSearch] = useState('');
  const [messages, setMessages] = useState<any[]>([]);
  const [body, setBody] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [sending, setSending] = useState(false);
  const [showInfo, setShowInfo] = useState(true);
  const [showChannels, setShowChannels] = useState(true);
  const [canSendChannel, setCanSendChannel] = useState(true);
  const [selectedMember, setSelectedMember] = useState<any>(null);
  const [activeChannel, setActiveChannel] = useState('general');
  const activeChannelRef = useRef(activeChannel);
  activeChannelRef.current = activeChannel;
  const [me, setMe] = useState<any>(null);
  const [activeVoiceChannel, setActiveVoiceChannel] = useState<string | null>(null);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);

  async function loadRoom() {
    const reqChannel = activeChannel;
    setMessages([]);
    try {
      const [rRes, mRes, listRes] = await Promise.all([
        apiFetch<{ room: any }>(`/api/rooms/${params.id}`),
        apiFetch<{ messages: any[] }>(`/api/rooms/${params.id}/messages?channel=${encodeURIComponent(reqChannel)}`),
        apiFetch<{ rooms: any[] }>('/api/rooms?filter=trending'),
      ]);
      apiFetch<{ myPermission?: { canSend: boolean } }>(`/api/rooms/${params.id}/channel-permissions?channel=${encodeURIComponent(reqChannel)}`).then((cp) => { if (activeChannelRef.current === reqChannel && cp.myPermission) setCanSendChannel(cp.myPermission.canSend); }).catch(() => {});
      apiFetch<any>('/api/auth/me')
        .then((u) => setMe(u?.user || u || null))
        .catch(() => {});
      if (activeChannelRef.current === reqChannel) {
        setRoom(rRes.room);
        setMessages(mRes.messages || []);
        setRoomsList(listRes.rooms || []);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadRoom();
    const apiBase = process.env.NEXT_PUBLIC_API_URL || '';
    const socket = io(apiBase, { withCredentials: true });
    socket.on('connect', () => {
      socket.emit('room:join', params.id);
    });
    socket.on('room:message', (msg: any) => {
      if ((msg.channel || 'general') === activeChannelRef.current) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    });
    return () => {
      socket.emit('room:leave', params.id);
      socket.disconnect();
    };
  }, [params.id]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    try {
      const res = await apiFetch<{ message: any }>(`/api/rooms/${params.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: body.trim(), isAnonymous, channel: activeChannel }),
      });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setBody('');
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    loadRoom();
  }, [params.id, activeChannel]);

  async function toggleJoin() {
    if (!room) return;
    if (room.isMember) {
      await apiFetch(`/api/rooms/${room.id}/leave`, { method: 'POST' });
    } else {
      await apiFetch(`/api/rooms/${room.id}/join`, { method: 'POST' });
    }
    loadRoom();
  }

  async function toggleFollow() {
    if (!room) return;
    if (room.isFollowing) {
      await apiFetch(`/api/rooms/${room.id}/follow`, { method: 'DELETE' });
    } else {
      await apiFetch(`/api/rooms/${room.id}/follow`, { method: 'POST' });
    }
    loadRoom();
  }

  function handleShare() {
    navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const filteredRooms = roomsList.filter((r) =>
    !roomSearch.trim()
      ? true
      : r.name.toLowerCase().includes(roomSearch.toLowerCase()) ||
        r.category.toLowerCase().includes(roomSearch.toLowerCase())
  );

  return (
    <AppShell fullWidth>
      {!room ? (
        <div className="p-8 text-center text-sm text-[var(--echo-muted)]">Loading room...</div>
      ) : (
        <div className="h-full flex bg-[var(--echo-elevated)]">
          {/* Left Channel Sidebar */}
          {showChannels && (
          <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-[var(--echo-surface)] border-r border-[var(--echo-border)] overflow-y-auto">
            <div
              className="h-24 w-full bg-[var(--echo-text)]/10 relative overflow-hidden shrink-0"
              style={
                !room.bannerUrl
                  ? { backgroundColor: room.accentColor || 'var(--echo-accent)', opacity: 0.2 }
                  : undefined
              }
            >
              {room.bannerUrl && (
                <img src={room.bannerUrl} alt={`${room.name} banner`} className="w-full h-full object-cover" />
              )}
            </div>
            <div className="px-4 pb-4 space-y-3">
              <div className="-mt-7 relative z-10 w-14 h-14 rounded-2xl bg-[var(--echo-text)] text-white border-4 border-[var(--echo-surface)] flex items-center justify-center overflow-hidden shadow-sm">
                {room.iconUrl ? (
                  <img src={room.iconUrl} alt={room.name} className="w-full h-full object-cover" />
                ) : (
                  <Hash className="w-6 h-6" />
                )}
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--echo-text)] truncate">{room.name}</h2>
                <p className="text-[11px] text-[var(--echo-muted)]">{room.membersCount} Members</p>
                {!!room.description && (
                  <p className="text-xs text-[var(--echo-muted)] mt-1 line-clamp-2">{room.description}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleJoin}
                  className="flex-1 flex items-center justify-center gap-1.5 h-8 px-3 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-surface)] text-xs font-medium text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]"
                >
                  <Bell className="w-3.5 h-3.5 text-[var(--echo-muted)]" />
                  <span>{room.isMember ? 'Joined' : 'Join'}</span>
                </button>
                <Link
                  href={`/rooms/${params.id}/settings`}
                  title="Server Settings"
                  className="h-8 w-8 flex items-center justify-center rounded-xl border border-[var(--echo-border)] text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]"
                >
                  <Settings className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="pt-2 border-t border-[var(--echo-border)] space-y-1">
                <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--echo-muted)]">
                  Channels
                </p>
                {['general', 'announcements', 'introductions', 'media', 'questions'].map((ch) => {
                  const active = activeChannel === ch;
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setActiveChannel(ch)}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                        active
                          ? 'bg-[var(--echo-accent)]/10 text-[var(--echo-accent)]'
                          : 'text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]'
                      }`}
                    >
                      <Hash className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{ch}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
          )}

          {/* Center Main Conversation */}
          <div className="flex-1 min-w-0 flex flex-col bg-[var(--echo-surface)]">
            {/* Room Header */}
            <div className="px-4 sm:px-6 py-3 border-b border-[var(--echo-border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Link
                  href="/rooms"
                  title="Back to Your Rooms"
                  className="p-1.5 rounded-lg border border-[var(--echo-border)] text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setShowChannels((v) => !v)}
                  className="hidden lg:flex p-1.5 rounded-lg border border-[var(--echo-border)] text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] shrink-0"
                  title="Toggle Channels Sidebar"
                >
                  {showChannels ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
                </button>
                <div className="w-9 h-9 rounded-xl bg-[var(--echo-text)] text-white flex items-center justify-center shrink-0 overflow-hidden">
                  {room.iconUrl ? (
                    <img src={room.iconUrl} alt={room.name} className="w-full h-full object-cover" />
                  ) : (
                    <Hash className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <h1 className="text-sm sm:text-base font-bold text-[var(--echo-text)] truncate">{room.name}</h1>
                  <p className="text-xs text-[var(--echo-muted)] truncate">
                    {room.membersCount} members · {room.category}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {room.isMember && (
                  <button
                    type="button"
                    onClick={toggleFollow}
                    title={room.isFollowing ? 'Mute Room Notifications' : 'Enable Room Notifications'}
                    className={`p-2 rounded-lg border transition ${
                      room.isFollowing
                        ? 'border-[var(--echo-accent)]/30 bg-[var(--echo-accent)]/10 text-[var(--echo-accent)]'
                        : 'border-[var(--echo-border)] text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]'
                    }`}
                  >
                    <Bell className="w-4 h-4" />
                  </button>
                )}
                <Button size="sm" variant={room.isMember ? 'secondary' : 'primary'} onClick={toggleJoin}>
                  {room.isMember ? 'Joined' : 'Join Room'}
                </Button>
                <button
                  type="button"
                  onClick={() => setShowInfo(!showInfo)}
                  className="hidden md:flex p-2 rounded-lg text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]"
                  title="Toggle Room Info"
                >
                  {showInfo ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Room Updates / Rules Banner */}
            {room.rules && (
              <div className="mx-4 sm:mx-6 mt-3 p-3 rounded-xl bg-[var(--echo-accent-soft)]/70 border border-[var(--echo-accent)]/20 flex items-start gap-2.5">
                <Megaphone className="w-4 h-4 text-[var(--echo-accent)] shrink-0 mt-0.5" />
                <div className="text-xs text-[var(--echo-text)]">
                  <span className="font-semibold">Room Rules: </span>
                  <span className="text-[var(--echo-muted)]">{room.rules}</span>
                </div>
              </div>
            )}

            {/* Message Stream */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
              {messages.length === 0 ? (
                <div className="text-center py-16 space-y-1">
                  <p className="text-sm font-medium text-[var(--echo-text)]">Welcome to #{room.name}</p>
                  <p className="text-xs text-[var(--echo-muted)]">Start the conversation below.</p>
                </div>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className="flex items-start gap-3">
                    <button
                      type="button"
                      disabled={m.isAnonymous}
                      onClick={() =>
                        !m.isAnonymous &&
                        setSelectedMember({
                          id: m.authorId,
                          username: m.authorUsername,
                          avatarUrl: m.authorAvatarUrl,
                          role: room.members?.find((rm: any) => rm.username === m.authorUsername)?.role || 'MEMBER',
                        })
                      }
                      className={m.isAnonymous ? 'cursor-default' : 'cursor-pointer'}
                    >
                      <Avatar
                        src={m.authorAvatarUrl}
                        alt={m.authorUsername}
                        fallback={m.isAnonymous ? '?' : m.authorUsername}
                        size="sm"
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={m.isAnonymous}
                          onClick={() =>
                            !m.isAnonymous &&
                            setSelectedMember({
                              id: m.authorId,
                              username: m.authorUsername,
                              avatarUrl: m.authorAvatarUrl,
                              role: room.members?.find((rm: any) => rm.username === m.authorUsername)?.role || 'MEMBER',
                            })
                          }
                          className={`text-xs font-semibold text-[var(--echo-text)] ${!m.isAnonymous ? 'hover:underline cursor-pointer' : ''}`}
                        >
                          {m.isAnonymous ? m.authorUsername : `@${m.authorUsername}`}
                        </button>
                        <span className="text-[11px] text-[var(--echo-muted)]">
                          {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-sm text-[var(--echo-text)] whitespace-pre-wrap mt-0.5 leading-relaxed">
                        {renderTextWithMentions(m.body)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Message Composer */}
            {!canSendChannel ? (
              <div className="p-3 sm:p-4 border-t border-[var(--echo-border)] bg-[var(--echo-surface-elevated)] text-center text-xs text-[var(--echo-muted)]">
                Only room owners can send messages here.
              </div>
            ) : (
            <div className="p-3 sm:p-4 border-t border-[var(--echo-border)] bg-[var(--echo-surface)] relative">
              {plusMenuOpen && (
                <div className="absolute bottom-16 left-4 w-48 bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl shadow-xl py-1.5 z-40">
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setEmojiOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] flex items-center gap-2.5"
                  >
                    <Smile className="w-4 h-4 text-[var(--echo-muted)]" />
                    <span>Use Emoji</span>
                  </button>
                  <Link
                    href="/create"
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] flex items-center gap-2.5"
                  >
                    <ImageIcon className="w-4 h-4 text-[var(--echo-muted)]" />
                    <span>Upload Image</span>
                  </Link>
                  <Link
                    href="/create"
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] flex items-center gap-2.5"
                  >
                    <Video className="w-4 h-4 text-[var(--echo-muted)]" />
                    <span>Upload Video</span>
                  </Link>
                  <Link
                    href="/create"
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[var(--echo-text)] hover:bg-[var(--echo-elevated)] flex items-center gap-2.5"
                  >
                    <BarChart2 className="w-4 h-4 text-[var(--echo-muted)]" />
                    <span>Create Poll</span>
                  </Link>
                </div>
              )}

              {emojiOpen && (
                <div className="absolute bottom-16 left-16 bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl shadow-xl p-2 flex items-center gap-1.5 z-40">
                  {['🔥', '❤️', '😂', '👏', '🙌', '👀', '✨', '💯'].map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        setBody((prev) => `${prev}${em}`);
                        setEmojiOpen(false);
                      }}
                      className="w-8 h-8 rounded-lg hover:bg-[var(--echo-elevated)] text-base flex items-center justify-center"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleSend} className="space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(!plusMenuOpen);
                      setEmojiOpen(false);
                    }}
                    className="w-8 h-8 rounded-full bg-[var(--echo-text)] text-white flex items-center justify-center shrink-0 hover:bg-[#333] transition-colors"
                    title="Attachments"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmojiOpen(!emojiOpen);
                      setPlusMenuOpen(false);
                    }}
                    className="p-1.5 rounded-lg text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]"
                    title="Emoji"
                  >
                    <Smile className="w-4 h-4" />
                  </button>
                  <MentionInput
                    value={body}
                    onChange={setBody}
                    placeholder={`Message in #${room.name}...`}
                    className="w-full rounded-full border border-[var(--echo-border)] bg-[var(--echo-elevated)] px-4 py-2 text-sm focus:outline-none focus:border-[var(--echo-accent)]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !body.trim()}
                    className="w-9 h-9 rounded-full bg-[var(--echo-accent)] text-white flex items-center justify-center shrink-0 hover:bg-[var(--echo-accent-hover)] disabled:opacity-50 transition-colors"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
                {room.allowAnonymous && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-[var(--echo-muted)] cursor-pointer pl-2">
                    <input
                      type="checkbox"
                      checked={isAnonymous}
                      onChange={(e) => setIsAnonymous(e.target.checked)}
                    />
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Send anonymously</span>
                  </label>
                )}
              </form>
            </div>
            )}
          </div>

          {/* Right Room Info Panel */}
          {showInfo && (
            <aside className="hidden md:flex flex-col w-72 shrink-0 bg-[var(--echo-surface)] border-l border-[var(--echo-border)] p-4 space-y-5 overflow-y-auto">
              {room.bannerUrl && (
                <div className="w-full h-24 rounded-xl overflow-hidden border border-[var(--echo-border)]">
                  <img src={room.bannerUrl} alt={`${room.name} banner`} className="w-full h-full object-cover" />
                </div>
              )}
              <div className="text-center space-y-2 pt-2">
                <div className="w-14 h-14 rounded-2xl bg-[var(--echo-text)] text-white flex items-center justify-center mx-auto overflow-hidden">
                  {room.iconUrl ? (
                    <img src={room.iconUrl} alt={room.name} className="w-full h-full object-cover" />
                  ) : (
                    <Hash className="w-7 h-7" />
                  )}
                </div>
                <h2 className="text-base font-bold text-[var(--echo-text)]">{room.name}</h2>
                <Badge variant="accent">{room.category}</Badge>
                <p className="text-xs text-[var(--echo-muted)] leading-relaxed">{room.description}</p>
              </div>

              <div className="grid grid-cols-3 gap-2 py-3 border-y border-[var(--echo-border)] text-center">
                <div>
                  <p className="text-sm font-bold text-[var(--echo-text)]">{room.membersCount}</p>
                  <p className="text-[11px] text-[var(--echo-muted)]">Members</p>
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--echo-text)]">{room.messagesCount}</p>
                  <p className="text-[11px] text-[var(--echo-muted)]">Messages</p>
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--echo-text)] inline-flex items-center justify-center">
                    {room.visibility === 'PUBLIC' ? <Globe className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  </p>
                  <p className="text-[11px] text-[var(--echo-muted)]">{room.visibility}</p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--echo-text)]">Quick Actions</p>
                <button
                  type="button"
                  onClick={handleShare}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[var(--echo-border)] text-xs font-medium text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]"
                >
                  <UserPlus className="w-3.5 h-3.5 text-[var(--echo-muted)]" />
                  <span>{copied ? 'Invite Link Copied!' : 'Invite Members'}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleFollow}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[var(--echo-border)] text-xs font-medium text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]"
                >
                  <Bell className="w-3.5 h-3.5 text-[var(--echo-muted)]" />
                  <span>{room.isFollowing ? 'Unfollow Room' : 'Follow Room'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[var(--echo-border)] text-xs font-medium text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]"
                >
                  <Share2 className="w-3.5 h-3.5 text-[var(--echo-muted)]" />
                  <span>Share Room</span>
                </button>
                <Link
                  href={`/rooms/${params.id}/settings`}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[var(--echo-border)] text-xs font-medium text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]"
                >
                  <Settings className="w-3.5 h-3.5 text-[var(--echo-muted)]" />
                  <span>Server Settings</span>
                </Link>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--echo-text)]">Members ({room.members?.length ?? 0})</p>
                <div className="space-y-2">
                  {(room.members || []).slice(0, 12).map((m: any) => (
                    <button
                      key={m.username}
                      type="button"
                      onClick={() => setSelectedMember(m)}
                      className="w-full flex items-center justify-between text-xs hover:bg-[var(--echo-elevated)] p-1.5 rounded-lg text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar src={m.avatarUrl} alt={m.username} fallback={m.username} size="sm" />
                        <span className="font-medium text-[var(--echo-text)] truncate">@{m.username}</span>
                      </div>
                      {m.role !== 'MEMBER' && (
                        <span className="text-[10px] font-semibold text-[var(--echo-accent)]">{m.role}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </aside>
          )}
        </div>
      )}

      {selectedMember && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
          onClick={() => setSelectedMember(null)}
        >
          <div
            className="w-full max-w-xs rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <Avatar
                src={selectedMember.avatarUrl}
                alt={selectedMember.username}
                fallback={selectedMember.username}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[var(--echo-text)] truncate">@{selectedMember.username}</p>
                <Badge variant="accent">{selectedMember.role || 'MEMBER'}</Badge>
              </div>
            </div>

            <div className="space-y-2">
              <Link
                href={`/profile/${selectedMember.username}`}
                className="w-full flex items-center justify-center h-9 rounded-xl border border-[var(--echo-border)] text-xs font-medium text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]"
              >
                View Profile
              </Link>
              {me &&
                room?.members?.some(
                  (m: any) =>
                    m.username === me.username &&
                    (m.role === 'OWNER' || m.role === 'MODERATOR' || m.role === 'ADMIN')
                ) &&
                selectedMember.role !== 'OWNER' &&
                selectedMember.username !== me.username && (
                  <div className="pt-2 border-t border-[var(--echo-border)] space-y-1.5">
                    <p className="text-[11px] font-semibold text-[var(--echo-muted)]">Moderation</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/rooms/${params.id}/members/${selectedMember.id || selectedMember.username}/moderate`, {
                            method: 'POST',
                            body: JSON.stringify({ action: 'TIMEOUT', minutes: 5 }),
                          });
                          setSelectedMember(null);
                        }}
                        className="h-8 rounded-lg border border-[var(--echo-border)] text-xs font-medium text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]"
                      >
                        Timeout 5m
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/rooms/${params.id}/members/${selectedMember.id || selectedMember.username}/moderate`, {
                            method: 'POST',
                            body: JSON.stringify({ action: 'KICK' }),
                          });
                          setSelectedMember(null);
                          loadRoom();
                        }}
                        className="h-8 rounded-lg border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        Kick
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/rooms/${params.id}/members/${selectedMember.id}/moderate`, {
                          method: 'POST',
                          body: JSON.stringify({ action: 'BAN' }),
                        });
                        setSelectedMember(null);
                        loadRoom();
                      }}
                      className="w-full h-8 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
                    >
                      Ban from Room
                    </button>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
