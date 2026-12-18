import type {
  CallRecord,
  Conversation,
  DecryptedMessage,
  StoredMessage,
  UserProfile,
} from '../types/chat';
import { deriveConversationKey, encryptMessageText } from '../crypto/e2ee';

export const SEED_USER: UserProfile = {
  id: 'user-me',
  name: 'كريم المنصوري',
  phone: '+966 55 842 1903',
  about: 'متصل عبر تشفير تام بين الطرفين',
  avatarUrl: '/src/assets/images/avatar_user_me_1797599605366.jpg',
};

export async function createEncryptedSeedData(ownerId = SEED_USER.id): Promise<{
  conversations: Conversation[];
  storedMessages: StoredMessage[];
  decryptedMessages: DecryptedMessage[];
  calls: CallRecord[];
}> {
  const now = Date.now();
  const min = 60_000;
  const hr = 60 * min;

  const conversations: Conversation[] = [
    {
      id: 'conv-sara',
      name: 'سارة المنصور',
      phone: '+966 50 412 8831',
      about: 'مديرة تصميم المنتجات — استوديو أفق',
      avatarUrl: '/src/assets/images/avatar_sara_1797599603117.jpg',
      isGroup: false,
      online: true,
      lastSeenText: 'متصلة الآن',
      unreadCount: 1,
      pinned: true,
      keyVersion: 1,
      verified: true,
      peerIdentitySeed: 'e2ee-sara-mansour-9481a',
      updatedAt: now - 4 * min,
    },
    {
      id: 'conv-ahmed',
      name: 'أحمد العتيبي',
      phone: '+966 54 908 3312',
      about: 'مهندس معماري للأنظمة السحابية',
      avatarUrl: '/src/assets/images/avatar_ahmed_1797599604161.jpg',
      isGroup: false,
      online: true,
      lastSeenText: 'متصل الآن',
      unreadCount: 0,
      pinned: false,
      keyVersion: 1,
      verified: true,
      peerIdentitySeed: 'e2ee-ahmed-otaibi-7231f',
      updatedAt: now - 28 * min,
    },
    {
      id: 'conv-team',
      name: 'فريق إطلاق المنتج',
      about: 'كريم، سارة، أحمد، ليلى، خالد — تنسيق الإطلاق والتشفير',
      isGroup: true,
      members: ['كريم المنصوري', 'سارة المنصور', 'أحمد العتيبي', 'ليلى الحسن', 'خالد الدوسري'],
      online: true,
      lastSeenText: '3 أعضاء متصلون الآن',
      unreadCount: 2,
      pinned: false,
      keyVersion: 1,
      verified: false,
      peerIdentitySeed: 'e2ee-group-launch-5592c',
      updatedAt: now - 52 * min,
    },
    {
      id: 'conv-layla',
      name: 'د. ليلى الحسن',
      phone: '+971 52 771 4409',
      about: 'باحثة في أمن المعلومات والخصوصية الرقمية',
      avatarUrl: '/src/assets/images/avatar_layla_1797599605435.jpg',
      isGroup: false,
      online: false,
      lastSeenText: 'آخر ظهور اليوم 11:20 ص',
      unreadCount: 0,
      pinned: false,
      keyVersion: 1,
      verified: true,
      peerIdentitySeed: 'e2ee-layla-hassan-3018e',
      updatedAt: now - 3 * hr,
    },
    {
      id: 'conv-khaled',
      name: 'خالد الدوسري',
      phone: '+965 99 610 2274',
      about: 'الشريك المؤسس — قطاع الأعمال',
      avatarUrl: '/src/assets/images/avatar_khaled_1797599606443.jpg',
      isGroup: false,
      online: false,
      lastSeenText: 'آخر ظهور أمس 9:45 م',
      unreadCount: 0,
      pinned: false,
      keyVersion: 1,
      verified: false,
      peerIdentitySeed: 'e2ee-khaled-dosari-6140b',
      updatedAt: now - 18 * hr,
    },
  ];

  const specs: Array<{
    id: string;
    conversationId: string;
    senderId: string;
    senderName: string;
    text: string;
    kind?: 'text' | 'voice';
    voiceDurationSec?: number;
    timestamp: number;
    status: 'sent' | 'delivered' | 'read';
    reactions?: string[];
  }> = [
    {
      id: 'msg-sara-1',
      conversationId: 'conv-sara',
      senderId: 'peer-sara',
      senderName: 'سارة المنصور',
      text: 'أهلاً كريم، راجعت النماذج النهائية لتجربة المكالمات المرئية وأصبحت الواجهة سلسة جداً.',
      timestamp: now - 42 * min,
      status: 'read',
    },
    {
      id: 'msg-sara-2',
      conversationId: 'conv-sara',
      senderId: ownerId,
      senderName: SEED_USER.name,
      text: 'رائع يا سارة! فعّلنا أيضاً التشفير التام AES-256-GCM لكل رسالة ومزامنتها سحابياً.',
      timestamp: now - 35 * min,
      status: 'read',
      reactions: ['👏'],
    },
    {
      id: 'msg-sara-3',
      conversationId: 'conv-sara',
      senderId: 'peer-sara',
      senderName: 'سارة المنصور',
      text: 'رسالة صوتية: ملاحظات سريعة حول نسخة الأندرويد APK ومكالمات الفيديو.',
      kind: 'voice',
      voiceDurationSec: 24,
      timestamp: now - 18 * min,
      status: 'read',
    },
    {
      id: 'msg-sara-4',
      conversationId: 'conv-sara',
      senderId: 'peer-sara',
      senderName: 'سارة المنصور',
      text: 'هل أنت جاهز لمكالمة فيديو سريعة خلال خمس دقائق لمراجعة النسخ الاحتياطي السحابي؟',
      timestamp: now - 4 * min,
      status: 'delivered',
    },
    {
      id: 'msg-ahmed-1',
      conversationId: 'conv-ahmed',
      senderId: 'peer-ahmed',
      senderName: 'أحمد العتيبي',
      text: 'تحققت من مفاتيح التشفير وأرقام الأمان؛ كل المحادثات تتطابق بدقة على السحابة.',
      timestamp: now - 90 * min,
      status: 'read',
    },
    {
      id: 'msg-ahmed-2',
      conversationId: 'conv-ahmed',
      senderId: ownerId,
      senderName: SEED_USER.name,
      text: 'ممتاز يا أحمد، سأرفع نسخة احتياطية مشفرة إلى Firebase Cloud وأتحقق من استعادتها.',
      timestamp: now - 28 * min,
      status: 'read',
    },
    {
      id: 'msg-team-1',
      conversationId: 'conv-team',
      senderId: 'peer-layla',
      senderName: 'د. ليلى الحسن',
      text: 'تأكيد أمني: النسخ السحابية تستخدم PBKDF2 بـ 100 ألف دورة مع AES-256-GCM، ولا يُخزّن أي مفتاح على السحابة.',
      timestamp: now - 75 * min,
      status: 'read',
      reactions: ['🔒', '✅'],
    },
    {
      id: 'msg-team-2',
      conversationId: 'conv-team',
      senderId: 'peer-khaled',
      senderName: 'خالد الدوسري',
      text: 'عمل احترافي جداً يا فريق. ملف سير العمل لبناء تطبيق APK جاهز على GitHub.',
      timestamp: now - 52 * min,
      status: 'delivered',
    },
    {
      id: 'msg-layla-1',
      conversationId: 'conv-layla',
      senderId: 'peer-layla',
      senderName: 'د. ليلى الحسن',
      text: 'مرحباً كريم، قارنت رقم الأمان المكوّن من 60 خانة معك وهو متطابق تماماً.',
      timestamp: now - 3 * hr,
      status: 'read',
    },
    {
      id: 'msg-khaled-1',
      conversationId: 'conv-khaled',
      senderId: 'peer-khaled',
      senderName: 'خالد الدوسري',
      text: 'أرسل لي ملخص التقرير فور الانتهاء من مكالمة الفريق.',
      timestamp: now - 18 * hr,
      status: 'read',
    },
  ];

  const storedMessages: StoredMessage[] = [];
  const decryptedMessages: DecryptedMessage[] = [];

  for (const spec of specs) {
    const conv = conversations.find((c) => c.id === spec.conversationId)!;
    const key = await deriveConversationKey(conv.id, conv.peerIdentitySeed, conv.keyVersion);
    const encrypted = await encryptMessageText(spec.text, key, conv.keyVersion);
    const stored: StoredMessage = {
      id: spec.id,
      conversationId: spec.conversationId,
      senderId: spec.senderId,
      senderName: spec.senderName,
      kind: spec.kind ?? 'text',
      voiceDurationSec: spec.voiceDurationSec,
      timestamp: spec.timestamp,
      status: spec.status,
      encrypted,
      reactions: spec.reactions,
    };
    storedMessages.push(stored);
    decryptedMessages.push({ ...stored, text: spec.text });
  }

  const calls: CallRecord[] = [
    {
      id: 'call-seed-1',
      conversationId: 'conv-sara',
      contactName: 'سارة المنصور',
      contactAvatar: '/src/assets/images/avatar_sara_1797599603117.jpg',
      type: 'video',
      direction: 'incoming',
      startedAt: now - 2 * hr,
      durationSec: 492,
      encrypted: true,
    },
    {
      id: 'call-seed-2',
      conversationId: 'conv-ahmed',
      contactName: 'أحمد العتيبي',
      contactAvatar: '/src/assets/images/avatar_ahmed_1797599604161.jpg',
      type: 'voice',
      direction: 'outgoing',
      startedAt: now - 6 * hr,
      durationSec: 218,
      encrypted: true,
    },
    {
      id: 'call-seed-3',
      conversationId: 'conv-khaled',
      contactName: 'خالد الدوسري',
      contactAvatar: '/src/assets/images/avatar_khaled_1797599606443.jpg',
      type: 'voice',
      direction: 'missed',
      startedAt: now - 22 * hr,
      durationSec: 0,
      encrypted: true,
    },
  ];

  return { conversations, storedMessages, decryptedMessages, calls };
}
