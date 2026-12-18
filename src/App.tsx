import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import type { Unsubscribe } from 'firebase/firestore';
import { auth } from './firebase';
import {
  createCloudCallRoom,
  createCloudConversation,
  deleteCloudBackup,
  ensureCloudUserInitialized,
  fetchAllCloudStoredMessages,
  fetchCloudBackupRecord,
  markCloudConversationRead,
  restoreCloudBundleToFirestore,
  rotateCloudConversationKey,
  saveCloudBackup,
  saveCloudCall,
  saveCloudMessage,
  signInWithGoogleCloud,
  signOutFromCloud,
  subscribeConversationMessages,
  subscribeUserCloudCollections,
  toggleCloudConversationVerified,
  toggleCloudMessageReaction,
  updateCloudCallRoomStatus,
  updateCloudSettings,
} from './services/firestoreSync';
import { createEncryptedSeedData, SEED_USER } from './data/seedData';
import type {
  BackupPlaintextBundle,
  CallRecord,
  CallType,
  ChatFilter,
  CloudBackupMetadata,
  CloudBackupRecord,
  CloudSettings,
  Conversation,
  DecryptedMessage,
  NavigationTab,
  StoredMessage,
  UserProfile,
} from './types/chat';
import {
  decryptCloudBackup,
  decryptMessageText,
  deriveConversationKey,
  encryptCloudBackup,
  encryptMessageText,
} from './crypto/e2ee';
import { upsertMessageIdempotent } from './utils/chatLogic';
import { NavigationRail } from './components/NavigationRail';
import { ConversationList } from './components/ConversationList';
import { ChatStage } from './components/ChatStage';
import { CallOverlay } from './components/CallOverlay';
import { EncryptionModal } from './components/EncryptionModal';
import { CloudBackupView } from './components/CloudBackupView';
import { CallsLogView } from './components/CallsLogView';
import { SecurityOverviewView } from './components/SecurityOverviewView';
import { NewChatModal } from './components/NewChatModal';

const LOCAL_BACKUPS_STORAGE_KEY = 'tawasul_local_backups_v1';
const LOCAL_SETTINGS_STORAGE_KEY = 'tawasul_local_settings_v1';

function encodePayloadForCipher(text: string, kind: StoredMessage['kind'], attachmentUrl?: string): string {
  if (kind === 'image' && attachmentUrl) {
    return JSON.stringify({
      __tawasulMedia: true,
      caption: text,
      attachmentUrl,
    });
  }
  return text;
}

function decodePayloadFromCipher(plaintext: string): { text: string; attachmentUrl?: string } {
  if (plaintext.startsWith('{') && plaintext.includes('__tawasulMedia')) {
    try {
      const parsed = JSON.parse(plaintext) as {
        __tawasulMedia?: boolean;
        caption?: string;
        attachmentUrl?: string;
      };
      if (parsed.__tawasulMedia) {
        return {
          text: parsed.caption || 'صورة مشفرة',
          attachmentUrl: parsed.attachmentUrl,
        };
      }
    } catch {
      // Fallback to raw plaintext
    }
  }
  return { text: plaintext };
}

