import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCheck,
  Image as ImageIcon,
  Lock,
  Mic,
  Paperclip,
  Phone,
  Play,
  Pause,
  Reply,
  Send,
  ShieldCheck,
  SmilePlus,
  Square,
  Video,
  X,
} from 'lucide-react';
import type { CallType, Conversation, DecryptedMessage } from '../types/chat';
import { formatArabicTime, formatCallDuration } from '../utils/chatLogic';
import { Avatar } from './Avatar';

interface ChatStageProps {
  conversation: Conversation | null;
  messages: DecryptedMessage[];
  currentUserId: string;
  typingUser: string | null;
  onBackMobile: () => void;
  onSendMessage: (payload: {
    text: string;
    kind?: 'text' | 'voice' | 'image';
    voiceDurationSec?: number;
    attachmentUrl?: string;
    replyToId?: string;
  }) => Promise<void>;
  onTypingChange: (isTyping: boolean) => void;
  onReactMessage: (messageId: string, emoji: string) => void;
  onStartCall: (conversationId: string, type: CallType) => void;
  onOpenEncryptionModal: (conversationId: string, focusMessageId?: string) => void;
}

const QUICK_REACTIONS = ['👍', '❤️', '👏', '🔒', '✅'];

export function ChatStage({
  conversation,
  messages,
  currentUserId,
  typingUser,
  onBackMobile,
  onSendMessage,
  onTypingChange,
  onReactMessage,
  onStartCall,
  onOpenEncryptionModal,
}: ChatStageProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<DecryptedMessage | null>(null);
  const [reactionTargetId, setReactionTargetId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, conversation?.id]);

  useEffect(() => {
    setReplyTo(null);
    setReactionTargetId(null);
    setUploadError(null);
  }, [conversation?.id]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    };
  }, []);

  const messageMap = useMemo(() => {
    const map = new Map<string, DecryptedMessage>();
    for (const m of messages) map.set(m.id, m);
    return map;
  }, [messages]);

  if (!conversation) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center chat-canvas-bg">
        <div className="max-w-md space-y-4 bg-white/90 dark:bg-[#111B21]/90 backdrop-blur p-8 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-[#0D7C66]/10 text-[#0D7C66] dark:text-[#25D366] flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            تواصل — مراسلة ومكالمات مشفرة
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            اختر محادثة من القائمة أو ابدأ دردشة جديدة. جميع الرسائل النصية والصوتية والمكالمات
            محمية بتشفير AES-256-GCM بين الطرفين.
          </p>
        </div>
      </div>
    );
  }

  const handleDraftChange = (val: string) => {
    setDraft(val);
    onTypingChange(val.trim().length > 0);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => onTypingChange(false), 1800);
  };

  const handleSendText = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setUploadError(null);
    try {
      await onSendMessage({
        text: trimmed,
        kind: 'text',
        replyToId: replyTo?.id,
      });
      setDraft('');
      setReplyTo(null);
      onTypingChange(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'تعذر إرسال الرسالة.');
    } finally {
      setSending(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('يرجى اختيار ملف صورة صالح (PNG أو JPEG أو WebP).');
      return;
    }

    setUploadError(null);
    try {
      // Compress image onto canvas so encrypted payload stays compact and fast
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const maxDim = 640;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('تعذر معالجة الصورة.'));
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.72));
          };
          img.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
          img.src = String(reader.result);
        };
        reader.onerror = () => reject(new Error('فشل قراءة الملف.'));
        reader.readAsDataURL(file);
      });

      await onSendMessage({
        text: `صورة مشفرة (${file.name})`,
        kind: 'image',
        attachmentUrl: dataUrl,
        replyToId: replyTo?.id,
      });
      setReplyTo(null);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'تعذر إرسال الصورة المشفرة.');
    }
  };

  const startVoiceRecording = async () => {
    if (recording) return;
    setRecording(true);
    setRecordSec(0);
    setUploadError(null);

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
        };
        recorder.start();
      }
    } catch {
      // Fallback to timer-only voice note capture when mic isn't granted
    }

    recordTimerRef.current = window.setInterval(() => {
      setRecordSec((s) => s + 1);
    }, 1000);
  };

  const stopVoiceRecording = async (cancel = false) => {
    if (!recording) return;
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    try {
      mediaRecorderRef.current?.stop();
    } catch {
      // Ignore stop error
    }
    mediaRecorderRef.current = null;

    const duration = Math.max(1, recordSec);
    setRecording(false);
    setRecordSec(0);

    if (!cancel) {
      await onSendMessage({
        text: `رسالة صوتية مشفرة (${formatCallDuration(duration)})`,
        kind: 'voice',
        voiceDurationSec: duration,
        replyToId: replyTo?.id,
      });
      setReplyTo(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-white dark:bg-[#111B21]">
      {/* Chat Header */}
      <header className="h-16 px-3 md:px-5 border-b border-slate-200 dark:border-slate-800 bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="العودة إلى المحادثات"
            className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 shrink-0"
          >
            <ArrowRight className="w-5 h-5" />
          </button>

          <Avatar
            name={conversation.name}
            src={conversation.avatarUrl}
            isGroup={conversation.isGroup}
            online={conversation.online}
            size="md"
          />

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {conversation.name}
              </h2>
              {conversation.verified && (
                <ShieldCheck
                  className="w-4 h-4 text-[#0D7C66] dark:text-[#25D366] shrink-0"
                  aria-label="رقم الأمان موثق"
                />
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {typingUser ? (
                <span className="text-[#0D7C66] dark:text-[#25D366] font-medium">
                  {typingUser} يكتب الآن...
                </span>
              ) : (
                conversation.lastSeenText
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onOpenEncryptionModal(conversation.id)}
            title="التحقق من التشفير وأرقام الأمان"
            aria-label="تفاصيل التشفير التام"
            className="h-9 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-medium text-[#0D7C66] dark:text-[#25D366] hover:bg-[#0D7C66]/10 transition-colors"
          >
            <Lock className="w-4 h-4" />
            <span className="hidden sm:inline">E2EE</span>
          </button>

          <button
            type="button"
            onClick={() => onStartCall(conversation.id, 'voice')}
            title="مكالمة صوتية مشفرة"
            aria-label="مكالمة صوتية"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors"
          >
            <Phone className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onStartCall(conversation.id, 'video')}
            title="مكالمة فيديو مشفرة"
            aria-label="مكالمة مرئية"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors"
          >
            <Video className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Messages Canvas */}
      <div className="flex-1 overflow-y-auto chat-canvas-bg px-3 md:px-6 py-4 space-y-3">
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => onOpenEncryptionModal(conversation.id)}
            className="max-w-md px-3.5 py-2 rounded-xl bg-amber-50/95 dark:bg-[#182229]/95 border border-amber-200/70 dark:border-slate-700 text-[11px] text-amber-900 dark:text-amber-200/90 flex items-center gap-2 text-center shadow-xs hover:brightness-95 transition"
          >
            <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700 dark:text-amber-300" />
            <span>
              الرسائل والمكالمات مشفرة تماماً بين الطرفين (AES-256-GCM). اضغط لعرض مفتاح التحقق.
            </span>
          </button>
        </div>

        {messages.map((msg) => {
          const isMe = msg.senderId === currentUserId;
          const repliedMsg = msg.replyToId ? messageMap.get(msg.replyToId) : undefined;
          const showPicker = reactionTargetId === msg.id;

          return (
            <div
              key={msg.id}
              className={`group flex flex-col ${isMe ? 'items-start' : 'items-end'}`}
            >
              <div
                className={`relative max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                  isMe
                    ? 'bg-[#D9FDD3] dark:bg-[#005C4B] text-slate-900 dark:text-[#E9EDEF] rounded-tr-xs'
                    : 'bg-white dark:bg-[#202C33] text-slate-900 dark:text-[#E9EDEF] rounded-tl-xs border border-slate-200/60 dark:border-slate-700/60'
                }`}
              >
                {conversation.isGroup && !isMe && (
                  <p className="text-[11px] font-bold text-[#0D7C66] dark:text-[#25D366] mb-1">
                    {msg.senderName}
                  </p>
                )}

                {repliedMsg && (
                  <div className="mb-2 px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-black/25 border-r-2 border-[#0D7C66] text-xs">
                    <p className="font-semibold text-[#0D7C66] dark:text-[#25D366]">
                      {repliedMsg.senderName}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300 truncate">{repliedMsg.text}</p>
                  </div>
                )}

                {msg.kind === 'image' && msg.attachmentUrl && (
                  <div className="mb-2 rounded-xl overflow-hidden border border-black/10">
                    <img
                      src={msg.attachmentUrl}
                      alt={msg.text}
                      className="max-h-64 w-full object-cover"
                    />
                  </div>
                )}

                {msg.kind === 'voice' ? (
                  <div className="flex items-center gap-2.5 py-1 min-w-[200px]">
                    <button
                      type="button"
                      onClick={() =>
                        setPlayingVoiceId((curr) => (curr === msg.id ? null : msg.id))
                      }
                      aria-label="تشغيل الرسالة الصوتية"
                      className="w-8 h-8 rounded-full bg-[#0D7C66] text-white flex items-center justify-center shrink-0"
                    >
                      {playingVoiceId === msg.id ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4" />
                      )}
                    </button>
                    <div className="flex-1 space-y-1">
                      <div className="h-1.5 rounded-full bg-slate-300 dark:bg-slate-600 overflow-hidden">
                        <div
                          className={`h-full bg-[#0D7C66] dark:bg-[#25D366] transition-all ${
                            playingVoiceId === msg.id ? 'w-3/4' : 'w-1/3'
                          }`}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-300">
                        <span>رسالة صوتية</span>
                        <span className="font-mono">
                          {formatCallDuration(msg.voiceDurationSec ?? 12)}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                    {msg.text}
                  </p>
                )}

                {/* Metadata Footer */}
                <div className="mt-1.5 flex items-center justify-end gap-1.5 text-[10px] text-slate-500 dark:text-slate-300/80">
                  <button
                    type="button"
                    onClick={() => onOpenEncryptionModal(conversation.id, msg.id)}
                    title="فحص النص المشفر (Ciphertext)"
                    className="hover:text-[#0D7C66] dark:hover:text-[#25D366]"
                  >
                    <Lock className="w-2.5 h-2.5" />
                  </button>
                  <span>{formatArabicTime(msg.timestamp)}</span>
                  {isMe && (
                    <CheckCheck
                      className={`w-3.5 h-3.5 ${
                        msg.status === 'read' ? 'text-sky-500' : 'text-slate-400'
                      }`}
                    />
                  )}
                </div>

                {/* Reactions Row */}
                {msg.reactions && msg.reactions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {msg.reactions.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => onReactMessage(msg.id, emoji)}
                        className="px-1.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 text-xs shadow-2xs"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                {/* Hover Quick Actions */}
                <div className="mt-1 flex md:hidden md:group-hover:flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setReplyTo(msg)}
                    title="رد"
                    aria-label="رد على الرسالة"
                    className="p-1 rounded-md text-slate-500 hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <Reply className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setReactionTargetId((prev) => (prev === msg.id ? null : msg.id))
                    }
                    title="تفاعل"
                    aria-label="إضافة تفاعل"
                    className="p-1 rounded-md text-slate-500 hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <SmilePlus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {showPicker && (
                  <div className="mt-1 inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-md">
                    {QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          onReactMessage(msg.id, emoji);
                          setReactionTargetId(null);
                        }}
                        className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-sm"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={listEndRef} />
      </div>

      {/* Composer */}
      <footer className="bg-[#F0F2F5] dark:bg-[#202C33] border-t border-slate-200 dark:border-slate-800 px-3 md:px-4 py-2.5 space-y-2 shrink-0">
        {replyTo && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#111B21] border-r-4 border-[#0D7C66] text-xs">
            <div className="min-w-0">
              <p className="font-semibold text-[#0D7C66] dark:text-[#25D366]">
                الرد على {replyTo.senderName}
              </p>
              <p className="text-slate-500 dark:text-slate-400 truncate">{replyTo.text}</p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="إلغاء الرد"
              className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {uploadError && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400 px-1">
            {uploadError}
          </p>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {recording ? (
          <div className="flex items-center justify-between gap-3 h-11 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 text-xs font-semibold">
              <Mic className="w-4 h-4" />
              <span>جارٍ تسجيل رسالة صوتية مشفرة...</span>
              <span className="font-mono">{formatCallDuration(recordSec)}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stopVoiceRecording(true)}
                className="h-8 px-2.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-white/60"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => stopVoiceRecording(false)}
                className="h-8 px-3 rounded-lg bg-[#0D7C66] text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Square className="w-3 h-3" />
                <span>إرسال</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSendText} className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="إرفاق صورة مشفرة"
              aria-label="إرفاق صورة"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 shrink-0"
            >
              <Paperclip className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="اختيار صورة"
              aria-label="اختيار صورة"
              className="hidden sm:flex w-10 h-10 rounded-xl items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 shrink-0"
            >
              <ImageIcon className="w-5 h-5" />
            </button>

            <input
              type="text"
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              placeholder="اكتب رسالة مشفرة..."
              aria-label="نص الرسالة"
              className="flex-1 min-w-0 h-10 px-4 rounded-xl bg-white dark:bg-[#2A3942] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D7C66]/40"
            />

            {draft.trim().length > 0 ? (
              <button
                type="submit"
                disabled={sending}
                aria-label="إرسال الرسالة"
                className="w-10 h-10 rounded-xl bg-[#0D7C66] hover:bg-[#0A6352] disabled:opacity-60 text-white flex items-center justify-center shrink-0 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={startVoiceRecording}
                title="تسجيل رسالة صوتية"
                aria-label="تسجيل رسالة صوتية"
                className="w-10 h-10 rounded-xl bg-[#0D7C66] hover:bg-[#0A6352] text-white flex items-center justify-center shrink-0 transition-colors"
              >
                <Mic className="w-5 h-5" />
              </button>
            )}
          </form>
        )}
      </footer>
    </div>
  );
}
