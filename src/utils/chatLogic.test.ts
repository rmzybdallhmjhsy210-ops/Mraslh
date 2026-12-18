import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterConversations,
  formatBytes,
  formatCallDuration,
  upsertMessageIdempotent,
  validateSafeImageUrl,
} from './chatLogic';
import type { Conversation } from '../types/chat';

const sampleConversations: Conversation[] = [
  {
    id: 'c1',
    name: 'سارة المنصور',
    about: 'مصممة منتجات',
    isGroup: false,
    online: true,
    lastSeenText: 'متصل الآن',
    unreadCount: 2,
    pinned: true,
    keyVersion: 1,
    verified: true,
    peerIdentitySeed: 'seed-1',
    updatedAt: 1000,
  },
  {
    id: 'c2',
    name: 'فريق التطوير',
    about: 'مجموعة العمل',
    isGroup: true,
    online: true,
    lastSeenText: '4 أعضاء متصلون',
    unreadCount: 0,
    pinned: false,
    keyVersion: 1,
    verified: false,
    peerIdentitySeed: 'seed-2',
    updatedAt: 3000,
  },
  {
    id: 'c3',
    name: 'أحمد العتيبي',
    about: 'مهندس برمجيات',
    isGroup: false,
    online: false,
    lastSeenText: 'آخر ظهور اليوم 10:15 ص',
    unreadCount: 1,
    pinned: false,
    keyVersion: 1,
    verified: true,
    peerIdentitySeed: 'seed-3',
    updatedAt: 2000,
  },
];

test('filterConversations respects pinned ordering, unread/groups tabs, and Arabic query', () => {
  const all = filterConversations(sampleConversations, 'all', '');
  assert.deepEqual(
    all.map((c) => c.id),
    ['c1', 'c2', 'c3']
  );

  const unread = filterConversations(sampleConversations, 'unread', '');
  assert.deepEqual(
    unread.map((c) => c.id),
    ['c1', 'c3']
  );

  const groups = filterConversations(sampleConversations, 'groups', '');
  assert.deepEqual(
    groups.map((c) => c.id),
    ['c2']
  );

  const search = filterConversations(sampleConversations, 'all', 'أحمد');
  assert.deepEqual(
    search.map((c) => c.id),
    ['c3']
  );
});

test('upsertMessageIdempotent prevents duplicates and maintains chronological order', () => {
  const initial = [
    { id: 'm1', timestamp: 100, text: 'أولاً' },
    { id: 'm2', timestamp: 200, text: 'ثانياً' },
  ];

  const afterDup = upsertMessageIdempotent(initial, {
    id: 'm2',
    timestamp: 200,
    text: 'ثانياً محدث',
  });
  assert.equal(afterDup.length, 2);
  assert.equal(afterDup[1].text, 'ثانياً محدث');

  const afterInsert = upsertMessageIdempotent(afterDup, {
    id: 'm0',
    timestamp: 50,
    text: 'قبل الأول',
  });
  assert.deepEqual(
    afterInsert.map((m) => m.id),
    ['m0', 'm1', 'm2']
  );
});

test('formatCallDuration and formatBytes format accurately', () => {
  assert.equal(formatCallDuration(0), '00:00');
  assert.equal(formatCallDuration(65), '01:05');
  assert.equal(formatCallDuration(3661), '01:01:01');
  assert.equal(formatBytes(512), '512 بايت');
  assert.equal(formatBytes(2048), '2.0 ك.ب');
});

test('validateSafeImageUrl allows safe assets and raster data URLs while blocking XSS vectors', () => {
  assert.ok(validateSafeImageUrl('/src/assets/images/avatar_sara_1797599603117.jpg'));
  assert.ok(validateSafeImageUrl('data:image/png;base64,iVBORw0KGgo='));
  assert.equal(validateSafeImageUrl('javascript:alert(1)'), undefined);
  assert.equal(validateSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), undefined);
  assert.equal(validateSafeImageUrl('https://evil.example/img.png'), undefined);
});
