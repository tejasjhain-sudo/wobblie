'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { io, Socket } from 'socket.io-client';
import {
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  Copy,
  Image as ImageIcon,
  Info,
  MessageSquare,
  Mic,
  Pencil,
  Phone,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  Square,
  Trash2,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Avatar, Button } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { useCall } from '@/components/CallProvider';
import { apiFetch } from '@/lib/api';

const EMOJI_CATEGORIES: Array<{ label: string; emojis: string[] }> = [
  {
    label: 'Smileys',
    emojis: ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🙂', '😉', '😍', '🥰', '😘', '😋', '😎', '🤩', '🥳', '🤔', '😮', '😢', '😭', '😡'],
  },
  {
    label: 'Gestures',
    emojis: ['👍', '👎', '👏', '🙌', '🤝', '🙏', '✌️', '🤞', '🤟', '👌', '💪', '👋', '🫡', '🫶'],
  },
  {
    label: 'Hearts',
    emojis: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💔', '💖', '💘', '🔥', '✨', '💯'],
  },
  {
    label: 'Objects',
    emojis: ['🎉', '🎊', '🎵', '🎶', '📸', '🎥', '💡', '🚀', '☕', '🍕', '🌟', '⚡'],
  },
];

const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '👏', '🔥'];

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // ignore autoplay restrictions
  }
}

