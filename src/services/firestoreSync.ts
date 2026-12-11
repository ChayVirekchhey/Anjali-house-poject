import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { Language, UserRole } from '../types';
import { BLUEPRINT_LIMITS, sanitizeId, sanitizeText, validateAnnouncementDraft } from '../utils/firebaseValidation';

const BOOTSTRAP_ADMIN_EMAIL = 'chayvirekchhey18@gmail.com';

export interface FirestoreAnnouncement {
  id: string;
  title: string;
  titleKm: string;
  body: string;
  bodyKm: string;
  category: string;
  isPublished: boolean;
  authorUid: string;
  authorName: string;
  createdAtMs: number;
}

export async function syncUserProfileToFirestore(params: {
  displayName: string;
  displayNameKm?: string;
  preferredLang: Language;
  phone?: string;
}): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified || !fbUser.email) return;

  const uid = sanitizeId(fbUser.uid);
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    const isBootstrap = fbUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;

    if (!snap.exists()) {
      const assignedRole: UserRole = isBootstrap ? 'ADMIN' : 'STUDENT';
      await setDoc(userRef, {
        uid,
        email: sanitizeText(fbUser.email, BLUEPRINT_LIMITS.emailMax),
        displayName: sanitizeText(params.displayName || fbUser.displayName || 'Anjali User', BLUEPRINT_LIMITS.displayNameMax),
        displayNameKm: sanitizeText(params.displayNameKm || '', BLUEPRINT_LIMITS.displayNameMax),
        role: assignedRole,
        preferredLang: params.preferredLang === 'en' ? 'en' : 'km',
        phone: sanitizeText(params.phone || '', BLUEPRINT_LIMITS.phoneMax),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (isBootstrap) {
        const adminRef = doc(db, 'admins', uid);
        await setDoc(adminRef, {
          uid,
          email: sanitizeText(fbUser.email, BLUEPRINT_LIMITS.emailMax),
          grantedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await updateDoc(userRef, {
        displayName: sanitizeText(params.displayName || fbUser.displayName || 'Anjali User', BLUEPRINT_LIMITS.displayNameMax),
        displayNameKm: sanitizeText(params.displayNameKm || '', BLUEPRINT_LIMITS.displayNameMax),
        preferredLang: params.preferredLang === 'en' ? 'en' : 'km',
        phone: sanitizeText(params.phone || '', BLUEPRINT_LIMITS.phoneMax),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function publishAnnouncementToFirestore(input: {
  title: string;
  titleKm?: string;
  body: string;
  bodyKm?: string;
  category: string;
  authorName: string;
}): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const check = validateAnnouncementDraft(input);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid announcement');
  }

  const docId = sanitizeId(`ann-${Date.now()}`);
  const path = `announcements/${docId}`;
  try {
    await setDoc(doc(db, 'announcements', docId), {
      title: sanitizeText(input.title, BLUEPRINT_LIMITS.announcementTitleMax),
      titleKm: sanitizeText(input.titleKm || input.title, BLUEPRINT_LIMITS.announcementTitleMax),
      body: sanitizeText(input.body, BLUEPRINT_LIMITS.announcementBodyMax),
      bodyKm: sanitizeText(input.bodyKm || input.body, BLUEPRINT_LIMITS.announcementBodyMax),
      category: sanitizeText(input.category || 'Campus Update', BLUEPRINT_LIMITS.announcementCategoryMax),
      isPublished: true,
      authorUid: sanitizeId(fbUser.uid),
      authorName: sanitizeText(input.authorName || fbUser.displayName || 'Staff', BLUEPRINT_LIMITS.displayNameMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncAttendanceSnapshotToFirestore(input: {
  classId: number | string;
  className: string;
  attendanceDate: string;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
}): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const classIdStr = sanitizeId(String(input.classId), BLUEPRINT_LIMITS.classIdMax);
  const dateStr = input.attendanceDate.slice(0, 10);
  if (!BLUEPRINT_LIMITS.datePattern.test(dateStr)) return;

  const totalCount = input.presentCount + input.absentCount + input.lateCount + input.excusedCount;
  const rate = totalCount > 0 ? Math.round(((input.presentCount + input.lateCount) / totalCount) * 1000) / 10 : 0;
  const snapId = sanitizeId(`${classIdStr}_${dateStr}`);
  const path = `attendance_snapshots/${snapId}`;
  const ref = doc(db, 'attendance_snapshots', snapId);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        classId: classIdStr,
        className: sanitizeText(input.className, BLUEPRINT_LIMITS.classNameMax),
        attendanceDate: dateStr,
        presentCount: input.presentCount,
        absentCount: input.absentCount,
        lateCount: input.lateCount,
        excusedCount: input.excusedCount,
        totalCount,
        rate,
        isSchoolVisible: true,
        recordedByUid: sanitizeId(fbUser.uid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        className: sanitizeText(input.className, BLUEPRINT_LIMITS.classNameMax),
        presentCount: input.presentCount,
        absentCount: input.absentCount,
        lateCount: input.lateCount,
        excusedCount: input.excusedCount,
        totalCount,
        rate,
        isSchoolVisible: true,
        recordedByUid: sanitizeId(fbUser.uid),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribePublishedAnnouncements(
  onItems: (items: FirestoreAnnouncement[]) => void,
  onPermissionError?: (err: unknown) => void
): Unsubscribe {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    return () => undefined;
  }

  const collectionPath = 'announcements';
  const q = query(collection(db, collectionPath), where('isPublished', '==', true), limit(20));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: FirestoreAnnouncement[] = snapshot.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt as { toMillis?: () => number } | undefined;
        return {
          id: d.id,
          title: String(data.title || ''),
          titleKm: String(data.titleKm || ''),
          body: String(data.body || ''),
          bodyKm: String(data.bodyKm || ''),
          category: String(data.category || 'Campus Update'),
          isPublished: Boolean(data.isPublished),
          authorUid: String(data.authorUid || ''),
          authorName: String(data.authorName || ''),
          createdAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0,
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onItems(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      } catch (wrapped) {
        if (onPermissionError) {
          onPermissionError(wrapped);
        }
      }
    }
  );
}