export function App() {
  const [loading, setLoading] = useState(true);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [user, setUser] = useState<UserProfile>(SEED_USER);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<DecryptedMessage[]>([]);
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [cloudBackups, setCloudBackups] = useState<CloudBackupMetadata[]>([]);
  const [localBackupRecords, setLocalBackupRecords] = useState<Record<string, CloudBackupRecord>>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_BACKUPS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, CloudBackupRecord>) : {};
    } catch {
      return {};
    }
  });
  const [cloudSettings, setCloudSettings] = useState<CloudSettings>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_SETTINGS_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as CloudSettings;
    } catch {
      // Ignore
    }
    return {
      autoBackupEnabled: true,
      schedule: 'daily',
      includeMedia: true,
      lastSyncedAt: null,
    };
  });

  const [activeTab, setActiveTab] = useState<NavigationTab>('chats');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [chatFilter, setChatFilter] = useState<ChatFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [typingByConversation, setTypingByConversation] = useState<Record<string, string | null>>({});

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tawasul_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [activeCall, setActiveCall] = useState<{
    conversationId: string;
    type: CallType;
  } | null>(null);
  const [encryptionModalState, setEncryptionModalState] = useState<{
    conversationId: string;
    focusMessageId?: string;
  } | null>(null);

  const keyCacheRef = useRef<Map<string, CryptoKey>>(new Map());
  const conversationsRef = useRef<Conversation[]>([]);
  const messagesRef = useRef<DecryptedMessage[]>([]);
  const msgUnsubsRef = useRef<Map<string, Unsubscribe>>(new Map());

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('tawasul_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  const getKeyForConversation = useCallback(
    async (conv: Conversation, keyVersion: number): Promise<CryptoKey> => {
      const cacheKey = `${conv.id}:${conv.peerIdentitySeed}:${keyVersion}`;
      const existing = keyCacheRef.current.get(cacheKey);
      if (existing) return existing;
      const derived = await deriveConversationKey(conv.id, conv.peerIdentitySeed, keyVersion);
      keyCacheRef.current.set(cacheKey, derived);
      return derived;
    },
    []
  );

  const decryptStoredMessage = useCallback(
    async (stored: StoredMessage, convList: Conversation[]): Promise<DecryptedMessage> => {
      const conv = convList.find((c) => c.id === stored.conversationId);
      if (!conv) {
        return {
          ...stored,
          text: 'تعذر فك تشفير الرسالة (المحادثة غير معروفة)',
          decryptionError: true,
        };
      }
      try {
        const key = await getKeyForConversation(conv, stored.encrypted.keyVersion);
        const plaintext = await decryptMessageText(stored.encrypted, key);
        const decoded = decodePayloadFromCipher(plaintext);
        return {
          ...stored,
          text: decoded.text,
          attachmentUrl: decoded.attachmentUrl ?? stored.attachmentUrl,
        };
      } catch {
        return {
          ...stored,
          text: 'رسالة مشفرة بمفتاح جلسة غير متطابق',
          decryptionError: true,
        };
      }
    },
    [getKeyForConversation]
  );

  const loadLocalSeedMode = useCallback(async () => {
    const seed = await createEncryptedSeedData(SEED_USER.id);
    setUser(SEED_USER);
    setConversations(seed.conversations);
    conversationsRef.current = seed.conversations;
    setMessages(seed.decryptedMessages);
    setCalls(seed.calls);
    setCloudBackups(
      Object.values(localBackupRecords)
        .map(({ envelope: _env, ...meta }) => meta)
        .sort((a, b) => b.createdAt - a.createdAt)
    );
    setActiveConversationId((prev) =>
      prev && seed.conversations.some((c) => c.id === prev)
        ? prev
        : seed.conversations[0]?.id ?? null
    );
  }, [localBackupRecords]);

  // Auth listener + Cloud Firestore live subscriptions
  useEffect(() => {
    let collectionUnsub: Unsubscribe | null = null;
    let mounted = true;

    const cleanupSubs = () => {
      collectionUnsub?.();
      collectionUnsub = null;
      for (const unsub of msgUnsubsRef.current.values()) unsub();
      msgUnsubsRef.current.clear();
    };

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (!mounted) return;
      cleanupSubs();
      setCloudError(null);

      if (!fbUser || !fbUser.emailVerified) {
        setFirebaseUser(null);
        await loadLocalSeedMode();
        if (mounted) setLoading(false);
        return;
      }

      setFirebaseUser(fbUser);
      setLoading(true);
      try {
        const init = await ensureCloudUserInitialized(fbUser);
        if (!mounted) return;
        setUser(init.profile);
        setCloudSettings(init.settings);
        setMessages([]);

        collectionUnsub = subscribeUserCloudCollections(fbUser.uid, {
          onSettings: (nextSettings) => {
            if (mounted) setCloudSettings(nextSettings);
          },
          onConversations: (convs) => {
            if (!mounted) return;
            setConversations(convs);
            conversationsRef.current = convs;
            setActiveConversationId((prev) =>
              prev && convs.some((c) => c.id === prev) ? prev : convs[0]?.id ?? null
            );

            // Sync per-conversation message listeners
            const activeIds = new Set(convs.map((c) => c.id));
            for (const [id, unsub] of msgUnsubsRef.current.entries()) {
              if (!activeIds.has(id)) {
                unsub();
                msgUnsubsRef.current.delete(id);
              }
            }

            for (const conv of convs) {
              if (msgUnsubsRef.current.has(conv.id)) continue;
              const unsubMsg = subscribeConversationMessages(
                fbUser.uid,
                conv.id,
                async (storedList) => {
                  if (!mounted) return;
                  const decrypted = await Promise.all(
                    storedList.map((m) => decryptStoredMessage(m, conversationsRef.current))
                  );
                  setMessages((prev) => {
                    const others = prev.filter((m) => m.conversationId !== conv.id);
                    return [...others, ...decrypted].sort((a, b) => a.timestamp - b.timestamp);
                  });
                },
                (err) => {
                  if (mounted) setCloudError(err.message);
                }
              );
              msgUnsubsRef.current.set(conv.id, unsubMsg);
            }
          },
          onCalls: (cloudCalls) => {
            if (mounted) setCalls(cloudCalls);
          },
          onBackups: (metaList) => {
            if (mounted) setCloudBackups(metaList);
          },
          onError: (err) => {
            if (mounted) setCloudError(err.message);
          },
        });
      } catch (err) {
        if (mounted) {
          setCloudError(err instanceof Error ? err.message : 'تعذر تهيئة المزامنة السحابية.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    });

    return () => {
      mounted = false;
      cleanupSubs();
      unsubAuth();
    };
  }, [decryptStoredMessage, loadLocalSeedMode]);

  const cloudConnected = Boolean(firebaseUser && firebaseUser.emailVerified);

  const handleSignInGoogle = useCallback(async () => {
    setAuthBusy(true);
    setCloudError(null);
    try {
      await signInWithGoogleCloud();
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutFromCloud();
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  const activeMessages = useMemo(
    () => messages.filter((m) => m.conversationId === activeConversationId),
    [messages, activeConversationId]
  );

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + Math.max(0, c.unreadCount), 0),
    [conversations]
  );

  const handleSelectConversation = useCallback(
    async (id: string) => {
      setActiveConversationId(id);
      setMobileChatOpen(true);
      setActiveTab('chats');

      const target = conversationsRef.current.find((c) => c.id === id);
      if (target && target.unreadCount > 0) {
        setConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c))
        );
        if (firebaseUser) {
          await markCloudConversationRead(firebaseUser.uid, id).catch(() => {});
        }
      }
    },
    [firebaseUser]
  );

  const handleCreateConversation = useCallback(
    async (payload: { name: string; phone?: string; about?: string; isGroup: boolean }) => {
      const now = Date.now();
      const conv: Conversation = {
        id: `conv-${now}-${Math.random().toString(36).slice(2, 6)}`,
        name: payload.name.trim(),
        phone: payload.phone,
        about:
          payload.about ||
          (payload.isGroup ? 'مجموعة محمية بتشفير تام بين الطرفين' : 'جهة اتصال مشفرة'),
        isGroup: payload.isGroup,
        members: payload.isGroup ? [user.name, payload.name.trim()] : undefined,
        online: true,
        lastSeenText: payload.isGroup ? 'عضوان متصلان الآن' : 'متصل الآن',
        unreadCount: 0,
        pinned: false,
        keyVersion: 1,
        verified: false,
        peerIdentitySeed: `e2ee-${now}-${Math.random().toString(36).slice(2, 10)}`,
        updatedAt: now,
      };

      setConversations((prev) => [conv, ...prev]);
      setActiveConversationId(conv.id);
      setMobileChatOpen(true);
      setActiveTab('chats');

      if (firebaseUser) {
        await createCloudConversation(firebaseUser.uid, conv);
      }
    },
    [firebaseUser, user.name]
  );

  const handleSendMessage = useCallback(
    async (payload: {
      text: string;
      kind?: 'text' | 'voice' | 'image';
      voiceDurationSec?: number;
      attachmentUrl?: string;
      replyToId?: string;
    }) => {
      if (!activeConversation) return;
      const kind = payload.kind ?? 'text';
      const cipherInput = encodePayloadForCipher(payload.text, kind, payload.attachmentUrl);
      const key = await getKeyForConversation(activeConversation, activeConversation.keyVersion);
      const encrypted = await encryptMessageText(
        cipherInput,
        key,
        activeConversation.keyVersion
      );

      const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const now = Date.now();
      const storedPayload: StoredMessage = {
        id: messageId,
        conversationId: activeConversation.id,
        senderId: user.id,
        senderName: user.name,
        kind,
        timestamp: now,
        status: firebaseUser ? 'sent' : 'delivered',
        encrypted,
        replyToId: payload.replyToId,
        voiceDurationSec: payload.voiceDurationSec,
        attachmentUrl: payload.attachmentUrl,
      };

      const optimistic: DecryptedMessage = {
        ...storedPayload,
        text: payload.text,
      };

      setMessages((prev) => upsertMessageIdempotent(prev, optimistic));
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id ? { ...c, updatedAt: now, unreadCount: 0 } : c
        )
      );

      if (firebaseUser) {
        await saveCloudMessage(firebaseUser.uid, storedPayload, now);
      }
    },
    [activeConversation, firebaseUser, getKeyForConversation, user.id, user.name]
  );

  const handleReactMessage = useCallback(
    async (messageId: string, emoji: string) => {
      const target = messagesRef.current.find((m) => m.id === messageId);
      if (!target) return;
      const current = target.reactions ?? [];
      const next = current.includes(emoji)
        ? current.filter((e) => e !== emoji)
        : [...current, emoji].slice(0, 6);

      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions: next } : m))
      );

      if (firebaseUser) {
        await toggleCloudMessageReaction(
          firebaseUser.uid,
          target.conversationId,
          messageId,
          next
        ).catch(() => {});
      }
    },
    [firebaseUser]
  );

  const handleStartCall = useCallback((conversationId: string, type: CallType) => {
    setActiveCall({ conversationId, type });
  }, []);

  const handleEndCall = useCallback(
    async (summary: { conversationId: string; type: CallType; durationSec: number }) => {
      setActiveCall(null);
      const conv = conversationsRef.current.find((c) => c.id === summary.conversationId);
      if (!conv) return;

      const record: CallRecord = {
        id: `call-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        conversationId: conv.id,
        contactName: conv.name,
        contactAvatar: conv.avatarUrl,
        type: summary.type,
        direction: 'outgoing',
        startedAt: Date.now() - summary.durationSec * 1000,
        durationSec: summary.durationSec,
        encrypted: true,
      };

      setCalls((prev) => [record, ...prev]);
      if (firebaseUser) {
        await saveCloudCall(firebaseUser.uid, record).catch(() => {});
      }
    },
    [firebaseUser]
  );

  const handleToggleVerified = useCallback(
    async (conversationId: string, verified: boolean) => {
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, verified } : c))
      );
      if (firebaseUser) {
        await toggleCloudConversationVerified(firebaseUser.uid, conversationId, verified);
      }
    },
    [firebaseUser]
  );

  const handleRotateKey = useCallback(
    async (conversationId: string) => {
      const conv = conversationsRef.current.find((c) => c.id === conversationId);
      if (!conv) return;
      const nextVersion = conv.keyVersion + 1;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId ? { ...c, keyVersion: nextVersion, verified: false } : c
        )
      );
      if (firebaseUser) {
        await rotateCloudConversationKey(firebaseUser.uid, conversationId, nextVersion);
      }
    },
    [firebaseUser]
  );

  const handleCreateCloudBackup = useCallback(
    async (passphrase: string, label: string) => {
      const bundle: BackupPlaintextBundle = {
        exportedAt: Date.now(),
        appVersion: '1.1.0',
        user,
        conversations,
        messages: cloudSettings.includeMedia
          ? messages
          : messages.map((m) => ({ ...m, attachmentUrl: undefined })),
        calls,
      };

      const envelope = await encryptCloudBackup(bundle, passphrase);
      const createdAt = Date.now();
      const backupId = `bkp-${createdAt}-${Math.random().toString(36).slice(2, 6)}`;
      const record: CloudBackupRecord = {
        id: backupId,
        label,
        createdAt,
        sizeBytes: new Blob([JSON.stringify(envelope)]).size,
        messageCount: bundle.messages.length,
        conversationCount: bundle.conversations.length,
        callCount: bundle.calls.length,
        checksumSha256: envelope.checksumSha256,
        schedule: cloudSettings.schedule,
        envelope,
      };

      if (firebaseUser) {
        await saveCloudBackup(firebaseUser.uid, record);
      } else {
        const nextMap = { ...localBackupRecords, [backupId]: record };
        setLocalBackupRecords(nextMap);
        try {
          localStorage.setItem(LOCAL_BACKUPS_STORAGE_KEY, JSON.stringify(nextMap));
        } catch {
          // Ignore quota errors
        }
        const { envelope: _env, ...meta } = record;
        setCloudBackups((prev) => [meta, ...prev]);
        setCloudSettings((prev) => ({ ...prev, lastSyncedAt: createdAt }));
      }
    },
    [
      calls,
      cloudSettings.includeMedia,
      cloudSettings.schedule,
      conversations,
      firebaseUser,
      localBackupRecords,
      messages,
      user,
    ]
  );

  const applyRestoredBundle = useCallback(
    async (bundle: BackupPlaintextBundle) => {
      const reEncryptedMessages: StoredMessage[] = [];
      for (const msg of bundle.messages) {
        const conv = bundle.conversations.find((c) => c.id === msg.conversationId);
        if (!conv) continue;
        const key = await getKeyForConversation(conv, conv.keyVersion);
        const cipherInput = encodePayloadForCipher(msg.text, msg.kind, msg.attachmentUrl);
        const encrypted = await encryptMessageText(cipherInput, key, conv.keyVersion);
        const { text: _plain, decryptionError: _err, ...rest } = msg;
        reEncryptedMessages.push({ ...rest, encrypted });
      }

      if (firebaseUser) {
        await restoreCloudBundleToFirestore(
          firebaseUser.uid,
          bundle.conversations,
          reEncryptedMessages,
          bundle.calls
        );
        const storedList = await fetchAllCloudStoredMessages(
          firebaseUser.uid,
          bundle.conversations
        );
        const decrypted = await Promise.all(
          storedList.map((m) => decryptStoredMessage(m, bundle.conversations))
        );
        setMessages(decrypted.sort((a, b) => a.timestamp - b.timestamp));
      } else {
        setConversations(bundle.conversations);
        setMessages(bundle.messages.sort((a, b) => a.timestamp - b.timestamp));
        setCalls(bundle.calls);
      }
    },
    [decryptStoredMessage, firebaseUser, getKeyForConversation]
  );

  const handleRestoreCloudBackup = useCallback(
    async (backupId: string, passphrase: string) => {
      let record: CloudBackupRecord | undefined;
      if (firebaseUser) {
        record = await fetchCloudBackupRecord(firebaseUser.uid, backupId);
      } else {
        record = localBackupRecords[backupId];
      }
      if (!record) throw new Error('لم يتم العثور على النسخة الاحتياطية.');
      const restoredBundle = await decryptCloudBackup(record.envelope, passphrase);
      await applyRestoredBundle(restoredBundle);
    },
    [applyRestoredBundle, firebaseUser, localBackupRecords]
  );

  const handleRestoreFileRecord = useCallback(
    async (record: CloudBackupRecord, passphrase: string) => {
      const restoredBundle = await decryptCloudBackup(record.envelope, passphrase);
      await applyRestoredBundle(restoredBundle);
    },
    [applyRestoredBundle]
  );

  const handleDownloadCloudBackup = useCallback(
    async (backupId: string) => {
      const record = firebaseUser
        ? await fetchCloudBackupRecord(firebaseUser.uid, backupId)
        : localBackupRecords[backupId];
      if (!record) return;

      const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `tawasul-encrypted-backup-${record.id}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
    [firebaseUser, localBackupRecords]
  );

  const handleDeleteCloudBackup = useCallback(
    async (backupId: string) => {
      if (firebaseUser) {
        await deleteCloudBackup(firebaseUser.uid, backupId);
      } else {
        const nextMap = { ...localBackupRecords };
        delete nextMap[backupId];
        setLocalBackupRecords(nextMap);
        try {
          localStorage.setItem(LOCAL_BACKUPS_STORAGE_KEY, JSON.stringify(nextMap));
        } catch {
          // Ignore
        }
        setCloudBackups((prev) => prev.filter((b) => b.id !== backupId));
      }
    },
    [firebaseUser, localBackupRecords]
  );

  const handleUpdateCloudSettings = useCallback(
    async (partial: Partial<CloudSettings>) => {
      setCloudSettings((prev) => {
        const next = { ...prev, ...partial };
        try {
          localStorage.setItem(LOCAL_SETTINGS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore
        }
        return next;
      });
      if (firebaseUser) {
        await updateCloudSettings(firebaseUser.uid, partial);
      }
    },
    [firebaseUser]
  );

  const callConversation = activeCall
    ? conversations.find((c) => c.id === activeCall.conversationId) ?? null
    : null;

  const encryptionConversation = encryptionModalState
    ? conversations.find((c) => c.id === encryptionModalState.conversationId) ?? null
    : null;

  const encryptionConvMessages = encryptionModalState
    ? messages.filter((m) => m.conversationId === encryptionModalState.conversationId)
    : [];

  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-[#F6F8F7] dark:bg-[#0B141A]">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#0D7C66] text-white font-bold text-xl flex items-center justify-center mx-auto">
            ت
          </div>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            جارٍ تهيئة مفاتيح التشفير التام وفك تشفير المحادثات محلياً...
          </p>
        </div>
      </div>
    );
  }

  const hideMobileNav = activeTab === 'chats' && mobileChatOpen;

  return (
    <div className="h-screen w-full flex overflow-hidden bg-[#F6F8F7] dark:bg-[#0B141A]">
      <NavigationRail
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'chats') setMobileChatOpen(false);
        }}
        totalUnread={totalUnread}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        user={user}
        cloudConnected={cloudConnected}
        onCloudAction={() => setActiveTab('cloud')}
        mobileHidden={hideMobileNav}
      />

      {cloudError && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-medium shadow-lg flex items-center gap-2">
          <span>{cloudError}</span>
          <button type="button" onClick={() => setCloudError(null)} className="underline">
            إخفاء
          </button>
        </div>
      )}

      {activeTab === 'chats' && (
        <div className="flex-1 flex min-w-0 h-full overflow-hidden">
          <div
            className={`${
              mobileChatOpen ? 'hidden md:flex' : 'flex'
            } flex-col w-full md:w-[340px] lg:w-[375px] shrink-0 h-full`}
          >
            <ConversationList
              conversations={conversations}
              messages={messages}
              activeConversationId={activeConversationId}
              currentUserId={user.id}
              filter={chatFilter}
              searchQuery={searchQuery}
              typingByConversation={typingByConversation}
              darkMode={darkMode}
              onFilterChange={setChatFilter}
              onSearchChange={setSearchQuery}
              onSelectConversation={handleSelectConversation}
              onOpenNewChat={() => setNewChatOpen(true)}
              onToggleDarkMode={() => setDarkMode((prev) => !prev)}
            />
          </div>

          <div
            className={`${
              mobileChatOpen ? 'flex' : 'hidden md:flex'
            } flex-1 min-w-0 h-full`}
          >
            <ChatStage
              conversation={activeConversation}
              messages={activeMessages}
              currentUserId={user.id}
              typingUser={
                activeConversationId ? typingByConversation[activeConversationId] ?? null : null
              }
              onBackMobile={() => setMobileChatOpen(false)}
              onSendMessage={handleSendMessage}
              onTypingChange={(isTyping) => {
                if (!activeConversationId) return;
                setTypingByConversation((prev) => ({
                  ...prev,
                  [activeConversationId]: isTyping ? null : null,
                }));
              }}
              onReactMessage={handleReactMessage}
              onStartCall={handleStartCall}
              onOpenEncryptionModal={(conversationId, focusMessageId) =>
                setEncryptionModalState({ conversationId, focusMessageId })
              }
            />
          </div>
        </div>
      )}

      {activeTab === 'calls' && (
        <CallsLogView
          calls={calls}
          conversations={conversations}
          onStartCall={handleStartCall}
        />
      )}

      {activeTab === 'cloud' && (
        <CloudBackupView
          user={user}
          cloudConnected={cloudConnected}
          authBusy={authBusy}
          conversations={conversations}
          messages={messages}
          calls={calls}
          backups={cloudBackups}
          settings={cloudSettings}
          onSignInGoogle={handleSignInGoogle}
          onSignOutGoogle={handleSignOutGoogle}
          onCreateBackup={handleCreateCloudBackup}
          onRestoreBackup={handleRestoreCloudBackup}
          onRestoreFileRecord={handleRestoreFileRecord}
          onDownloadBackup={handleDownloadCloudBackup}
          onDeleteBackup={handleDeleteCloudBackup}
          onUpdateSettings={handleUpdateCloudSettings}
        />
      )}

      {activeTab === 'security' && (
        <SecurityOverviewView
          conversations={conversations}
          onInspectConversation={(conversationId) => setEncryptionModalState({ conversationId })}
        />
      )}

      <NewChatModal
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        onCreateConversation={handleCreateConversation}
      />

      <EncryptionModal
        conversation={encryptionConversation}
        messages={encryptionConvMessages}
        focusMessageId={encryptionModalState?.focusMessageId}
        currentUserId={user.id}
        onClose={() => setEncryptionModalState(null)}
        onToggleVerified={handleToggleVerified}
        onRotateKey={handleRotateKey}
      />

      {activeCall && callConversation && (
        <CallOverlay
          conversation={callConversation}
          initialType={activeCall.type}
          onEndCall={handleEndCall}
          onStartRoom={
            firebaseUser
              ? async (type, offerSdp) => {
                  const roomId = `room-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                  await createCloudCallRoom({
                    roomId,
                    hostUid: firebaseUser.uid,
                    conversationId: callConversation.id,
                    callType: type,
                    offerSdp,
                  });
                  return roomId;
                }
              : undefined
          }
          onUpdateRoomStatus={
            firebaseUser
              ? async (roomId, status, answerSdp) => {
                  await updateCloudCallRoomStatus(roomId, status, answerSdp);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

export default App;
