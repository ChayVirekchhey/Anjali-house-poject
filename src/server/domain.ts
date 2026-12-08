import type { SqliteDb } from './db.ts';

export interface StudentInput {
  student_code?: string;
  full_name: string;
  full_name_km?: string;
  date_of_birth: string;
  gender: string;
  class_id?: number | null;
  guardian_name: string;
  guardian_phone: string;
  address: string;
  enrollment_date?: string;
  photo_url?: string;
  notes?: string;
}

export function validateStudentInput(input: Partial<StudentInput>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.full_name || input.full_name.trim().length < 2) {
    errors.push('Full name must be at least 2 characters.');
  }
  if (!input.date_of_birth || !/^\d{4}-\d{2}-\d{2}$/.test(input.date_of_birth)) {
    errors.push('Date of birth must follow YYYY-MM-DD format.');
  }
  if (!input.gender || !['Male', 'Female', 'Other'].includes(input.gender)) {
    errors.push('Gender must be Male, Female, or Other.');
  }
  if (!input.guardian_name || input.guardian_name.trim().length < 2) {
    errors.push('Parent/Guardian name is required.');
  }
  if (!input.guardian_phone || !/^[+\d\s()-]{6,20}$/.test(input.guardian_phone.trim())) {
    errors.push('Valid guardian phone number is required.');
  }
  if (!input.address || input.address.trim().length < 3) {
    errors.push('Address is required.');
  }
  return { valid: errors.length === 0, errors };
}

export function calculateGradeLetter(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 85) return 'B+';
  if (score >= 80) return 'B';
  if (score >= 75) return 'C+';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

export function validateEventSchedule(
  startDate: string,
  endDate: string,
  startTime: string,
  endTime: string
): { valid: boolean; error?: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return { valid: false, error: 'Start and end dates must use YYYY-MM-DD format.' };
  }
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
    return { valid: false, error: 'Start and end times must use HH:MM format.' };
  }
  if (endDate < startDate) {
    return { valid: false, error: 'End date cannot precede start date.' };
  }
  if (startDate === endDate && endTime <= startTime) {
    return { valid: false, error: 'End time must be after start time on single-day events.' };
  }
  return { valid: true };
}

export function calculateAttendanceRate(records: Array<{ status: string }>): number {
  if (records.length === 0) return 0;
  const attended = records.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
  return Math.round((attended / records.length) * 1000) / 10;
}

export interface ClassTransferRequest {
  studentId: number;
  toClassId: number;
  effectiveDate: string;
  reason?: string;
  actorUserId: number | null;
}

export interface ClassTransferResult {
  success: boolean;
  error?: string;
  statusCode?: number;
  transferId?: number;
  fromClassId?: number | null;
  toClassId?: number;
}

/**
 * Executes a student class transfer inside a strict atomic SQLite transaction.
 * Validates student existence, prevents transferring to the same class,
 * enforces destination class capacity, updates student assignment, records history,
 * and logs an audit entry. Never partially updates.
 */
export function executeClassTransferTransaction(
  db: SqliteDb,
  req: ClassTransferRequest
): ClassTransferResult {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.effectiveDate)) {
    return { success: false, statusCode: 400, error: 'Effective date must be YYYY-MM-DD.' };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const student = db
      .prepare('SELECT id, full_name, class_id, status FROM students WHERE id = ? AND deleted_at IS NULL')
      .get(req.studentId) as { id: number; full_name: string; class_id: number | null; status: string } | undefined;

    if (!student) {
      db.exec('ROLLBACK');
      return { success: false, statusCode: 404, error: 'Student not found.' };
    }

    if (student.class_id === req.toClassId) {
      db.exec('ROLLBACK');
      return { success: false, statusCode: 400, error: 'Student is already assigned to this destination class.' };
    }

    const destClass = db
      .prepare('SELECT id, name, capacity, status FROM classes WHERE id = ?')
      .get(req.toClassId) as { id: number; name: string; capacity: number; status: string } | undefined;

    if (!destClass || destClass.status !== 'ACTIVE') {
      db.exec('ROLLBACK');
      return { success: false, statusCode: 404, error: 'Destination class is unavailable.' };
    }

    const enrolledRow = db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM students WHERE class_id = ? AND deleted_at IS NULL AND status = 'ACTIVE'"
      )
      .get(req.toClassId) as { cnt: number };

    if (enrolledRow.cnt >= destClass.capacity) {
      db.exec('ROLLBACK');
      return {
        success: false,
        statusCode: 409,
        error: `Destination class ${destClass.name} has reached full capacity (${destClass.capacity}).`,
      };
    }

    const updateRes = db
      .prepare("UPDATE students SET class_id = ?, updated_at = datetime('now') WHERE id = ?")
      .run(req.toClassId, req.studentId);

    if (updateRes.changes !== 1) {
      db.exec('ROLLBACK');
      return { success: false, statusCode: 500, error: 'Failed to update student class assignment.' };
    }

    const transferRes = db
      .prepare(
        `INSERT INTO class_transfers (student_id, from_class_id, to_class_id, effective_date, reason, transferred_by)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(req.studentId, student.class_id, req.toClassId, req.effectiveDate, req.reason || '', req.actorUserId);

    const transferId = Number(transferRes.lastInsertRowid);

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details_json)
       VALUES (?, 'CLASS_TRANSFER', 'students', ?, ?)`
    ).run(
      req.actorUserId,
      req.studentId,
      JSON.stringify({
        transferId,
        fromClassId: student.class_id,
        toClassId: req.toClassId,
        effectiveDate: req.effectiveDate,
        reason: req.reason || '',
      })
    );

    db.prepare(
      `INSERT INTO notifications (user_id, type, title, title_km, body, body_km, related_entity, related_id)
       VALUES (?, 'CLASS_TRANSFER', ?, ?, ?, ?, 'class_transfers', ?)`
    ).run(
      null,
      `Class Transfer: ${student.full_name}`,
      `ការផ្លាស់ប្តូរថ្នាក់៖ ${student.full_name}`,
      `Transferred to ${destClass.name} effective ${req.effectiveDate}.`,
      `បានផ្លាស់ទៅថ្នាក់ ${destClass.name} ចាប់ពីថ្ងៃ ${req.effectiveDate}។`,
      transferId
    );

    db.exec('COMMIT');
    return {
      success: true,
      transferId,
      fromClassId: student.class_id,
      toClassId: req.toClassId,
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    return {
      success: false,
      statusCode: 500,
      error: err instanceof Error ? err.message : 'Class transfer failed.',
    };
  }
}

