import {
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { createEncryptedSeedData, SEED_USER } from '../data/seedData';
import type {
  CallRecord,
  CallType,
  CloudBackupMetadata,
  CloudBackupRecord,
  CloudSettings,
  Conversation,
  StoredMessage,
  UserProfile,
} from '../types/chat';

function cleanUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      result[k] = v;
    }
  }
  return result;
}

function conversationToFirestoreDoc(conv: Conversation, uid: string, includeCreatedAt: boolean) {
  const base: Record<string, unknown> = {
    id: conv.id,
    ownerUid: uid,
    name: conv.name.slice(0, 80),
    about: (conv.about || '').slice(0, 160),
    isGroup: Boolean(conv.isGroup),
    online: Boolean(conv.online),
    lastSeenText: (conv.lastSeenText || '').slice(0, 80),
    unreadCount: Math.max(0, conv.unreadCount),
    pinned: Boolean(conv.pinned),
    keyVersion: Math.max(1, conv.keyVersion),
    verified: Boolean(conv.verified),
    peerIdentitySeed: conv.peerIdentitySeed.slice(0, 128),
    updatedAtMs: conv.updatedAt,
    updatedAt: serverTimestamp(),
  };
  if (conv.phone) base.phone = conv.phone.slice(0, 32);
  if (conv.avatarUrl && conv.avatarUrl.length <= 240) base.avatarUrl = conv.avatarUrl;
  if (conv.members && conv.members.length > 0) base.members = conv.members.slice(0, 20);
  if (includeCreatedAt) base.createdAt = serverTimestamp();
  return base;
}

function firestoreDocToConversation(data: Record<string, unknown>): Conversation {
  return {
    id: String(data.id),
    name: String(data.name || ''),
    phone: typeof data.phone === 'string' ? data.phone : undefined,
    about: String(data.about || ''),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
    isGroup: Boolean(data.isGroup),
    members: Array.isArray(data.members) ? (data.members as string[]) : undefined,
    online: Boolean(data.online),
    lastSeenText: String(data.lastSeenText || ''),
    unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : 0,
    pinned: Boolean(data.pinned),
    keyVersion: typeof data.keyVersion === 'number' ? data.keyVersion : 1,
    verified: Boolean(data.verified),
    peerIdentitySeed: String(data.peerIdentitySeed || 'seed-default'),
    updatedAt: typeof data.updatedAtMs === 'number' ? data.updatedAtMs : Date.now(),
  };
}

function messageToFirestoreDoc(msg: StoredMessage, uid: string, includeCreatedAt: boolean) {
  const base: Record<string, unknown> = {
    id: msg.id,
    ownerUid: uid,
    conversationId: msg.conversationId,
    senderId: msg.senderId.slice(0, 128),
    senderName: msg.senderName.slice(0, 80),
    kind: msg.kind,
    timestampMs: msg.timestamp,
    status: msg.status,
    ciphertextBase64: msg.encrypted.ciphertextBase64,
    ivBase64: msg.encrypted.ivBase64,
    algorithm: msg.encrypted.algorithm,
    keyVersion: msg.encrypted.keyVersion,
    updatedAt: serverTimestamp(),
  };
  if (msg.replyToId) base.replyToId = msg.replyToId.slice(0, 128);
  if (typeof msg.voiceDurationSec === 'number') {
    base.voiceDurationSec = Math.min(600, Math.max(0, msg.voiceDurationSec));
  }
  if (msg.reactions && msg.reactions.length > 0) {
    base.reactions = msg.reactions.slice(0, 6);
  }
  if (includeCreatedAt) base.createdAt = serverTimestamp();
  return base;
}

function firestoreDocToMessage(data: Record<string, unknown>): StoredMessage {
  return {
    id: String(data.id),
    conversationId: String(data.conversationId),
    senderId: String(data.senderId),
    senderName: String(data.senderName || ''),
    kind: (data.kind as StoredMessage['kind']) || 'text',
    timestamp: typeof data.timestampMs === 'number' ? data.timestampMs : Date.now(),
    status: (data.status as StoredMessage['status']) || 'sent',
    encrypted: {
      ciphertextBase64: String(data.ciphertextBase64 || ''),
      ivBase64: String(data.ivBase64 || ''),
      algorithm: 'AES-256-GCM',
      keyVersion: typeof data.keyVersion === 'number' ? data.keyVersion : 1,
    },
    replyToId: typeof data.replyToId === 'string' ? data.replyToId : undefined,
    voiceDurationSec:
      typeof data.voiceDurationSec === 'number' ? data.voiceDurationSec : undefined,
    reactions: Array.isArray(data.reactions) ? (data.reactions as string[]) : undefined,
  };
}

