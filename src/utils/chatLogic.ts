import type {
  CallRecord,
  ChatFilter,
  Conversation,
  DecryptedMessage,
} from '../types/chat';

export function filterConversations(
  conversations: Conversation[],
  filter: ChatFilter,
  query: string
): Conversation[] {
  const normalizedQuery = query.trim().toLowerCase();

  return [...conversations]
    .filter((conv) => {
      if (filter === 'unread' && conv.unreadCount <= 0) return false;
      if (filter === 'groups' && !conv.isGroup) return false;
      if (!normalizedQuery) return true;

      return (
        conv.name.toLowerCase().includes(normalizedQuery) ||
        conv.about.toLowerCase().includes(normalizedQuery) ||
        (conv.phone && conv.phone.toLowerCase().includes(normalizedQuery))
      );
    })
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1;
      }
      return b.updatedAt - a.updatedAt;
    });
}

export function upsertMessageIdempotent<T extends { id: string; timestamp: number }>(
  messages: T[],
  incoming: T
): T[] {
  const existingIndex = messages.findIndex((m) => m.id === incoming.id);
  if (existingIndex !== -1) {
    const next = [...messages];
    next[existingIndex] = { ...next[existingIndex], ...incoming };
    return next;
  }
  return [...messages, incoming].sort((a, b) => a.timestamp - b.timestamp);
}

export function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;

  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatArabicTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(timestamp));
  } catch {
    const d = new Date(timestamp);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

export function formatArabicDateTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleString();
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 بايت';
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} م.ب`;
}

export function validateSafeImageUrl(url: string | undefined): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (/^\/src\/assets\/images\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/.test(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

export function computeCloudStats(
  conversations: Conversation[],
  messages: DecryptedMessage[],
  calls: CallRecord[]
) {
  const totalUnread = conversations.reduce((acc, c) => acc + Math.max(0, c.unreadCount), 0);
  const verifiedChats = conversations.filter((c) => c.verified).length;
  const voiceMessages = messages.filter((m) => m.kind === 'voice').length;
  const mediaMessages = messages.filter((m) => m.kind === 'image').length;

  return {
    conversationCount: conversations.length,
    messageCount: messages.length,
    callCount: calls.length,
    totalUnread,
    verifiedChats,
    voiceMessages,
    mediaMessages,
  };
}
