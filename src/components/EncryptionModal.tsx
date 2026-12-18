import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Lock, RefreshCw, ShieldCheck, X } from 'lucide-react';
import type { Conversation, DecryptedMessage } from '../types/chat';
import { generateSafetyNumber } from '../crypto/e2ee';

interface EncryptionModalProps {
  conversation: Conversation | null;
  messages: DecryptedMessage[];
  focusMessageId?: string;
  currentUserId: string;
  onClose: () => void;
  onToggleVerified: (conversationId: string, verified: boolean) => Promise<void>;
  onRotateKey: (conversationId: string) => Promise<void>;
}

export function EncryptionModal({
  conversation,
  messages,
  focusMessageId,
  currentUserId,
  onClose,
  onToggleVerified,
  onRotateKey,
}: EncryptionModalProps) {
  const [safetyGroups, setSafetyGroups] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!conversation) return;
    let active = true;
    generateSafetyNumber(
      currentUserId,
      conversation.peerIdentitySeed,
      conversation.keyVersion
    ).then((groups) => {
      if (active) setSafetyGroups(groups);
    });
    return () => {
      active = false;
    };
  }, [conversation, currentUserId]);

  if (!conversation) return null;

  const targetMessage =
    (focusMessageId ? messages.find((m) => m.id === focusMessageId) : undefined) ??
    messages[messages.length - 1];

  const handleVerifyClick = async () => {
    setBusy(true);
    try {
      await onToggleVerified(conversation.id, !conversation.verified);
    } finally {
      setBusy(false);
    }
  };

  const handleRotateClick = async () => {
    setBusy(true);
    try {
      await onRotateKey(conversation.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="e2ee-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#0D7C66] dark:text-[#25D366]" />
            <h2 id="e2ee-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
              التحقق من التشفير التام — {conversation.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Status Box */}
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 flex items-start gap-3">
            <Lock className="w-5 h-5 text-[#0D7C66] dark:text-[#25D366] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-emerald-950 dark:text-emerald-200 space-y-1">
              <p className="font-bold">
                الخوارزمية النشطة: AES-256-GCM مع اشتقاق مفاتيح HKDF-SHA256 (إصدار المفتاح #{conversation.keyVersion})
              </p>
              <p>
                لا يستطيع أي خادم أو مزود خدمة قراءة محتوى رسائلك؛ يتم التشفير وفك التشفير محلياً على جهازك فقط.
              </p>
            </div>
          </div>

          {/* 60-digit Safety Number */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                رقم الأمان المكوّن من 60 خانة
              </h3>
              <span
                className={`text-xs font-semibold inline-flex items-center gap-1 ${
                  conversation.verified
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {conversation.verified ? 'موثق' : 'بانتظار المطابقة'}
              </span>
            </div>

            <div
              dir="ltr"
              className="grid grid-cols-4 gap-2 p-4 rounded-xl bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 font-mono text-sm text-center text-slate-800 dark:text-slate-100"
            >
              {safetyGroups.map((group, idx) => (
                <span key={idx} className="tracking-wider">
                  {group}
                </span>
              ))}
            </div>
          </div>

          {/* Ciphertext Inspection */}
          {targetMessage && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#0D7C66]" />
                <span>معاينة النص المشفر المخزن سحابياً (Ciphertext)</span>
              </h3>
              <div
                dir="ltr"
                className="p-3 rounded-xl bg-slate-900 text-emerald-300 font-mono text-[11px] space-y-1.5 overflow-x-auto"
              >
                <div>
                  <span className="text-slate-400">IV (Base64): </span>
                  <span>{targetMessage.encrypted.ivBase64}</span>
                </div>
                <div className="break-all">
                  <span className="text-slate-400">Ciphertext: </span>
                  <span>{targetMessage.encrypted.ciphertextBase64}</span>
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={busy}
              onClick={handleRotateClick}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تدوير مفتاح الجلسة</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleVerifyClick}
              className={`h-10 px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 ${
                conversation.verified
                  ? 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white'
                  : 'bg-[#0D7C66] hover:bg-[#0A6352] text-white'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{conversation.verified ? 'إلغاء التوثيق' : 'تأكيد تطابق رقم الأمان'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
