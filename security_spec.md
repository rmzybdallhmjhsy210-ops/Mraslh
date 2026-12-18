# Security Specification (Firestore Rules)

## 1. Data Invariants
1. Every document under `/users/{userId}/...` belongs strictly to `request.auth.uid == userId` with verified email (`request.auth.token.email_verified == true`), preventing any cross-user PII or message reading/writing.
2. Every message under `/users/{userId}/conversations/{conversationId}/messages/{messageId}` requires the parent conversation document to exist (`exists(...)`), preventing orphaned writes, and only accepts AES-256-GCM ciphertext (`ciphertextBase64`, `ivBase64`), never plaintext.
3. Cloud backups under `/users/{userId}/backups/{backupId}` enforce `algorithm == 'PBKDF2-SHA256+AES-256-GCM'`, valid SHA-256 checksum length, and bounded ciphertext size.
4. `createdAt` and `updatedAt` timestamps must strictly equal `request.time` on creation and update.
5. `callRooms/{roomId}` locks updates once `status == 'ended'` (Terminal State Locking).

## 2. The "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read of `/users/user1`.
2. Unverified email (`email_verified: false`) attempting to create `/users/user1`.
3. Cross-user write: `user2` attempting to create `/users/user1/conversations/conv1`.
4. Ghost field injection ("Shadow Update") adding `isAdmin: true` on `/users/user1`.
5. Oversized ID injection (>128 chars) or invalid characters (`../bad`) in `conversationId`.
6. Client-spoofed `ownerUid` (`ownerUid: 'someone-else'`) in a conversation document.
7. Orphaned message creation where parent `/users/user1/conversations/missing` does not exist.
8. Plaintext injection or invalid algorithm (`algorithm: 'NONE'`) in `EncryptedMessage`.
9. Unbounded `reactions` array (> 6 items) or non-string first element in `EncryptedMessage`.
10. Client-forged `createdAt` timestamp not equal to `request.time`.
11. Mutating `ownerUid` or `createdAt` during an update on `/users/user1/conversations/conv1`.
12. Updating a `callRooms/{roomId}` document after `status` has reached `'ended'`.
