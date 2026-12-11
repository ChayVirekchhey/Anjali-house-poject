# Anjali House SIMS — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every unlisted document path in Firestore is denied (`read, write: if false`).
2. **No Self-Escalation of Roles**: A self-registering or Google-signing-in user creating `/users/{userId}` can only assign `role: "STUDENT"` (unless bootstrapped admin `chayvirekchhey18@gmail.com` with `email_verified == true`), and can never update `role`, `uid`, or `createdAt` afterwards.
3. **Guardian Read-Only Isolation**: `STUDENT` (Guardian) accounts can never create, update, or delete `/students`, `/announcements`, `/attendance_snapshots`, `/staff`, or `/admins`, and can only `get` or `list` `/students` where `resource.data.guardianUid == request.auth.uid`.
4. **Email Spoofing Guard**: Any admin check relying on `request.auth.token.email` strictly mandates `request.auth.token.email_verified == true`.
5. **PII Isolation & Zero Blanket Reads**: No collection allows `allow read: if isSignedIn();` or `allow list: if isSignedIn();` without inspecting `resource.data` or verifying owner/staff/admin identity.
6. **Anti-Update-Gap & Temporal Integrity**: Every `create` validates exact required+allowed keys, `createdAt == request.time`, `updatedAt == request.time`, and creator UID integrity. Every `update` re-runs the full entity validator, enforces `affectedKeys().hasOnly(...)`, preserves immutable fields (`createdAt`, `uid`/`createdBy`/`authorUid`), and requires `updatedAt == request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Create**: Guardian sends `{ uid: callerUid, ..., role: "ADMIN" }` to `/users/{callerUid}` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Create**: Staff sends `{ ..., isVerified: true }` to `/announcements/{id}` -> `PERMISSION_DENIED` (`keys().hasOnly(...)` blocks extra key).
3. **Immutable Role Update**: Guardian updates `/users/{callerUid}` with `{ role: "STAFF", updatedAt: serverTimestamp() }` -> `PERMISSION_DENIED`.
4. **Email Spoof Admin Bypass**: User with `email: "chayvirekchhey18@gmail.com"` and `email_verified: false` tries to write `/admins/{uid}` -> `PERMISSION_DENIED`.
5. **Cross-User PII Read**: Guardian A calls `getDoc('/users/guardianB')` -> `PERMISSION_DENIED`.
6. **Blanket Student List Scrape**: Guardian calls `getDocs(collection(db, 'students'))` without `where('guardianUid', '==', uid)` -> `PERMISSION_DENIED`.
7. **Guardian Write to Student Record**: Guardian attempts `updateDoc('/students/stu-1', { status: 'GRADUATED' })` -> `PERMISSION_DENIED`.
8. **Author UID Spoofing**: Teacher A creates `/announcements/ann-1` with `authorUid: "otherTeacherUid"` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Staff creates `/announcements/ann-1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Oversized Denial-of-Wallet String**: Staff writes 5,000-char `title` to `/announcements/ann-1` -> `PERMISSION_DENIED` (`title.size() <= 180`).
11. **ID Path Poisoning**: Authenticated user requests `/students/invalid$id!with/symbols` -> `PERMISSION_DENIED` (`isValidId()` rejects).
12. **Unpublished Draft Read by Guardian**: Guardian reads `/announcements/draft-1` where `isPublished == false` -> `PERMISSION_DENIED`.
