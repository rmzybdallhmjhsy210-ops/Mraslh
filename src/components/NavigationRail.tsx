import React from 'react';
import {
  Cloud,
  Lock,
  MessageSquare,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { NavigationTab, UserProfile } from '../types/chat';
import { Avatar } from './Avatar';

interface NavigationRailProps {
  activeTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  totalUnread: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  user: UserProfile;
  cloudConnected: boolean;
  onCloudAction: () => void;
  mobileHidden?: boolean;
}

const NAV_ITEMS: Array<{
  id: NavigationTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'chats', label: 'الدردشات', icon: MessageSquare },
  { id: 'calls', label: 'المكالمات', icon: Phone },
  { id: 'cloud', label: 'السحابة', icon: Cloud },
  { id: 'security', label: 'الأمان', icon: ShieldCheck },
];

export function NavigationRail({
  activeTab,
  onSelectTab,
  totalUnread,
  darkMode,
  onToggleDarkMode,
  user,
  cloudConnected,
  onCloudAction,
  mobileHidden,
}: NavigationRailProps) {
  return (
    <>
      {/* Desktop Navigation Rail */}
      <aside className="hidden md:flex flex-col items-center justify-between w-[72px] shrink-0 py-4 bg-[#F0F2F5] dark:bg-[#202C33] border-l border-slate-200 dark:border-slate-800">
        <div className="flex flex-col items-center gap-5 w-full">
          <button
            type="button"
            onClick={() => onSelectTab('chats')}
            title="تواصل — مراسلة مشفرة"
            className="w-11 h-11 rounded-2xl bg-[#0D7C66] text-white font-bold text-lg flex items-center justify-center shadow-sm hover:bg-[#0A6352] transition-colors"
          >
            ت
          </button>

          <nav className="flex flex-col items-center gap-2 w-full px-2" aria-label="التنقل الرئيسي">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative w-full h-11 rounded-xl flex items-center justify-center transition-colors ${
                    isActive
                      ? 'bg-[#0D7C66]/15 text-[#0D7C66] dark:bg-[#0D7C66]/25 dark:text-[#25D366]'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/50'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {item.id === 'chats' && totalUnread > 0 && (
                    <span className="absolute top-1.5 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#0D7C66] text-white text-[10px] font-semibold flex items-center justify-center">
                      {totalUnread > 99 ? '99+' : totalUnread}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-3 w-full px-2">
          <button
            type="button"
            onClick={onCloudAction}
            title={cloudConnected ? `متصل بالسحابة: ${user.email || user.name}` : 'ربط السحابة عبر Google'}
            aria-label={cloudConnected ? 'حساب السحابة متصل' : 'تسجيل الدخول للسحابة'}
            className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-colors ${
              cloudConnected
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/50'
            }`}
          >
            <Lock className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            title={darkMode ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
            aria-label={darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/50 transition-colors"
          >
            {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('cloud')}
            title={user.name}
            aria-label={user.name}
            className="rounded-full focus:outline-none focus:ring-2 focus:ring-[#0D7C66]"
          >
            <Avatar name={user.name} src={user.avatarUrl} size="sm" />
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation */}
      {!mobileHidden && (
        <nav
          aria-label="التنقل السفلي"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 dark:bg-[#111B21]/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 px-2"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'text-[#0D7C66] dark:text-[#25D366]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
                {item.id === 'chats' && totalUnread > 0 && (
                  <span className="absolute top-1.5 right-6 min-w-[16px] h-4 px-1 rounded-full bg-[#0D7C66] text-white text-[10px] font-semibold flex items-center justify-center">
                    {totalUnread}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
