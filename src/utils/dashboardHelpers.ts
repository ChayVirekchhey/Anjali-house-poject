import type { Language, UserRole } from '../types';

export interface AttendanceStatusCounts {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  rate: number;
}

export function computeAttendanceBreakdown(
  records: ReadonlyArray<{ status: string }>
): AttendanceStatusCounts {
  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;

  for (const row of records) {
    const status = String(row.status || '').toUpperCase();
    if (status === 'PRESENT') present += 1;
    else if (status === 'ABSENT') absent += 1;
    else if (status === 'LATE') late += 1;
    else if (status === 'EXCUSED') excused += 1;
  }

  const total = records.length;
  const attended = present + late;
  const rate = total > 0 ? Math.round((attended / total) * 1000) / 10 : 0;

  return { total, present, absent, late, excused, rate };
}

export function getUserInitials(name?: string | null): string {
  const cleaned = String(name || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!cleaned) return 'AH';
  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function getGradeTone(gradeLetter?: string | null): 'excellent' | 'good' | 'average' | 'warning' {
  const letter = String(gradeLetter || '').trim().toUpperCase();
  if (letter.startsWith('A')) return 'excellent';
  if (letter.startsWith('B')) return 'good';
  if (letter.startsWith('C')) return 'average';
  return 'warning';
}

export function getRoleDisplayLabel(role: UserRole | undefined, lang: Language): string {
  if (role === 'ADMIN') {
    return lang === 'km' ? 'អ្នកគ្រប់គ្រងប្រព័ន្ធ' : 'Administrator';
  }
  if (role === 'STAFF') {
    return lang === 'km' ? 'គ្រូបង្រៀន អញ្ជលី ហៅស៍' : 'Anjali House Teacher';
  }
  return lang === 'km' ? 'សិស្ស / អាណាព្យាបាល (មើលតែប៉ុណ្ណោះ)' : 'Student / Guardian · Read-Only';
}

export function filterClassesByQuery<
  T extends { class_code: string; name: string; name_km?: string | null; teacher_name?: string | null }
>(classes: ReadonlyArray<T>, query: string): T[] {
  const raw = query.trim();
  if (!raw) return [...classes];
  const lower = raw.toLowerCase();
  return classes.filter(
    (cls) =>
      cls.name.toLowerCase().includes(lower) ||
      (cls.name_km || '').includes(raw) ||
      cls.class_code.toLowerCase().includes(lower) ||
      (cls.teacher_name || '').toLowerCase().includes(lower)
  );
}
