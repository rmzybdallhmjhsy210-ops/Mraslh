import React, { useState } from 'react';
import { Lock, Users, X } from 'lucide-react';

interface NewChatModalProps {
  open: boolean;
  onClose: () => void;
  onCreateConversation: (payload: {
    name: string;
    phone?: string;
    about?: string;
    isGroup: boolean;
  }) => Promise<void>;
}

export function NewChatModal({ open, onClose, onCreateConversation }: NewChatModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [about, setAbout] = useState('');
  const [isGroup, setIsGroup] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('يرجى إدخال اسم جهة الاتصال أو المجموعة.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreateConversation({
        name: trimmed,
        phone: isGroup ? undefined : phone.trim() || undefined,
        about:
          about.trim() ||
          (isGroup ? 'مجموعة محمية بتشفير تام بين الطرفين' : 'جهة اتصال مشفرة'),
        isGroup,
      });
      setName('');
      setPhone('');
      setAbout('');
      setIsGroup(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء المحادثة.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-chat-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 id="new-chat-title" className="text-base font-bold text-slate-900 dark:text-white">
            بدء محادثة مشفرة جديدة
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setIsGroup(false)}
              className={`h-10 rounded-xl text-xs font-semibold border transition-colors ${
                !isGroup
                  ? 'border-[#0D7C66] bg-[#0D7C66]/10 text-[#0D7C66] dark:text-[#25D366]'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              محادثة فردية
            </button>
            <button
              type="button"
              onClick={() => setIsGroup(true)}
              className={`h-10 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors ${
                isGroup
                  ? 'border-[#0D7C66] bg-[#0D7C66]/10 text-[#0D7C66] dark:text-[#25D366]'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>مجموعة مشفرة</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {isGroup ? 'اسم المجموعة' : 'اسم جهة الاتصال'}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isGroup ? 'مثال: فريق الهندسة' : 'مثال: ريم الشهري'}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#202C33] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0D7C66]"
            />
          </div>

          {!isGroup && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                رقم الهاتف (اختياري)
              </label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+966 50 000 0000"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#202C33] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0D7C66]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              الوصف
            </label>
            <input
              type="text"
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder="نبذة مختصرة..."
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#202C33] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0D7C66]"
            />
          </div>

          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
            <Lock className="w-4 h-4 shrink-0" />
            <span>سيتم توليد مفتاح جلسة AES-256-GCM فريد لهذه المحادثة تلقائياً.</span>
          </div>

          {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-xl bg-[#0D7C66] hover:bg-[#0A6352] disabled:opacity-60 text-white text-xs font-semibold transition-colors"
            >
              {submitting ? 'جارٍ الإنشاء...' : 'إنشاء المحادثة'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
