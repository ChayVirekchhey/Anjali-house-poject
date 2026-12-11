import type { AttendanceItem, GradeItem, Language, StudentItem } from '../types';

export type ReportDatasetType = 'attendance' | 'grades' | 'students';
export type SheetCellValue = string | number;

export function escapeSheetCell(value: unknown): SheetCellValue {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  const str = String(value ?? '').trim();
  if (/^[=+\-@]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function columnIndexToLetter(index1Based: number): string {
  let num = Math.max(1, Math.floor(index1Based));
  let result = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    num = Math.floor((num - 1) / 26);
  }
  return result;
}

export function buildA1Range(sheetTitle: string, columnCount: number, rowCount: number): string {
  const safeTitle = `'${sheetTitle.replace(/'/g, "''")}'`;
  const endCol = columnIndexToLetter(Math.max(1, columnCount));
  const endRow = Math.max(1, Math.floor(rowCount));
  return `${safeTitle}!A1:${endCol}${endRow}`;
}

export function parseSpreadsheetIdFromInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }
  if (/^[a-zA-Z0-9-_]{16,120}$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function buildReportSheetValues(
  dataset: ReportDatasetType,
  rows: Array<StudentItem | AttendanceItem | GradeItem>,
  lang: Language
): SheetCellValue[][] {
  if (dataset === 'students') {
    const students = rows as StudentItem[];
    const headers: SheetCellValue[] =
      lang === 'km'
        ? ['លេខសម្គាល់', 'ឈ្មោះ (អង់គ្លេស)', 'ឈ្មោះ (ខ្មែរ)', 'ថ្នាក់រៀន', 'អាណាព្យាបាល', 'លេខទូរស័ព្ទ', 'ស្ថានភាព']
        : ['Student ID', 'Full Name', 'Khmer Name', 'Class', 'Guardian', 'Guardian Phone', 'Status'];
    return [
      headers,
      ...students.map((st) => [
        escapeSheetCell(st.student_code),
        escapeSheetCell(st.full_name),
        escapeSheetCell(st.full_name_km),
        escapeSheetCell(lang === 'km' && st.class_name_km ? st.class_name_km : st.class_name || '—'),
        escapeSheetCell(st.guardian_name),
        escapeSheetCell(st.guardian_phone),
        escapeSheetCell(st.status),
      ]),
    ];
  }

  if (dataset === 'grades') {
    const grades = rows as GradeItem[];
    const headers: SheetCellValue[] =
      lang === 'km'
        ? ['លេខសម្គាល់សិស្ស', 'ឈ្មោះសិស្ស', 'ថ្នាក់រៀន', 'មុខវិជ្ជា', 'ឆមាស', 'ពិន្ទុ', 'និទ្ទេស']
        : ['Student ID', 'Student Name', 'Class', 'Subject', 'Term', 'Score', 'Grade'];
    return [
      headers,
      ...grades.map((g) => [
        escapeSheetCell(g.student_code),
        escapeSheetCell(lang === 'km' && g.student_name_km ? g.student_name_km : g.student_name),
        escapeSheetCell(g.class_name),
        escapeSheetCell(lang === 'km' && g.subject_name_km ? g.subject_name_km : g.subject_name),
        escapeSheetCell(g.semester),
        escapeSheetCell(Number(g.score)),
        escapeSheetCell(g.grade_letter),
      ]),
    ];
  }

  const attendance = rows as AttendanceItem[];
  const headers: SheetCellValue[] =
    lang === 'km'
      ? ['កាលបរិច្ឆេទ', 'លេខសម្គាល់សិស្ស', 'ឈ្មោះសិស្ស', 'ថ្នាក់រៀន', 'វេន', 'ស្ថានភាព', 'កំណត់ចំណាំ']
      : ['Date', 'Student ID', 'Student Name', 'Class', 'Session', 'Status', 'Note'];
  return [
    headers,
    ...attendance.map((a) => [
      escapeSheetCell(a.attendance_date),
      escapeSheetCell(a.student_code),
      escapeSheetCell(lang === 'km' && a.student_name_km ? a.student_name_km : a.student_name),
      escapeSheetCell(a.class_name),
      escapeSheetCell(a.session),
      escapeSheetCell(a.status),
      escapeSheetCell(a.note),
    ]),
  ];
}
