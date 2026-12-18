import React, { useMemo } from 'react';
import {
  CheckCheck,
  Lock,
  Mic,
  Moon,
  Plus,
  Search,
  Sun,
  Image as ImageIcon,
} from 'lucide-react';
import type { ChatFilter, Conversation, DecryptedMessage } from '../types/chat';
import { filterConversations, formatArabicTime } from '../utils/chatLogic';
import { Avatar } from './Avatar';

interface ConversationListProps {
  conversations: Conversation[];
  messages: DecryptedMessage[];
  activeConversationId: string | null;
  currentUserId: string;
  filter: ChatFilter;
  searchQuery: string;
  typingByConversation: Record<string, string | null>;
  darkMode: boolean;
  onFilterChange: (filter: ChatFilter) => void;
  onSearchChange: (q: string) => void;
  onSelectConversation: (id: string) => void;
  onOpenNewChat: () => void;
  onToggleDarkMode: () => void;
}

const FILTERS: Array<{ id: ChatFilter; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'unread', label: 'غير مقروءة' },
  { id: 'groups', label: 'المجموعات' },
];

export function ConversationList({
  conversations,
  messages,
  activeConversationId,
  currentUserId,
  filter,
  searchQuery,
  typingByConversation,
  darkMode,
  onFilterChange,
  onSearchChange,
  onSelectConversation,
  onOpenNewChat,
  onToggleDarkMode,
}: ConversationListProps) {
  const visibleConversations = useMemo(
    () => filterConversations(conversations, filter, searchQuery),
    [conversations, filter, searchQuery]
  );

  const lastMessageByConv = useMemo(() => {
    const map = new Map<string, DecryptedMessage>();
    for (const msg of messages) {
      const existing = map.get(msg.conversationId);
      if (!existing || msg.timestamp >= existing.timestamp) {
        map.set(msg.conversationId, msg);
      }
    }
    return map;
  }, [messages]);

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#111B21] border-l border-slate-200 dark:border-slate-800 pb-16 md:pb-0">
      {/* Header */}
      <header className="px-4 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              تواصل
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
              <Lock className="w-3 h-3 text-[#0D7C66] dark:text-[#25D366]" />
              <span>محادثات مشفرة بين الطرفين</span>
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="تبديل المظهر"
              className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenNewChat}
              aria-label="محادثة جديدة"
              className="h-9 px-3 rounded-xl bg-[#0D7C66] hover:bg-[#0A6352] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>جديدة</span>
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ابحث بالاسم أو الرقم..."
            aria-label="ابحث في المحادثات"
            className="w-full h-10 pr-9 pl-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D7C66]/40"
          />
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onFilterChange(f.id)}
                className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#0D7C66]/15 text-[#0D7C66] dark:bg-[#0D7C66]/25 dark:text-[#25D366]'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Conversations */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
        {visibleConversations.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              لا توجد محادثات مطابقة
            </p>
            <p className="text-xs text-slate-400">
              جرّب تغيير الفلتر أو إنشاء محادثة مشفرة جديدة.
            </p>
          </div>
        ) : (
          visibleConversations.map((conv) => {
            const isSelected = conv.id === activeConversationId;
            const lastMsg = lastMessageByConv.get(conv.id);
            const typingUser = typingByConversation[conv.id];

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelectConversation(conv.id)}
                className={`w-full px-4 py-3 flex items-center gap-3 text-right transition-colors ${
                  isSelected
                    ? 'bg-[#E7F3F0] dark:bg-[#202C33]'
                    : 'hover:bg-slate-50 dark:hover:bg-[#1B272E]'
                }`}
              >
                <Avatar
                  name={conv.name}
                  src={conv.avatarUrl}
                  isGroup={conv.isGroup}
                  online={conv.online}
                  size="lg"
                />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {conv.name}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      {lastMsg ? formatArabicTime(lastMsg.timestamp) : formatArabicTime(conv.updatedAt)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-1">
                    <div className="flex items-center gap-1 min-w-0 text-xs text-slate-500 dark:text-slate-400">
                      {typingUser ? (
                        <span className="text-[#0D7C66] dark:text-[#25D366] font-medium truncate">
                          يكتب الآن...
                        </span>
                      ) : lastMsg ? (
                        <>
                          {lastMsg.senderId === currentUserId && (
                            <CheckCheck
                              className={`w-3.5 h-3.5 shrink-0 ${
                                lastMsg.status === 'read'
                                  ? 'text-sky-500'
                                  : 'text-slate-400'
                              }`}
                            />
                          )}
                          {lastMsg.kind === 'voice' && (
                            <Mic className="w-3.5 h-3.5 shrink-0 text-[#0D7C66]" />
                          )}
                          {lastMsg.kind === 'image' && (
                            <ImageIcon className="w-3.5 h-3.5 shrink-0 text-[#0D7C66]" />
                          )}
                          <span className="truncate">{lastMsg.text}</span>
                        </>
                      ) : (
                        <span className="truncate">{conv.about}</span>
                      )}
                    </div>

                    {conv.unreadCount > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#0D7C66] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
