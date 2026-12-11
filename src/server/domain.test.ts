import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { getDb } from './db.ts';
import {
  validateStudentInput,
  validateEventSchedule,
  calculateGradeLetter,
  calculateAttendanceRate,
  executeClassTransferTransaction,
  recordAttendanceBatch,
  processDueEventReminders,
  computeRemindAt,
} from './domain.ts';
import { createApp } from './app.ts';

test('validateStudentInput validates required fields and rejects malformed input', () => {
  const valid = validateStudentInput({
    full_name: 'Sann Sokha',
    date_of_birth: '2014-05-12',
    gender: 'Female',
    guardian_name: 'Sann Dara',
    guardian_phone: '+855 12 400 100',
    address: 'Wat Bo, Siem Reap',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.errors.length, 0);

  const invalid = validateStudentInput({
    full_name: 'A',
    date_of_birth: '12/05/2014',
    gender: 'Unknown',
    guardian_name: '',
    guardian_phone: 'abc',
    address: '',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.length >= 4);
});

test('calculateGradeLetter and calculateAttendanceRate return accurate values', () => {
  assert.equal(calculateGradeLetter(95), 'A');
  assert.equal(calculateGradeLetter(86), 'B+');
  assert.equal(calculateGradeLetter(80), 'B');
  assert.equal(calculateGradeLetter(75), 'C+');
  assert.equal(calculateGradeLetter(70), 'C');
  assert.equal(calculateGradeLetter(62), 'D');
  assert.equal(calculateGradeLetter(45), 'F');

  assert.equal(calculateAttendanceRate([]), 0);
  assert.equal(
    calculateAttendanceRate([{ status: 'PRESENT' }, { status: 'LATE' }, { status: 'ABSENT' }, { status: 'EXCUSED' }]),
    50
  );
});

test('validateEventSchedule enforces chronological dates and times', () => {
  assert.equal(validateEventSchedule('2026-12-10', '2026-12-10', '09:00', '11:00').valid, true);
  assert.equal(validateEventSchedule('2026-12-12', '2026-12-10', '09:00', '11:00').valid, false);
  assert.equal(validateEventSchedule('2026-12-10', '2026-12-10', '14:00', '11:00').valid, false);
});

test('executeClassTransferTransaction transfers atomically and rolls back when capacity is full', () => {
  const db = getDb(':memory:');
  const student = db.prepare('SELECT id, class_id FROM students WHERE deleted_at IS NULL LIMIT 1').get() as {
    id: number;
    class_id: number;
  };
  const otherClass = db.prepare('SELECT id FROM classes WHERE id != ? LIMIT 1').get(student.class_id) as {
    id: number;
  };

  // Same-class transfer fails
  const sameRes = executeClassTransferTransaction(db, {
    studentId: student.id,
    toClassId: student.class_id,
    effectiveDate: '2026-12-05',
    reason: 'No-op test',
    actorUserId: 1,
  });
  assert.equal(sameRes.success, false);
  assert.equal(sameRes.statusCode, 400);

  // Full-capacity destination rejects and leaves student untouched
  db.prepare('UPDATE classes SET capacity = 1 WHERE id = ?').run(otherClass.id);
  const fullCheckRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM students WHERE class_id = ? AND deleted_at IS NULL AND status = 'ACTIVE'")
    .get(otherClass.id) as { cnt: number };
  db.prepare('UPDATE classes SET capacity = ? WHERE id = ?').run(Math.max(1, fullCheckRow.cnt), otherClass.id);

  const fullRes = executeClassTransferTransaction(db, {
    studentId: student.id,
    toClassId: otherClass.id,
    effectiveDate: '2026-12-05',
    reason: 'Capacity test',
    actorUserId: 1,
  });
  assert.equal(fullRes.success, false);
  assert.equal(fullRes.statusCode, 409);

  const afterFail = db.prepare('SELECT class_id FROM students WHERE id = ?').get(student.id) as { class_id: number };
  assert.equal(afterFail.class_id, student.class_id);

  // Increase capacity and perform valid transfer
  db.prepare('UPDATE classes SET capacity = 40 WHERE id = ?').run(otherClass.id);
  const okRes = executeClassTransferTransaction(db, {
    studentId: student.id,
    toClassId: otherClass.id,
    effectiveDate: '2026-12-05',
    reason: 'Level promotion',
    actorUserId: 1,
  });
  assert.equal(okRes.success, true);
  assert.ok(okRes.transferId);

  const afterOk = db.prepare('SELECT class_id FROM students WHERE id = ?').get(student.id) as { class_id: number };
  assert.equal(afterOk.class_id, otherClass.id);
});

test('recordAttendanceBatch prevents duplicates when allowUpdate=false and updates when allowUpdate=true', () => {
  const db = getDb(':memory:');
  const student = db.prepare('SELECT id, class_id FROM students WHERE class_id IS NOT NULL LIMIT 1').get() as {
    id: number;
    class_id: number;
  };

  const first = recordAttendanceBatch(db, {
    classId: student.class_id,
    attendanceDate: '2026-12-20',
    session: 'MORNING',
    records: [{ studentId: student.id, status: 'PRESENT' }],
    actorUserId: 1,
    allowUpdate: false,
  });
  assert.equal(first.success, true);
  assert.equal(first.inserted, 1);

  const dup = recordAttendanceBatch(db, {
    classId: student.class_id,
    attendanceDate: '2026-12-20',
    session: 'MORNING',
    records: [{ studentId: student.id, status: 'ABSENT' }],
    actorUserId: 1,
    allowUpdate: false,
  });
  assert.equal(dup.skippedDuplicates, 1);
  assert.equal(dup.inserted, 0);

  const upd = recordAttendanceBatch(db, {
    classId: student.class_id,
    attendanceDate: '2026-12-20',
    session: 'MORNING',
    records: [{ studentId: student.id, status: 'LATE' }],
    actorUserId: 1,
    allowUpdate: true,
  });
  assert.equal(upd.updated, 1);
});

test('processDueEventReminders dispatches due reminders once without duplicates', () => {
  const db = getDb(':memory:');
  const remindAt = computeRemindAt('2026-12-01', '09:00', 30);
  assert.equal(remindAt, '2026-12-01 08:30');

  const ev = db.prepare('SELECT id FROM events LIMIT 1').get() as { id: number };
  db.prepare(
    `INSERT OR REPLACE INTO event_reminders (event_id, user_id, minutes_before, remind_at, delivery_status)
     VALUES (?, 1, 30, '2026-12-01 08:30', 'PENDING')`
  ).run(ev.id);

  const dispatched1 = processDueEventReminders(db, '2026-12-01 08:35');
  assert.equal(dispatched1, 1);
  const dispatched2 = processDueEventReminders(db, '2026-12-01 08:36');
  assert.equal(dispatched2, 0);
});

test('HTTP API auth lifecycle, RBAC enforcement, student creation, and calendar events', async () => {
  const db = getDb(':memory:');
  const app = createApp(db);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}/api`;

  try {
    // 1. Check bootstrap status
    const statusRes = await fetch(`${baseUrl}/auth/bootstrap-status`);
    const statusJson = (await statusRes.json()) as { needsAdminSetup: boolean };
    assert.equal(statusRes.status, 200);
    assert.equal(statusJson.needsAdminSetup, true);

    // 2. Claim admin password once
    const claimRes = await fetch(`${baseUrl}/auth/setup-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'AnjaliTestPassword123' }),
    });
    const claimJson = (await claimRes.json()) as { success: boolean; token: string; user: { role: string } };
    assert.equal(claimRes.status, 200);
    assert.equal(claimJson.user.role, 'ADMIN');
    const adminToken = claimJson.token;

    // 3. Re-claiming admin must fail
    const reClaim = await fetch(`${baseUrl}/auth/setup-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'AnotherPassword123' }),
    });
    assert.equal(reClaim.status, 403);

    // 4. Public registration creates view-only STUDENT role (never ADMIN/STAFF even if passed in body)
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Parent Test User',
        username: 'parenttest1',
        email: 'parenttest1@example.com',
        password: 'Password123',
        role: 'ADMIN',
      }),
    });
    const regJson = (await regRes.json()) as { token: string; user: { role: string } };
    assert.equal(regRes.status, 201);
    assert.equal(regJson.user.role, 'STUDENT');

    const regForbiddenUsers = await fetch(`${baseUrl}/users`, {
      headers: { Authorization: `Bearer ${regJson.token}` },
    });
    assert.equal(regForbiddenUsers.status, 403);

    // 4a. Admin creates a Guardian (STUDENT) account linked to child #1
    const firstStudentRow = db.prepare('SELECT id FROM students WHERE deleted_at IS NULL ORDER BY id ASC LIMIT 1').get() as {
      id: number;
    };
    const createGuardianRes = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        full_name: 'Guardian Test User',
        full_name_km: 'អាណាព្យាបាល សាកល្បង',
        username: 'guardiantest1',
        email: 'guardiantest1@anjalihouse.org',
        role: 'STUDENT',
        password: 'GuardianPassword123',
        student_id: firstStudentRow.id,
      }),
    });
    assert.equal(createGuardianRes.status, 201);

    const guardianLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'guardiantest1',
        password: 'GuardianPassword123',
        portal: 'STUDENT',
      }),
    });
    const guardianLoginJson = (await guardianLoginRes.json()) as { token: string; user: { role: string } };
    assert.equal(guardianLoginRes.status, 200);
    assert.equal(guardianLoginJson.user.role, 'STUDENT');
    const studentToken = guardianLoginJson.token;

    const forbiddenUsers = await fetch(`${baseUrl}/users`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(forbiddenUsers.status, 403);

    // Guardian sees only their own linked child
    const guardianStudentsRes = await fetch(`${baseUrl}/students`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    const guardianStudentsJson = (await guardianStudentsRes.json()) as { items: Array<{ id: number }> };
    assert.equal(guardianStudentsRes.status, 200);
    assert.equal(guardianStudentsJson.items.length, 1);
    assert.equal(guardianStudentsJson.items[0].id, firstStudentRow.id);

    // 4b. Session restoration via /api/auth/me and 110-student real DB overview check
    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const meJson = (await meRes.json()) as { success: boolean; user: { role: string } };
    assert.equal(meRes.status, 200);
    assert.equal(meJson.user.role, 'ADMIN');

    const overviewRes = await fetch(`${baseUrl}/dashboard/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const overviewJson = (await overviewRes.json()) as {
      data: {
        totalStudents: number;
        totalClasses: number;
        attendanceByClass: Array<{ enrolled_count: number; sparkline: number[] }>;
        followUpStudents: Array<{ student_id: number; class_id: number; attendance_date: string }>;
      };
    };
    assert.equal(overviewRes.status, 200);
    assert.equal(overviewJson.data.totalStudents, 110);
    assert.equal(overviewJson.data.totalClasses, 4);
    const sumEnrolled = overviewJson.data.attendanceByClass.reduce((acc, c) => acc + c.enrolled_count, 0);
    assert.equal(sumEnrolled, 110);
    assert.ok(overviewJson.data.followUpStudents.length >= 1);

    // 4c. Follow-up Mark Excused updates attendance live
    const targetFollowUp = overviewJson.data.followUpStudents[0];
    const followUpRes = await fetch(`${baseUrl}/attendance/follow-up`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        student_id: targetFollowUp.student_id,
        class_id: targetFollowUp.class_id,
        attendance_date: targetFollowUp.attendance_date,
        status: 'EXCUSED',
      }),
    });
    assert.equal(followUpRes.status, 200);

    // 4d. PDF and Excel CSV export verification
    const pdfRes = await fetch(`${baseUrl}/reports/export?type=attendance&format=pdf`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type')?.includes('application/pdf'), true);
    const pdfText = await pdfRes.text();
    assert.ok(pdfText.startsWith('%PDF-1.4'));

    const csvRes = await fetch(`${baseUrl}/reports/export?type=students&format=csv`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.charCodeAt(0) === 0xfeff || csvText.includes('Student ID'));

    // 5. Admin creates and approves student
    const createStudentRes = await fetch(`${baseUrl}/students`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        full_name: 'Vannak Test Student',
        full_name_km: 'វណ្ណៈ សាកល្បង',
        date_of_birth: '2015-03-10',
        gender: 'Male',
        class_id: 1,
        guardian_name: 'Vannak Sok',
        guardian_phone: '+855 12 999 888',
        address: 'Siem Reap',
        registration_status: 'APPROVED',
      }),
    });
    const createdStudent = (await createStudentRes.json()) as { success: boolean; item: { id: number } };
    assert.equal(createStudentRes.status, 201);
    assert.ok(createdStudent.item.id > 0);

    // 6. Admin creates a calendar event
    const createEventRes = await fetch(`${baseUrl}/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        title: 'Integration Test Assembly',
        category_id: 1,
        start_date: '2026-12-22',
        end_date: '2026-12-22',
        start_time: '08:30',
        end_time: '10:00',
        location: 'Anjali House Courtyard',
      }),
    });
    assert.equal(createEventRes.status, 201);

    // 7. Admin activates seeded teacher password and teacher logs in as STAFF
    const usersListRes = await fetch(`${baseUrl}/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const usersList = (await usersListRes.json()) as {
      items: Array<{ id: number; email: string; role: string; has_password: number }>;
    };
    const sophea = usersList.items.find((u) => u.email === 'sophea@anjalihouse.org');
    assert.ok(sophea);
    assert.equal(sophea.has_password, 0);

    const activateRes = await fetch(`${baseUrl}/users/${sophea.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ password: 'TeacherPass123' }),
    });
    assert.equal(activateRes.status, 200);

    const teacherLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'sophea@anjalihouse.org', password: 'TeacherPass123', portal: 'STAFF_ADMIN' }),
    });
    const teacherLoginJson = (await teacherLoginRes.json()) as { success: boolean; user: { role: string } };
    assert.equal(teacherLoginRes.status, 200);
    assert.equal(teacherLoginJson.user.role, 'STAFF');

    // 8. Portal separation & bulk default teacher activation
    const wrongPortalRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'sophea@anjalihouse.org', password: 'TeacherPass123', portal: 'STUDENT' }),
    });
    assert.equal(wrongPortalRes.status, 403);

    const bulkRes = await fetch(`${baseUrl}/users/activate-teachers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ password: 'DefaultTeachers2026' }),
    });
    const bulkJson = (await bulkRes.json()) as { success: boolean; activatedCount: number };
    assert.equal(bulkRes.status, 200);
    assert.equal(bulkJson.activatedCount, 2);

    // 9. Strict STUDENT read-only enforcement (must get 403 on all mutations)
    const studentCreateAttempt = await fetch(`${baseUrl}/students`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        full_name: 'Blocked Student',
        date_of_birth: '2015-01-01',
        gender: 'Female',
        guardian_name: 'Blocked Parent',
        guardian_phone: '+855 12 000 001',
        address: 'Siem Reap',
      }),
    });
    assert.equal(studentCreateAttempt.status, 403);

    const studentGradeAttempt = await fetch(`${baseUrl}/grades`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ student_id: 1, class_id: 1, subject_id: 1, score: 99 }),
    });
    assert.equal(studentGradeAttempt.status, 403);

    const studentQuestionAttempt = await fetch(`${baseUrl}/questions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ subject: 'Test', question_text: 'Blocked write' }),
    });
    assert.equal(studentQuestionAttempt.status, 403);

    const studentSettingsAttempt = await fetch(`${baseUrl}/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ settings: { organization_name: 'Hacked' } }),
    });
    assert.equal(studentSettingsAttempt.status, 403);

    // 10. Teacher (STAFF) full edit/change/delete permissions across school records
    const teacherLoginData = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'sophea@anjalihouse.org', password: 'TeacherPass123', portal: 'STAFF_ADMIN' }),
    });
    const teacherAuth = (await teacherLoginData.json()) as { token: string };
    const teacherToken = teacherAuth.token;

    const teacherCreateClass = await fetch(`${baseUrl}/classes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        class_code: 'TCH-CLS1',
        name: 'Teacher Managed Class',
        program: 'English Program',
        capacity: 20,
      }),
    });
    const createdClassJson = (await teacherCreateClass.json()) as { id: number };
    assert.equal(teacherCreateClass.status, 201);

    const teacherDeleteClass = await fetch(`${baseUrl}/classes/${createdClassJson.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(teacherDeleteClass.status, 200);

    const teacherSaveGrade = await fetch(`${baseUrl}/grades`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        student_id: createdStudent.item.id,
        class_id: 1,
        subject_id: 1,
        semester: 'SEMESTER_1',
        score: 91,
      }),
    });
    assert.equal(teacherSaveGrade.status, 200);

    const gradesRes = await fetch(`${baseUrl}/grades?studentId=${createdStudent.item.id}`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    const gradesJson = (await gradesRes.json()) as { items: Array<{ id: number; score: number }> };
    assert.ok(gradesJson.items.length >= 1);

    const teacherUpdateGrade = await fetch(`${baseUrl}/grades/${gradesJson.items[0].id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({ score: 95, remarks: 'Great work' }),
    });
    assert.equal(teacherUpdateGrade.status, 200);

    const teacherDeleteGrade = await fetch(`${baseUrl}/grades/${gradesJson.items[0].id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(teacherDeleteGrade.status, 200);

    const teacherDeleteStudent = await fetch(`${baseUrl}/students/${createdStudent.item.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(teacherDeleteStudent.status, 200);

    // 11. Login rate limiting lockout after 5 consecutive failures
    for (let attempt = 0; attempt < 5; attempt++) {
      await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'lockout-check@anjalihouse.org', password: 'WrongPassword1' }),
      });
    }
    const lockedRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'lockout-check@anjalihouse.org', password: 'WrongPassword1' }),
    });
    assert.equal(lockedRes.status, 429);

    // 12. Firebase ID token auth rejects missing or malformed tokens
    const fbMissingRes = await fetch(`${baseUrl}/auth/firebase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(fbMissingRes.status, 400);

    const fbInvalidRes = await fetch(`${baseUrl}/auth/firebase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: 'not.a.valid-token' }),
    });
    assert.equal(fbInvalidRes.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
