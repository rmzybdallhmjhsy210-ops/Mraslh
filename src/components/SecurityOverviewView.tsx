import React from 'react';
import { CheckCircle2, KeyRound, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { Conversation } from '../types/chat';
import { Avatar } from './Avatar';

interface SecurityOverviewViewProps {
  conversations: Conversation[];
  onInspectConversation: (conversationId: string) => void;
}

export function SecurityOverviewView({
  conversations,
  onInspectConversation,
}: SecurityOverviewViewProps) {
  const verifiedCount = conversations.filter((c) => c.verified).length;

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#F6F8F7] dark:bg-[#0B141A] p-4 md:p-8 pb-24 md:pb-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            مركز الأمان والتشفير التام
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            مراجعة مفاتيح الجلسات، التحقق من أرقام الأمان، وضمان الخصوصية الكاملة.
          </p>
        </header>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 p-4 space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Lock className="w-4 h-4 text-[#0D7C66]" />
              <span>تشفير المحادثات</span>
            </div>
            <p className="text-lg font-bold text-slate-900 dark:text-white">AES-256-GCM</p>
            <p className="text-xs text-slate-500">اشتقاق HKDF-SHA256 لكل جلسة</p>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 p-4 space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-[#0D7C66]" />
              <span>جهات الاتصال الموثقة</span>
            </div>
            <p className="text-lg font-bold text-slate-900 dark:text-white font-mono">
              {verifiedCount} / {conversations.length}
            </p>
            <p className="text-xs text-slate-500">تطابق رقم الأمان المكوّن من 60 خانة</p>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 p-4 space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <KeyRound className="w-4 h-4 text-[#0D7C66]" />
              <span>حماية النسخ السحابية</span>
            </div>
            <p className="text-lg font-bold text-slate-900 dark:text-white">PBKDF2-SHA256</p>
            <p className="text-xs text-slate-500">100,000 دورة تشفير قبل الرفع</p>
          </div>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              حالة مفاتيح الجلسات ({conversations.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {conversations.map((conv) => (
              <div
                key={conv.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    name={conv.name}
                    src={conv.avatarUrl}
                    isGroup={conv.isGroup}
                    online={conv.online}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {conv.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                      <span>إصدار المفتاح #{conv.keyVersion}</span>
                      <span>•</span>
                      {conv.verified ? (
                        <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          موثق
                        </span>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          بحاجة لمطابقة رقم الأمان
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onInspectConversation(conv.id)}
                  className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  فحص المفتاح
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
