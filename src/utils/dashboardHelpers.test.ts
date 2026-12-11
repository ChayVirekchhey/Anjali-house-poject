import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAttendanceBreakdown,
  filterClassesByQuery,
  getGradeTone,
  getRoleDisplayLabel,
  getUserInitials,
} from './dashboardHelpers';

test('computeAttendanceBreakdown aggregates statuses and attendance rate accurately', () => {
  const result = computeAttendanceBreakdown([
    { status: 'PRESENT' },
    { status: 'PRESENT' },
    { status: 'LATE' },
    { status: 'ABSENT' },
    { status: 'EXCUSED' },
  ]);
  assert.equal(result.total, 5);
  assert.equal(result.present, 2);
  assert.equal(result.late, 1);
  assert.equal(result.absent, 1);
  assert.equal(result.excused, 1);
  assert.equal(result.rate, 60);
});

test('computeAttendanceBreakdown returns zeros for empty records', () => {
  const empty = computeAttendanceBreakdown([]);
  assert.deepEqual(empty, {
    total: 0,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
    rate: 0,
  });
});

test('getUserInitials derives readable two-letter initials', () => {
  assert.equal(getUserInitials('Chann Sophea'), 'CS');
  assert.equal(getUserInitials('Admin'), 'AD');
  assert.equal(getUserInitials(''), 'AH');
});

test('getGradeTone categorizes academic letter grades', () => {
  assert.equal(getGradeTone('A'), 'excellent');
  assert.equal(getGradeTone('B+'), 'good');
  assert.equal(getGradeTone('C'), 'average');
  assert.equal(getGradeTone('D'), 'warning');
});

test('getRoleDisplayLabel formats bilingual role labels safely', () => {
  assert.equal(getRoleDisplayLabel('ADMIN', 'en'), 'Administrator');
  assert.equal(getRoleDisplayLabel('STAFF', 'km'), 'គ្រូបង្រៀន អញ្ជលី ហៅស៍');
  assert.equal(getRoleDisplayLabel('STUDENT', 'en'), 'Student / Guardian · Read-Only');
});

test('filterClassesByQuery matches English, Khmer, code, and teacher name', () => {
  const classes = [
    { class_code: 'ENG-1A', name: 'English Level 1', name_km: 'ភាសាអង់គ្លេស ១', teacher_name: 'Chann Sophea' },
    { class_code: 'COM-2A', name: 'Computer Lab', name_km: 'កុំព្យូទ័រ', teacher_name: 'Sok Dara' },
  ];
  assert.equal(filterClassesByQuery(classes, 'eng').length, 1);
  assert.equal(filterClassesByQuery(classes, 'Dara').length, 1);
  assert.equal(filterClassesByQuery(classes, 'កុំព្យូទ័រ').length, 1);
  assert.equal(filterClassesByQuery(classes, '').length, 2);
});