function callToFirestoreDoc(call: CallRecord, uid: string) {
  const base: Record<string, unknown> = {
    id: call.id,
    ownerUid: uid,
    conversationId: call.conversationId,
    contactName: call.contactName.slice(0, 80),
    type: call.type,
    direction: call.direction,
    startedAtMs: call.startedAt,
    durationSec: Math.min(86400, Math.max(0, Math.floor(call.durationSec))),
    encrypted: Boolean(call.encrypted),
    createdAt: serverTimestamp(),
  };
  if (call.contactAvatar && call.contactAvatar.length <= 240) {
    base.contactAvatar = call.contactAvatar;
  }
  return base;
}

function firestoreDocToCall(data: Record<string, unknown>): CallRecord {
  return {
    id: String(data.id),
    conversationId: String(data.conversationId),
    contactName: String(data.contactName || ''),
    contactAvatar: typeof data.contactAvatar === 'string' ? data.contactAvatar : undefined,
    type: (data.type as CallRecord['type']) || 'voice',
    direction: (data.direction as CallRecord['direction']) || 'outgoing',
    startedAt: typeof data.startedAtMs === 'number' ? data.startedAtMs : Date.now(),
    durationSec: typeof data.durationSec === 'number' ? data.durationSec : 0,
    encrypted: Boolean(data.encrypted),
  };
}

function firestoreDocToBackupMeta(data: Record<string, unknown>): CloudBackupMetadata {
  return {
    id: String(data.id),
    label: String(data.label || 'نسخة سحابية مشفرة'),
    createdAt: typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now(),
    sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : 0,
    messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
    conversationCount: typeof data.conversationCount === 'number' ? data.conversationCount : 0,
    callCount: typeof data.callCount === 'number' ? data.callCount : 0,
    checksumSha256: String(data.checksumSha256 || ''),
    schedule: (data.schedule as CloudBackupMetadata['schedule']) || 'manual',
  };
}

function firestoreDocToBackupRecord(data: Record<string, unknown>): CloudBackupRecord {
  return {
    ...firestoreDocToBackupMeta(data),
    envelope: {
      version: 1,
      saltBase64: String(data.saltBase64 || ''),
      ivBase64: String(data.ivBase64 || ''),
      ciphertextBase64: String(data.ciphertextBase64 || ''),
      algorithm: 'PBKDF2-SHA256+AES-256-GCM',
      iterations: typeof data.iterations === 'number' ? data.iterations : 100000,
      checksumSha256: String(data.checksumSha256 || ''),
    },
  };
}

