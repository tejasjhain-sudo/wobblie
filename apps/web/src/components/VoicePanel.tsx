'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Headphones,
  HeadphoneOff,
  Lock,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Plus,
  Radio,
  ShieldAlert,
  UserCheck,
  UserX,
  Video,
  VideoOff,
  Volume2,
  Wifi,
} from 'lucide-react';
import { Avatar, Badge, Button } from '@echo/ui';
import { apiFetch } from '@/lib/api';

export interface VoiceChannelDTO {
  id: string;
  roomId: string;
  name: string;
  description?: string | null;
  type: 'VOICE' | 'STAGE';
  participantLimit: number;
  isPrivate: boolean;
  pushToTalkRequired: boolean;
  stageActive: boolean;
  allowSpeak: boolean;
  allowVideo: boolean;
  allowScreenShare: boolean;
  participants: Array<{
    id: string;
    userId: string;
    role: 'HOST' | 'SPEAKER' | 'LISTENER';
    isMuted: boolean;
    isDeafened: boolean;
    serverMuted: boolean;
    serverDeafened: boolean;
    canSpeak: boolean;
    canVideo: boolean;
    canScreenShare: boolean;
    user: { id: string; username: string; displayName: string | null; avatarUrl: string | null };
  }>;
  stageRequests: Array<{
    id: string;
    userId: string;
    status: string;
    user: { id: string; username: string; displayName: string | null; avatarUrl: string | null };
  }>;
}

interface VoicePanelProps {
  roomId: string;
  currentUserId?: string;
  isStaff: boolean;
  channels: VoiceChannelDTO[];
  onChannelsChange: (channels: VoiceChannelDTO[]) => void;
}

