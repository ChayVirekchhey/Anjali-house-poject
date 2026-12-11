// Synchronized strictly with firebase-blueprint.json constraints

export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  emailPattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  datePattern: /^\d{4}-\d{2}-\d{2}$/,
  uidMax: 128,
  emailMax: 160,
  displayNameMax: 120,
  phoneMax: 40,
  studentCodeMax: 32,
  classIdMax: 64,
  classNameMax: 120,
  announcementTitleMax: 180,
  announcementBodyMax: 2000,
  announcementCategoryMax: 60,
} as const;

export function sanitizeId(raw: string, maxLen: number = BLUEPRINT_LIMITS.uidMax): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, maxLen);
}

export function sanitizeText(raw: string, maxLen: number): string {
  return raw.trim().slice(0, maxLen);
}

export function validateAnnouncementDraft(input: {
  title: string;
  titleKm?: string;
  body: string;
  bodyKm?: string;
  category: string;
}): { valid: boolean; error?: string } {
  const title = input.title.trim();
  const body = input.body.trim();
  const category = input.category.trim();
  const titleKm = (input.titleKm || '').trim();
  const bodyKm = (input.bodyKm || '').trim();
  if (title.length < 2 || title.length > BLUEPRINT_LIMITS.announcementTitleMax) {
    return { valid: false, error: 'Announcement title must be between 2 and 180 characters.' };
  }
  if (titleKm.length > BLUEPRINT_LIMITS.announcementTitleMax) {
    return { valid: false, error: 'Khmer announcement title must be 180 characters or fewer.' };
  }
  if (body.length < 2 || body.length > BLUEPRINT_LIMITS.announcementBodyMax) {
    return { valid: false, error: 'Announcement body must be between 2 and 2000 characters.' };
  }
  if (bodyKm.length > BLUEPRINT_LIMITS.announcementBodyMax) {
    return { valid: false, error: 'Khmer announcement body must be 2000 characters or fewer.' };
  }
  if (category.length < 2 || category.length > BLUEPRINT_LIMITS.announcementCategoryMax) {
    return { valid: false, error: 'Announcement category must be between 2 and 60 characters.' };
  }
  return { valid: true };
}

export function validateStudentSyncPayload(input: {
  studentCode: string;
  fullName: string;
  fullNameKm?: string;
  gender: string;
  classId: string;
  className: string;
  guardianUid?: string;
  registrationStatus: string;
  status: string;
  createdBy: string;
}): { valid: boolean; error?: string } {
  if (
    input.studentCode.length < 2 ||
    input.studentCode.length > BLUEPRINT_LIMITS.studentCodeMax ||
    !BLUEPRINT_LIMITS.idPattern.test(input.studentCode)
  ) {
    return { valid: false, error: 'Invalid studentCode.' };
  }
  if (input.fullName.trim().length < 2 || input.fullName.trim().length > BLUEPRINT_LIMITS.displayNameMax) {
    return { valid: false, error: 'Invalid fullName.' };
  }
  if (!['Male', 'Female', 'Other'].includes(input.gender)) {
    return { valid: false, error: 'Invalid gender.' };
  }
  if (!input.classId || input.classId.length > BLUEPRINT_LIMITS.classIdMax || !BLUEPRINT_LIMITS.idPattern.test(input.classId)) {
    return { valid: false, error: 'Invalid classId.' };
  }
  if (!input.className.trim() || input.className.trim().length > BLUEPRINT_LIMITS.classNameMax) {
    return { valid: false, error: 'Invalid className.' };
  }
  if (input.guardianUid && (input.guardianUid.length > BLUEPRINT_LIMITS.uidMax || !BLUEPRINT_LIMITS.idPattern.test(input.guardianUid))) {
    return { valid: false, error: 'Invalid guardianUid.' };
  }
  if (!['PENDING', 'APPROVED', 'REJECTED'].includes(input.registrationStatus)) {
    return { valid: false, error: 'Invalid registrationStatus.' };
  }
  if (!['ACTIVE', 'INACTIVE', 'GRADUATED', 'TRANSFERRED'].includes(input.status)) {
    return { valid: false, error: 'Invalid status.' };
  }
  if (!input.createdBy || input.createdBy.length > BLUEPRINT_LIMITS.uidMax || !BLUEPRINT_LIMITS.idPattern.test(input.createdBy)) {
    return { valid: false, error: 'Invalid createdBy.' };
  }
  return { valid: true };
}