export async function signInWithGoogleCloud(): Promise<FirebaseUser> {
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFromCloud(): Promise<void> {
  await signOut(auth);
}

export async function ensureCloudUserInitialized(fbUser: FirebaseUser): Promise<{
  profile: UserProfile;
  settings: CloudSettings;
}> {
  const uid = fbUser.uid;
  const userDocRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userDocRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  if (snap.exists()) {
    const data = snap.data() as Record<string, unknown>;
    return {
      profile: {
        id: uid,
        name: String(data.displayName || fbUser.displayName || SEED_USER.name),
        phone: typeof data.phone === 'string' ? data.phone : SEED_USER.phone,
        about: typeof data.about === 'string' ? data.about : SEED_USER.about,
        avatarUrl: fbUser.photoURL || SEED_USER.avatarUrl,
        email: fbUser.email || undefined,
      },
      settings: {
        autoBackupEnabled: Boolean(data.autoBackupEnabled ?? true),
        schedule: (data.schedule as CloudSettings['schedule']) || 'daily',
        includeMedia: Boolean(data.includeMedia ?? true),
        lastSyncedAt: typeof data.lastSyncedAt === 'number' ? data.lastSyncedAt : null,
      },
    };
  }

  // First-time Google sign-in: initialize user account & seed encrypted conversations atomically
  const displayName = (fbUser.displayName || SEED_USER.name).slice(0, 80);
  const seed = await createEncryptedSeedData(uid);
  const batch = writeBatch(db);

  batch.set(userDocRef, {
    ownerUid: uid,
    displayName,
    phone: SEED_USER.phone,
    about: SEED_USER.about,
    autoBackupEnabled: true,
    schedule: 'daily',
    includeMedia: true,
    lastSyncedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const conv of seed.conversations) {
    const convRef = doc(db, 'users', uid, 'conversations', conv.id);
    batch.set(convRef, conversationToFirestoreDoc(conv, uid, true));
  }

  for (const msg of seed.storedMessages) {
    const msgRef = doc(db, 'users', uid, 'conversations', msg.conversationId, 'messages', msg.id);
    batch.set(msgRef, messageToFirestoreDoc(msg, uid, true));
  }

  for (const call of seed.calls) {
    const callRef = doc(db, 'users', uid, 'calls', call.id);
    batch.set(callRef, callToFirestoreDoc(call, uid));
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/seed`);
  }

  return {
    profile: {
      id: uid,
      name: displayName,
      phone: SEED_USER.phone,
      about: SEED_USER.about,
      avatarUrl: fbUser.photoURL || SEED_USER.avatarUrl,
      email: fbUser.email || undefined,
    },
    settings: {
      autoBackupEnabled: true,
      schedule: 'daily',
      includeMedia: true,
      lastSyncedAt: null,
    },
  };
}

export function subscribeUserCloudCollections(
  uid: string,
  callbacks: {
    onSettings: (settings: CloudSettings) => void;
    onConversations: (conversations: Conversation[]) => void;
    onCalls: (calls: CallRecord[]) => void;
    onBackups: (backups: CloudBackupMetadata[]) => void;
    onError: (err: Error) => void;
  }
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  const userRef = doc(db, 'users', uid);
  unsubs.push(
    onSnapshot(
      userRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        callbacks.onSettings({
          autoBackupEnabled: Boolean(data.autoBackupEnabled ?? true),
          schedule: (data.schedule as CloudSettings['schedule']) || 'daily',
          includeMedia: Boolean(data.includeMedia ?? true),
          lastSyncedAt: typeof data.lastSyncedAt === 'number' ? data.lastSyncedAt : null,
        });
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  const convsQuery = query(
    collection(db, 'users', uid, 'conversations'),
    orderBy('updatedAtMs', 'desc'),
    limit(50)
  );
  unsubs.push(
    onSnapshot(
      convsQuery,
      (snap) => {
        const list = snap.docs.map((d) =>
          firestoreDocToConversation(d.data() as Record<string, unknown>)
        );
        callbacks.onConversations(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/conversations`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  const callsQuery = query(
    collection(db, 'users', uid, 'calls'),
    orderBy('startedAtMs', 'desc'),
    limit(50)
  );
  unsubs.push(
    onSnapshot(
      callsQuery,
      (snap) => {
        const list = snap.docs.map((d) =>
          firestoreDocToCall(d.data() as Record<string, unknown>)
        );
        callbacks.onCalls(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/calls`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  const backupsQuery = query(
    collection(db, 'users', uid, 'backups'),
    orderBy('createdAtMs', 'desc'),
    limit(20)
  );
  unsubs.push(
    onSnapshot(
      backupsQuery,
      (snap) => {
        const list = snap.docs.map((d) =>
          firestoreDocToBackupMeta(d.data() as Record<string, unknown>)
        );
        callbacks.onBackups(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/backups`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  return () => {
    for (const u of unsubs) u();
  };
}

export function subscribeConversationMessages(
  uid: string,
  conversationId: string,
  onMessages: (messages: StoredMessage[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const msgsQuery = query(
    collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
    orderBy('timestampMs', 'asc'),
    limit(150)
  );

  return onSnapshot(
    msgsQuery,
    (snap) => {
      const list = snap.docs.map((d) =>
        firestoreDocToMessage(d.data() as Record<string, unknown>)
      );
      onMessages(list);
    },
    (err) => {
      try {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${uid}/conversations/${conversationId}/messages`
        );
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function createCloudConversation(uid: string, conv: Conversation): Promise<void> {
  const path = `users/${uid}/conversations/${conv.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', conv.id), conversationToFirestoreDoc(conv, uid, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markCloudConversationRead(uid: string, conversationId: string): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', conversationId), {
      unreadCount: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleCloudConversationVerified(
  uid: string,
  conversationId: string,
  verified: boolean
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', conversationId), {
      verified,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rotateCloudConversationKey(
  uid: string,
  conversationId: string,
  nextVersion: number
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', conversationId), {
      keyVersion: nextVersion,
      verified: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudMessage(
  uid: string,
  msg: StoredMessage,
  conversationUpdatedAtMs: number
): Promise<void> {
  const batch = writeBatch(db);
  const msgRef = doc(db, 'users', uid, 'conversations', msg.conversationId, 'messages', msg.id);
  const convRef = doc(db, 'users', uid, 'conversations', msg.conversationId);

  batch.set(msgRef, messageToFirestoreDoc(msg, uid, true));
  batch.update(convRef, {
    updatedAtMs: conversationUpdatedAtMs,
    unreadCount: 0,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${uid}/conversations/${msg.conversationId}/messages/${msg.id}`
    );
  }
}

export async function toggleCloudMessageReaction(
  uid: string,
  conversationId: string,
  messageId: string,
  reactions: string[]
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', conversationId, 'messages', messageId), {
      reactions: reactions.slice(0, 6),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudCall(uid: string, call: CallRecord): Promise<void> {
  const path = `users/${uid}/calls/${call.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'calls', call.id), callToFirestoreDoc(call, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveCloudBackup(
  uid: string,
  backup: CloudBackupRecord
): Promise<void> {
  const batch = writeBatch(db);
  const backupRef = doc(db, 'users', uid, 'backups', backup.id);
  const userRef = doc(db, 'users', uid);

  batch.set(backupRef, {
    id: backup.id,
    ownerUid: uid,
    label: backup.label.slice(0, 100),
    createdAtMs: backup.createdAt,
    sizeBytes: Math.min(1_000_000, Math.max(1, backup.sizeBytes)),
    messageCount: Math.max(0, backup.messageCount),
    conversationCount: Math.max(0, backup.conversationCount),
    callCount: Math.max(0, backup.callCount),
    schedule: backup.schedule,
    saltBase64: backup.envelope.saltBase64,
    ivBase64: backup.envelope.ivBase64,
    ciphertextBase64: backup.envelope.ciphertextBase64,
    algorithm: backup.envelope.algorithm,
    iterations: backup.envelope.iterations,
    checksumSha256: backup.envelope.checksumSha256,
    createdAt: serverTimestamp(),
  });

  batch.update(userRef, {
    lastSyncedAt: backup.createdAt,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/backups/${backup.id}`);
  }
}

export async function fetchCloudBackupRecord(
  uid: string,
  backupId: string
): Promise<CloudBackupRecord> {
  const path = `users/${uid}/backups/${backupId}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'backups', backupId));
    if (!snap.exists()) {
      throw new Error('لم يتم العثور على النسخة الاحتياطية في السحابة.');
    }
    return firestoreDocToBackupRecord(snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteCloudBackup(uid: string, backupId: string): Promise<void> {
  const path = `users/${uid}/backups/${backupId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'backups', backupId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateCloudSettings(
  uid: string,
  partial: Partial<CloudSettings>
): Promise<void> {
  const path = `users/${uid}`;
  const payload = cleanUndefined({
    autoBackupEnabled: partial.autoBackupEnabled,
    schedule: partial.schedule,
    includeMedia: partial.includeMedia,
    lastSyncedAt: partial.lastSyncedAt,
    updatedAt: serverTimestamp(),
  });
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllCloudStoredMessages(
  uid: string,
  conversations: Conversation[]
): Promise<StoredMessage[]> {
  const results: StoredMessage[] = [];
  for (const conv of conversations) {
    const path = `users/${uid}/conversations/${conv.id}/messages`;
    try {
      const snap = await getDocs(
        query(collection(db, 'users', uid, 'conversations', conv.id, 'messages'), limit(250))
      );
      for (const d of snap.docs) {
        results.push(firestoreDocToMessage(d.data() as Record<string, unknown>));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
  return results;
}

export async function restoreCloudBundleToFirestore(
  uid: string,
  conversations: Conversation[],
  messages: StoredMessage[],
  calls: CallRecord[]
): Promise<void> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  for (const conv of conversations) {
    const convRef = doc(db, 'users', uid, 'conversations', conv.id);
    ops.push((batch) => batch.set(convRef, conversationToFirestoreDoc(conv, uid, true)));
  }

  for (const msg of messages) {
    const msgRef = doc(db, 'users', uid, 'conversations', msg.conversationId, 'messages', msg.id);
    ops.push((batch) => batch.set(msgRef, messageToFirestoreDoc(msg, uid, true)));
  }

  for (const call of calls) {
    const callRef = doc(db, 'users', uid, 'calls', call.id);
    ops.push((batch) => batch.set(callRef, callToFirestoreDoc(call, uid)));
  }

  // Commit in chunks of 400 operations (Firestore batch limit is 500)
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + 400)) {
      op(batch);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/restore`);
    }
  }
}

export async function createCloudCallRoom(params: {
  roomId: string;
  hostUid: string;
  conversationId: string;
  callType: CallType;
  offerSdp?: string;
}): Promise<void> {
  const path = `callRooms/${params.roomId}`;
  const payload: Record<string, unknown> = {
    id: params.roomId,
    hostUid: params.hostUid,
    conversationId: params.conversationId,
    callType: params.callType,
    status: 'ringing',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.offerSdp && params.offerSdp.length <= 24000) {
    payload.offerSdp = params.offerSdp;
  }
  try {
    await setDoc(doc(db, 'callRooms', params.roomId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudCallRoomStatus(
  roomId: string,
  status: 'active' | 'ended',
  answerSdp?: string
): Promise<void> {
  const path = `callRooms/${roomId}`;
  const payload: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (answerSdp && answerSdp.length <= 24000) {
    payload.answerSdp = answerSdp;
  }
  try {
    await updateDoc(doc(db, 'callRooms', roomId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
