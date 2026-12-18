import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');

test('firestore.rules enforces all Eight Pillars and covers every blueprint collection', () => {
  const rules = fs.readFileSync(rulesPath, 'utf-8');

  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /function isValidId\(id\)/);
  assert.match(rules, /match \/users\/\{userId\}/);
  assert.match(rules, /match \/conversations\/\{conversationId\}/);
  assert.match(rules, /match \/messages\/\{messageId\}/);
  assert.match(rules, /match \/calls\/\{callId\}/);
  assert.match(rules, /match \/backups\/\{backupId\}/);
  assert.match(rules, /match \/callRooms\/\{roomId\}/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly/);
  assert.match(rules, /existing\(\)\.status != 'ended'/);
});
