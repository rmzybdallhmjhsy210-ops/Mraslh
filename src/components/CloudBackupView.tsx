import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudUpload,
  Download,
  KeyRound,
  LogIn,
  LogOut,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CallRecord,
  CloudBackupMetadata,
  CloudBackupRecord,
  CloudSettings,
  Conversation,
  DecryptedMessage,
  UserProfile,
} from '../types/chat';
import {
  computeCloudStats,
  formatArabicDateTime,
  formatBytes,
} from '../utils/chatLogic';

interface CloudBackupViewProps {
  user: UserProfile;
  cloudConnected: boolean;
  authBusy: boolean;
  conversations: Conversation[];
  messages: DecryptedMessage[];
  calls: CallRecord[];
  backups: CloudBackupMetadata[];
  settings: CloudSettings;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onCreateBackup: (passphrase: string, label: string) => Promise<void>;
  onRestoreBackup: (backupId: string, passphrase: string) => Promise<void>;
  onRestoreFileRecord: (record: CloudBackupRecord, passphrase: string) => Promise<void>;
  onDownloadBackup: (backupId: string) => Promise<void>;
  onDeleteBackup: (backupId: string) => Promise<void>;
  onUpdateSettings: (partial: Partial<CloudSettings>) => Promise<void>;
}

export function CloudBackupView({
  user,
  cloudConnected,
  authBusy,
  conversations,
  messages,
  calls,
  backups,
  settings,
  onSignInGoogle,
  onSignOutGoogle,
  onCreateBackup,
  onRestoreBackup,
  onRestoreFileRecord,
  onDownloadBackup,
  onDeleteBackup,
  onUpdateSettings,
}: CloudBackupViewProps) {
  const [label, setLabel] = useState('نسخة يومية مشفرة');
  const [passphrase, setPassphrase] = useState('');
  const [restoreTargetId, setRestoreTargetId] = useState<string | null>(null);
  const [restoreFileRecord, setRestoreFileRecord] = useState<CloudBackupRecord | null>(null);
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileUploadRef = useRef<HTMLInputElement | null>(null);

  const stats = useMemo(
    () => computeCloudStats(conversations, messages, calls),
    [calls, conversations, messages]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (passphrase.trim().length < 6) {
      setErrorMessage('يرجى إدخال كلمة مرور لا تقل عن 6 أحرف لتشفير النسخة.');
      return;
    }
    setBusy(true);
    try {
      await onCreateBackup(passphrase, label.trim() || 'نسخة سحابية مشفرة');
      setPassphrase('');
      setStatusMessage(
        cloudConnected
          ? 'تم تشفير السجل وحفظه في سحابة Firebase بنجاح.'
          : 'تم تشفير السجل وحفظه في الخزنة المحلية بنجاح (سجّل الدخول لمزامنته سحابياً).'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر إنشاء النسخة المشفرة.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreTargetId && !restoreFileRecord) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      if (restoreFileRecord) {
        await onRestoreFileRecord(restoreFileRecord, restorePassphrase);
      } else if (restoreTargetId) {
        await onRestoreBackup(restoreTargetId, restorePassphrase);
      }
      setRestoreTargetId(null);
      setRestoreFileRecord(null);
      setRestorePassphrase('');
      setStatusMessage('تم فك التشفير واستعادة جميع المحادثات والرسائل والمكالمات بنجاح.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر استعادة النسخة الاحتياطية.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as CloudBackupRecord;
      if (!parsed?.envelope?.ciphertextBase64) {
        throw new Error('ملف النسخة الاحتياطية غير صالح.');
      }
      setRestoreFileRecord(parsed);
      setRestoreTargetId(null);
      setRestorePassphrase('');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر قراءة ملف النسخة.');
    }
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#F6F8F7] dark:bg-[#0B141A] p-4 md:p-8 pb-24 md:pb-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            السحابة والنسخ الاحتياطي المشفر
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            مزامنة فورية مجانية عبر Firebase Cloud مع نسخ احتياطي مشفر بـ PBKDF2-SHA256 و AES-256-GCM.
          </p>
        </header>

        {/* Firebase Cloud Sync Account Banner */}
        <section className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                cloudConnected
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[#0D7C66]/10 text-[#0D7C66] dark:text-[#25D366]'
              }`}
            >
              <Cloud className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {cloudConnected
                  ? `متصل بسحابة Firebase (${user.email || user.name})`
                  : 'ربط السحابة المجانية عبر حساب Google'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {cloudConnected
                  ? 'تُحفظ محادثاتك وسجل مكالماتك ونسخك المشفرة لحظياً عبر الويب وتطبيق Android APK.'
                  : 'التطبيق يعمل محلياً الآن. سجّل الدخول بحساب Google لمزامنة السجل سحابياً مجاناً.'}
              </p>
            </div>
          </div>

          {cloudConnected ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignOutGoogle}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 disabled:opacity-60"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignInGoogle}
              className="h-10 px-5 rounded-xl bg-[#0D7C66] hover:bg-[#0A6352] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>{authBusy ? 'جارٍ الربط...' : 'ربط حساب Google السحابي'}</span>
            </button>
          )}
        </section>

        {/* Summary Stats */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">المحادثات</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
              {stats.conversationCount}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">الرسائل المشفرة</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
              {stats.messageCount}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">المكالمات</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
              {stats.callCount}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">آخر مزامنة</p>
            <p className="text-xs font-semibold text-slate-900 dark:text-white mt-2">
              {settings.lastSyncedAt ? formatArabicDateTime(settings.lastSyncedAt) : 'لم تُرفع نسخة بعد'}
            </p>
          </div>
        </section>

        {statusMessage && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs font-medium text-rose-700 dark:text-rose-300">
            {errorMessage}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Create Encrypted Backup */}
          <form
            onSubmit={handleCreate}
            className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <CloudUpload className="w-5 h-5 text-[#0D7C66] dark:text-[#25D366]" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                إنشاء نسخة احتياطية مشفرة
              </h2>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                اسم النسخة
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#202C33] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0D7C66]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                كلمة مرور فك التشفير (لا تُخزّن على السحابة)
              </label>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="6 أحرف على الأقل..."
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#202C33] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0D7C66]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full h-10 rounded-xl bg-[#0D7C66] hover:bg-[#0A6352] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <KeyRound className="w-4 h-4" />
              <span>{busy ? 'جارٍ التشفير والرفع...' : 'تشفير وحفظ النسخة الآن'}</span>
            </button>
          </form>

          {/* Backup Preferences */}
          <div className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#0D7C66] dark:text-[#25D366]" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                تفضيلات المزامنة السحابية
              </h2>
            </div>

            <div className="flex items-center justify-between gap-4 py-2">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  النسخ الاحتياطي التلقائي
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  تجهيز جدول الحفظ الدوري لسجل المحادثات
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoBackupEnabled}
                onClick={() =>
                  onUpdateSettings({ autoBackupEnabled: !settings.autoBackupEnabled })
                }
                className={`w-11 h-6 rounded-full inline-flex items-center p-0.5 transition-colors shrink-0 ${
                  settings.autoBackupEnabled
                    ? 'bg-[#0D7C66] justify-end'
                    : 'bg-slate-300 dark:bg-slate-700 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 py-2">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  تضمين الصور والوسائط
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  تشفير المرفقات ضمن حزمة النسخ الاحتياطي
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.includeMedia}
                onClick={() => onUpdateSettings({ includeMedia: !settings.includeMedia })}
                className={`w-11 h-6 rounded-full inline-flex items-center p-0.5 transition-colors shrink-0 ${
                  settings.includeMedia
                    ? 'bg-[#0D7C66] justify-end'
                    : 'bg-slate-300 dark:bg-slate-700 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </button>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                دورية الحفظ
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'manual', label: 'يدوي' },
                    { id: 'daily', label: 'يومي' },
                    { id: 'weekly', label: 'أسبوعي' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdateSettings({ schedule: item.id })}
                    className={`h-9 rounded-xl text-xs font-semibold border transition-colors ${
                      settings.schedule === item.id
                        ? 'border-[#0D7C66] bg-[#0D7C66]/10 text-[#0D7C66] dark:text-[#25D366]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Saved Cloud Backups List */}
        <section className="rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              النسخ المحفوظة ({backups.length})
            </h2>

            <div>
              <input
                ref={fileUploadRef}
                type="file"
                accept="application/json"
                onChange={handleUploadBackupFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileUploadRef.current?.click()}
                className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>استيراد ملف JSON مشفر</span>
              </button>
            </div>
          </div>

          {(restoreTargetId || restoreFileRecord) && (
            <form
              onSubmit={handleConfirmRestore}
              className="p-4 bg-amber-50/70 dark:bg-amber-950/20 border-b border-amber-200 dark:border-amber-900/50 flex flex-wrap items-center gap-3"
            >
              <input
                type="password"
                value={restorePassphrase}
                onChange={(e) => setRestorePassphrase(e.target.value)}
                placeholder="أدخل كلمة مرور فك التشفير لاستعادة النسخة..."
                className="flex-1 min-w-[200px] h-9 px-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#111B21] text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={busy}
                className="h-9 px-4 rounded-xl bg-[#0D7C66] text-white text-xs font-semibold"
              >
                فك التشفير والاستعادة
              </button>
              <button
                type="button"
                onClick={() => {
                  setRestoreTargetId(null);
                  setRestoreFileRecord(null);
                }}
                className="h-9 px-3 rounded-xl text-xs text-slate-600 dark:text-slate-300"
              >
                إلغاء
              </button>
            </form>
          )}

          {backups.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              لا توجد نسخ احتياطية مشفرة محفوظة بعد. أنشئ أول نسخة أعلاه.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {backups.map((b) => (
                <div
                  key={b.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {b.label}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatArabicDateTime(b.createdAt)} • {b.messageCount} رسالة •{' '}
                      {b.conversationCount} محادثة • {formatBytes(b.sizeBytes)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setRestoreTargetId(b.id);
                        setRestoreFileRecord(null);
                        setRestorePassphrase('');
                      }}
                      className="h-8 px-3 rounded-lg bg-[#0D7C66]/10 text-[#0D7C66] dark:text-[#25D366] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#0D7C66]/20"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>استعادة</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDownloadBackup(b.id)}
                      title="تنزيل نسخة مشفرة"
                      aria-label="تنزيل النسخة"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Download className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteBackup(b.id)}
                      title="حذف النسخة"
                      aria-label="حذف النسخة"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
