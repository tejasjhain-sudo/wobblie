'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff, X } from 'lucide-react';
import { Avatar, Button } from '@echo/ui';

export type CallStatus =
  | 'idle'
  | 'calling'
  | 'incoming'
  | 'connecting'
  | 'connected'
  | 'declined'
  | 'no_answer'
  | 'ended';

interface CallState {
  status: CallStatus;
  mediaType: 'audio' | 'video';
  conversationId?: string;
  peerUsername?: string;
  peerAvatarUrl?: string | null;
  offer?: any;
  error?: string;
}

interface CallContextValue {
  callState: CallState;
  startCall: (opts: {
    conversationId: string;
    peerUsername: string;
    peerAvatarUrl?: string | null;
    mediaType: 'audio' | 'video';
  }) => Promise<void>;
}

const CallContext = createContext<CallContextValue>({
  callState: { status: 'idle', mediaType: 'audio' },
  startCall: async () => {},
});

export function useCall() {
  return useContext(CallContext);
}

export function CallProvider({ children }: { children: React.ReactNode }) {
  const [callState, setCallState] = useState<CallState>({ status: 'idle', mediaType: 'audio' });
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [durationSec, setDurationSec] = useState(0);

  const socketRef = useRef<Socket | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const durationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const callStateRef = useRef(callState);
  callStateRef.current = callState;

  const cleanupMedia = useCallback(() => {
    if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
    if (durationTimerRef.current) clearInterval(durationTimerRef.current);
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    peerRef.current?.close();
    peerRef.current = null;
    localStreamRef.current = null;
    setMuted(false);
    setCameraOff(false);
    setDurationSec(0);
  }, []);

  useEffect(() => {
    const apiBase =
      process.env.NEXT_PUBLIC_API_URL ||
      (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000');

    const socket = io(apiBase, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on(
      'call:offer',
      (payload: {
        conversationId: string;
        fromUsername: string;
        fromAvatarUrl?: string | null;
        mediaType: 'audio' | 'video';
        data: any;
      }) => {
        if (callStateRef.current.status !== 'idle') {
          socket.emit('call:decline', { conversationId: payload.conversationId });
          return;
        }
        setCallState({
          status: 'incoming',
          mediaType: payload.mediaType || 'audio',
          conversationId: payload.conversationId,
          peerUsername: payload.fromUsername,
          peerAvatarUrl: payload.fromAvatarUrl ?? null,
          offer: payload.data,
        });
      }
    );

    socket.on('call:answer', async (payload: { data: any }) => {
      if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
      if (peerRef.current && payload.data) {
        await peerRef.current.setRemoteDescription(new RTCSessionDescription(payload.data));
        setCallState((prev) => ({ ...prev, status: 'connected' }));
        setDurationSec(0);
        durationTimerRef.current = setInterval(() => {
          setDurationSec((s) => s + 1);
        }, 1000);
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

    socket.on('call:decline', () => {
      cleanupMedia();
      setCallState((prev) => ({ ...prev, status: 'declined' }));
    });

    socket.on('call:end', () => {
      cleanupMedia();
      setCallState({ status: 'idle', mediaType: 'audio' });
    });

    return () => {
      cleanupMedia();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [cleanupMedia]);

  const startCall = useCallback(
    async (opts: {
      conversationId: string;
      peerUsername: string;
      peerAvatarUrl?: string | null;
      mediaType: 'audio' | 'video';
    }) => {
      if (!socketRef.current) return;
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        setCallState({
          status: 'ended',
          mediaType: opts.mediaType,
          peerUsername: opts.peerUsername,
          peerAvatarUrl: opts.peerAvatarUrl,
          error: 'Voice and video calls require HTTPS (secure context) in your browser.',
        });
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCallState({
          status: 'ended',
          mediaType: opts.mediaType,
          peerUsername: opts.peerUsername,
          peerAvatarUrl: opts.peerAvatarUrl,
          error: 'Voice and video calls are not supported in this browser.',
        });
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: opts.mediaType === 'video',
        });
        localStreamRef.current = stream;
        const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        peerRef.current = pc;
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));
        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            socketRef.current?.emit('call:ice', {
              conversationId: opts.conversationId,
              data: ev.candidate,
            });
          }
        };
        pc.ontrack = (ev) => {
          const remoteStream = ev.streams[0];
          if (!remoteStream) return;
          if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
          if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
        };
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        setCallState({
          status: 'calling',
          mediaType: opts.mediaType,
          conversationId: opts.conversationId,
          peerUsername: opts.peerUsername,
          peerAvatarUrl: opts.peerAvatarUrl,
        });

        socketRef.current.emit('call:offer', {
          conversationId: opts.conversationId,
          mediaType: opts.mediaType,
          data: offer,
        });

        requestAnimationFrame(() => {
          if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        });

        ringTimeoutRef.current = setTimeout(() => {
          if (callStateRef.current.status === 'calling') {
            socketRef.current?.emit('call:end', { conversationId: opts.conversationId });
            cleanupMedia();
            setCallState((prev) => ({ ...prev, status: 'no_answer' }));
          }
        }, 30000);
      } catch (err: any) {
        cleanupMedia();
        setCallState({
          status: 'ended',
          mediaType: opts.mediaType,
          peerUsername: opts.peerUsername,
          peerAvatarUrl: opts.peerAvatarUrl,
          error: err?.message || 'Microphone/camera permission was denied.',
        });
      }
    },
    [cleanupMedia]
  );

  async function acceptCall() {
    if (!callState.conversationId || !callState.offer || !socketRef.current) return;
    setCallState((prev) => ({ ...prev, status: 'connecting' }));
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
        const remoteStream = ev.streams[0];
        if (!remoteStream) return;
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
        if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
      };
      await pc.setRemoteDescription(new RTCSessionDescription(callState.offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socketRef.current.emit('call:answer', {
        conversationId: callState.conversationId,
        data: answer,
      });
      setCallState((prev) => ({ ...prev, status: 'connected' }));
      setDurationSec(0);
      durationTimerRef.current = setInterval(() => {
        setDurationSec((s) => s + 1);
      }, 1000);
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
    cleanupMedia();
    setCallState({ status: 'idle', mediaType: 'audio' });
  }

  function toggleMute() {
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = muted;
    });
    setMuted((m) => !m);
  }

  function toggleCamera() {
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = cameraOff;
    });
    setCameraOff((c) => !c);
  }

  const formattedDuration = `${Math.floor(durationSec / 60)}:${String(durationSec % 60).padStart(2, '0')}`;

  return (
    <CallContext.Provider value={{ callState, startCall }}>
      {children}
      <audio ref={remoteAudioRef} autoPlay className="hidden" />

      {callState.status !== 'idle' && (
        <div className="fixed inset-0 z-50 bg-[var(--echo-text)]/95 flex flex-col items-center justify-center p-6 text-white">
          {callState.mediaType === 'video' &&
          (callState.status === 'calling' ||
            callState.status === 'connecting' ||
            callState.status === 'connected') ? (
            <div className="relative w-full max-w-3xl aspect-video bg-black rounded-2xl overflow-hidden border border-white/15 mb-6">
              <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="absolute bottom-4 right-4 w-36 sm:w-44 aspect-video bg-black/60 rounded-xl object-cover border border-white/20"
              />
            </div>
          ) : (
            <div className="flex flex-col items-center mb-8">
              <Avatar
                src={callState.peerAvatarUrl}
                alt={callState.peerUsername || 'member'}
                fallback={callState.peerUsername || 'M'}
                size="lg"
              />
            </div>
          )}

          <div className="text-xl font-semibold">@{callState.peerUsername || 'member'}</div>
          <div className="text-sm text-white/70 mt-1 mb-8">
            {callState.status === 'calling' && `Calling (${callState.mediaType})...`}
            {callState.status === 'incoming' && `Incoming ${callState.mediaType} call...`}
            {callState.status === 'connecting' && 'Connecting...'}
            {callState.status === 'connected' && formattedDuration}
            {callState.status === 'declined' && 'Call declined'}
            {callState.status === 'no_answer' && 'No answer'}
            {callState.status === 'ended' && (callState.error || 'Call ended')}
          </div>

          <div className="flex items-center gap-4">
            {callState.status === 'incoming' ? (
              <>
                <Button variant="primary" onClick={acceptCall} className="bg-emerald-600 hover:bg-emerald-700">
                  <Phone className="w-4 h-4 mr-2" />
                  Accept
                </Button>
                <Button variant="secondary" onClick={endCall} className="bg-red-600 text-white hover:bg-red-700 border-0">
                  <PhoneOff className="w-4 h-4 mr-2" />
                  Decline
                </Button>
              </>
            ) : callState.status === 'declined' ||
              callState.status === 'no_answer' ||
              callState.status === 'ended' ? (
              <>
                {callState.conversationId && callState.peerUsername && (
                  <Button
                    variant="primary"
                    onClick={() =>
                      startCall({
                        conversationId: callState.conversationId!,
                        peerUsername: callState.peerUsername!,
                        peerAvatarUrl: callState.peerAvatarUrl,
                        mediaType: callState.mediaType,
                      })
                    }
                  >
                    <Phone className="w-4 h-4 mr-2" />
                    Call Again
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={() => setCallState({ status: 'idle', mediaType: 'audio' })}
                >
                  <X className="w-4 h-4 mr-2" />
                  Close
                </Button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleMute}
                  className={`p-3.5 rounded-full border ${
                    muted ? 'bg-red-600 border-red-600' : 'bg-white/10 border-white/20'
                  }`}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                >
                  {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
                {callState.mediaType === 'video' && (
                  <button
                    type="button"
                    onClick={toggleCamera}
                    className={`p-3.5 rounded-full border ${
                      cameraOff ? 'bg-red-600 border-red-600' : 'bg-white/10 border-white/20'
                    }`}
                    aria-label={cameraOff ? 'Turn camera on' : 'Turn camera off'}
                  >
                    {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={endCall}
                  className="p-3.5 rounded-full bg-red-600 hover:bg-red-700 text-white"
                  aria-label="End call"
                >
                  <PhoneOff className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </CallContext.Provider>
  );
}
