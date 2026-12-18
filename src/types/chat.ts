export type NavigationTab = 'chats' | 'calls' | 'cloud' | 'security';
export type ChatFilter = 'all' | 'unread' | 'groups';
export type MessageDeliveryStatus = 'sending' | 'sent' | 'delivered' | 'read';
export type MessageKind = 'text' | 'voice' | 'image';
export type CallType = 'voice' | 'video';
export type CallDirection = 'outgoing' | 'incoming' | 'missed';

export interface UserProfile {
  id: string;
  name: string;
  phone: string;
  about: string;
  avatarUrl: string;
  email?: string;
}

export interface Conversation {
  id: string;
  name: string;
  phone?: string;
  about: string;
  avatarUrl?: string;
  isGroup: boolean;
  members?: string[];
  online: boolean;
  lastSeenText: string;
  unreadCount: number;
  pinned?: boolean;
  keyVersion: number;
  verified: boolean;
  peerIdentitySeed: string;
  updatedAt: number;
}

export interface EncryptedEnvelope {
  ciphertextBase64: string;
  ivBase64: string;
  algorithm: 'AES-256-GCM';
  keyVersion: number;
}

export interface StoredMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  kind: MessageKind;
  timestamp: number;
  status: MessageDeliveryStatus;
  encrypted: EncryptedEnvelope;
  replyToId?: string;
  reactions?: string[];
  voiceDurationSec?: number;
  attachmentUrl?: string;
}

export interface DecryptedMessage extends StoredMessage {
  text: string;
  decryptionError?: boolean;
}

export interface CallRecord {
  id: string;
  conversationId: string;
  contactName: string;
  contactAvatar?: string;
  type: CallType;
  direction: CallDirection;
  startedAt: number;
  durationSec: number;
  encrypted: boolean;
}

export interface EncryptedCloudBackupPayload {
  version: 1;
  saltBase64: string;
  ivBase64: string;
  ciphertextBase64: string;
  algorithm: 'PBKDF2-SHA256+AES-256-GCM';
  iterations: number;
  checksumSha256: string;
}

export interface CloudBackupMetadata {
  id: string;
  label: string;
  createdAt: number;
  sizeBytes: number;
  messageCount: number;
  conversationCount: number;
  callCount: number;
  checksumSha256: string;
  schedule: 'manual' | 'daily' | 'weekly';
}

export interface CloudBackupRecord extends CloudBackupMetadata {
  envelope: EncryptedCloudBackupPayload;
}

export interface CloudSettings {
  autoBackupEnabled: boolean;
  schedule: 'manual' | 'daily' | 'weekly';
  includeMedia: boolean;
  lastSyncedAt: number | null;
}

export interface BackupPlaintextBundle {
  exportedAt: number;
  appVersion: string;
  user: UserProfile;
  conversations: Conversation[];
  messages: DecryptedMessage[];
  calls: CallRecord[];
}
