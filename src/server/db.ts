import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from './auth.ts';

export type SqliteDb = DatabaseSync;

const KHMER_FAMILY_NAMES: Array<[string, string]> = [
  ['So', 'សោ'],
  ['Chea', 'ជា'],
  ['Moe', 'ម៉ៅ'],
  ['Long', 'ឡុង'],
  ['San', 'សាន'],
  ['Lim', 'លីម'],
  ['Ly', 'លី'],
  ['Heng', 'ហេង'],
  ['Keat', 'កើត'],
  ['Pich', 'ពេជ្រ'],
  ['Chann', 'ចាន់'],
  ['Sok', 'សុខ'],
  ['Keo', 'កែវ'],
  ['Nhem', 'ញ៉ែម'],
  ['Oum', 'អ៊ុំ'],
  ['Prak', 'ប្រាក់'],
  ['Meas', 'មាស'],
  ['Tep', 'ទេព'],
  ['Seng', 'សេង'],
  ['Ros', 'រស់'],
  ['Khorn', 'ខន'],
  ['Touch', 'ទូច'],
];

const KHMER_FEMALE_GIVEN: Array<[string, string]> = [
  ['Chamn', 'ចំរើន'],
  ['Sreyich', 'ស្រីអ៊ីច'],
  ['Soka', 'សុភា'],
  ['Somala', 'សុមាលា'],
  ['SreyPich', 'ស្រីពេជ្រ'],
  ['Bopha', 'បុប្ផា'],
  ['Chanthou', 'ចន្ទ្រា'],
  ['Kanya', 'កញ្ញា'],
  ['Malis', 'ម្លិះ'],
  ['Nary', 'ណារី'],
  ['Rachana', 'រចនា'],
  ['Sreymom', 'ស្រីមុំ'],
  ['Thida', 'ធីតា'],
  ['Kunthea', 'គន្ធា'],
  ['Davy', 'ទេវី'],
  ['Socheata', 'សុជាតា'],
  ['Vanna', 'វណ្ណា'],
  ['Rotha', 'រដ្ឋា'],
  ['Neary', 'នារី'],
  ['Sreyneang', 'ស្រីនាង'],
];

const KHMER_MALE_GIVEN: Array<[string, string]> = [
  ['Dara', 'តារា'],
  ['Virieak', 'វីរៈ'],
  ['Panha', 'បញ្ញា'],
  ['Vichitra', 'វិចិត្រ'],
  ['Sovann', 'សុវណ្ណ'],
  ['Rithy', 'ឫទ្ធី'],
  ['Piseth', 'ពិសិដ្ឋ'],
  ['Kosal', 'កុសល'],
  ['Vannak', 'វណ្ណៈ'],
  ['Sokha', 'សុខា'],
  ['Channarith', 'ចាន់ណារិទ្ធ'],
  ['Borey', 'បុរី'],
  ['Makara', 'មករា'],
  ['Narith', 'ណារិទ្ធ'],
  ['Pheakdey', 'ភក្តី'],
  ['Ratanak', 'រតនៈ'],
  ['Sothea', 'សុធា'],
  ['Tola', 'តុលា'],
  ['Vicheka', 'វិច្ឆិកា'],
  ['Khemara', 'ខេមរា'],
];

const SIEM_REAP_VILLAGES = [
  'Sala Kamreuk, Siem Reap',
  'Svay Dangkum, Siem Reap',
  'Wat Bo Village, Siem Reap',
  'Slor Kram, Siem Reap',
  'Kouk Chak, Siem Reap',
  'Chreav, Siem Reap',
  'Sambour, Siem Reap',
  'Nokor Thum, Siem Reap',
];

function getIsoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export function initializeSchema(db: SqliteDb): void {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      full_name_km TEXT DEFAULT '',
      password_hash TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('ADMIN', 'STAFF', 'STUDENT')),
      phone TEXT DEFAULT '',
      avatar_url TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      reset_token TEXT DEFAULT NULL,
      reset_token_exp INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS academic_years (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_current INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS teachers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      teacher_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      full_name_km TEXT DEFAULT '',
      gender TEXT NOT NULL CHECK(gender IN ('Male', 'Female', 'Other')),
      subject_specialty TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'ON_LEAVE', 'INACTIVE')),
      joined_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      name_km TEXT NOT NULL,
      program TEXT NOT NULL,
      grade_level TEXT NOT NULL,
      teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
      academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
      capacity INTEGER NOT NULL DEFAULT 30 CHECK(capacity > 0),
      room TEXT DEFAULT '',
      schedule TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'ARCHIVED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      full_name_km TEXT DEFAULT '',
      date_of_birth TEXT NOT NULL,
      gender TEXT NOT NULL CHECK(gender IN ('Male', 'Female', 'Other')),
      photo_url TEXT DEFAULT '',
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      guardian_name TEXT NOT NULL,
      guardian_phone TEXT NOT NULL,
      address TEXT NOT NULL,
      enrollment_date TEXT NOT NULL,
      registration_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK(registration_status IN ('PENDING', 'APPROVED', 'REJECTED')),
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'INACTIVE', 'GRADUATED', 'TRANSFERRED')),
      notes TEXT DEFAULT '',
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      deleted_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS class_transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      from_class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      to_class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
      effective_date TEXT NOT NULL,
      reason TEXT DEFAULT '',
      transferred_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      name_km TEXT NOT NULL,
      max_score REAL NOT NULL DEFAULT 100,
      program TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      attendance_date TEXT NOT NULL,
      session TEXT NOT NULL DEFAULT 'FULL_DAY' CHECK(session IN ('MORNING', 'AFTERNOON', 'FULL_DAY')),
      status TEXT NOT NULL CHECK(status IN ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED')),
      note TEXT DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, attendance_date, session)
    );

    CREATE TABLE IF NOT EXISTS grades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
      semester TEXT NOT NULL CHECK(semester IN ('SEMESTER_1', 'SEMESTER_2')),
      score REAL NOT NULL CHECK(score >= 0 AND score <= 100),
      grade_letter TEXT NOT NULL,
      remarks TEXT DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, subject_id, academic_year_id, semester)
    );

    CREATE TABLE IF NOT EXISTS news (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      title_km TEXT NOT NULL,
      summary TEXT NOT NULL,
      summary_km TEXT NOT NULL,
      content TEXT NOT NULL,
      content_km TEXT NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT DEFAULT '',
      author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      published_at TEXT NOT NULL,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS event_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      name_km TEXT NOT NULL,
      color TEXT NOT NULL,
      is_system INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      title_km TEXT NOT NULL,
      description TEXT NOT NULL,
      description_km TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES event_categories(id) ON DELETE RESTRICT,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      location TEXT NOT NULL,
      latitude REAL DEFAULT 13.3633,
      longitude REAL DEFAULT 103.8564,
      cover_image_url TEXT DEFAULT '',
      responsible_teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
      assigned_class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK(status IN ('SCHEDULED', 'ONGOING', 'COMPLETED', 'CANCELLED')),
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS event_participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      participant_type TEXT NOT NULL CHECK(participant_type IN ('CLASS', 'STUDENT', 'TEACHER')),
      participant_ref_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'INVITED'
    );

    CREATE TABLE IF NOT EXISTS event_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      minutes_before INTEGER NOT NULL DEFAULT 60,
      remind_at TEXT NOT NULL,
      delivery_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(delivery_status IN ('PENDING', 'SENT', 'DISMISSED')),
      sent_at TEXT DEFAULT NULL,
      UNIQUE(event_id, user_id, minutes_before)
    );

    CREATE TABLE IF NOT EXISTS gallery (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      title_km TEXT NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT NOT NULL,
      caption TEXT DEFAULT '',
      caption_km TEXT DEFAULT '',
      uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      author_name TEXT NOT NULL,
      subject TEXT NOT NULL,
      question_text TEXT NOT NULL,
      is_private INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'ANSWERED', 'CLOSED')),
      admin_reply TEXT DEFAULT '',
      replied_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      replied_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_name TEXT NOT NULL,
      sender_email TEXT NOT NULL,
      sender_phone TEXT DEFAULT '',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'NEW' CHECK(status IN ('NEW', 'READ', 'RESOLVED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      title_km TEXT NOT NULL,
      body TEXT NOT NULL,
      body_km TEXT NOT NULL,
      related_entity TEXT DEFAULT '',
      related_id INTEGER DEFAULT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER DEFAULT NULL,
      details_json TEXT DEFAULT '{}',
      ip_address TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
    CREATE INDEX IF NOT EXISTS idx_students_status ON students(status, registration_status);
    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(attendance_date, class_id);
    CREATE INDEX IF NOT EXISTS idx_events_dates ON events(start_date, end_date);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
  `);
}

function seedCohortTo110(db: SqliteDb): void {
  const activeCountRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM students WHERE deleted_at IS NULL AND registration_status = 'APPROVED' AND status = 'ACTIVE'")
    .get() as { cnt: number };

  if (activeCountRow.cnt >= 110) {
    return;
  }

  // Promote any legacy seeded pending rows so class totals equal 110 strictly
  db.prepare(
    "UPDATE students SET registration_status = 'APPROVED', status = 'ACTIVE' WHERE student_code IN ('50009', '50010') AND deleted_at IS NULL"
  ).run();

  const classes = db.prepare('SELECT id, class_code, capacity FROM classes WHERE status = \'ACTIVE\' ORDER BY id ASC').all() as Array<{
    id: number;
    class_code: string;
    capacity: number;
  }>;
  if (classes.length < 4) return;

  const targetCounts: Record<string, number> = {
    'ENG-1A': 30,
    'COM-2A': 25,
    'ART-1B': 25,
    'KHM-1A': 30,
  };

  const yearRow = db.prepare('SELECT id FROM academic_years WHERE is_current = 1').get() as { id: number } | undefined;
  const subEng = (db.prepare("SELECT id FROM subjects WHERE code = 'SUB-ENG'").get() as { id: number } | undefined)?.id ?? 1;
  const subCom = (db.prepare("SELECT id FROM subjects WHERE code = 'SUB-COM'").get() as { id: number } | undefined)?.id ?? 2;
  const subArt = (db.prepare("SELECT id FROM subjects WHERE code = 'SUB-ART'").get() as { id: number } | undefined)?.id ?? 3;
  const subKhm = (db.prepare("SELECT id FROM subjects WHERE code = 'SUB-KHM'").get() as { id: number } | undefined)?.id ?? 4;

  const subjectForClassCode: Record<string, number> = {
    'ENG-1A': subEng,
    'COM-2A': subCom,
    'ART-1B': subArt,
    'KHM-1A': subKhm,
  };

  const insertStudent = db.prepare(
    `INSERT INTO students (
      student_code, full_name, full_name_km, date_of_birth, gender, photo_url, class_id,
      guardian_name, guardian_phone, address, enrollment_date, registration_status, status, notes, user_id
    ) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, 'APPROVED', 'ACTIVE', '', NULL)`
  );

  const insertGrade = db.prepare(
    `INSERT OR IGNORE INTO grades (student_id, class_id, subject_id, academic_year_id, semester, score, grade_letter, remarks, recorded_by)
     VALUES (?, ?, ?, ?, 'SEMESTER_1', ?, ?, ?, 1)`
  );

  const maxRow = db.prepare('SELECT COALESCE(MAX(CAST(student_code AS INTEGER)), 50010) AS maxCode FROM students').get() as {
    maxCode: number;
  };
  let nextCode = Math.max(50011, (maxRow.maxCode || 50010) + 1);
  let idxCounter = 11;

  for (const cls of classes) {
    const desired = targetCounts[cls.class_code] ?? cls.capacity;
    const currentRow = db
      .prepare("SELECT COUNT(*) AS cnt FROM students WHERE class_id = ? AND deleted_at IS NULL AND registration_status = 'APPROVED' AND status = 'ACTIVE'")
      .get(cls.id) as { cnt: number };

    for (let k = currentRow.cnt; k < desired; k++) {
      const fam = KHMER_FAMILY_NAMES[idxCounter % KHMER_FAMILY_NAMES.length];
      const isFemale = idxCounter % 2 === 0;
      const given = isFemale
        ? KHMER_FEMALE_GIVEN[idxCounter % KHMER_FEMALE_GIVEN.length]
        : KHMER_MALE_GIVEN[idxCounter % KHMER_MALE_GIVEN.length];
      const fullName = `${fam[0]} ${given[0]}`;
      const fullNameKm = `${fam[1]} ${given[1]}`;
      const birthYear = 2012 + (idxCounter % 5);
      const birthMonth = String(((idxCounter * 3) % 12) + 1).padStart(2, '0');
      const birthDay = String(((idxCounter * 7) % 27) + 1).padStart(2, '0');
      const dob = `${birthYear}-${birthMonth}-${birthDay}`;
      const guardianGiven = KHMER_MALE_GIVEN[(idxCounter + 5) % KHMER_MALE_GIVEN.length][0];
      const guardianName = `${fam[0]} ${guardianGiven}`;
      const phoneMid = String(100 + ((idxCounter * 17) % 899)).padStart(3, '0');
      const phoneEnd = String(100 + ((idxCounter * 31) % 899)).padStart(3, '0');
      const guardianPhone = `+855 ${idxCounter % 2 === 0 ? '12' : '17'} ${phoneMid} ${phoneEnd}`;
      const address = SIEM_REAP_VILLAGES[idxCounter % SIEM_REAP_VILLAGES.length];
      const enrollDay = String((idxCounter % 25) + 1).padStart(2, '0');
      const enrollDate = `2026-10-${enrollDay}`;

      const res = insertStudent.run(
        String(nextCode),
        fullName,
        fullNameKm,
        dob,
        isFemale ? 'Female' : 'Male',
        cls.id,
        guardianName,
        guardianPhone,
        address,
        enrollDate
      );
      const newStudentId = Number(res.lastInsertRowid);

      if (yearRow) {
        const score = 74 + ((idxCounter * 5) % 24);
        const letter = score >= 90 ? 'A' : score >= 85 ? 'B+' : score >= 80 ? 'B' : score >= 75 ? 'C+' : 'C';
        insertGrade.run(
          newStudentId,
          cls.id,
          subjectForClassCode[cls.class_code] ?? subEng,
          yearRow.id,
          score,
          letter,
          'Consistent classroom participation'
        );
      }

      nextCode += 1;
      idxCounter += 1;
    }
  }

  // Ensure current 7-day rolling attendance exists for today (daysOffset = 0 .. -6)
  const todayStr = getIsoDateOffset(0);
  const hasTodayAtt = (
    db.prepare('SELECT COUNT(*) AS cnt FROM attendance WHERE attendance_date = ?').get(todayStr) as { cnt: number }
  ).cnt;

  if (hasTodayAtt < 80) {
    const allStudents = db
      .prepare("SELECT id, class_id FROM students WHERE deleted_at IS NULL AND status = 'ACTIVE' AND class_id IS NOT NULL ORDER BY id ASC")
      .all() as Array<{ id: number; class_id: number }>;

    const insertAtt = db.prepare(
      `INSERT OR IGNORE INTO attendance (student_id, class_id, attendance_date, session, status, note, recorded_by)
       VALUES (?, ?, ?, 'FULL_DAY', ?, ?, 1)`
    );

    const reasons = [
      'Family transport delay',
      'Morning clinic checkup',
      'Helping family market',
      'Rainstorm commute',
      'Seasonal fever reported',
      'Sibling care at home',
    ];

    for (let dayOffset = -6; dayOffset <= 0; dayOffset++) {
      const dateStr = getIsoDateOffset(dayOffset);
      for (let idx = 0; idx < allStudents.length; idx++) {
        const st = allStudents[idx];
        let status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' = 'PRESENT';
        let note = '';

        if (dayOffset === 0) {
          // Leave exactly 6 deterministic students needing follow-up today (5 ABSENT + 1 LATE)
          if (idx === 3 || idx === 19 || idx === 42 || idx === 67 || idx === 91) {
            status = 'ABSENT';
            note = reasons[idx % reasons.length];
          } else if (idx === 14) {
            status = 'LATE';
            note = 'Arrived 20 min after bell';
          } else if (idx === 28 || idx === 54 || idx === 83) {
            status = 'EXCUSED';
            note = 'Parent called morning office';
          }
        } else {
          // Realistic ~92-97% historical attendance variation across 6 previous days for sparklines
          const mod = (idx + Math.abs(dayOffset) * 7 + st.class_id * 3) % 29;
          if (mod === 0) {
            status = 'ABSENT';
            note = 'Unexcused absence';
          } else if (mod === 1) {
            status = 'LATE';
          } else if (mod === 2) {
            status = 'EXCUSED';
          }
        }

        insertAtt.run(st.id, st.class_id, dateStr, status, note);
      }
    }
  }
}

export function seedDatabase(db: SqliteDb): void {
  const roleCount = db.prepare('SELECT COUNT(*) AS count FROM roles').get() as { count: number };
  if (roleCount.count === 0) {
    const insertRole = db.prepare('INSERT INTO roles (name, description) VALUES (?, ?)');
    insertRole.run('ADMIN', 'Full system administration and configuration');
    insertRole.run('STAFF', 'Teachers and educational staff managing classes, attendance, grades, and events');
    insertRole.run('STUDENT', 'Parents and guardians with read-only access to their own linked child');
  }

  // Ensure initial admin account exists; password comes from INITIAL_ADMIN_PASSWORD if set,
  // otherwise empty until claimed via the one-time First-Run Admin Setup flow.
  const adminRow = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get('admin@anjalihouse.org') as
    | { id: number; password_hash: string }
    | undefined;

  const envAdminPass = process.env.INITIAL_ADMIN_PASSWORD?.trim();
  if (!adminRow) {
    const initialHash = envAdminPass ? hashPassword(envAdminPass) : '';
    db.prepare(
      `INSERT INTO users (username, email, full_name, full_name_km, password_hash, role, phone)
       VALUES (?, ?, ?, ?, ?, 'ADMIN', ?)`
    ).run('admin', 'admin@anjalihouse.org', 'Sorn Panha', 'សុន បញ្ញា', initialHash, '+855 63 963 822');
  } else if (envAdminPass) {
    db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
      hashPassword(envAdminPass),
      adminRow.id
    );
  }

  const envTeacherPass = process.env.INITIAL_TEACHER_PASSWORD?.trim();
  if (envTeacherPass) {
    db.prepare(
      `UPDATE users SET password_hash = ?, updated_at = datetime('now')
       WHERE role = 'STAFF' AND email IN ('sophea@anjalihouse.org', 'dara@anjalihouse.org', 'bopha@anjalihouse.org')`
    ).run(hashPassword(envTeacherPass));
  }

  const yearCount = db.prepare('SELECT COUNT(*) AS count FROM academic_years').get() as { count: number };
  if (yearCount.count > 0) {
    seedCohortTo110(db);
    return;
  }

  // Seed academic year
  db.prepare('INSERT INTO academic_years (name, start_date, end_date, is_current) VALUES (?, ?, ?, 1)').run(
    '2026-2027',
    '2026-10-01',
    '2027-07-31'
  );
  const yearRow = db.prepare('SELECT id FROM academic_years WHERE is_current = 1').get() as { id: number };

  // Seed teacher users & teachers
  const insertUser = db.prepare(
    `INSERT INTO users (username, email, full_name, full_name_km, password_hash, role, phone)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const initialTeacherHash = envTeacherPass ? hashPassword(envTeacherPass) : '';
  const t1UserId = Number(
    insertUser.run('sophea.chann', 'sophea@anjalihouse.org', 'Chann Sophea', 'ចាន់ សុភា', initialTeacherHash, 'STAFF', '+855 12 441 820')
      .lastInsertRowid
  );
  const t2UserId = Number(
    insertUser.run('dara.sok', 'dara@anjalihouse.org', 'Sok Dara', 'សុខ តារា', initialTeacherHash, 'STAFF', '+855 17 552 910')
      .lastInsertRowid
  );
  const t3UserId = Number(
    insertUser.run('bopha.keo', 'bopha@anjalihouse.org', 'Keo Bopha', 'កែវ បុប្ផា', initialTeacherHash, 'STAFF', '+855 92 710 345')
      .lastInsertRowid
  );
  const s1UserId = Number(
    insertUser.run('parent.soka', 'parent@anjalihouse.org', 'San Rithy (Guardian)', 'សាន ឫទ្ធី (អាណាព្យាបាល)', '', 'STUDENT', '+855 12 889 102')
      .lastInsertRowid
  );

  const insertTeacher = db.prepare(
    `INSERT INTO teachers (user_id, teacher_code, full_name, full_name_km, gender, subject_specialty, phone, email, status, joined_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`
  );
  const t1 = Number(
    insertTeacher.run(t1UserId, 'TCH-001', 'Chann Sophea', 'ចាន់ សុភា', 'Female', 'English & Literacy', '+855 12 441 820', 'sophea@anjalihouse.org', '2022-03-15')
      .lastInsertRowid
  );
  const t2 = Number(
    insertTeacher.run(t2UserId, 'TCH-002', 'Sok Dara', 'សុខ តារា', 'Male', 'Computer & Coding', '+855 17 552 910', 'dara@anjalihouse.org', '2023-01-10')
      .lastInsertRowid
  );
  const t3 = Number(
    insertTeacher.run(t3UserId, 'TCH-003', 'Keo Bopha', 'កែវ បុប្ផា', 'Female', 'Art & Photography', '+855 92 710 345', 'bopha@anjalihouse.org', '2021-09-01')
      .lastInsertRowid
  );

  // Seed 4 classes totaling capacity 110 (30 + 25 + 25 + 30)
  const insertClass = db.prepare(
    `INSERT INTO classes (class_code, name, name_km, program, grade_level, teacher_id, academic_year_id, capacity, room, schedule)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const c1 = Number(
    insertClass.run('ENG-1A', 'English Class 1A', 'ថ្នាក់អង់គ្លេស ១ក', 'English Program', 'Grade 1-3', t1, yearRow.id, 30, 'Room A1', 'Mon-Fri 08:00-10:00')
      .lastInsertRowid
  );
  const c2 = Number(
    insertClass.run('COM-2A', 'Computer Class 2A', 'ថ្នាក់កុំព្យូទ័រ ២ក', 'Digital Literacy', 'Grade 4-6', t2, yearRow.id, 25, 'Lab B1', 'Mon-Fri 10:15-12:00')
      .lastInsertRowid
  );
  const c3 = Number(
    insertClass.run('ART-1B', 'Art & Photo 1B', 'ថ្នាក់គំនូរ និងថតរូប ១ខ', 'Creative Arts', 'All Grades', t3, yearRow.id, 25, 'Studio C1', 'Mon-Fri 14:00-16:00')
      .lastInsertRowid
  );
  const c4 = Number(
    insertClass.run('KHM-1A', 'Khmer Literacy 1A', 'ថ្នាក់អក្សរសាស្ត្រខ្មែរ ១ក', 'Khmer Studies', 'Grade 1-4', t1, yearRow.id, 30, 'Room A2', 'Mon-Fri 13:30-15:30')
      .lastInsertRowid
  );

  // Seed subjects
  const insertSubject = db.prepare('INSERT INTO subjects (code, name, name_km, max_score, program) VALUES (?, ?, ?, 100, ?)');
  const subEng = Number(insertSubject.run('SUB-ENG', 'English Communication', 'ភាសាអង់គ្លេស', 'English Program').lastInsertRowid);
  const subCom = Number(insertSubject.run('SUB-COM', 'Computer & Coding', 'កុំព្យូទ័រ និងកូដ', 'Digital Literacy').lastInsertRowid);
  const subArt = Number(insertSubject.run('SUB-ART', 'Visual Art & Photography', 'សិល្បៈ និងថតរូប', 'Creative Arts').lastInsertRowid);
  const subKhm = Number(insertSubject.run('SUB-KHM', 'Khmer Literature', 'អក្សរសាស្ត្រខ្មែរ', 'Khmer Studies').lastInsertRowid);
  const subMath = Number(insertSubject.run('SUB-MTH', 'Mathematics', 'គណិតវិទ្យា', 'Core Studies').lastInsertRowid);

  // Seed initial 10 named Khmer students, then top up cleanly to 110
  const insertStudent = db.prepare(
    `INSERT INTO students (
      student_code, full_name, full_name_km, date_of_birth, gender, photo_url, class_id,
      guardian_name, guardian_phone, address, enrollment_date, registration_status, status, notes, user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const studentIds: number[] = [];
  const seedStudents = [
    ['50001', 'So Chamn', 'សោ ចំរើន', '2014-05-12', 'Female', c1, 'So Vannak', '+855 12 311 401', 'Sala Kamreuk, Siem Reap', '2026-10-05', 'APPROVED', 'ACTIVE', null],
    ['50002', 'Chea Dara', 'ជា តារា', '2013-08-22', 'Male', c2, 'Chea Pisey', '+855 17 422 512', 'Svay Dangkum, Siem Reap', '2026-10-06', 'APPROVED', 'ACTIVE', null],
    ['50003', 'Moe Sreyich', 'ម៉ៅ ស្រីអ៊ីច', '2015-01-19', 'Female', c1, 'Moe Sokha', '+855 92 613 229', 'Wat Bo Village, Siem Reap', '2026-10-08', 'APPROVED', 'ACTIVE', null],
    ['50004', 'Long Virieak', 'ឡុង វីរៈ', '2012-11-03', 'Male', c3, 'Long Sitha', '+855 12 714 881', 'Slor Kram, Siem Reap', '2026-10-10', 'APPROVED', 'ACTIVE', null],
    ['50005', 'San Soka', 'សាន សុភា', '2014-03-27', 'Female', c1, 'San Rithy', '+855 12 889 102', 'Kouk Chak, Siem Reap', '2026-10-12', 'APPROVED', 'ACTIVE', s1UserId],
    ['50006', 'Lim Panha', 'លីម បញ្ញា', '2013-09-14', 'Male', c2, 'Lim Chantha', '+855 77 320 991', 'Chreav, Siem Reap', '2026-10-15', 'APPROVED', 'ACTIVE', null],
    ['50007', 'Ly Somala', 'លី សុមាលា', '2015-07-04', 'Female', c4, 'Ly Sophorn', '+855 89 412 007', 'Sambour, Siem Reap', '2026-10-18', 'APPROVED', 'ACTIVE', null],
    ['50008', 'Heng Vichitra', 'ហេង វិចិត្រ', '2014-12-09', 'Male', c3, 'Heng Vanna', '+855 11 908 334', 'Nokor Thum, Siem Reap', '2026-11-02', 'APPROVED', 'ACTIVE', null],
    ['50009', 'Keat SreyPich', 'កើត ស្រីពេជ្រ', '2013-04-30', 'Female', c2, 'Keat Kosal', '+855 96 551 772', 'Sala Kamreuk, Siem Reap', '2026-11-18', 'APPROVED', 'ACTIVE', null],
    ['50010', 'Pich Sovann', 'ពេជ្រ សុវណ្ណ', '2015-02-11', 'Male', c4, 'Pich Sopheak', '+855 15 204 619', 'Svay Dangkum, Siem Reap', '2026-11-28', 'APPROVED', 'ACTIVE', null],
  ] as const;

  for (const s of seedStudents) {
    const id = Number(
      insertStudent.run(
        s[0], s[1], s[2], s[3], s[4], '', s[5], s[6], s[7], s[8], s[9], s[10], s[11], '', s[12]
      ).lastInsertRowid
    );
    studentIds.push(id);
  }

  // Seed class transfer history
  db.prepare(
    `INSERT INTO class_transfers (student_id, from_class_id, to_class_id, effective_date, reason, transferred_by)
     VALUES (?, ?, ?, ?, ?, 1)`
  ).run(studentIds[1], c1, c2, getIsoDateOffset(-14), 'Promoted to Digital Literacy after completing English 1A assessment');

  // Seed core grades for first 10 students
  const insertGrade = db.prepare(
    `INSERT INTO grades (student_id, class_id, subject_id, academic_year_id, semester, score, grade_letter, remarks, recorded_by)
     VALUES (?, ?, ?, ?, 'SEMESTER_1', ?, ?, ?, 1)`
  );
  const sampleGrades: Array<[number, number, number, number, string, string]> = [
    [studentIds[0], c1, subEng, 92, 'A', 'Excellent reading and speaking progress'],
    [studentIds[0], c1, subMath, 86, 'B+', 'Strong arithmetic accuracy'],
    [studentIds[1], c2, subCom, 95, 'A', 'Built interactive Scratch project'],
    [studentIds[2], c1, subEng, 88, 'B+', 'Active participation in group reading'],
    [studentIds[3], c3, subArt, 94, 'A', 'Selected for Siem Reap Youth Photo Exhibition'],
    [studentIds[4], c1, subEng, 84, 'B', 'Consistent homework completion'],
    [studentIds[4], c1, subMath, 88, 'B+', 'Strong daily problem solving'],
    [studentIds[5], c2, subCom, 89, 'B+', 'Great progress in typing and web basics'],
    [studentIds[6], c4, subKhm, 91, 'A', 'Strong Khmer essay writing'],
    [studentIds[7], c3, subArt, 87, 'B+', 'Creative perspective studies'],
    [studentIds[8], c2, subCom, 90, 'A', 'Strong spreadsheet skills'],
    [studentIds[9], c4, subKhm, 83, 'B', 'Clear handwriting and reading'],
  ];
  for (const g of sampleGrades) {
    insertGrade.run(g[0], g[1], g[2], yearRow.id, g[3], g[4], g[5]);
  }

  // Expand to full 110 Khmer students and 7-day rolling real-date attendance
  seedCohortTo110(db);

  // Seed 10 official event categories
  const insertCat = db.prepare(
    'INSERT INTO event_categories (slug, name, name_km, color, is_system) VALUES (?, ?, ?, ?, 1)'
  );
  const categories: Array<[string, string, string, string]> = [
    ['school-activities', 'School Activities', 'សកម្មភាពសាលា', '#087A50'],
    ['examinations', 'Examinations', 'ការប្រឡង', '#DC2626'],
    ['holidays', 'Holidays', 'ថ្ងៃឈប់សម្រាក', '#D97706'],
    ['meetings', 'Meetings', 'កិច្ចប្រជុំ', '#1765D8'],
    ['workshops', 'Workshops', 'សិក្ខាសាលា', '#7C3AED'],
    ['sports-activities', 'Sports Activities', 'សកម្មភាពកីឡា', '#059669'],
    ['student-activities', 'Student Activities', 'សកម្មភាពសិស្ស', '#0284C7'],
    ['parent-meetings', 'Parent Meetings', 'ប្រជុំមាតាបិតា', '#EA580C'],
    ['ngo-events', 'NGO Events', 'ព្រឹត្តិការណ៍អង្គការ', '#DB2777'],
    ['other', 'Other', 'ផ្សេងៗ', '#475569'],
  ];
  const catIds: Record<string, number> = {};
  for (const cat of categories) {
    catIds[cat[0]] = Number(insertCat.run(cat[0], cat[1], cat[2], cat[3]).lastInsertRowid);
  }

  // Seed events around current date
  const insertEvent = db.prepare(
    `INSERT INTO events (
      title, title_km, description, description_km, category_id, start_date, end_date,
      start_time, end_time, location, latitude, longitude, cover_image_url,
      responsible_teacher_id, assigned_class_id, status, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 13.3633, 103.8564, ?, ?, ?, 'SCHEDULED', 1)`
  );
  const ev1 = Number(
    insertEvent.run(
      'Annual Student Art & Photography Exhibition',
      'ពិព័រណ៍គំនូរ និងថតរូបប្រចាំឆ្នាំរបស់សិស្ស',
      'Showcasing student watercolor paintings and documentary photography from Siem Reap.',
      'ការតាំងពិព័រណ៍ស្នាដៃគំនូរពណ៌ទឹក និងរូបថតឯកសាររបស់សិស្សានុសិស្សអង្គការ អញ្ជលី ហៅស៍។',
      catIds['ngo-events'],
      getIsoDateOffset(4),
      getIsoDateOffset(4),
      '09:00',
      '16:00',
      'Anjali House Main Courtyard, Siem Reap',
      '/src/assets/images/art_photography_workshop_1796451008881.jpg',
      t3,
      c3
    ).lastInsertRowid
  );
  const ev2 = Number(
    insertEvent.run(
      'Semester 1 English & Literacy Assessment',
      'ការប្រឡងឆមាសទី ១ ភាសាអង់គ្លេស និងអក្សរសាស្ត្រ',
      'Mid-year reading comprehension, speaking, and writing evaluation for Grade 1-3.',
      'ការវាយតម្លៃការអាន ការនិយាយ និងការសរសេរប្រចាំឆមាសទី ១។',
      catIds['examinations'],
      getIsoDateOffset(10),
      getIsoDateOffset(11),
      '08:00',
      '11:30',
      'Room A1 & A2, Anjali House Campus',
      '/src/assets/images/english_class_learning_1796451009368.jpg',
      t1,
      c1
    ).lastInsertRowid
  );
  insertEvent.run(
    'Guardian-Teacher Community Dialogue',
    'កិច្ចពិភាក្សាអាណាព្យាបាល និងគ្រូបង្រៀន',
    'Quarterly progress review, nutrition support update, and attendance partnership meeting.',
    'កិច្ចប្រជុំពិនិត្យវឌ្ឍនភាពសិក្សា អាហារូបត្ថម្ភ និងវត្តមានសិស្សប្រចាំត្រីមាស។',
    catIds['parent-meetings'],
    getIsoDateOffset(14),
    getIsoDateOffset(14),
    '14:00',
    '16:30',
    'Anjali House Community Hall, Siem Reap',
    '/src/assets/images/anjali_campus_hero_1796451008230.jpg',
    t1,
    null
  );
  const ev4 = Number(
    insertEvent.run(
      'Digital Literacy & Coding Showcase',
      'កម្មវិធីបង្ហាញស្នាដៃកុំព្យូទ័រ និងកូដ',
      'Students present Scratch animations and web literacy projects to mentors.',
      'សិស្សានុសិស្សបង្ហាញគម្រោងគំនូរជីវចល Scratch និងជំនាញកុំព្យូទ័រ។',
      catIds['workshops'],
      getIsoDateOffset(0),
      getIsoDateOffset(0),
      '10:00',
      '12:00',
      'Computer Lab B1, Anjali House',
      '/src/assets/images/computer_lab_session_1796451012978.jpg',
      t2,
      c2
    ).lastInsertRowid
  );

  // Seed event reminders
  db.prepare(
    `INSERT INTO event_reminders (event_id, user_id, minutes_before, remind_at, delivery_status)
     VALUES (?, 1, 60, ?, 'PENDING'),
            (?, 1, 1440, ?, 'PENDING')`
  ).run(ev1, `${getIsoDateOffset(4)} 08:00`, ev2, `${getIsoDateOffset(9)} 08:00`);

  // Seed news
  const insertNews = db.prepare(
    `INSERT INTO news (title, title_km, summary, summary_km, content, content_km, category, image_url, author_id, published_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  );
  insertNews.run(
    '2026-2027 Term Opening & New Digital Literacy Lab',
    'ការបើកបវេសនកាលឆ្នាំសិក្សា ២០២៦-២០២៧ និងបន្ទប់កុំព្យូទ័រថ្មី',
    'Anjali House welcomes 110 students back to Siem Reap campus with upgraded laptops and bilingual learning materials.',
    'អង្គការ អញ្ជលី ហៅស៍ ស្វាគមន៍សិស្សានុសិស្ស ១១០ នាក់ត្រឡប់មកសិក្សាវិញជាមួយបន្ទប់កុំព្យូទ័រថ្មី និងឯកសារសិក្សាពីរភាសា។',
    'Anjali House NGO has officially inaugurated our expanded Digital Literacy Lab in Siem Reap, equipping 25 workstations with offline Khmer-English educational resources and Scratch coding curricula for students in Grades 4 through 6.',
    'អង្គការ អញ្ជលី ហៅស៍ នៅខេត្តសៀមរាប បានសម្ពោធដាក់ឱ្យប្រើប្រាស់បន្ទប់កុំព្យូទ័រថ្មីដែលមានកុំព្យូទ័រចំនួន ២៥ គ្រឿង សម្រាប់បណ្តុះបណ្តាលជំនាញឌីជីថលដល់សិស្សានុសិស្ស។',
    'Campus Update',
    '/src/assets/images/computer_lab_session_1796451012978.jpg',
    getIsoDateOffset(-1)
  );
  insertNews.run(
    'Student Photography Workshop Featured in Siem Reap',
    'សិក្ខាសាលាថតរូបសិស្សានុសិស្សទទួលបានការគាំទ្រនៅសៀមរាប',
    'Young artists capture daily community life and cultural heritage through creative storytelling.',
    'សិស្សានុសិស្សវ័យក្មេងចាប់យករូបភាពជីវភាពសហគមន៍ និងបេតិកភណ្ឌវប្បធម៌តាមរយៈសិល្បៈថតរូប។',
    'Led by teacher Keo Bopha, twenty-five Anjali House students completed an intensive four-week documentary photography and watercolor workshop, preparing pieces for the annual exhibition.',
    'ក្រោមការដឹកនាំរបស់អ្នកគ្រូ កែវ បុប្ផា សិស្សចំនួន ២៥ នាក់បានបញ្ចប់សិក្ខាសាលាថតរូប និងគំនូរពណ៌ទឹក ដើម្បីត្រៀមពិព័រណ៍ប្រចាំឆ្នាំ។',
    'Arts & Culture',
    '/src/assets/images/art_photography_workshop_1796451008881.jpg',
    getIsoDateOffset(-3)
  );
  insertNews.run(
    'Daily Nutrition & Health Checkup Program Report',
    'របាយការណ៍កម្មវិធីអាហារូបត្ថម្ភ និងពិនិត្យសុខភាពប្រចាំថ្ងៃ',
    'Free nutritious lunches and preventive dental checkups continue supporting 100% of enrolled children.',
    'កម្មវិធីអាហារថ្ងៃត្រង់មានជីវជាតិ និងការពិនិត្យសុខភាពមាត់ធ្មេញបន្តគាំទ្រដល់សិស្សានុសិស្សទាំងអស់។',
    'Every school day at Anjali House includes a freshly prepared meal, clean drinking water, and regular health screenings so children can focus on learning in a safe, joyful environment.',
    'រៀងរាល់ថ្ងៃសិក្សានៅ អញ្ជលី ហៅស៍ រួមមានអាហារថ្ងៃត្រង់ស្រស់ៗ ទឹកស្អាត និងការពិនិត្យសុខភាពជាប្រចាំ ដើម្បីជួយឱ្យកុមារសិក្សាដោយក្តីរីករាយ។',
    'Student Welfare',
    '/src/assets/images/english_class_learning_1796451009368.jpg',
    getIsoDateOffset(-6)
  );

  // Seed gallery
  const insertGallery = db.prepare(
    `INSERT INTO gallery (title, title_km, category, image_url, caption, caption_km, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?, 1)`
  );
  insertGallery.run(
    'Morning Campus Courtyard',
    'ទីធ្លាសាលារៀនពេលព្រឹក',
    'Campus',
    '/src/assets/images/anjali_campus_hero_1796451008230.jpg',
    'Students arriving at Anjali House open-air classrooms in Siem Reap.',
    'សិស្សានុសិស្សមកដល់ថ្នាក់រៀននៅសាលា អញ្ជលី ហៅស៍ ខេត្តសៀមរាប។'
  );
  insertGallery.run(
    'English Story Circle',
    'ម៉ោងអានសៀវភៅភាសាអង់គ្លេស',
    'Classrooms',
    '/src/assets/images/english_class_learning_1796451009368.jpg',
    'Interactive reading and storytelling session in Room A1.',
    'សកម្មភាពអានសៀវភៅ និងនិទានរឿងជាមួយគ្រូបង្រៀន។'
  );
  insertGallery.run(
    'Watercolor & Camera Studio',
    'សិល្បៈគំនូរ និងការថតរូប',
    'Arts',
    '/src/assets/images/art_photography_workshop_1796451008881.jpg',
    'Afternoon creative arts veranda where students paint and learn photography.',
    'ថ្នាក់គំនូរពណ៌ទឹក និងការថតរូបពេលរសៀល។'
  );
  insertGallery.run(
    'Digital Literacy Lab',
    'បន្ទប់សិក្សាកុំព្យូទ័រ',
    'Technology',
    '/src/assets/images/computer_lab_session_1796451012978.jpg',
    'Youth learning coding logic and productivity software.',
    'សិស្សានុសិស្សរៀនជំនាញកុំព្យូទ័រ និងការសរសេរកូដ។'
  );

  // Seed Q&A
  const insertQa = db.prepare(
    `INSERT INTO questions (user_id, author_name, subject, question_text, is_private, status, admin_reply, replied_by, replied_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertQa.run(
    s1UserId,
    'San Rithy (Guardian)',
    'After-school English schedule',
    'What time does the English Class 1A afternoon tutoring group finish on Fridays?',
    0,
    'ANSWERED',
    'Friday English tutoring concludes at 4:00 PM, followed by safe bus or bicycle dismissal.',
    1,
    `${getIsoDateOffset(-2)} 10:15:00`
  );
  insertQa.run(
    s1UserId,
    'San Rithy (Guardian)',
    'Annual art exhibition invitation',
    'Can guardians attend the annual art and photography exhibition without prior registration?',
    0,
    'OPEN',
    '',
    null,
    null
  );

  // Seed notifications
  const insertNotif = db.prepare(
    `INSERT INTO notifications (user_id, type, title, title_km, body, body_km, related_entity, related_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertNotif.run(
    null,
    'EVENT_CREATED',
    'Today: Digital Literacy & Coding Showcase',
    'ថ្ងៃនេះ៖ កម្មវិធីបង្ហាញស្នាដៃកុំព្យូទ័រ និងកូដ',
    'Scheduled for today at 10:00 AM in Computer Lab B1.',
    'កាលបរិច្ឆេទ ថ្ងៃនេះ ម៉ោង ១០:០០ ព្រឹក នៅបន្ទប់កុំព្យូទ័រ B1។',
    'events',
    ev4
  );
  insertNotif.run(
    null,
    'ATTENDANCE_ALERT',
    'Morning Attendance Check Completed',
    'ការស្រង់វត្តមានពេលព្រឹកបានបញ្ចប់',
    '110 active students across 4 classes synced with follow-up alerts.',
    'សិស្សចំនួន ១១០ នាក់នៅក្នុង ៤ ថ្នាក់ត្រូវបានកត់ត្រាវត្តមានរួចរាល់។',
    'attendance',
    null
  );

  // Seed settings
  const insertSetting = db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?)');
  insertSetting.run('organization_name', 'Anjali House');
  insertSetting.run('organization_tagline_km', 'អប់រំ ដើម្បីអនាគតកុមារ');
  insertSetting.run('organization_tagline_en', "Education for Children's Future");
  insertSetting.run('address', 'Wat Bo Village, Sala Kamreuk Commune, Siem Reap, Cambodia');
  insertSetting.run('phone', '+855 63 963 822');
  insertSetting.run('email', 'info@anjali-house.com');
  insertSetting.run('facebook', 'https://facebook.com/anjalihouse');
  insertSetting.run('telegram', 'https://t.me/anjalihouse_siemreap');
  insertSetting.run('latitude', '13.3633');
  insertSetting.run('longitude', '103.8564');
  insertSetting.run('default_reminder_minutes', '60');
}

let singletonDb: SqliteDb | null = null;

export function getDb(customPath?: string): SqliteDb {
  if (singletonDb && !customPath) return singletonDb;
  const dbPath = customPath || path.resolve(process.cwd(), 'data', 'anjali_sims.db');
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  initializeSchema(db);
  seedDatabase(db);
  if (!customPath) {
    singletonDb = db;
  }
  return db;
}