function formatRelativeTime(iso?: string | null) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d`;
}

function formatMessageTime(iso?: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function MessagesPage() {
  const { startCall: startGlobalCall } = useCall();
  const [conversations, setConversations] = useState<any[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [activeConv, setActiveConv] = useState<any | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [otherLastReadAt, setOtherLastReadAt] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'requests'>('all');
  const [showNewModal, setShowNewModal] = useState(false);
  const [typingByConv, setTypingByConv] = useState<Record<string, string>>({});
  const [showNewMessagesBtn, setShowNewMessagesBtn] = useState(false);

  // Rich messaging state
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [emojiSearch, setEmojiSearch] = useState('');
  const [recentEmojis, setRecentEmojis] = useState<string[]>([]);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifQuery, setGifQuery] = useState('');
  const [gifState, setGifState] = useState<{ configured: boolean; provider: string | null; gifs: any[]; loading: boolean }>({
    configured: true,
    provider: null,
    gifs: [],
    loading: false,
  });
  const [replyTo, setReplyTo] = useState<any | null>(null);
  const [editingMsg, setEditingMsg] = useState<any | null>(null);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [inChatSearch, setInChatSearch] = useState('');
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const playedMsgIdsRef = useRef<Set<string>>(new Set());
  const [callState, setCallState] = useState<{
    status: 'idle' | 'calling' | 'incoming' | 'connected';
    mediaType: 'audio' | 'video';
    peerUsername?: string;
    conversationId?: string;
    offer?: any;
  }>({ status: 'idle', mediaType: 'audio' });

  const peerRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const activeConvRef = useRef<any | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isNearBottomRef = useRef(true);
  const shouldScrollToBottomRef = useRef(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef(0);

  activeConvRef.current = activeConv;

  useEffect(() => {
    try {
      const saved = localStorage.getItem('echo_recent_emojis');
      if (saved) setRecentEmojis(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTo({ top: el.scrollHeight, behavior });
      isNearBottomRef.current = true;
      setShowNewMessagesBtn(false);
    });
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 140;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setShowNewMessagesBtn(false);
    }
  }, []);

  const openConversation = useCallback(async (conv: any) => {
    setActiveConv(conv);
    setShowNewMessagesBtn(false);
    setReplyTo(null);
    setEditingMsg(null);
    isNearBottomRef.current = true;
    shouldScrollToBottomRef.current = true;
    try {
      const res = await apiFetch<{ messages: any[]; otherLastReadAt?: string | null }>(
        `/api/connections/conversations/${conv.id}/messages`
      );
      setMessages(res.messages || []);
      setOtherLastReadAt(res.otherLastReadAt || null);
      setConversations((prev) =>
        prev.map((c) => (c.id === conv.id ? { ...c, unreadCount: 0 } : c))
      );
    } catch {
      setMessages([]);
    }
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const [connRes, convRes] = await Promise.all([
        apiFetch<{ connections: any[] }>('/api/connections'),
        apiFetch<{ conversations: any[] }>('/api/connections/conversations'),
      ]);
      setConnections(connRes.connections || []);
      const convs = convRes.conversations || [];
      setConversations(convs);
      if (typeof window !== 'undefined' && !activeConvRef.current) {
        const targetId = new URLSearchParams(window.location.search).get('conversationId');
        if (targetId) {
          const match = convs.find((c: any) => c.id === targetId);
          if (match) openConversation(match);
        }
      }
    } catch {
      // unauthenticated
    }
  }, [openConversation]);

  useLayoutEffect(() => {
    if (shouldScrollToBottomRef.current) {
      shouldScrollToBottomRef.current = false;
      scrollToBottom('auto');
    }
  }, [messages, scrollToBottom]);

  useEffect(() => {
    loadOverview();

    const apiBase =
      process.env.NEXT_PUBLIC_API_URL ||
      (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000');

    const socket = io(apiBase, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on('message:new', (payload: { conversationId: string; message: any }) => {
      const isCurrent = activeConvRef.current?.id === payload.conversationId;
      const isVisible = typeof document !== 'undefined' && document.visibilityState === 'visible';
      if (
        soundEnabled &&
        !payload.message.isOwn &&
        !(isCurrent && isVisible) &&
        !playedMsgIdsRef.current.has(payload.message.id)
      ) {
        playedMsgIdsRef.current.add(payload.message.id);
        playNotificationChime();
      }
      if (isCurrent) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === payload.message.id)) return prev;
          return [...prev, payload.message];
        });
        if (isNearBottomRef.current) {
          shouldScrollToBottomRef.current = true;
        } else {
          setShowNewMessagesBtn(true);
        }
        apiFetch(`/api/connections/conversations/${payload.conversationId}/messages`).catch(() => {});
      }
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === payload.conversationId
            ? {
                ...c,
                lastMessage: payload.message,
                updatedAt: payload.message.createdAt,
                unreadCount: isCurrent ? 0 : (c.unreadCount || 0) + 1,
              }
            : c
        );
        return [...updated].sort(
          (a, b) =>
            new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
        );
      });
    });

    socket.on('message:seen', (payload: { conversationId: string; lastReadAt: string }) => {
      if (activeConvRef.current?.id === payload.conversationId) {
        setOtherLastReadAt(payload.lastReadAt);
      }
    });

    socket.on('message:reaction', (payload: { conversationId: string; messageId: string; reactions: any[] }) => {
      if (activeConvRef.current?.id === payload.conversationId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === payload.messageId ? { ...m, reactions: payload.reactions } : m))
        );
      }
    });

    socket.on('message:updated', (payload: { conversationId: string; messageId: string; body: string; editedAt: string }) => {
      if (activeConvRef.current?.id === payload.conversationId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === payload.messageId ? { ...m, body: payload.body, editedAt: payload.editedAt } : m
          )
        );
      }
    });

    socket.on('message:deleted', (payload: { conversationId: string; messageId: string; deletedAt: string }) => {
      if (activeConvRef.current?.id === payload.conversationId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === payload.messageId
              ? { ...m, body: '', attachmentUrl: null, attachmentType: null, deletedAt: payload.deletedAt }
              : m
          )
        );
      }
    });

    socket.on('typing:start', (payload: { conversationId: string; username: string }) => {
      setTypingByConv((prev) => ({ ...prev, [payload.conversationId]: payload.username }));
    });

    socket.on('typing:stop', (payload: { conversationId: string }) => {
      setTypingByConv((prev) => {
        if (!prev[payload.conversationId]) return prev;
        const next = { ...prev };
        delete next[payload.conversationId];
        return next;
      });
    });

    socket.on('call:offer', (payload: { conversationId: string; fromUsername: string; mediaType: 'audio' | 'video'; data: any }) => {
      setCallState({
        status: 'incoming',
        mediaType: payload.mediaType || 'audio',
        peerUsername: payload.fromUsername,
        conversationId: payload.conversationId,
        offer: payload.data,
      });
    });

    socket.on('call:answer', async (payload: { data: any }) => {
      if (peerRef.current && payload.data) {
        await peerRef.current.setRemoteDescription(new RTCSessionDescription(payload.data));
        setCallState((prev) => ({ ...prev, status: 'connected' }));
      }
    });

    socket.on('call:ice', async (payload: { data: any }) => {
      if (peerRef.current && payload.data) {
        try {
          await peerRef.current.addIceCandidate(new RTCIceCandidate(payload.data));
        } catch {
          // ignore
        }
      }
    });

    socket.on('call:end', () => {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      peerRef.current?.close();
      peerRef.current = null;
      localStreamRef.current = null;
      setCallState({ status: 'idle', mediaType: 'audio' });
    });

    socket.on('call:decline', () => {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      peerRef.current?.close();
      peerRef.current = null;
      localStreamRef.current = null;
      setCallState({ status: 'idle', mediaType: 'audio' });
    });

    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [loadOverview]);

  const loadGifs = useCallback(async (q: string) => {
    setGifState((prev) => ({ ...prev, loading: true }));
    try {
      const res = await apiFetch<{ configured: boolean; provider: string | null; gifs: any[] }>(
        `/api/connections/gifs${q ? `?q=${encodeURIComponent(q)}` : ''}`
      );
      setGifState({
        configured: res.configured,
        provider: res.provider,
        gifs: res.gifs || [],
        loading: false,
      });
    } catch {
      setGifState((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    if (showGifPicker) {
      loadGifs(gifQuery);
    }
  }, [showGifPicker, gifQuery, loadGifs]);

  async function startCall(mediaType: 'audio' | 'video') {
    if (!activeConv || !socketRef.current) return;
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      alert('Voice and video calls require HTTPS (secure context) in your browser.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      alert('Voice and video calls are not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mediaType === 'video',
      });
      localStreamRef.current = stream;
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      peerRef.current = pc;
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          socketRef.current?.emit('call:ice', { conversationId: activeConv.id, data: ev.candidate });
        }
      };
      pc.ontrack = (ev) => {
        if (remoteVideoRef.current && ev.streams[0]) {
          remoteVideoRef.current.srcObject = ev.streams[0];
        }
      };
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      setCallState({
        status: 'calling',
        mediaType,
        peerUsername: activeConv.participant?.username,
        conversationId: activeConv.id,
      });
      socketRef.current.emit('call:offer', {
        conversationId: activeConv.id,
        mediaType,
        data: offer,
      });
      requestAnimationFrame(() => {
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      });
    } catch (err: any) {
      alert(err?.message || 'Microphone/camera access was denied or no device was found.');
    }
  }

  async function acceptCall() {
    if (!callState.conversationId || !callState.offer || !socketRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callState.mediaType === 'video',
      });
      localStreamRef.current = stream;
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      peerRef.current = pc;
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          socketRef.current?.emit('call:ice', {
            conversationId: callState.conversationId,
            data: ev.candidate,
          });
        }
      };
      pc.ontrack = (ev) => {
        if (remoteVideoRef.current && ev.streams[0]) {
          remoteVideoRef.current.srcObject = ev.streams[0];
        }
      };
      await pc.setRemoteDescription(new RTCSessionDescription(callState.offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socketRef.current.emit('call:answer', {
        conversationId: callState.conversationId,
        data: answer,
      });
      setCallState((prev) => ({ ...prev, status: 'connected' }));
      requestAnimationFrame(() => {
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      });
    } catch {
      endCall();
    }
  }

  function endCall() {
    if (callState.conversationId) {
      socketRef.current?.emit(
        callState.status === 'incoming' ? 'call:decline' : 'call:end',
        { conversationId: callState.conversationId }
      );
    }
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    peerRef.current?.close();
    peerRef.current = null;
    localStreamRef.current = null;
    setCallState({ status: 'idle', mediaType: 'audio' });
  }

  async function createGroupChat(e: React.FormEvent) {
    e.preventDefault();
    if (!groupName.trim()) return;
    try {
      const res = await apiFetch<{ conversationId: string }>('/api/connections/groups', {
        method: 'POST',
        body: JSON.stringify({ name: groupName.trim(), memberUsernames: groupMembers }),
      });
      setShowGroupModal(false);
      setGroupName('');
      setGroupMembers([]);
      const convRes = await apiFetch<{ conversations: any[] }>('/api/connections/conversations');
      const convs = convRes.conversations || [];
      setConversations(convs);
      const match = convs.find((c) => c.id === res.conversationId);
      if (match) openConversation(match);
    } catch (err: any) {
      alert(err.message || 'Could not create group');
    }
  }

  async function startConversation(username: string) {
    try {
      const res = await apiFetch<{ conversationId: string }>(
        `/api/connections/conversations/${username}`,
        { method: 'POST' }
      );
      setShowNewModal(false);
      const convRes = await apiFetch<{ conversations: any[] }>('/api/connections/conversations');
      const convs = convRes.conversations || [];
      setConversations(convs);
      const match = convs.find((c) => c.id === res.conversationId);
      if (match) openConversation(match);
    } catch (err: any) {
      alert(err.message || 'Could not start conversation');
    }
  }

  async function sendPayload(payload: { body?: string; attachmentUrl?: string; attachmentType?: string }) {
    if (!activeConv || sending) return;
    setSending(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    socketRef.current?.emit('typing:stop', { conversationId: activeConv.id });

    try {
      if (editingMsg && payload.body) {
        const res = await apiFetch<{ body: string; editedAt: string }>(
          `/api/connections/messages/${editingMsg.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ body: payload.body }),
          }
        );
        setMessages((prev) =>
          prev.map((m) =>
            m.id === editingMsg.id ? { ...m, body: res.body, editedAt: res.editedAt } : m
          )
        );
        setEditingMsg(null);
        setBody('');
        return;
      }

      const res = await apiFetch<{ message: any }>(
        `/api/connections/conversations/${activeConv.id}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            body: payload.body || '',
            attachmentUrl: payload.attachmentUrl,
            attachmentType: payload.attachmentType,
            replyToId: replyTo?.id,
          }),
        }
      );
      shouldScrollToBottomRef.current = true;
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.message.id)) return prev;
        return [...prev, res.message];
      });
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id
            ? { ...c, lastMessage: res.message, updatedAt: res.message.createdAt }
            : c
        )
      );
      setReplyTo(null);
      setBody('');
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    sendPayload({ body: trimmed });
  }

  function insertEmoji(emoji: string) {
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => prev + emoji);
    } else {
      const start = el.selectionStart ?? body.length;
      const end = el.selectionEnd ?? body.length;
      const next = body.slice(0, start) + emoji + body.slice(end);
      setBody(next);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + emoji.length, start + emoji.length);
      });
    }
    const updated = [emoji, ...recentEmojis.filter((e) => e !== emoji)].slice(0, 12);
    setRecentEmojis(updated);
    try {
      localStorage.setItem('echo_recent_emojis', JSON.stringify(updated));
    } catch {
      // ignore
    }
  }

  async function startRecording() {
    if (recording || !navigator.mediaDevices?.getUserMedia) {
      alert('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      alert('Microphone permission is required to record voice messages.');
    }
  }

  function cancelRecording() {
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stream.getTracks().forEach((t) => t.stop());
      rec.stop();
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    setRecording(false);
    setRecordSeconds(0);
  }

  async function stopAndSendRecording() {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    setRecording(false);
    setUploading(true);
    rec.onstop = async () => {
      rec.stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(audioChunksRef.current, { type: rec.mimeType || 'audio/webm' });
      try {
        const form = new FormData();
        form.append('file', blob, 'voice.webm');
        form.append('purpose', 'post');
        const res = await fetch('/api/uploads/direct', {
          method: 'POST',
          credentials: 'include',
          body: form,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Voice upload failed');
        await sendPayload({ attachmentUrl: data.key, attachmentType: 'AUDIO' });
      } catch (err: any) {
        alert(err.message || 'Voice upload failed');
      } finally {
        setUploading(false);
        setRecordSeconds(0);
      }
    };
    rec.stop();
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !activeConv) return;
    const isVideo = file.type.startsWith('video/');
    const maxBytes = isVideo ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      alert(isVideo ? 'Video must be 25 MB or smaller.' : 'Image must be 10 MB or smaller.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('purpose', 'post');
      const res = await fetch('/api/uploads/direct', {
        method: 'POST',
        credentials: 'include',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      const attachmentType = file.type.startsWith('video/') ? 'VIDEO' : 'IMAGE';
      await sendPayload({ attachmentUrl: data.key, attachmentType });
    } catch (err: any) {
      alert(err.message || 'Upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function toggleReaction(messageId: string, emoji: string) {
    try {
      const res = await apiFetch<{ reactions: any[] }>(
        `/api/connections/messages/${messageId}/reactions`,
        {
          method: 'POST',
          body: JSON.stringify({ emoji }),
        }
      );
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions: res.reactions } : m))
      );
    } catch {
      // ignore
    }
  }

  async function deleteMessage(messageId: string) {
    try {
      await apiFetch(`/api/connections/messages/${messageId}`, { method: 'DELETE' });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, body: '', attachmentUrl: null, attachmentType: null, deletedAt: new Date().toISOString() }
            : m
        )
      );
    } catch {
      // ignore
    }
  }

  function handleTypingChange(value: string) {
    setBody(value);
    if (!activeConv || !socketRef.current) return;
    const now = Date.now();
    if (value.trim().length > 0 && now - lastTypingEmitRef.current > 1500) {
      lastTypingEmitRef.current = now;
      socketRef.current.emit('typing:start', { conversationId: activeConv.id });
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      if (activeConvRef.current) {
        socketRef.current?.emit('typing:stop', { conversationId: activeConvRef.current.id });
      }
    }, 2500);
  }

  const filteredConversations = useMemo(() => {
    return conversations.filter((c) => {
      const name = (c.participant?.displayName || c.participant?.username || '').toLowerCase();
      const uname = (c.participant?.username || '').toLowerCase();
      const q = search.trim().toLowerCase();
      if (q && !name.includes(q) && !uname.includes(q)) return false;
      if (filter === 'unread' && !(c.unreadCount > 0)) return false;
      return true;
    });
  }, [conversations, search, filter]);

  const activeTypingUser = activeConv ? typingByConv[activeConv.id] : null;
  const lastOwnMessageId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].isOwn && !messages[i].deletedAt) return messages[i].id;
    }
    return null;
  }, [messages]);

  return (
    <AppShell fullWidth>
      <div className="flex h-full w-full overflow-hidden bg-[var(--echo-surface)] border-l border-[var(--echo-border)]">
        {/* Left Conversation Sidebar */}
        <aside
          className={`${
            activeConv ? 'hidden md:flex' : 'flex'
          } w-full md:w-[350px] shrink-0 flex-col border-r border-[var(--echo-border)] bg-[var(--echo-surface)] min-h-0`}
        >
          <div className="p-4 border-b border-[var(--echo-border)] space-y-3 shrink-0">
            <div className="flex items-center justify-between">
              <h1 className="text-lg font-semibold text-[var(--echo-text)]">Messages</h1>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  className="p-1.5 rounded-lg border border-[var(--echo-border)] text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                  title={soundEnabled ? 'Mute message sounds' : 'Enable message sounds'}
                >
                  {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <Button size="sm" variant="secondary" onClick={() => setShowGroupModal(true)} title="Create Group">
                  <Users className="w-4 h-4 mr-1" />
                  GC
                </Button>
                <Button size="sm" variant="primary" onClick={() => setShowNewModal(true)}>
                  <Plus className="w-4 h-4 mr-1" />
                  New
                </Button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[var(--echo-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations"
                className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-lg text-[var(--echo-text)] placeholder-[var(--echo-muted)] focus:outline-none focus:border-[var(--echo-accent)]"
              />
            </div>

            <div className="flex gap-1.5">
              {(['all', 'unread', 'requests'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                    filter === tab
                      ? 'bg-[var(--echo-text)] text-[var(--echo-surface)]'
                      : 'bg-[var(--echo-elevated)] text-[var(--echo-muted)] hover:text-[var(--echo-text)]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[var(--echo-border)]">
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-sm text-[var(--echo-muted)]">
                No conversations found.
              </div>
            ) : (
              filteredConversations.map((c) => {
                const isSelected = activeConv?.id === c.id;
                const isTyping = Boolean(typingByConv[c.id]);
                return (
                  <button
                    key={c.id}
                    onClick={() => openConversation(c)}
                    className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors ${
                      isSelected ? 'bg-[var(--echo-elevated)] border-l-2 border-l-[var(--echo-accent)]' : 'hover:bg-[var(--echo-elevated)]/60'
                    }`}
                  >
                    <Avatar
                      src={c.participant?.avatarUrl}
                      alt={c.participant?.displayName || c.participant?.username || 'User'}
                      fallback={c.participant?.displayName || c.participant?.username || 'U'}
                      size="md"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--echo-text)] truncate">
                          {c.participant?.displayName || `@${c.participant?.username}`}
                        </span>
                        <span className="text-[11px] text-[var(--echo-muted)] shrink-0">
                          {formatRelativeTime(c.updatedAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-xs text-[var(--echo-muted)] truncate">
                          {isTyping ? (
                            <span className="text-[var(--echo-accent)] font-medium">Typing...</span>
                          ) : (
                            c.lastMessage?.body || `@${c.participant?.username}`
                          )}
                        </p>
                        {c.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[var(--echo-accent)] text-white rounded-full shrink-0">
                            {c.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Active Conversation Panel */}
        <section
          className={`${
            activeConv ? 'flex' : 'hidden md:flex'
          } flex-1 flex-col min-w-0 min-h-0 bg-[var(--echo-elevated)] relative`}
        >
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-12 h-12 rounded-full bg-[var(--echo-surface)] border border-[var(--echo-border)] flex items-center justify-center mb-4">
                <MessageSquare className="w-6 h-6 text-[var(--echo-accent)]" />
              </div>
              <h2 className="text-lg font-semibold text-[var(--echo-text)]">
                Your conversations belong here.
              </h2>
              <p className="text-sm text-[var(--echo-muted)] mt-1 max-w-sm">
                Connect with people and continue the conversations that matter.
              </p>
              <Button className="mt-4" size="sm" onClick={() => setShowNewModal(true)}>
                New Message
              </Button>
            </div>
          ) : (
            <>
              {/* Conversation Header */}
              <header className="h-16 px-4 md:px-6 bg-[var(--echo-surface)] border-b border-[var(--echo-border)] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => setActiveConv(null)}
                    className="md:hidden p-1.5 -ml-1.5 text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                    aria-label="Back to inbox"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <Link
                    href={`/profile/${activeConv.participant?.username}`}
                    className="flex items-center gap-3 min-w-0"
                  >
                    <Avatar
                      src={activeConv.participant?.avatarUrl}
                      alt={activeConv.participant?.displayName || activeConv.participant?.username}
                      fallback={activeConv.participant?.displayName || activeConv.participant?.username || 'U'}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--echo-text)] truncate">
                        {activeConv.participant?.displayName || `@${activeConv.participant?.username}`}
                      </div>
                      <div className="text-xs text-[var(--echo-muted)] truncate">
                        {activeTypingUser ? (
                          <span className="text-[var(--echo-accent)]">typing...</span>
                        ) : (
                          `@${activeConv.participant?.username}`
                        )}
                      </div>
                    </div>
                  </Link>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      startGlobalCall({
                        conversationId: activeConv.id,
                        peerUsername: activeConv.participant?.username || 'member',
                        peerAvatarUrl: activeConv.participant?.avatarUrl,
                        mediaType: 'audio',
                      })
                    }
                    className="p-2 rounded-lg border border-[var(--echo-border)] bg-[var(--echo-surface)] text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                    title="Voice Call"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      startGlobalCall({
                        conversationId: activeConv.id,
                        peerUsername: activeConv.participant?.username || 'member',
                        peerAvatarUrl: activeConv.participant?.avatarUrl,
                        mediaType: 'video',
                      })
                    }
                    className="p-2 rounded-lg border border-[var(--echo-border)] bg-[var(--echo-surface)] text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                    title="Video Call"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                  <Link href={`/profile/${activeConv.participant?.username}`}>
                    <Button size="sm" variant="secondary">
                      View profile
                    </Button>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setShowInfoDrawer((v) => !v)}
                    className={`p-2 rounded-lg border transition-colors ${
                      showInfoDrawer
                        ? 'bg-[var(--echo-text)] text-[var(--echo-surface)] border-[var(--echo-text)]'
                        : 'bg-[var(--echo-surface)] text-[var(--echo-muted)] border-[var(--echo-border)] hover:text-[var(--echo-text)]'
                    }`}
                    title="Search & Shared Media"
                  >
                    <Info className="w-4 h-4" />
                  </button>
                </div>
              </header>

              {/* Scrollable Message History */}
              <div
                ref={scrollContainerRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto px-4 md:px-6 py-4 space-y-3 min-h-0"
              >
                {messages.map((m) => {
                  const isSeen =
                    m.isOwn &&
                    otherLastReadAt &&
                    new Date(otherLastReadAt).getTime() >= new Date(m.createdAt).getTime();

                  return (
                    <div
                      id={`msg-${m.id}`}
                      key={m.id}
                      className={`group flex flex-col ${m.isOwn ? 'items-end' : 'items-start'}`}
                      onDoubleClick={() => {
                        if (!m.deletedAt) toggleReaction(m.id, '❤️');
                      }}
                    >
                      {m.replyTo && (
                        <button
                          onClick={() => {
                            document
                              .getElementById(`msg-${m.replyTo.id}`)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }}
                          className="mb-1 px-2.5 py-1 rounded-lg bg-[var(--echo-surface)] border border-[var(--echo-border)] text-[11px] text-[var(--echo-muted)] max-w-[65%] truncate text-left"
                        >
                          Replying to @{m.replyTo.senderUsername}: {m.replyTo.body}
                        </button>
                      )}

                      <div className="flex items-end gap-2 max-w-[78%] md:max-w-[68%]">
                        {!m.isOwn && !m.deletedAt && (
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-full px-1.5 py-0.5 order-2">
                            {QUICK_REACTIONS.slice(0, 3).map((em) => (
                              <button
                                key={em}
                                onClick={() => toggleReaction(m.id, em)}
                                className="text-xs hover:scale-110 transition-transform px-0.5"
                              >
                                {em}
                              </button>
                            ))}
                            <button
                              onClick={() => setReplyTo(m)}
                              className="p-1 text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                              title="Reply"
                            >
                              <Reply className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => navigator.clipboard?.writeText(m.body)}
                              className="p-1 text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                              title="Copy"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        )}

                        {m.isOwn && !m.deletedAt && (
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-full px-1.5 py-0.5">
                            <button
                              onClick={() => setReplyTo(m)}
                              className="p-1 text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                              title="Reply"
                            >
                              <Reply className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => {
                                setEditingMsg(m);
                                setBody(m.body);
                                textareaRef.current?.focus();
                              }}
                              className="p-1 text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                              title="Edit"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => deleteMessage(m.id)}
                              className="p-1 text-[var(--echo-muted)] hover:text-red-600"
                              title="Delete"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}

                        <div
                          className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed break-words ${
                            m.deletedAt
                              ? 'bg-[var(--echo-surface)] text-[var(--echo-muted)] italic border border-[var(--echo-border)]'
                              : m.isOwn
                              ? 'bg-[var(--echo-accent)] text-[var(--echo-surface)] rounded-br-sm'
                              : 'bg-[var(--echo-surface)] text-[var(--echo-text)] border border-[var(--echo-border)] rounded-bl-sm'
                          }`}
                        >
                          {m.deletedAt ? (
                            <span>Message deleted</span>
                          ) : (
                            <>
                              {m.attachmentUrl && (m.attachmentType === 'IMAGE' || m.attachmentType === 'GIF') && (
                                <img
                                  src={m.attachmentUrl}
                                  alt="Attachment"
                                  className="rounded-lg max-h-64 object-cover mb-1.5"
                                />
                              )}
                              {m.attachmentUrl && m.attachmentType === 'VIDEO' && (
                                <video
                                  src={m.attachmentUrl}
                                  controls
                                  className="rounded-lg max-h-64 mb-1.5"
                                />
                              )}
                              {m.attachmentUrl && m.attachmentType === 'AUDIO' && (
                                <audio
                                  src={m.attachmentUrl}
                                  controls
                                  className="max-w-full h-9 mb-1"
                                />
                              )}
                              {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                            </>
                          )}
                          <div
                            className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${
                              m.isOwn && !m.deletedAt ? 'text-white/75' : 'text-[var(--echo-muted)]'
                            }`}
                          >
                            {m.editedAt && <span>edited ·</span>}
                            <span>{formatMessageTime(m.createdAt)}</span>
                            {m.isOwn && m.id === lastOwnMessageId && (
                              <span className="inline-flex items-center gap-0.5 ml-1">
                                {isSeen ? (
                                  <>
                                    <CheckCheck className="w-3 h-3" />
                                    <span>Seen</span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>Sent</span>
                                  </>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {m.reactions && m.reactions.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {m.reactions.map((r: any) => (
                            <button
                              key={r.emoji}
                              onClick={() => toggleReaction(m.id, r.emoji)}
                              className={`px-2 py-0.5 rounded-full text-xs border flex items-center gap-1 ${
                                r.reactedByMe
                                  ? 'bg-[var(--echo-accent)]/10 border-[var(--echo-accent)] text-[var(--echo-accent)]'
                                  : 'bg-[var(--echo-surface)] border-[var(--echo-border)] text-[var(--echo-text)]'
                              }`}
                            >
                              <span>{r.emoji}</span>
                              <span className="text-[11px]">{r.count}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {activeTypingUser && (
                  <div className="flex items-start">
                    <div className="bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[var(--echo-muted)] animate-bounce [animation-delay:-0.3s]" />
                      <span className="w-2 h-2 rounded-full bg-[var(--echo-muted)] animate-bounce [animation-delay:-0.15s]" />
                      <span className="w-2 h-2 rounded-full bg-[var(--echo-muted)] animate-bounce" />
                    </div>
                  </div>
                )}

                <div ref={bottomSentinelRef} className="h-px" />
              </div>

              {showNewMessagesBtn && (
                <button
                  onClick={() => scrollToBottom('smooth')}
                  className="absolute bottom-24 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-[var(--echo-text)] text-[var(--echo-surface)] text-xs font-medium flex items-center gap-1.5 shadow-sm hover:bg-[var(--echo-accent)] transition-colors"
                >
                  <span>New messages</span>
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Emoji Picker Popover */}
              {showEmojiPicker && (
                <div className="absolute bottom-20 left-4 z-30 w-72 bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-xl p-3 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <input
                      type="text"
                      value={emojiSearch}
                      onChange={(e) => setEmojiSearch(e.target.value)}
                      placeholder="Search emoji..."
                      className="w-full px-2.5 py-1.5 text-xs bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-lg focus:outline-none focus:border-[var(--echo-accent)]"
                    />
                    <button
                      onClick={() => setShowEmojiPicker(false)}
                      className="ml-2 text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-2">
                    {recentEmojis.length > 0 && (
                      <div>
                        <div className="text-[10px] font-semibold text-[var(--echo-muted)] uppercase mb-1">
                          Recent
                        </div>
                        <div className="grid grid-cols-8 gap-1">
                          {recentEmojis.map((em) => (
                            <button
                              key={`recent-${em}`}
                              type="button"
                              onClick={() => insertEmoji(em)}
                              className="p-1 text-base hover:bg-[var(--echo-elevated)] rounded"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {EMOJI_CATEGORIES.map((cat) => (
                      <div key={cat.label}>
                        <div className="text-[10px] font-semibold text-[var(--echo-muted)] uppercase mb-1">
                          {cat.label}
                        </div>
                        <div className="grid grid-cols-8 gap-1">
                          {cat.emojis.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => insertEmoji(em)}
                              className="p-1 text-base hover:bg-[var(--echo-elevated)] rounded"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* GIF Picker Popover */}
              {showGifPicker && (
                <div className="absolute bottom-20 left-4 z-30 w-80 bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-xl p-3 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <input
                      type="text"
                      value={gifQuery}
                      onChange={(e) => setGifQuery(e.target.value)}
                      placeholder="Search GIFs..."
                      className="w-full px-2.5 py-1.5 text-xs bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-lg focus:outline-none focus:border-[var(--echo-accent)]"
                    />
                    <button
                      onClick={() => setShowGifPicker(false)}
                      className="ml-2 text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    {!gifState.configured ? (
                      <div className="p-4 text-center text-xs text-[var(--echo-muted)]">
                        GIF search requires a GIPHY or Tenor API key configured on the server.
                      </div>
                    ) : gifState.loading ? (
                      <div className="p-4 text-center text-xs text-[var(--echo-muted)]">Loading GIFs...</div>
                    ) : gifState.gifs.length === 0 ? (
                      <div className="p-4 text-center text-xs text-[var(--echo-muted)]">No GIFs found.</div>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5">
                        {gifState.gifs.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => {
                              setShowGifPicker(false);
                              sendPayload({ attachmentUrl: g.url, attachmentType: 'GIF' });
                            }}
                            className="rounded-lg overflow-hidden border border-[var(--echo-border)] hover:border-[var(--echo-accent)]"
                          >
                            <img src={g.previewUrl} alt={g.title} className="w-full h-24 object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {gifState.provider && (
                    <div className="mt-1.5 text-[10px] text-[var(--echo-muted)] text-right">
                      Powered by {gifState.provider}
                    </div>
                  )}
                </div>
              )}

              {/* Reply / Edit Banner */}
              {(replyTo || editingMsg) && (
                <div className="px-4 py-2 bg-[var(--echo-surface)] border-t border-[var(--echo-border)] flex items-center justify-between text-xs text-[var(--echo-muted)]">
                  <span className="truncate">
                    {editingMsg
                      ? `Editing message: ${editingMsg.body}`
                      : `Replying to @${replyTo.senderUsername}: ${replyTo.body}`}
                  </span>
                  <button
                    onClick={() => {
                      setReplyTo(null);
                      setEditingMsg(null);
                      if (editingMsg) setBody('');
                    }}
                    className="ml-2 text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Fixed Bottom Composer */}
              <form
                onSubmit={handleSubmit}
                className="shrink-0 bg-[var(--echo-surface)] border-t border-[var(--echo-border)] p-3 md:p-4 flex items-end gap-2"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={handleFileSelect}
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowEmojiPicker((v) => !v);
                    setShowGifPicker(false);
                  }}
                  className="p-2 text-[var(--echo-muted)] hover:text-[var(--echo-text)] rounded-lg hover:bg-[var(--echo-elevated)]"
                  title="Emoji"
                >
                  <Smile className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowGifPicker((v) => !v);
                    setShowEmojiPicker(false);
                  }}
                  className="px-2 py-1.5 text-xs font-semibold text-[var(--echo-muted)] hover:text-[var(--echo-text)] rounded-lg hover:bg-[var(--echo-elevated)] border border-[var(--echo-border)]"
                  title="GIF"
                >
                  GIF
                </button>
                <button
                  type="button"
                  disabled={uploading || recording}
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2 text-[var(--echo-muted)] hover:text-[var(--echo-text)] rounded-lg hover:bg-[var(--echo-elevated)] disabled:opacity-50"
                  title="Attach image or video"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>
                {recording ? (
                  <div className="flex-1 flex items-center justify-between bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-xl px-4 py-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-red-600">
                      <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                      <span>
                        Recording {Math.floor(recordSeconds / 60)}:
                        {String(recordSeconds % 60).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={cancelRecording}
                        className="text-xs text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
                      >
                        Cancel
                      </button>
                      <Button type="button" size="sm" variant="primary" onClick={stopAndSendRecording}>
                        <Square className="w-3.5 h-3.5 mr-1" />
                        Send
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={startRecording}
                      className="p-2 text-[var(--echo-muted)] hover:text-[var(--echo-text)] rounded-lg hover:bg-[var(--echo-elevated)] disabled:opacity-50"
                      title="Record voice message"
                    >
                      <Mic className="w-5 h-5" />
                    </button>
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={body}
                      onChange={(e) => handleTypingChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSubmit();
                        }
                      }}
                      placeholder={
                        uploading
                          ? 'Uploading attachment...'
                          : `Message @${activeConv.participant?.username || ''}...`
                      }
                      className="flex-1 resize-none bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-xl px-4 py-2.5 text-sm text-[var(--echo-text)] placeholder-[var(--echo-muted)] focus:outline-none focus:border-[var(--echo-accent)] max-h-32"
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={!body.trim() || sending || uploading}
                      className="shrink-0 h-10 px-4"
                    >
                      <Send className="w-4 h-4" />
                    </Button>
                  </>
                )}
              </form>
            </>
          )}
        </section>

        {/* Conversation Info: Search & Shared Media */}
        {showInfoDrawer && activeConv && (
          <aside className="hidden lg:flex w-80 shrink-0 flex-col border-l border-[var(--echo-border)] bg-[var(--echo-surface)] min-h-0">
            <div className="h-16 px-4 border-b border-[var(--echo-border)] flex items-center justify-between shrink-0">
              <span className="text-sm font-semibold text-[var(--echo-text)]">Conversation Info</span>
              <button
                onClick={() => setShowInfoDrawer(false)}
                className="text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 border-b border-[var(--echo-border)] shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--echo-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inChatSearch}
                  onChange={(e) => setInChatSearch(e.target.value)}
                  placeholder="Search in conversation..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-lg focus:outline-none focus:border-[var(--echo-accent)]"
                />
              </div>
              {inChatSearch.trim() && (
                <div className="mt-2 max-h-40 overflow-y-auto space-y-1">
                  {messages
                    .filter(
                      (m) =>
                        !m.deletedAt &&
                        m.body?.toLowerCase().includes(inChatSearch.trim().toLowerCase())
                    )
                    .map((m) => (
                      <button
                        key={`search-${m.id}`}
                        onClick={() => {
                          document
                            .getElementById(`msg-${m.id}`)
                            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }}
                        className="w-full text-left p-2 rounded-lg hover:bg-[var(--echo-elevated)] text-xs"
                      >
                        <div className="font-medium text-[var(--echo-text)]">@{m.senderUsername}</div>
                        <div className="text-[var(--echo-muted)] truncate">{m.body}</div>
                      </button>
                    ))}
                </div>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <h3 className="text-xs font-semibold text-[var(--echo-muted)] uppercase mb-3">Shared Media</h3>
              <div className="grid grid-cols-3 gap-1.5">
                {messages
                  .filter(
                    (m) =>
                      !m.deletedAt &&
                      m.attachmentUrl &&
                      (m.attachmentType === 'IMAGE' || m.attachmentType === 'GIF')
                  )
                  .map((m) => (
                    <a
                      key={`media-${m.id}`}
                      href={m.attachmentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="aspect-square rounded-lg overflow-hidden border border-[var(--echo-border)]"
                    >
                      <img src={m.attachmentUrl} alt="Shared" className="w-full h-full object-cover" />
                    </a>
                  ))}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Create Group Modal */}
      {showGroupModal && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4">
          <form
            onSubmit={createGroupChat}
            className="w-full max-w-md bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[var(--echo-border)] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--echo-text)]">Create Group Chat</h3>
              <button type="button" onClick={() => setShowGroupModal(false)} className="text-[var(--echo-muted)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <input
                type="text"
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group name..."
                className="w-full px-3 py-2 text-sm bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-lg focus:outline-none focus:border-[var(--echo-accent)]"
              />
              <div className="text-xs font-medium text-[var(--echo-muted)]">Select members</div>
              <div className="max-h-48 overflow-y-auto divide-y divide-[var(--echo-border)] border border-[var(--echo-border)] rounded-lg">
                {connections.map((conn) => {
                  const checked = groupMembers.includes(conn.username);
                  return (
                    <label key={conn.id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-[var(--echo-elevated)]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setGroupMembers((prev) =>
                            checked ? prev.filter((u) => u !== conn.username) : [...prev, conn.username]
                          )
                        }
                      />
                      <span className="text-sm text-[var(--echo-text)]">@{conn.username}</span>
                    </label>
                  );
                })}
              </div>
              <Button type="submit" variant="primary" className="w-full">
                Create Group
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Active / Incoming Call Overlay */}
      {callState.status !== 'idle' && (
        <div className="fixed inset-0 z-50 bg-[var(--echo-text)]/90 flex flex-col items-center justify-center p-6 text-white">
          <div className="text-lg font-semibold mb-1">@{callState.peerUsername || 'member'}</div>
          <div className="text-xs text-white/70 mb-6 capitalize">
            {callState.status === 'incoming'
              ? `Incoming ${callState.mediaType} call...`
              : callState.status === 'calling'
              ? 'Ringing...'
              : 'Connected'}
          </div>
          {callState.mediaType === 'video' && (
            <div className="relative w-full max-w-2xl aspect-video bg-black rounded-xl overflow-hidden mb-6">
              <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="absolute bottom-3 right-3 w-36 aspect-video bg-black/50 rounded-lg object-cover border border-white/20"
              />
            </div>
          )}
          <div className="flex items-center gap-4">
            {callState.status === 'incoming' && (
              <Button variant="primary" onClick={acceptCall}>
                Accept
              </Button>
            )}
            <Button variant="secondary" onClick={endCall}>
              {callState.status === 'incoming' ? 'Decline' : 'End Call'}
            </Button>
          </div>
        </div>
      )}

      {/* New Message Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--echo-border)] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--echo-text)]">New Message</h3>
              <button
                onClick={() => setShowNewModal(false)}
                className="text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[var(--echo-border)]">
              {connections.length === 0 ? (
                <div className="p-6 text-center text-sm text-[var(--echo-muted)]">
                  Connect with people first to start a conversation.
                </div>
              ) : (
                connections.map((conn) => (
                  <button
                    key={conn.id}
                    onClick={() => startConversation(conn.username)}
                    className="w-full px-4 py-3 flex items-center gap-3 hover:bg-[var(--echo-elevated)] text-left"
                  >
                    <Avatar
                      src={conn.avatarUrl}
                      alt={conn.displayName || conn.username}
                      fallback={conn.displayName || conn.username || 'U'}
                      size="sm"
                    />
                    <div>
                      <div className="text-sm font-medium text-[var(--echo-text)]">
                        {conn.displayName || `@${conn.username}`}
                      </div>
                      <div className="text-xs text-[var(--echo-muted)]">@{conn.username}</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
