import { count, desc, eq } from 'drizzle-orm';
import { db, isCloudSqlConfigured } from './index.ts';
import {
  announcements,
  attendanceRecords,
  classes,
  gradeRecords,
  students,
  users,
} from './schema.ts';

export interface UpsertCloudSqlUserInput {
  uid: string;
  username: string;
  email: string;
  fullName: string;
  fullNameKm?: string;
  role: 'ADMIN' | 'STAFF' | 'STUDENT';
  phone?: string;
}

export async function getOrCreateUser(input: UpsertCloudSqlUserInput) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid: input.uid,
        username: input.username,
        email: input.email,
        fullName: input.fullName,
        fullNameKm: input.fullNameKm ?? '',
        role: input.role,
        phone: input.phone ?? '',
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: input.email,
          fullName: input.fullName,
          fullNameKm: input.fullNameKm ?? '',
          role: input.role,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getCloudSqlProfileByUid(uid: string) {
  try {
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        username: users.username,
        email: users.email,
        fullName: users.fullName,
        fullNameKm: users.fullNameKm,
        role: users.role,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database profile lookup failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getStudentsForGuardianUid(uid: string) {
  try {
    return await db
      .select({
        id: students.id,
        studentCode: students.studentCode,
        fullName: students.fullName,
        fullNameKm: students.fullNameKm,
        status: students.status,
        className: classes.name,
      })
      .from(students)
      .innerJoin(users, eq(students.guardianUserId, users.id))
      .leftJoin(classes, eq(students.classId, classes.id))
      .where(eq(users.uid, uid));
  } catch (error) {
    console.error('Database guardian students query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getCloudSqlSummaryMetrics() {
  try {
    const [studentCountRow] = await db.select({ total: count() }).from(students);
    const [classCountRow] = await db.select({ total: count() }).from(classes);
    const [attendanceCountRow] = await db.select({ total: count() }).from(attendanceRecords);
    const [gradeCountRow] = await db.select({ total: count() }).from(gradeRecords);
    const recentAnnouncements = await db
      .select({
        id: announcements.id,
        title: announcements.title,
        titleKm: announcements.titleKm,
        category: announcements.category,
        createdAt: announcements.createdAt,
      })
      .from(announcements)
      .orderBy(desc(announcements.createdAt))
      .limit(5);

    return {
      totalStudents: Number(studentCountRow?.total ?? 0),
      totalClasses: Number(classCountRow?.total ?? 0),
      totalAttendanceRecords: Number(attendanceCountRow?.total ?? 0),
      totalGradeRecords: Number(gradeCountRow?.total ?? 0),
      recentAnnouncements,
    };
  } catch (error) {
    console.error('Database summary metrics query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function syncLocalUserToCloudSqlSafely(input: UpsertCloudSqlUserInput): Promise<void> {
  if (!isCloudSqlConfigured()) return;
  try {
    await getOrCreateUser(input);
  } catch {
    // Non-fatal mirror when Cloud SQL is warming or offline in isolated unit tests
  }
}
