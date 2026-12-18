import type {
  BackupPlaintextBundle,
  EncryptedCloudBackupPayload,
  EncryptedEnvelope,
} from '../types/chat';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function getSubtle(): SubtleCrypto {
  if (!globalThis.crypto || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  return globalThis.crypto.subtle;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function generateIdentityKeyPair(): Promise<CryptoKeyPair> {
  const subtle = getSubtle();
  return subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );
}

export async function deriveSharedSessionKey(
  localPrivateKey: CryptoKey,
  remotePublicKey: CryptoKey
): Promise<CryptoKey> {
  const subtle = getSubtle();
  return subtle.deriveKey(
    { name: 'ECDH', public: remotePublicKey },
    localPrivateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function deriveConversationKey(
  conversationId: string,
  peerIdentitySeed: string,
  keyVersion: number
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const keyMaterialRaw = textEncoder.encode(
    `tawasul-e2ee-v1:${conversationId}:${peerIdentitySeed}:rev-${keyVersion}`
  );
  const baseKey = await subtle.importKey(
    'raw',
    toArrayBuffer(keyMaterialRaw),
    { name: 'HKDF' },
    false,
    ['deriveKey']
  );
  const salt = textEncoder.encode(`tawasul-salt-${conversationId}`);
  const info = textEncoder.encode(`aes-256-gcm-session-${keyVersion}`);

  return subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toArrayBuffer(salt),
      info: toArrayBuffer(info),
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptMessageText(
  plaintext: string,
  key: CryptoKey,
  keyVersion = 1
): Promise<EncryptedEnvelope> {
  const subtle = getSubtle();
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encoded = textEncoder.encode(plaintext);

  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(encoded)
  );

  return {
    ciphertextBase64: bytesToBase64(new Uint8Array(cipherBuffer)),
    ivBase64: bytesToBase64(iv),
    algorithm: 'AES-256-GCM',
    keyVersion,
  };
}

export async function decryptMessageText(
  envelope: EncryptedEnvelope,
  key: CryptoKey
): Promise<string> {
  const subtle = getSubtle();
  const iv = base64ToBytes(envelope.ivBase64);
  const ciphertext = base64ToBytes(envelope.ciphertextBase64);

  const plainBuffer = await subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(ciphertext)
  );

  return textDecoder.decode(plainBuffer);
}

export async function sha256Hex(input: string): Promise<string> {
  const subtle = getSubtle();
  const digest = await subtle.digest('SHA-256', toArrayBuffer(textEncoder.encode(input)));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function generateSafetyNumber(
  identityA: string,
  identityB: string,
  keyVersion = 1
): Promise<string[]> {
  const sorted = [identityA, identityB].sort().join('|');
  const hash1 = await sha256Hex(`${sorted}|v${keyVersion}|part1`);
  const hash2 = await sha256Hex(`${sorted}|v${keyVersion}|part2`);
  const combinedHex = hash1 + hash2;

  const groups: string[] = [];
  for (let i = 0; i < 12; i++) {
    const slice = combinedHex.slice(i * 6, i * 6 + 6);
    const num = parseInt(slice, 16) % 100000;
    groups.push(String(num).padStart(5, '0'));
  }
  return groups;
}

export async function encryptCloudBackup(
  bundle: BackupPlaintextBundle,
  passphrase: string
): Promise<EncryptedCloudBackupPayload> {
  const trimmedPassphrase = passphrase.trim();
  if (trimmedPassphrase.length < 6) {
    throw new Error('يجب أن تتكون كلمة مرور النسخ الاحتياطي من 6 أحرف على الأقل.');
  }

  const subtle = getSubtle();
  const iterations = 100_000;
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));

  const passwordKey = await subtle.importKey(
    'raw',
    toArrayBuffer(textEncoder.encode(trimmedPassphrase)),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const aesKey = await subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );

  const serialized = JSON.stringify(bundle);
  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    aesKey,
    toArrayBuffer(textEncoder.encode(serialized))
  );

  const ciphertextBase64 = bytesToBase64(new Uint8Array(cipherBuffer));
  const checksumSha256 = await sha256Hex(ciphertextBase64);

  return {
    version: 1,
    saltBase64: bytesToBase64(salt),
    ivBase64: bytesToBase64(iv),
    ciphertextBase64,
    algorithm: 'PBKDF2-SHA256+AES-256-GCM',
    iterations,
    checksumSha256,
  };
}

export async function decryptCloudBackup(
  payload: EncryptedCloudBackupPayload,
  passphrase: string
): Promise<BackupPlaintextBundle> {
  const subtle = getSubtle();
  const expectedChecksum = await sha256Hex(payload.ciphertextBase64);
  if (expectedChecksum !== payload.checksumSha256) {
    throw new Error('تعذر التحقق من سلامة النسخة السحابية (التوقيع غير متطابق).');
  }

  const salt = base64ToBytes(payload.saltBase64);
  const iv = base64ToBytes(payload.ivBase64);
  const ciphertext = base64ToBytes(payload.ciphertextBase64);

  const passwordKey = await subtle.importKey(
    'raw',
    toArrayBuffer(textEncoder.encode(passphrase.trim())),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const aesKey = await subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: payload.iterations,
      hash: 'SHA-256',
    },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  try {
    const plainBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      aesKey,
      toArrayBuffer(ciphertext)
    );
    return JSON.parse(textDecoder.decode(plainBuffer)) as BackupPlaintextBundle;
  } catch {
    throw new Error('كلمة مرور فك التشفير غير صحيحة أو الملف تالف.');
  }
}