export function recordAttendanceBatch(
  db: SqliteDb,
  params: {
    classId: number;
    attendanceDate: string;
    session: 'MORNING' | 'AFTERNOON' | 'FULL_DAY';
    records: Array<{ studentId: number; status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED'; note?: string }>;
    actorUserId: number | null;
    allowUpdate?: boolean;
  }
): { success: boolean; inserted: number; updated: number; skippedDuplicates: number; error?: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.attendanceDate)) {
    return { success: false, inserted: 0, updated: 0, skippedDuplicates: 0, error: 'Invalid attendance date.' };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    let inserted = 0;
    let updated = 0;
    let skippedDuplicates = 0;

    const checkStmt = db.prepare(
      'SELECT id FROM attendance WHERE student_id = ? AND attendance_date = ? AND session = ?'
    );
    const insertStmt = db.prepare(
      `INSERT INTO attendance (student_id, class_id, attendance_date, session, status, note, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const updateStmt = db.prepare(
      `UPDATE attendance SET status = ?, note = ?, class_id = ?, recorded_by = ? WHERE id = ?`
    );

    for (const rec of params.records) {
      const existing = checkStmt.get(rec.studentId, params.attendanceDate, params.session) as
        | { id: number }
        | undefined;
      if (existing) {
        if (params.allowUpdate) {
          updateStmt.run(rec.status, rec.note || '', params.classId, params.actorUserId, existing.id);
          updated += 1;
        } else {
          skippedDuplicates += 1;
        }
      } else {
        insertStmt.run(
          rec.studentId,
          params.classId,
          params.attendanceDate,
          params.session,
          rec.status,
          rec.note || '',
          params.actorUserId
        );
        inserted += 1;
      }
    }

    db.exec('COMMIT');
    return { success: true, inserted, updated, skippedDuplicates };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    return {
      success: false,
      inserted: 0,
      updated: 0,
      skippedDuplicates: 0,
      error: err instanceof Error ? err.message : 'Failed to save attendance.',
    };
  }
}

export function processDueEventReminders(db: SqliteDb, nowIso?: string): number {
  const referenceNow = nowIso || new Date().toISOString().slice(0, 16).replace('T', ' ');
  const dueRows = db
    .prepare(
      `SELECT r.id, r.event_id, r.user_id, r.minutes_before, e.title, e.title_km, e.start_date, e.start_time, e.location
       FROM event_reminders r
       JOIN events e ON e.id = r.event_id
       WHERE r.delivery_status = 'PENDING'
         AND e.status != 'CANCELLED'
         AND r.remind_at <= ?`
    )
    .all(referenceNow) as Array<{
    id: number;
    event_id: number;
    user_id: number;
    minutes_before: number;
    title: string;
    title_km: string;
    start_date: string;
    start_time: string;
    location: string;
  }>;

  if (dueRows.length === 0) return 0;

  db.exec('BEGIN IMMEDIATE');
  try {
    let sent = 0;
    const markSent = db.prepare(
      "UPDATE event_reminders SET delivery_status = 'SENT', sent_at = datetime('now') WHERE id = ?"
    );
    const checkNotif = db.prepare(
      "SELECT id FROM notifications WHERE type = 'EVENT_REMINDER' AND related_entity = 'events' AND related_id = ? AND user_id = ?"
    );
    const insertNotif = db.prepare(
      `INSERT INTO notifications (user_id, type, title, title_km, body, body_km, related_entity, related_id)
       VALUES (?, 'EVENT_REMINDER', ?, ?, ?, ?, 'events', ?)`
    );

    for (const row of dueRows) {
      markSent.run(row.id);
      const exists = checkNotif.get(row.event_id, row.user_id);
      if (!exists) {
        insertNotif.run(
          row.user_id,
          `Reminder: ${row.title}`,
          `រំលឹក៖ ${row.title_km || row.title}`,
          `Starts ${row.start_date} at ${row.start_time} (${row.location}).`,
          `ចាប់ផ្តើមថ្ងៃ ${row.start_date} ម៉ោង ${row.start_time} (${row.location})។`,
          row.event_id
        );
      }
      sent += 1;
    }

    db.exec('COMMIT');
    return sent;
  } catch {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    return 0;
  }
}

export function computeRemindAt(startDate: string, startTime: string, minutesBefore: number): string {
  const dt = new Date(`${startDate}T${startTime}:00Z`);
  if (Number.isNaN(dt.getTime())) return `${startDate} ${startTime}`;
  const remindDate = new Date(dt.getTime() - minutesBefore * 60_000);
  return remindDate.toISOString().slice(0, 16).replace('T', ' ');
}
