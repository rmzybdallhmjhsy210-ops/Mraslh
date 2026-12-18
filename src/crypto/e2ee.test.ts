import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptCloudBackup,
  decryptMessageText,
  deriveConversationKey,
  deriveSharedSessionKey,
  encryptCloudBackup,
  encryptMessageText,
  generateIdentityKeyPair,
  generateSafetyNumber,
} from './e2ee';
import type { BackupPlaintextBundle } from '../types/chat';

test('ECDH P-256 peers derive identical AES-256-GCM key and exchange Arabic UTF-8 ciphertext', async () => {
  const alice = await generateIdentityKeyPair();
  const bob = await generateIdentityKeyPair();

  const aliceShared = await deriveSharedSessionKey(alice.privateKey, bob.publicKey);
  const bobShared = await deriveSharedSessionKey(bob.privateKey, alice.publicKey);

  const plaintext = 'مرحباً أحمد! هذا نص مشفر تماماً بين الطرفين 🔒✨';
  const envelope = await encryptMessageText(plaintext, aliceShared, 1);

  assert.equal(envelope.algorithm, 'AES-256-GCM');
  assert.notEqual(envelope.ciphertextBase64, plaintext);

  const decrypted = await decryptMessageText(envelope, bobShared);
  assert.equal(decrypted, plaintext);
});

test('AES-256-GCM rejects tampered ciphertext', async () => {
  const key = await deriveConversationKey('conv-sara', 'seed-sara', 1);
  const envelope = await encryptMessageText('رسالة سرية للغاية', key, 1);

  const tampered = {
    ...envelope,
    ciphertextBase64:
      envelope.ciphertextBase64.slice(0, -4) +
      (envelope.ciphertextBase64.endsWith('AAAA') ? 'BBBB' : 'AAAA'),
  };

  await assert.rejects(async () => {
    await decryptMessageText(tampered, key);
  });
});

test('Safety numbers are 12x5 deterministic symmetric digits', async () => {
  const aToB = await generateSafetyNumber('user-me', 'peer-sara', 2);
  const bToA = await generateSafetyNumber('peer-sara', 'user-me', 2);

  assert.equal(aToB.length, 12);
  assert.deepEqual(aToB, bToA);
  for (const block of aToB) {
    assert.match(block, /^\d{5}$/);
  }
});

test('Cloud backup PBKDF2 + AES-256-GCM encrypts, verifies checksum, and rejects wrong passphrase', async () => {
  const bundle: BackupPlaintextBundle = {
    exportedAt: 1730000000000,
    appVersion: '1.0.0',
    user: {
      id: 'user-me',
      name: 'كريم المنصوري',
      phone: '+966 55 123 4567',
      about: 'متاح',
      avatarUrl: '/src/assets/images/avatar_user_me_1797599605366.jpg',
    },
    conversations: [],
    messages: [],
    calls: [],
  };

  const encrypted = await encryptCloudBackup(bundle, 'S3cureArabicPass!2026');
  assert.equal(encrypted.algorithm, 'PBKDF2-SHA256+AES-256-GCM');
  assert.equal(encrypted.iterations, 100_000);

  const restored = await decryptCloudBackup(encrypted, 'S3cureArabicPass!2026');
  assert.deepEqual(restored, bundle);

  await assert.rejects(async () => {
    await decryptCloudBackup(encrypted, 'WrongPassphrase123');
  });
});
