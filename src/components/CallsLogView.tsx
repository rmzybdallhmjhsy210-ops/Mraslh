import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Lock,
  Phone,
  PhoneMissed,
  Video,
} from 'lucide-react';
import type { CallRecord, CallType, Conversation } from '../types/chat';
import { formatArabicDateTime, formatCallDuration } from '../utils/chatLogic';
import { Avatar } from './Avatar';

interface CallsLogViewProps {
  calls: CallRecord[];
  conversations: Conversation[];
  onStartCall: (conversationId: string, type: CallType) => void;
}

export function CallsLogView({ calls, conversations, onStartCall }: CallsLogViewProps) {
  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#F6F8F7] dark:bg-[#0B141A] p-4 md:p-8 pb-24 md:pb-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">سجل المكالمات</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              مكالمات صوتية ومرئية محمية ببروتوكول DTLS-SRTP وتشفير طرفي كامل.
            </p>
          </div>
        </header>

        {/* Quick Call Launchers */}
        <section className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            بدء مكالمة فورية
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {conversations.slice(0, 6).map((conv) => (
              <div
                key={conv.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#1B272E] border border-slate-100 dark:border-slate-800"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    name={conv.name}
                    src={conv.avatarUrl}
                    isGroup={conv.isGroup}
                    online={conv.online}
                    size="sm"
                  />
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {conv.name}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onStartCall(conv.id, 'voice')}
                    title={`مكالمة صوتية مع ${conv.name}`}
                    aria-label={`مكالمة صوتية مع ${conv.name}`}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[#0D7C66] dark:text-[#25D366] hover:bg-[#0D7C66]/10"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCall(conv.id, 'video')}
                    title={`مكالمة مرئية مع ${conv.name}`}
                    aria-label={`مكالمة مرئية مع ${conv.name}`}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[#0D7C66] dark:text-[#25D366] hover:bg-[#0D7C66]/10"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Call History Table / List */}
        <section className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              السجل الحديث ({calls.length})
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <Lock className="w-3.5 h-3.5 text-[#0D7C66]" />
              <span>مشفرة تماماً</span>
            </span>
          </div>

          {calls.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              لم يتم تسجيل أي مكالمات بعد.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {calls.map((call) => {
                const isMissed = call.direction === 'missed';
                return (
                  <div
                    key={call.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-[#182229] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={call.contactName} src={call.contactAvatar} size="md" />
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-semibold truncate ${
                            isMissed
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {call.contactName}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {call.direction === 'outgoing' && (
                            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                          {call.direction === 'incoming' && (
                            <ArrowDownLeft className="w-3.5 h-3.5 text-sky-600" />
                          )}
                          {call.direction === 'missed' && (
                            <PhoneMissed className="w-3.5 h-3.5 text-rose-500" />
                          )}
                          <span>{formatArabicDateTime(call.startedAt)}</span>
                          {call.durationSec > 0 && (
                            <span className="font-mono">• {formatCallDuration(call.durationSec)}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onStartCall(call.conversationId, 'voice')}
                        aria-label="إعادة الاتصال الصوتي"
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Phone className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartCall(call.conversationId, 'video')}
                        aria-label="إعادة مكالمة الفيديو"
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-[#0D7C66] dark:text-[#25D366] hover:bg-[#0D7C66]/10"
                      >
                        <Video className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
