import assert from 'node:assert/strict';
import test from 'node:test';
import type { StudentItem } from '../types.ts';
import { filterStudentsList, paginateList, sortStudentsList } from './studentsTable.ts';

const SAMPLE_STUDENTS: StudentItem[] = [
  {
    id: 1,
    student_code: '50002',
    full_name: 'Chea Dara',
    full_name_km: 'ជា តារា',
    date_of_birth: '2014-03-10',
    gender: 'Male',
    photo_url: '',
    class_id: 2,
    class_name: 'Computer Class 2A',
    class_name_km: 'ថ្នាក់កុំព្យូទ័រ ២A',
    guardian_name: 'Chea Sok',
    guardian_phone: '+855 12 111 222',
    address: 'Siem Reap',
    enrollment_date: '2026-01-15',
    registration_status: 'PENDING',
    status: 'ACTIVE',
    notes: '',
  },
  {
    id: 2,
    student_code: '50001',
    full_name: 'Aun Bopha',
    full_name_km: 'អ៊ុន បុប្ផា',
    date_of_birth: '2015-05-20',
    gender: 'Female',
    photo_url: '',
    class_id: 1,
    class_name: 'English Class 1A',
    class_name_km: 'ថ្នាក់អង់គ្លេស ១A',
    guardian_name: 'Aun Mom',
    guardian_phone: '+855 12 333 444',
    address: 'Siem Reap',
    enrollment_date: '2026-02-01',
    registration_status: 'APPROVED',
    status: 'ACTIVE',
    notes: '',
  },
];

test('filterStudentsList filters by gender, class, registration status, and query', () => {
  assert.equal(filterStudentsList(SAMPLE_STUDENTS, { gender: 'Female' }).length, 1);
  assert.equal(filterStudentsList(SAMPLE_STUDENTS, { regStatus: 'PENDING' }).length, 1);
  assert.equal(filterStudentsList(SAMPLE_STUDENTS, { search: 'bopha' })[0]?.student_code, '50001');
  assert.equal(filterStudentsList(SAMPLE_STUDENTS, { classId: '2' })[0]?.student_code, '50002');
});

test('sortStudentsList sorts ascending and descending by field', () => {
  const byCodeAsc = sortStudentsList(SAMPLE_STUDENTS, 'student_code', 'asc');
  assert.equal(byCodeAsc[0]?.student_code, '50001');
  const byDateDesc = sortStudentsList(SAMPLE_STUDENTS, 'enrollment_date', 'desc');
  assert.equal(byDateDesc[0]?.enrollment_date, '2026-02-01');
});

test('paginateList slices cleanly and clamps out-of-range pages', () => {
  const page1 = paginateList([1, 2, 3, 4, 5], 1, 2);
  assert.deepEqual(page1.pageItems, [1, 2]);
  assert.equal(page1.totalPages, 3);
  const clamped = paginateList([1, 2, 3, 4, 5], 99, 2);
  assert.equal(clamped.safePage, 3);
  assert.deepEqual(clamped.pageItems, [5]);
});