export function VoicePanel({
  roomId,
  currentUserId,
  isStaff,
  channels,
  onChannelsChange,
}: VoicePanelProps) {
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(true);
  const [isDeafened, setIsDeafened] = useState(false);
  const [pttEnabled, setPttEnabled] = useState(false);
  const [videoOn, setVideoOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<'VOICE' | 'STAGE'>('VOICE');
  const [newPrivate, setNewPrivate] = useState(false);
  const [newLimit, setNewLimit] = useState(0);
  const streamRef = useRef<MediaStream | null>(null);

  const activeChannel = channels.find((c) => c.id === activeChannelId) || null;
  const myParticipant = activeChannel?.participants.find((p) => p.userId === currentUserId) || null;
  const myStageRequest = activeChannel?.stageRequests.find((r) => r.userId === currentUserId) || null;

  const stopLocalMedia = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    return () => stopLocalMedia();
  }, [stopLocalMedia]);

  // Push-to-talk (Space key)
  useEffect(() => {
    if (!activeChannelId || !pttEnabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        setIsMuted(false);
        streamRef.current?.getAudioTracks().forEach((t) => {
          t.enabled = true;
        });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        setIsMuted(true);
        streamRef.current?.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeChannelId, pttEnabled]);

  async function joinChannel(channel: VoiceChannelDTO) {
    setMicError(null);
    try {
      const res = await apiFetch<{ channels: VoiceChannelDTO[] }>(
        `/api/voice-channels/${channel.id}/join`,
        { method: 'POST' }
      );
      onChannelsChange(res.channels);
      setActiveChannelId(channel.id);
      setIsMuted(true);
      setIsDeafened(false);
      setPttEnabled(channel.pushToTalkRequired);
      if (navigator.mediaDevices?.enumerateDevices) {
        const list = await navigator.mediaDevices.enumerateDevices();
        setDevices(list.filter((d) => d.kind === 'audioinput'));
      }
    } catch (err: any) {
      setMicError(err?.message || 'Unable to join voice channel');
    }
  }

  async function leaveChannel() {
    if (!activeChannelId) return;
    stopLocalMedia();
    try {
      const res = await apiFetch<{ channels: VoiceChannelDTO[] }>(
        `/api/voice-channels/${activeChannelId}/leave`,
        { method: 'POST' }
      );
      onChannelsChange(res.channels);
    } catch {
      // ignore
    } finally {
      setActiveChannelId(null);
      setVideoOn(false);
      setScreenOn(false);
    }
  }

  async function toggleMic() {
    if (!activeChannelId || !myParticipant) return;
    if (myParticipant.serverMuted || !myParticipant.canSpeak) {
      setMicError('You are muted or restricted from speaking by a moderator.');
      return;
    }
    setMicError(null);
    const nextMuted = !isMuted;
    if (!nextMuted && !streamRef.current) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: selectedMicId ? { deviceId: { exact: selectedMicId } } : true,
        });
        streamRef.current = stream;
      } catch {
        setMicError('Microphone permission denied. Please allow mic access in your browser.');
        return;
      }
    }
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
    await apiFetch(`/api/voice-channels/${activeChannelId}/state`, {
      method: 'PATCH',
      body: JSON.stringify({ isMuted: nextMuted }),
    });
  }

  async function toggleDeafen() {
    if (!activeChannelId) return;
    const next = !isDeafened;
    setIsDeafened(next);
    await apiFetch(`/api/voice-channels/${activeChannelId}/state`, {
      method: 'PATCH',
      body: JSON.stringify({ isDeafened: next, isMuted: next ? true : isMuted }),
    });
  }

  async function createChannel(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    await apiFetch(`/api/rooms/${roomId}/voice-channels`, {
      method: 'POST',
      body: JSON.stringify({
        name: newName.trim(),
        type: newType,
        isPrivate: newPrivate,
        participantLimit: newLimit,
      }),
    });
    const res = await apiFetch<{ channels: VoiceChannelDTO[] }>(`/api/rooms/${roomId}/voice-channels`);
    onChannelsChange(res.channels);
    setNewName('');
    setShowCreate(false);
  }

  async function requestToSpeak(cancel = false) {
    if (!activeChannelId) return;
    const res = await apiFetch<{ channels: VoiceChannelDTO[] }>(
      `/api/voice-channels/${activeChannelId}/stage/request`,
      { method: 'POST', body: JSON.stringify({ cancel }) }
    );
    onChannelsChange(res.channels);
  }

  async function respondStage(userId: string, action: 'APPROVE' | 'REJECT' | 'DEMOTE') {
    if (!activeChannelId) return;
    const res = await apiFetch<{ channels: VoiceChannelDTO[] }>(
      `/api/voice-channels/${activeChannelId}/stage/respond`,
      { method: 'POST', body: JSON.stringify({ userId, action }) }
    );
    onChannelsChange(res.channels);
  }

  async function moderate(userId: string, action: string) {
    if (!activeChannelId) return;
    const res = await apiFetch<{ channels: VoiceChannelDTO[] }>(
      `/api/voice-channels/${activeChannelId}/moderate`,
      { method: 'POST', body: JSON.stringify({ userId, action }) }
    );
    onChannelsChange(res.channels);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--echo-muted)]">
          Voice Channels
        </p>
        {isStaff && (
          <button
            type="button"
            onClick={() => setShowCreate((s) => !s)}
            title="Create Voice Channel"
            className="p-1 rounded-md text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {showCreate && isStaff && (
        <form onSubmit={createChannel} className="p-3 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-surface-elevated)] space-y-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Channel name (e.g. Gaming VC)"
            className="w-full h-8 px-2.5 rounded-lg border border-[var(--echo-border)] bg-[var(--echo-surface)] text-xs outline-none focus:border-[var(--echo-accent)]"
          />
          <div className="flex items-center gap-2 text-xs">
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as 'VOICE' | 'STAGE')}
              className="h-8 px-2 rounded-lg border border-[var(--echo-border)] bg-[var(--echo-surface)] text-xs"
            >
              <option value="VOICE">Voice Channel</option>
              <option value="STAGE">Stage Channel</option>
            </select>
            <input
              type="number"
              min={0}
              value={newLimit}
              onChange={(e) => setNewLimit(Number(e.target.value))}
              placeholder="Limit (0=∞)"
              className="w-20 h-8 px-2 rounded-lg border border-[var(--echo-border)] bg-[var(--echo-surface)] text-xs"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--echo-muted)]">
            <input
              type="checkbox"
              checked={newPrivate}
              onChange={(e) => setNewPrivate(e.target.checked)}
            />
            Private channel
          </label>
          <Button type="submit" variant="primary" size="sm" className="w-full">
            Create Channel
          </Button>
        </form>
      )}

      {micError && (
        <p className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
          {micError}
        </p>
      )}

      <div className="space-y-1.5">
        {channels.map((ch) => {
          const isJoined = ch.id === activeChannelId;
          return (
            <div key={ch.id} className="space-y-1">
              <button
                type="button"
                onClick={() => (isJoined ? leaveChannel() : joinChannel(ch))}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition ${
                  isJoined
                    ? 'border-[var(--echo-accent)]/40 bg-[var(--echo-accent)]/5 text-[var(--echo-accent)]'
                    : 'border-[var(--echo-border)] text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0 font-medium">
                  {ch.type === 'STAGE' ? (
                    <Radio className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{ch.name}</span>
                  {ch.isPrivate && <Lock className="w-3 h-3 text-[var(--echo-muted)] shrink-0" />}
                </span>
                <span className="text-[11px] text-[var(--echo-muted)] shrink-0">
                  {ch.participants.length}
                  {ch.participantLimit > 0 ? `/${ch.participantLimit}` : ''}
                </span>
              </button>

              {ch.participants.length > 0 && (
                <div className="pl-4 space-y-1">
                  {ch.participants.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between text-[11px] text-[var(--echo-text)] py-0.5"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Avatar
                          src={p.user.avatarUrl}
                          alt={p.user.username}
                          fallback={p.user.username}
                          size="sm"
                        />
                        <span className="truncate">@{p.user.username}</span>
                        {ch.type === 'STAGE' && p.role !== 'LISTENER' && (
                          <Badge variant="accent">{p.role}</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {(p.isMuted || p.serverMuted) && (
                          <MicOff className="w-3 h-3 text-red-500" />
                        )}
                        {(p.isDeafened || p.serverDeafened) && (
                          <HeadphoneOff className="w-3 h-3 text-red-500" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {activeChannel && (
        <div className="rounded-xl border border-[var(--echo-accent)]/30 bg-[var(--echo-surface-elevated)] p-3 space-y-3">
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--echo-text)] truncate">{activeChannel.name}</p>
              <p className="text-[11px] text-emerald-600 flex items-center gap-1">
                <Wifi className="w-3 h-3" />
                Connected · {activeChannel.participants.length} online
              </p>
            </div>
            <button
              type="button"
              onClick={leaveChannel}
              title="Leave Voice"
              className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
            >
              <PhoneOff className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Primary Controls */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={toggleMic}
              className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-medium border ${
                isMuted
                  ? 'border-red-200 bg-red-50 text-red-600'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{isMuted ? 'Muted' : 'Mic On'}</span>
            </button>
            <button
              type="button"
              onClick={toggleDeafen}
              className={`p-1.5 rounded-lg border ${
                isDeafened
                  ? 'border-red-200 bg-red-50 text-red-600'
                  : 'border-[var(--echo-border)] bg-[var(--echo-surface)] text-[var(--echo-text)]'
              }`}
              title={isDeafened ? 'Undeafen' : 'Deafen'}
            >
              {isDeafened ? <HeadphoneOff className="w-3.5 h-3.5" /> : <Headphones className="w-3.5 h-3.5" />}
            </button>
            {myParticipant?.canVideo && (
              <button
                type="button"
                onClick={() => setVideoOn((v) => !v)}
                className={`p-1.5 rounded-lg border ${
                  videoOn
                    ? 'border-[var(--echo-accent)] bg-[var(--echo-accent)]/10 text-[var(--echo-accent)]'
                    : 'border-[var(--echo-border)] bg-[var(--echo-surface)] text-[var(--echo-text)]'
                }`}
                title="Toggle Camera"
              >
                {videoOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
              </button>
            )}
            {myParticipant?.canScreenShare && (
              <button
                type="button"
                onClick={() => setScreenOn((s) => !s)}
                className={`p-1.5 rounded-lg border ${
                  screenOn
                    ? 'border-[var(--echo-accent)] bg-[var(--echo-accent)]/10 text-[var(--echo-accent)]'
                    : 'border-[var(--echo-border)] bg-[var(--echo-surface)] text-[var(--echo-text)]'
                }`}
                title="Share Screen"
              >
                <MonitorUp className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <label className="flex items-center justify-between text-[11px] text-[var(--echo-muted)]">
            <span>Push-to-Talk (Space)</span>
            <input
              type="checkbox"
              checked={pttEnabled}
              onChange={(e) => setPttEnabled(e.target.checked)}
            />
          </label>

          {devices.length > 0 && (
            <select
              value={selectedMicId}
              onChange={(e) => setSelectedMicId(e.target.value)}
              className="w-full h-7 px-2 rounded-lg border border-[var(--echo-border)] bg-[var(--echo-surface)] text-[11px]"
            >
              <option value="">Default Microphone</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || 'Microphone'}
                </option>
              ))}
            </select>
          )}

          {/* Stage Controls */}
          {activeChannel.type === 'STAGE' && (
            <div className="pt-2 border-t border-[var(--echo-border)] space-y-2">
              {myParticipant?.role === 'LISTENER' && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="w-full"
                  onClick={() => requestToSpeak(Boolean(myStageRequest))}
                >
                  {myStageRequest ? 'Cancel Speak Request' : 'Request to Speak'}
                </Button>
              )}
              {isStaff && activeChannel.stageRequests.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-[var(--echo-text)]">Speaker Requests</p>
                  {activeChannel.stageRequests.map((req) => (
                    <div key={req.id} className="flex items-center justify-between text-[11px]">
                      <span>@{req.user.username}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => respondStage(req.userId, 'APPROVE')}
                          className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                          title="Approve"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => respondStage(req.userId, 'REJECT')}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                          title="Reject"
                        >
                          <UserX className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Staff Moderation */}
          {isStaff && activeChannel.participants.some((p) => p.userId !== currentUserId) && (
            <div className="pt-2 border-t border-[var(--echo-border)] space-y-1">
              <p className="text-[11px] font-semibold text-[var(--echo-text)] flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" />
                Moderate Participants
              </p>
              {activeChannel.participants
                .filter((p) => p.userId !== currentUserId)
                .map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-[11px]">
                    <span className="truncate">@{p.user.username}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moderate(p.userId, p.serverMuted ? 'SERVER_UNMUTE' : 'SERVER_MUTE')}
                        className="px-1.5 py-0.5 rounded border border-[var(--echo-border)] hover:bg-[var(--echo-surface)]"
                      >
                        {p.serverMuted ? 'Unmute' : 'Mute'}
                      </button>
                      <button
                        type="button"
                        onClick={() => moderate(p.userId, 'DISCONNECT')}
                        className="px-1.5 py-0.5 rounded border border-red-200 text-red-600 hover:bg-red-50"
                      >
                        Kick
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
