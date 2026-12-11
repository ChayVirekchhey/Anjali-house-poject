import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildA1Range,
  buildReportSheetValues,
  columnIndexToLetter,
  escapeSheetCell,
  parseSpreadsheetIdFromInput,
} from './sheetsHelpers';

test('neutralizes leading formula characters while keeping numbers numeric', () => {
  assert.equal(escapeSheetCell(92.5), 92.5);
  assert.equal(escapeSheetCell('=CMD()'), "'=CMD()");
  assert.equal(escapeSheetCell('+123'), "'+123");
  assert.equal(escapeSheetCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(escapeSheetCell('Sokha Chan'), 'Sokha Chan');
});

test('formats A1 ranges with escaped sheet titles and proper column letters', () => {
  assert.equal(columnIndexToLetter(1), 'A');
  assert.equal(columnIndexToLetter(7), 'G');
  assert.equal(columnIndexToLetter(27), 'AA');
  assert.equal(buildA1Range('Anjali Students 2026', 7, 12), "'Anjali Students 2026'!A1:G12");
  assert.equal(buildA1Range("Teacher's Sheet", 4, 3), "'Teacher''s Sheet'!A1:D3");
});

test('extracts spreadsheet IDs from full Google Sheets URLs and raw IDs', () => {
  assert.equal(
    parseSpreadsheetIdFromInput('https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    parseSpreadsheetIdFromInput('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(parseSpreadsheetIdFromInput('invalid short'), '');
});

test('builds bilingual Google Sheets rows for students and grades datasets', () => {
  const rows = buildReportSheetValues(
    'grades',
    [
      {
        id: 1,
        student_id: 10,
        student_code: 'AH-001',
        student_name: 'Sophea Sok',
        student_name_km: 'សុភា សុខ',
        class_id: 1,
        class_name: 'English Level A',
        subject_id: 1,
        subject_name: 'English',
        subject_name_km: 'ភាសាអង់គ្លេស',
        academic_year: '2026',
        semester: 'SEMESTER_1',
        score: 88,
        grade_letter: 'A',
        remarks: 'Good',
      },
    ],
    'km'
  );
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], ['លេខសម្គាល់សិស្ស', 'ឈ្មោះសិស្ស', 'ថ្នាក់រៀន', 'មុខវិជ្ជា', 'ឆមាស', 'ពិន្ទុ', 'និទ្ទេស']);
  assert.equal(rows[1][1], 'សុភា សុខ');
  assert.equal(rows[1][5], 88);
});
