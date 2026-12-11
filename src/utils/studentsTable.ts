import type { StudentItem } from '../types';

export type StudentSortField =
  | 'student_code'
  | 'full_name'
  | 'gender'
  | 'class_name'
  | 'enrollment_date'
  | 'registration_status';

export type SortDirection = 'asc' | 'desc';

export interface StudentTableFilter {
  search?: string;
  classId?: string;
  regStatus?: string;
  gender?: string;
}

export function filterStudentsList(
  items: StudentItem[],
  filter: StudentTableFilter
): StudentItem[] {
  const q = (filter.search || '').trim().toLowerCase();
  const classIdNum = filter.classId ? Number(filter.classId) : null;
  const reg = (filter.regStatus || '').trim();
  const gender = (filter.gender || '').trim();

  return items.filter((s) => {
    if (classIdNum && s.class_id !== classIdNum) return false;
    if (reg && s.registration_status !== reg) return false;
    if (gender && s.gender !== gender) return false;
    if (q) {
      const hay = [
        s.student_code,
        s.full_name,
        s.full_name_km,
        s.guardian_name,
        s.class_name || '',
        s.class_name_km || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function sortStudentsList(
  items: StudentItem[],
  field: StudentSortField,
  direction: SortDirection
): StudentItem[] {
  const mult = direction === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    let va = '';
    let vb = '';
    switch (field) {
      case 'student_code':
        va = a.student_code || '';
        vb = b.student_code || '';
        break;
      case 'full_name':
        va = (a.full_name || '').toLowerCase();
        vb = (b.full_name || '').toLowerCase();
        break;
      case 'gender':
        va = (a.gender || '').toLowerCase();
        vb = (b.gender || '').toLowerCase();
        break;
      case 'class_name':
        va = (a.class_name || 'zzz').toLowerCase();
        vb = (b.class_name || 'zzz').toLowerCase();
        break;
      case 'enrollment_date':
        va = a.enrollment_date || '';
        vb = b.enrollment_date || '';
        break;
      case 'registration_status':
        va = a.registration_status || '';
        vb = b.registration_status || '';
        break;
    }
    return va.localeCompare(vb, undefined, { numeric: true }) * mult;
  });
}

export function paginateList<T>(
  items: T[],
  page: number,
  pageSize: number
): {
  pageItems: T[];
  total: number;
  totalPages: number;
  safePage: number;
  startIndex: number;
  endIndex: number;
} {
  const safeSize = Math.max(1, pageSize);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = total === 0 ? 0 : (safePage - 1) * safeSize;
  const endIndex = Math.min(startIndex + safeSize, total);
  return {
    pageItems: items.slice(startIndex, endIndex),
    total,
    totalPages,
    safePage,
    startIndex,
    endIndex,
  };
}
