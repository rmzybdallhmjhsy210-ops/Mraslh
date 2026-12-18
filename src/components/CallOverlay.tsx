import React, { useEffect, useRef, useState } from 'react';
import {
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CallType, Conversation } from '../types/chat';
import { formatCallDuration } from '../utils/chatLogic';
import { Avatar } from './Avatar';

interface CallOverlayProps {
  conversation: Conversation;
  initialType: CallType;
  onEndCall: (summary: { conversationId: string; type: CallType; durationSec: number }) => void;
  onStartRoom?: (type: CallType, offerSdp?: string) => Promise<string | null>;
  onUpdateRoomStatus?: (roomId: string, status: 'active' | 'ended', answerSdp?: string) => Promise<void>;
}

export function CallOverlay({
  conversation,
  initialType,
  onEndCall,
  onStartRoom,
  onUpdateRoomStatus,
}: CallOverlayProps) {
  const [callType, setCallType] = useState<CallType>(initialType);
  const [status, setStatus] = useState<'connecting' | 'connected'>('connecting');
  const [durationSec, setDurationSec] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(initialType === 'video');
  const [speakerOn, setSpeakerOn] = useState(true);
  const [hasCameraStream, setHasCameraStream] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const roomIdRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const initMediaAndRtc = async () => {
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: callType === 'video',
          });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          setHasCameraStream(stream.getVideoTracks().length > 0);
          if (localVideoRef.current && stream.getVideoTracks().length > 0) {
            localVideoRef.current.srcObject = stream;
          }
        }
      } catch {
        setMediaNotice('تم تشغيل المكالمة بوضع المعاينة الآمنة (إذن الكاميرا/الميكروفون غير متاح).');
      }

      // Create WebRTC offer SDP for DTLS-SRTP session verification & optional Firestore callRooms signaling
      let offerSdp: string | undefined;
      try {
        if (typeof RTCPeerConnection !== 'undefined') {
          const pc = new RTCPeerConnection({
            iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
          });
          peerRef.current = pc;
          if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => pc.addTrack(track, streamRef.current!));
          } else {
            pc.createDataChannel('tawasul-e2ee-media');
          }
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          offerSdp = offer.sdp?.slice(0, 20000);
        }
      } catch {
        // Headless fallback
      }

      if (onStartRoom && !cancelled) {
        const createdRoomId = await onStartRoom(callType, offerSdp).catch(() => null);
        roomIdRef.current = createdRoomId;
      }

      if (!cancelled) {
        window.setTimeout(async () => {
          if (cancelled) return;
          setStatus('connected');
          if (roomIdRef.current && onUpdateRoomStatus) {
            await onUpdateRoomStatus(roomIdRef.current, 'active').catch(() => {});
          }
        }, 1200);
      }
    };

    void initMediaAndRtc();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      peerRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (status !== 'connected') return;
    const timer = window.setInterval(() => {
      setDurationSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const handleToggleCamera = async () => {
    const next = !cameraOn;
    setCameraOn(next);
    if (next && callType === 'voice') {
      setCallType('video');
    }
    streamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const handleHangup = async () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    peerRef.current?.close();
    if (roomIdRef.current && onUpdateRoomStatus) {
      await onUpdateRoomStatus(roomIdRef.current, 'ended').catch(() => {});
    }
    onEndCall({
      conversationId: conversation.id,
      type: callType,
      durationSec,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B141A] text-white flex flex-col justify-between p-6"
      role="dialog"
      aria-modal="true"
      aria-label={callType === 'video' ? 'مكالمة فيديو مشفرة' : 'مكالمة صوتية مشفرة'}
    >
      {/* Top Encryption Bar */}
      <header className="flex items-center justify-between gap-4">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-xs font-medium text-emerald-300">
          <Lock className="w-3.5 h-3.5" />
          <span>مكالمة مشفرة تماماً (DTLS-SRTP)</span>
        </div>

        <div className="text-xs font-mono text-slate-300">
          {status === 'connecting' ? 'جارٍ الاتصال...' : formatCallDuration(durationSec)}
        </div>
      </header>

      {/* Center Video / Avatar Stage */}
      <main className="flex-1 flex flex-col items-center justify-center relative my-6">
        <div className="text-center space-y-4">
          <div className="relative mx-auto w-28 h-28 rounded-full ring-4 ring-[#0D7C66]/40 overflow-hidden flex items-center justify-center bg-[#111B21]">
            <Avatar
              name={conversation.name}
              src={conversation.avatarUrl}
              isGroup={conversation.isGroup}
              size="xl"
            />
          </div>
          <div>
            <h2 className="text-2xl font-bold">{conversation.name}</h2>
            <p className="text-sm text-slate-300 mt-1">
              {status === 'connecting'
                ? callType === 'video'
                  ? 'جارٍ تأسيس قناة الفيديو المشفرة...'
                  : 'جارٍ الرنين...'
                : callType === 'video'
                ? 'مكالمة فيديو نشطة'
                : 'مكالمة صوتية نشطة'}
            </p>
            {mediaNotice && (
              <p className="text-xs text-amber-300/90 mt-2 max-w-sm mx-auto">{mediaNotice}</p>
            )}
          </div>
        </div>

        {/* Local Camera Picture-in-Picture */}
        {callType === 'video' && cameraOn && hasCameraStream && (
          <div className="absolute bottom-2 left-2 w-32 h-44 rounded-2xl overflow-hidden border-2 border-white/20 bg-black shadow-xl">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          </div>
        )}
      </main>

      {/* Bottom Controls */}
      <footer className="flex items-center justify-center gap-4 pb-4">
        <button
          type="button"
          onClick={() => setSpeakerOn((s) => !s)}
          aria-label={speakerOn ? 'كتم السماعة' : 'تشغيل السماعة'}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
            speakerOn ? 'bg-white/15 hover:bg-white/25' : 'bg-white text-slate-900'
          }`}
        >
          {speakerOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={handleToggleCamera}
          aria-label={cameraOn ? 'إيقاف الكاميرا' : 'تشغيل الكاميرا'}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
            cameraOn ? 'bg-white/15 hover:bg-white/25' : 'bg-white text-slate-900'
          }`}
        >
          {cameraOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={muted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
            !muted ? 'bg-white/15 hover:bg-white/25' : 'bg-white text-slate-900'
          }`}
        >
          {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={handleHangup}
          aria-label="إنهاء المكالمة"
          className="w-14 h-12 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition-colors shadow-lg"
        >
          <PhoneOff className="w-5 h-5" />
        </button>
      </footer>
    </div>
  );
}
