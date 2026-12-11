import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').notNull(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  fullNameKm: text('full_name_km').default('').notNull(),
  role: text('role').default('STUDENT').notNull(),
  phone: text('phone').default('').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const classes = pgTable('classes', {
  id: serial('id').primaryKey(),
  classCode: text('class_code').notNull().unique(),
  name: text('name').notNull(),
  nameKm: text('name_km').default('').notNull(),
  teacherName: text('teacher_name').default('').notNull(),
  room: text('room').default('').notNull(),
  schedule: text('schedule').default('').notNull(),
  capacity: integer('capacity').default(30).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  studentCode: text('student_code').notNull().unique(),
  fullName: text('full_name').notNull(),
  fullNameKm: text('full_name_km').default('').notNull(),
  gender: text('gender').notNull(),
  classId: integer('class_id').references(() => classes.id),
  guardianUserId: integer('guardian_user_id').references(() => users.id),
  guardianName: text('guardian_name').default('').notNull(),
  guardianPhone: text('guardian_phone').default('').notNull(),
  status: text('status').default('ACTIVE').notNull(),
  registrationStatus: text('registration_status').default('APPROVED').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    classId: integer('class_id')
      .references(() => classes.id, { onDelete: 'cascade' })
      .notNull(),
    attendanceDate: text('attendance_date').notNull(),
    status: text('status').notNull(),
    notes: text('notes').default('').notNull(),
    recordedByUid: text('recorded_by_uid').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('attendance_student_class_date_idx').on(
      table.studentId,
      table.classId,
      table.attendanceDate
    ),
  ]
);

export const gradeRecords = pgTable(
  'grade_records',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    classId: integer('class_id')
      .references(() => classes.id, { onDelete: 'cascade' })
      .notNull(),
    subject: text('subject').notNull(),
    term: text('term').notNull(),
    score: real('score').notNull(),
    maxScore: real('max_score').default(100).notNull(),
    gradeLetter: text('grade_letter').notNull(),
    recordedByUid: text('recorded_by_uid').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('grades_student_class_subject_term_idx').on(
      table.studentId,
      table.classId,
      table.subject,
      table.term
    ),
  ]
);

export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  titleKm: text('title_km').default('').notNull(),
  body: text('body').notNull(),
  bodyKm: text('body_km').default('').notNull(),
  category: text('category').default('Campus Update').notNull(),
  authorUserId: integer('author_user_id').references(() => users.id),
  isPublished: boolean('is_published').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: integer('entity_id'),
  detailsJson: text('details_json').default('{}').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  students: many(students),
  announcements: many(announcements),
  auditLogs: many(auditLogs),
}));

export const classesRelations = relations(classes, ({ many }) => ({
  students: many(students),
  attendanceRecords: many(attendanceRecords),
  gradeRecords: many(gradeRecords),
}));

export const studentsRelations = relations(students, ({ one, many }) => ({
  schoolClass: one(classes, {
    fields: [students.classId],
    references: [classes.id],
  }),
  guardian: one(users, {
    fields: [students.guardianUserId],
    references: [users.id],
  }),
  attendanceRecords: many(attendanceRecords),
  gradeRecords: many(gradeRecords),
}));

export const attendanceRelations = relations(attendanceRecords, ({ one }) => ({
  student: one(students, {
    fields: [attendanceRecords.studentId],
    references: [students.id],
  }),
  schoolClass: one(classes, {
    fields: [attendanceRecords.classId],
    references: [classes.id],
  }),
}));

export const gradesRelations = relations(gradeRecords, ({ one }) => ({
  student: one(students, {
    fields: [gradeRecords.studentId],
    references: [students.id],
  }),
  schoolClass: one(classes, {
    fields: [gradeRecords.classId],
    references: [classes.id],
  }),
}));

export const announcementsRelations = relations(announcements, ({ one }) => ({
  author: one(users, {
    fields: [announcements.authorUserId],
    references: [users.id],
  }),
}));
