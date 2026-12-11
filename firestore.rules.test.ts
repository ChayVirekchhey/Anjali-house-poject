import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BLUEPRINT_LIMITS,
  sanitizeId,
  validateAnnouncementDraft,
  validateStudentSyncPayload,
} from './src/utils/firebaseValidation.ts';

const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
const blueprintJson = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')) as {
  entities: Record<string, { properties: Record<string, { maxLength?: number; pattern?: string }> }>;
  firestore: Record<string, unknown>;
};

test('firestore.rules includes default-deny safety net and match blocks for all blueprint collections', () => {
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  for (const collectionPath of Object.keys(blueprintJson.firestore)) {
    const baseName = collectionPath.split('/')[1];
    assert.ok(
      rulesText.includes(`match /${baseName}/{`),
      `Expected match block for /${baseName} in firestore.rules`
    );
  }
});

test('firestore.rules enforces Eight Pillars and Dirty Dozen defenses', () => {
  // 1. Email spoofing guard requires email_verified == true
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  // 2. No blanket isSignedIn() list or read rules
  assert.doesNotMatch(rulesText, /allow\s+(read|list):\s*if\s+isSignedIn\(\)\s*;/);
  // 3. Temporal integrity uses request.time
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
  // 4. ID path hardening helper present
  assert.match(rulesText, /function isValidId\(id\)/);
  // 5. Shadow-field and partial-update guards present
  assert.match(rulesText, /keys\(\)\.hasOnly\(/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);
  // 6. Students & announcements strictly block self-privilege escalation
  assert.match(rulesText, /incoming\(\)\.role == 'STUDENT'/);
  assert.match(rulesText, /incoming\(\)\.role == existing\(\)\.role/);
});

test('blueprint validation synchronicity enforces volumetric bounds and regex patterns', () => {
  assert.equal(BLUEPRINT_LIMITS.announcementTitleMax, blueprintJson.entities.Announcement.properties.title.maxLength);
  assert.equal(BLUEPRINT_LIMITS.announcementBodyMax, blueprintJson.entities.Announcement.properties.body.maxLength);

  // Oversized title rejected
  assert.equal(
    validateAnnouncementDraft({
      title: 'A'.repeat(181),
      body: 'Valid announcement body',
      category: 'Campus',
    }).valid,
    false
  );

  // Valid announcement passes
  assert.equal(
    validateAnnouncementDraft({
      title: 'School Term Opening',
      body: 'Welcome back to Anjali House in Siem Reap!',
      category: 'Campus',
    }).valid,
    true
  );

  // Dirty payload with invalid ID rejected
  assert.equal(
    validateStudentSyncPayload({
      studentCode: 'bad id!@#',
      fullName: 'Sokha Chan',
      gender: 'Female',
      classId: '1',
      className: 'English Level 1',
      registrationStatus: 'APPROVED',
      status: 'ACTIVE',
      createdBy: 'uid_123',
    }).valid,
    false
  );

  assert.equal(sanitizeId('stu$123/abc'), 'stu-123-abc');
});
