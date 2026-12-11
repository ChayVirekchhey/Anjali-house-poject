import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Award, BookOpen, Check, Clock, Eye, GraduationCap, MapPin, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  AttendanceItem,
  ClassItem,
  ClassTransferItem,
  GradeItem,
  StudentItem,
  SubjectItem,
  TeacherItem,
} from '../types';
import { apiRequest } from '../utils/api';
import { getGradeTone } from '../utils/dashboardHelpers';
import {
  compactErrors,
  hasFieldErrors,
  validateEmail,
  validateNumberRange,
  validateRequired,
  type FieldErrors,
} from '../utils/formValidation';
import { syncAttendanceSnapshotToFirestore } from '../services/firestoreSync';

interface AcademicsModuleProps {
  tab: 'attendance' | 'grades' | 'classes' | 'transfers' | 'teachers';
}

export const AcademicsModule: React.FC<AcademicsModuleProps> = ({ tab }) => {
  const { lang, tr, user, firebaseUser } = useApp();
  const isStaffOrAdmin = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [attendance, setAttendance] = useState<AttendanceItem[]>([]);
  const [attSummary, setAttSummary] = useState({ total: 0, present: 0, absent: 0, late: 0, excused: 0, rate: 0 });
  const [grades, setGrades] = useState<GradeItem[]>([]);
  const [avgScore, setAvgScore] = useState(0);
  const [transfers, setTransfers] = useState<ClassTransferItem[]>([]);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Attendance controls
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attClassId, setAttClassId] = useState('');
  const [attSession, setAttSession] = useState<'FULL_DAY' | 'MORNING' | 'AFTERNOON'>('FULL_DAY');
  const [attDraft, setAttDraft] = useState<Record<number, 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED'>>({});

  // Grade form
  const [gradeForm, setGradeForm] = useState({
    student_id: '',
    subject_id: '',
    semester: 'SEMESTER_1' as 'SEMESTER_1' | 'SEMESTER_2',
    score: '85',
    remarks: '',
  });

  // Class form
  const [classForm, setClassForm] = useState({
    class_code: '',
    name: '',
    name_km: '',
    program: 'English Program',
    grade_level: 'Grade 1-3',
    teacher_id: '',
    capacity: '30',
    room: 'Room A3',
    schedule: 'Mon-Fri 08:00-10:00',
  });

  // Transfer form
  const [transferForm, setTransferForm] = useState({
    student_id: '',
    to_class_id: '',
    effective_date: new Date().toISOString().slice(0, 10),
    reason: '',
  });

  // Teacher form
  const [teacherForm, setTeacherForm] = useState({
    full_name: '',
    full_name_km: '',
    gender: 'Female',
    subject_specialty: '',
    phone: '',
    email: '',
  });

  // Inline edit states (Teachers & Admin)
  const [editingGradeId, setEditingGradeId] = useState<number | null>(null);
  const [editGradeDraft, setEditGradeDraft] = useState({ score: '', remarks: '' });

  const [editingClassId, setEditingClassId] = useState<number | null>(null);
  const [editClassDraft, setEditClassDraft] = useState({
    name: '',
    name_km: '',
    program: '',
    grade_level: '',
    teacher_id: '',
    capacity: '30',
    room: '',
    schedule: '',
  });

  const [editingTeacherId, setEditingTeacherId] = useState<number | null>(null);
  const [editTeacherDraft, setEditTeacherDraft] = useState({
    full_name: '',
    full_name_km: '',
    subject_specialty: '',
    phone: '',
    email: '',
  });
  const [selectedClassDetail, setSelectedClassDetail] = useState<ClassItem | null>(null);
  const [formErrors, setFormErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const clearFieldError = (key: string) => {
    setFormErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  useEffect(() => {
    setFormErrors({});
  }, [tab]);

  const loadBase = useCallback(async () => {
    setError('');
    try {
      const [clRes, stRes, subRes] = await Promise.all([
        apiRequest<{ items: ClassItem[] }>('/classes'),
        apiRequest<{ items: StudentItem[] }>('/students?limit=200'),
        apiRequest<{ items: SubjectItem[] }>('/subjects'),
      ]);
      setClasses(clRes.items);
      setStudents(stRes.items);
      setSubjects(subRes.items);
      if (!attClassId && clRes.items[0]) {
        setAttClassId(String(clRes.items[0].id));
      }
      if (isStaffOrAdmin) {
        const [tRes, trRes] = await Promise.all([
          apiRequest<{ items: TeacherItem[] }>('/teachers'),
          apiRequest<{ items: ClassTransferItem[] }>('/class-transfers'),
        ]);
        setTeachers(tRes.items);
        setTransfers(trRes.items);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load academic data');
    }
  }, [attClassId, isStaffOrAdmin]);

  const loadAttendance = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (attDate) qs.set('date', attDate);
      if (attClassId) qs.set('classId', attClassId);
      const res = await apiRequest<{
        items: AttendanceItem[];
        summary: { total: number; present: number; absent: number; late: number; excused: number; rate: number };
      }>(`/attendance?${qs.toString()}`);
      setAttendance(res.items);
      setAttSummary(res.summary);

      const draft: Record<number, 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED'> = {};
      for (const s of students) {
        if (!attClassId || s.class_id === Number(attClassId)) {
          const existing = res.items.find((a) => a.student_id === s.id);
          draft[s.id] = existing ? existing.status : 'PRESENT';
        }
      }
      setAttDraft(draft);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load attendance');
    }
  }, [attDate, attClassId, students]);

  const loadGrades = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: GradeItem[]; averageScore: number }>('/grades');
      setGrades(res.items);
      setAvgScore(res.averageScore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load grades');
    }
  }, []);

  useEffect(() => {
    loadBase();
  }, [loadBase]);

  useEffect(() => {
    if (tab === 'attendance' && students.length > 0) loadAttendance();
    if (tab === 'grades') loadGrades();
  }, [tab, students.length, loadAttendance, loadGrades]);

  const handleSaveAttendance = async () => {
    setError('');
    setNotice('');
    if (!attClassId) return;
    const classStudents = students.filter((s) => s.class_id === Number(attClassId) && s.status === 'ACTIVE');
    const records = classStudents.map((s) => ({
      studentId: s.id,
      status: attDraft[s.id] || 'PRESENT',
    }));
    if (records.length === 0) {
      setError('No active students in selected class.');
      return;
    }
    try {
      const res = await apiRequest<{ inserted: number; updated: number }>('/attendance', {
        method: 'POST',
        body: JSON.stringify({
          class_id: Number(attClassId),
          attendance_date: attDate,
          session: attSession,
          records,
          allow_update: true,
        }),
      });
      setNotice(`Attendance saved (${res.inserted} new, ${res.updated} updated).`);
      if (firebaseUser) {
        const clsObj = classes.find((c) => c.id === Number(attClassId));
        await syncAttendanceSnapshotToFirestore({
          classId: attClassId,
          className: clsObj?.name || `Class ${attClassId}`,
          attendanceDate: attDate,
          presentCount: records.filter((r) => r.status === 'PRESENT').length,
          absentCount: records.filter((r) => r.status === 'ABSENT').length,
          lateCount: records.filter((r) => r.status === 'LATE').length,
          excusedCount: records.filter((r) => r.status === 'EXCUSED').length,
        }).catch(() => undefined);
      }
      await loadAttendance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save attendance');
    }
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const student = students.find((s) => s.id === Number(gradeForm.student_id));
    const errs = compactErrors({
      grade_student_id:
        validateRequired(gradeForm.student_id, lang, 'Student', 'សិស្ស') ||
        (!student || !student.class_id
          ? lang === 'km'
            ? 'សូមជ្រើសរើសសិស្សដែលមានថ្នាក់រៀន។'
            : 'Select a student assigned to a class.'
          : undefined),
      grade_subject_id: validateRequired(gradeForm.subject_id, lang, 'Subject', 'មុខវិជ្ជា'),
      grade_score: validateNumberRange(gradeForm.score, 0, 100, lang, 'Score', 'ពិន្ទុ'),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs) || !student) return;

    setSubmitting(true);
    try {
      const res = await apiRequest<{ grade_letter: string }>('/grades', {
        method: 'POST',
        body: JSON.stringify({
          student_id: student.id,
          class_id: student.class_id,
          subject_id: Number(gradeForm.subject_id),
          semester: gradeForm.semester,
          score: Number(gradeForm.score),
          remarks: gradeForm.remarks,
        }),
      });
      setNotice(`Grade saved (${res.grade_letter}).`);
      await loadGrades();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save grade');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateGrade = async (id: number) => {
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ grade_letter: string }>(`/grades/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          score: Number(editGradeDraft.score),
          remarks: editGradeDraft.remarks,
        }),
      });
      setEditingGradeId(null);
      setNotice(`Grade updated (${res.grade_letter}).`);
      await loadGrades();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update grade');
    }
  };

  const handleDeleteGrade = async (id: number) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/grades/${id}`, { method: 'DELETE' });
      setNotice('Grade deleted.');
      await loadGrades();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete grade');
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const errs = compactErrors({
      class_code: validateRequired(classForm.class_code, lang, 'Class Code', 'លេខកូដថ្នាក់'),
      class_name: validateRequired(classForm.name, lang, 'Class Name', 'ឈ្មោះថ្នាក់'),
      class_program: validateRequired(classForm.program, lang, 'Program', 'កម្មវិធីសិក្សា'),
      class_capacity: validateNumberRange(classForm.capacity, 1, 200, lang, 'Capacity', 'ចំនួនសិស្សអតិបរមា'),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await apiRequest('/classes', {
        method: 'POST',
        body: JSON.stringify({
          ...classForm,
          teacher_id: classForm.teacher_id ? Number(classForm.teacher_id) : null,
          capacity: Number(classForm.capacity),
        }),
      });
      setNotice('Class created.');
      setClassForm({ ...classForm, class_code: '', name: '', name_km: '' });
      await loadBase();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create class');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateClass = async (id: number) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/classes/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...editClassDraft,
          teacher_id: editClassDraft.teacher_id ? Number(editClassDraft.teacher_id) : null,
          capacity: Number(editClassDraft.capacity),
        }),
      });
      setEditingClassId(null);
      setNotice('Class updated.');
      await loadBase();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update class');
    }
  };

  const handleDeleteClass = async (id: number) => {
    setError('');
    try {
      await apiRequest(`/classes/${id}`, { method: 'DELETE' });
      setNotice('Class deleted.');
      await loadBase();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete class');
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const errs = compactErrors({
      transfer_student_id: validateRequired(transferForm.student_id, lang, 'Student', 'សិស្ស'),
      transfer_to_class_id: validateRequired(transferForm.to_class_id, lang, 'Destination Class', 'ថ្នាក់គោលដៅ'),
      transfer_effective_date: validateRequired(transferForm.effective_date, lang, 'Effective Date', 'កាលបរិច្ឆេទអនុវត្ត'),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await apiRequest('/class-transfers', {
        method: 'POST',
        body: JSON.stringify({
          student_id: Number(transferForm.student_id),
          to_class_id: Number(transferForm.to_class_id),
          effective_date: transferForm.effective_date,
          reason: transferForm.reason,
        }),
      });
      setNotice(
        lang === 'km'
          ? 'ការផ្ទេរថ្នាក់រៀនត្រូវបានអនុវត្តដោយជោគជ័យ។'
          : 'Student class transfer completed atomically.'
      );
      setTransferForm({ ...transferForm, student_id: '', to_class_id: '', reason: '' });
      await loadBase();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const errs = compactErrors({
      teacher_full_name: validateRequired(teacherForm.full_name, lang, 'Full Name', 'ឈ្មោះពេញ'),
      teacher_specialty: validateRequired(teacherForm.subject_specialty, lang, 'Specialty', 'ឯកទេស'),
      teacher_phone: validateRequired(teacherForm.phone, lang, 'Phone', 'លេខទូរស័ព្ទ'),
      teacher_email: validateEmail(teacherForm.email, lang),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await apiRequest('/teachers', {
        method: 'POST',
        body: JSON.stringify(teacherForm),
      });
      setNotice('Teacher profile created.');
      setTeacherForm({ full_name: '', full_name_km: '', gender: 'Female', subject_specialty: '', phone: '', email: '' });
      await loadBase();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add teacher');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateTeacher = async (id: number) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/teachers/${id}`, {
        method: 'PUT',
        body: JSON.stringify(editTeacherDraft),
      });
      setEditingTeacherId(null);
      setNotice('Teacher profile updated.');
      await loadBase();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update teacher');
    }
  };

  const handleDeleteTeacher = async (id: number) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/teachers/${id}`, { method: 'DELETE' });
      setNotice('Teacher profile removed.');
      await loadBase();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete teacher');
    }
  };

  const selectedTransferStudent = students.find((s) => s.id === Number(transferForm.student_id));

  return (
    <div className="space-y-5">
      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* ATTENDANCE */}
      {tab === 'attendance' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_attendance')}</h2>
              {!isStaffOrAdmin && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EAF2FF] dark:bg-[#1765D8]/25 text-[#1765D8] dark:text-blue-300">
                  <Eye className="w-3 h-3" />
                  {tr('viewOnlyBadge')}
                </span>
              )}
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#CFFF35] text-[#202938] text-xs font-bold tabular-nums w-fit">
              {tr('attendanceRate')}: {attSummary.rate}%
            </div>
          </div>

          {/* 4-Card Attendance Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3.5 rounded-[18px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10">
              <div className="text-[11px] font-medium text-[#64716B] dark:text-[#89958E]">{tr('present')}</div>
              <div className="text-xl font-bold text-[#087A50] dark:text-[#CFFF35] tabular-nums mt-0.5">{attSummary.present}</div>
            </div>
            <div className="p-3.5 rounded-[18px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10">
              <div className="text-[11px] font-medium text-[#64716B] dark:text-[#89958E]">{tr('absent')}</div>
              <div className="text-xl font-bold text-[#B93A25] dark:text-red-400 tabular-nums mt-0.5">{attSummary.absent}</div>
            </div>
            <div className="p-3.5 rounded-[18px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10">
              <div className="text-[11px] font-medium text-[#64716B] dark:text-[#89958E]">{tr('late')}</div>
              <div className="text-xl font-bold text-amber-600 dark:text-amber-300 tabular-nums mt-0.5">{attSummary.late}</div>
            </div>
            <div className="p-3.5 rounded-[18px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10">
              <div className="text-[11px] font-medium text-[#64716B] dark:text-[#89958E]">{tr('excused')}</div>
              <div className="text-xl font-bold text-[#1765D8] dark:text-blue-300 tabular-nums mt-0.5">{attSummary.excused}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white dark:bg-[#16221B] p-4 rounded-[20px] border border-[#202938]/8 dark:border-white/10">
            <div>
              <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">{tr('date')}</label>
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">{tr('classLabel')}</label>
              <select
                value={attClassId}
                onChange={(e) => setAttClassId(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === 'km' ? c.name_km : c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">{tr('session')}</label>
              <select
                value={attSession}
                onChange={(e) => setAttSession(e.target.value as 'FULL_DAY' | 'MORNING' | 'AFTERNOON')}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm"
              >
                <option value="FULL_DAY">Full Day</option>
                <option value="MORNING">Morning</option>
                <option value="AFTERNOON">Afternoon</option>
              </select>
            </div>
            {isStaffOrAdmin && (
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={handleSaveAttendance}
                  className="w-full min-h-[44px] py-2 px-4 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  {tr('saveAttendance')}
                </button>
              </div>
            )}
          </div>

          {/* Mobile Attendance Cards */}
          <div className="space-y-2.5 md:hidden">
            {students
              .filter((s) => !attClassId || s.class_id === Number(attClassId))
              .map((s) => (
                <div
                  key={`att-m-${s.id}`}
                  className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#202938] dark:text-white truncate">
                        {lang === 'km' && s.full_name_km ? s.full_name_km : s.full_name}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[#64716B] dark:text-[#89958E]">
                        #{s.student_code}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const).map((st) => {
                      const active = attDraft[s.id] === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={!isStaffOrAdmin}
                          onClick={() => setAttDraft({ ...attDraft, [s.id]: st })}
                          className={`min-h-[40px] px-1.5 text-[11px] font-semibold rounded-xl transition-colors ${
                            active
                              ? st === 'PRESENT'
                                ? 'bg-[#087A50] text-white'
                                : st === 'ABSENT'
                                  ? 'bg-[#B93A25] text-white'
                                  : st === 'LATE'
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-[#1765D8] text-white'
                              : 'bg-[#F7F9FC] dark:bg-[#0B1510] text-[#64716B] dark:text-[#89958E]'
                          }`}
                        >
                          {st === 'PRESENT'
                            ? tr('present')
                            : st === 'ABSENT'
                              ? tr('absent')
                              : st === 'LATE'
                                ? tr('late')
                                : tr('excused')}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
          </div>

          {/* Desktop Attendance Table */}
          <div className="hidden md:block rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#202938]/8 dark:border-white/10 text-xs font-medium text-[#64716B] dark:text-[#89958E]">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">{tr('fullName')}</th>
                  <th className="py-3 px-4">{tr('status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202938]/6 dark:divide-white/8 text-sm">
                {students
                  .filter((s) => !attClassId || s.class_id === Number(attClassId))
                  .map((s) => (
                    <tr key={s.id}>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-[#64716B] dark:text-[#89958E]">#{s.student_code}</td>
                      <td className="py-3 px-4 font-medium text-[#202938] dark:text-white">
                        {lang === 'km' && s.full_name_km ? s.full_name_km : s.full_name}
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1 bg-[#F7F9FC] dark:bg-[#0B1510] p-1 rounded-xl">
                          {(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={!isStaffOrAdmin}
                              onClick={() => setAttDraft({ ...attDraft, [s.id]: st })}
                              className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                                attDraft[s.id] === st
                                  ? st === 'PRESENT'
                                    ? 'bg-[#087A50] text-white'
                                    : st === 'ABSENT'
                                      ? 'bg-[#B93A25] text-white'
                                      : st === 'LATE'
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-[#1765D8] text-white'
                                  : 'text-[#64716B] dark:text-[#89958E]'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {!isStaffOrAdmin && students.filter((s) => !attClassId || s.class_id === Number(attClassId)).length === 0 && (
            <div className="p-6 text-center text-xs text-[#64716B] dark:text-[#89958E] rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10">
              {lang === 'km'
                ? 'គណនីសិស្ស/អាណាព្យាបាលអាចមើលបានតែប៉ុណ្ណោះ។ ប្រវត្តិវត្តមាននឹងបង្ហាញនៅទីនេះនៅពេលគ្រូភ្ជាប់អត្តសញ្ញាណសិស្សរបស់អ្នក។'
                : 'Student & Parent accounts are view-only. Attendance history appears here once a teacher or admin links your student profile.'}
            </div>
          )}

          {/* Attendance History Strip */}
          {attendance.length > 0 && (
            <div className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#64716B] dark:text-[#89958E]">
                  {tr('attendanceHistory')}
                </h3>
                <span className="text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] tabular-nums">
                  {attendance.length}
                </span>
              </div>
              <div className="divide-y divide-[#202938]/6 dark:divide-white/8 text-xs max-h-56 overflow-y-auto">
                {attendance.slice(0, 12).map((item) => (
                  <div key={item.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#202938] dark:text-white truncate block">
                        {lang === 'km' && item.student_name_km ? item.student_name_km : item.student_name || `#${item.student_id}`}
                      </span>
                      <span className="text-[11px] text-[#64716B] dark:text-[#89958E] tabular-nums">
                        {item.attendance_date} · {item.session}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                        item.status === 'PRESENT'
                          ? 'bg-[#CFFF35] text-[#202938]'
                          : item.status === 'ABSENT'
                            ? 'bg-red-500/15 text-[#B93A25] dark:text-red-300'
                            : item.status === 'LATE'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-[#EAF2FF] dark:bg-[#1765D8]/25 text-[#1765D8] dark:text-blue-300'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* GRADES / RESULTS */}
      {tab === 'grades' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_grades')}</h2>
              {!isStaffOrAdmin && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EAF2FF] dark:bg-[#1765D8]/25 text-[#1765D8] dark:text-blue-300">
                  <Eye className="w-3 h-3" />
                  {tr('viewOnlyBadge')}
                </span>
              )}
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#CFFF35] text-[#202938] text-xs font-bold tabular-nums">
              <Award className="w-3.5 h-3.5" />
              <span>
                {tr('averageScore')}: {avgScore}%
              </span>
            </div>
          </div>

          {/* Subject Performance Summary */}
          {subjects.length > 0 && grades.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {subjects.slice(0, 4).map((sub) => {
                const subGrades = grades.filter((g) => g.subject_id === sub.id);
                const subAvg =
                  subGrades.length > 0
                    ? Math.round((subGrades.reduce((sum, g) => sum + g.score, 0) / subGrades.length) * 10) / 10
                    : 0;
                return (
                  <div
                    key={sub.id}
                    className="p-3.5 rounded-[18px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10"
                  >
                    <div className="text-[11px] text-[#64716B] dark:text-[#89958E] truncate">
                      {lang === 'km' && sub.name_km ? sub.name_km : sub.name}
                    </div>
                    <div className="text-lg font-bold text-[#087A50] dark:text-[#CFFF35] tabular-nums mt-1">
                      {subGrades.length > 0 ? `${subAvg}%` : '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {isStaffOrAdmin && (
            <form
              noValidate
              onSubmit={handleSaveGrade}
              className="grid grid-cols-1 sm:grid-cols-6 gap-3 bg-white dark:bg-[#16221B] p-4 rounded-[20px] border border-[#202938]/8 dark:border-white/10 items-start"
            >
              <div className="sm:col-span-2">
                <select
                  aria-label={tr('nav_students')}
                  value={gradeForm.student_id}
                  onChange={(e) => {
                    setGradeForm({ ...gradeForm, student_id: e.target.value });
                    clearFieldError('grade_student_id');
                  }}
                  aria-invalid={Boolean(formErrors.grade_student_id)}
                  className={`w-full min-h-[42px] px-3 py-2 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                    formErrors.grade_student_id ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                >
                  <option value="">Select Student *</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      #{s.student_code} — {s.full_name}
                    </option>
                  ))}
                </select>
                {formErrors.grade_student_id && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.grade_student_id}</p>
                )}
              </div>
              <div>
                <select
                  aria-label={tr('subject')}
                  value={gradeForm.subject_id}
                  onChange={(e) => {
                    setGradeForm({ ...gradeForm, subject_id: e.target.value });
                    clearFieldError('grade_subject_id');
                  }}
                  aria-invalid={Boolean(formErrors.grade_subject_id)}
                  className={`w-full min-h-[42px] px-3 py-2 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                    formErrors.grade_subject_id ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                >
                  <option value="">{tr('subject')} *</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {lang === 'km' ? sub.name_km : sub.name}
                    </option>
                  ))}
                </select>
                {formErrors.grade_subject_id && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.grade_subject_id}</p>
                )}
              </div>
              <select
                aria-label={tr('semester')}
                value={gradeForm.semester}
                onChange={(e) => setGradeForm({ ...gradeForm, semester: e.target.value as 'SEMESTER_1' | 'SEMESTER_2' })}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm"
              >
                <option value="SEMESTER_1">Semester 1</option>
                <option value="SEMESTER_2">Semester 2</option>
              </select>
              <div>
                <input
                  type="number"
                  inputMode="numeric"
                  value={gradeForm.score}
                  onChange={(e) => {
                    setGradeForm({ ...gradeForm, score: e.target.value });
                    clearFieldError('grade_score');
                  }}
                  placeholder="Score 0-100 *"
                  aria-invalid={Boolean(formErrors.grade_score)}
                  className={`w-full min-h-[42px] px-3 py-2 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                    formErrors.grade_score ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                />
                {formErrors.grade_score && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.grade_score}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold min-h-[44px] disabled:opacity-60"
              >
                {submitting ? tr('loading') : tr('addGrade')}
              </button>
            </form>
          )}

          {/* Mobile Grade Cards */}
          <div className="space-y-2.5 md:hidden">
            {grades.map((g) => {
              const tone = getGradeTone(g.grade_letter);
              const chipStyle =
                tone === 'excellent'
                  ? 'bg-[#CFFF35] text-[#202938]'
                  : tone === 'good'
                    ? 'bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#34D399]'
                    : tone === 'average'
                      ? 'bg-[#EAF2FF] dark:bg-[#1765D8]/25 text-[#1765D8] dark:text-blue-300'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
              return (
                <div
                  key={`grade-m-${g.id}`}
                  className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#202938] dark:text-white truncate">
                      {lang === 'km' && g.student_name_km ? g.student_name_km : g.student_name}
                    </div>
                    <div className="text-xs text-[#64716B] dark:text-[#89958E] truncate mt-0.5">
                      {lang === 'km' ? g.subject_name_km : g.subject_name} · {g.semester}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-bold tabular-nums">{g.score}%</span>
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${chipStyle}`}>
                      {g.grade_letter}
                    </span>
                  </div>
                </div>
              );
            })}
            {grades.length === 0 && (
              <div className="p-6 text-center text-xs text-[#64716B] dark:text-[#89958E] rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10">
                {!isStaffOrAdmin
                  ? lang === 'km'
                    ? 'មិនទាន់មានពិន្ទុបង្ហាញទេ (គណនីមើលបានតែប៉ុណ្ណោះ)។'
                    : 'No linked grades yet. Student & Parent accounts can view grades once linked by a teacher or admin.'
                  : 'No grades recorded yet.'}
              </div>
            )}
          </div>

          <div className="hidden md:block rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#202938]/8 dark:border-white/10 text-xs font-medium text-[#64716B] dark:text-[#89958E]">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">{tr('fullName')}</th>
                  <th className="py-3 px-4">{tr('subject')}</th>
                  <th className="py-3 px-4">{tr('semester')}</th>
                  <th className="py-3 px-4 text-right">{tr('score')}</th>
                  <th className="py-3 px-4 text-right">{tr('gradeLetter')}</th>
                  {isStaffOrAdmin && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202938]/6 dark:divide-white/8 text-sm">
                {grades.map((g) => {
                  const isEditing = editingGradeId === g.id;
                  return (
                    <tr key={g.id}>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-[#64716B] dark:text-[#89958E]">#{g.student_code}</td>
                      <td className="py-3 px-4 font-medium">
                        {lang === 'km' && g.student_name_km ? g.student_name_km : g.student_name}
                      </td>
                      <td className="py-3 px-4 text-xs">{lang === 'km' ? g.subject_name_km : g.subject_name}</td>
                      <td className="py-3 px-4 text-xs text-[#64716B] dark:text-[#89958E]">{g.semester}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={editGradeDraft.score}
                            onChange={(e) => setEditGradeDraft({ ...editGradeDraft, score: e.target.value })}
                            aria-label="Edit grade score"
                            className="w-20 px-2 py-1 text-right rounded border border-[#202938]/15 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs"
                          />
                        ) : (
                          g.score
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-[#087A50] dark:text-[#CFFF35]">
                        {g.grade_letter}
                      </td>
                      {isStaffOrAdmin && (
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateGrade(g.id)}
                                  aria-label={`Save grade ${g.id}`}
                                  className="p-1.5 rounded-lg bg-[#087A50] text-white hover:bg-[#075638]"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingGradeId(null)}
                                  aria-label="Cancel grade edit"
                                  className="p-1.5 rounded-lg bg-[#F7F9FC] dark:bg-[#0B1510] text-[#64716B] dark:text-[#89958E]"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingGradeId(g.id);
                                    setEditGradeDraft({ score: String(g.score), remarks: g.remarks || '' });
                                  }}
                                  aria-label={`Edit grade for ${g.student_name}`}
                                  className="p-1.5 rounded-lg text-[#1765D8] hover:bg-[#EAF2FF] dark:hover:bg-[#1765D8]/20"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteGrade(g.id)}
                                  aria-label={`Delete grade for ${g.student_name}`}
                                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {grades.length === 0 && (
              <div className="p-6 text-center text-xs text-[#64716B] dark:text-[#89958E]">
                {!isStaffOrAdmin
                  ? lang === 'km'
                    ? 'មិនទាន់មានពិន្ទុបង្ហាញទេ (គណនីមើលបានតែប៉ុណ្ណោះ)។'
                    : 'No linked grades yet. Student & Parent accounts can view grades once linked by a teacher or admin.'
                  : 'No grades recorded yet.'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CLASSES */}
      {tab === 'classes' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_classes')}</h2>
            {!isStaffOrAdmin && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EAF2FF] dark:bg-[#1765D8]/25 text-[#1765D8] dark:text-blue-300">
                <Eye className="w-3 h-3" />
                {tr('viewOnlyBadge')}
              </span>
            )}
          </div>
          {isStaffOrAdmin && (
            <form
              noValidate
              onSubmit={handleCreateClass}
              className="grid grid-cols-1 sm:grid-cols-6 gap-3 bg-white dark:bg-[#16221B] p-4 rounded-[20px] border border-[#202938]/8 dark:border-white/10 items-start"
            >
              <div>
                <input
                  type="text"
                  placeholder="Code (e.g. ENG-2B) *"
                  value={classForm.class_code}
                  onChange={(e) => {
                    setClassForm({ ...classForm, class_code: e.target.value });
                    clearFieldError('class_code');
                  }}
                  aria-invalid={Boolean(formErrors.class_code)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                    formErrors.class_code ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                />
                {formErrors.class_code && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.class_code}</p>
                )}
              </div>
              <div>
                <input
                  type="text"
                  placeholder="Class Name (EN) *"
                  value={classForm.name}
                  onChange={(e) => {
                    setClassForm({ ...classForm, name: e.target.value });
                    clearFieldError('class_name');
                  }}
                  aria-invalid={Boolean(formErrors.class_name)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                    formErrors.class_name ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                />
                {formErrors.class_name && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.class_name}</p>
                )}
              </div>
              <input
                type="text"
                placeholder="Class Name (KM)"
                value={classForm.name_km}
                onChange={(e) => setClassForm({ ...classForm, name_km: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
              />
              <div>
                <input
                  type="text"
                  placeholder="Program *"
                  value={classForm.program}
                  onChange={(e) => {
                    setClassForm({ ...classForm, program: e.target.value });
                    clearFieldError('class_program');
                  }}
                  aria-invalid={Boolean(formErrors.class_program)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                    formErrors.class_program ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                />
                {formErrors.class_program && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.class_program}</p>
                )}
              </div>
              <select
                value={classForm.teacher_id}
                onChange={(e) => setClassForm({ ...classForm, teacher_id: e.target.value })}
                aria-label="Class Teacher"
                className="px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
              >
                <option value="">Assign Teacher</option>
                {teachers.map((tc) => (
                  <option key={tc.id} value={tc.id}>
                    {tc.full_name}
                  </option>
                ))}
              </select>
              <div className="space-y-1">
                <div className="flex gap-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    placeholder="Cap"
                    value={classForm.capacity}
                    onChange={(e) => {
                      setClassForm({ ...classForm, capacity: e.target.value });
                      clearFieldError('class_capacity');
                    }}
                    aria-invalid={Boolean(formErrors.class_capacity)}
                    className={`w-20 px-3 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.class_capacity ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold disabled:opacity-60"
                  >
                    <Plus className="w-4 h-4" />
                    {submitting ? tr('loading') : tr('add')}
                  </button>
                </div>
                {formErrors.class_capacity && (
                  <p className="text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.class_capacity}</p>
                )}
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {classes.map((c) => {
              const enrolled = c.enrolled_count ?? 0;
              const pct = Math.min(100, Math.round((enrolled / c.capacity) * 100));
              const isEditing = editingClassId === c.id;
              return (
                <div
                  key={c.id}
                  className="p-5 rounded-[22px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 shadow-[0_2px_10px_rgba(11,21,16,0.03)] dark:shadow-none space-y-3"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editClassDraft.name}
                          onChange={(e) => setEditClassDraft({ ...editClassDraft, name: e.target.value })}
                          placeholder="Class Name (EN)"
                          className="px-2.5 py-1.5 rounded-lg border border-[#202938]/15 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs"
                        />
                        <input
                          type="text"
                          value={editClassDraft.name_km}
                          onChange={(e) => setEditClassDraft({ ...editClassDraft, name_km: e.target.value })}
                          placeholder="Class Name (KM)"
                          className="px-2.5 py-1.5 rounded-lg border border-[#202938]/15 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs"
                        />
                        <input
                          type="text"
                          value={editClassDraft.program}
                          onChange={(e) => setEditClassDraft({ ...editClassDraft, program: e.target.value })}
                          placeholder="Program"
                          className="px-2.5 py-1.5 rounded-lg border border-[#202938]/15 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs"
                        />
                        <select
                          value={editClassDraft.teacher_id}
                          onChange={(e) => setEditClassDraft({ ...editClassDraft, teacher_id: e.target.value })}
                          className="px-2.5 py-1.5 rounded-lg border border-[#202938]/15 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs"
                        >
                          <option value="">Unassigned</option>
                          {teachers.map((tc) => (
                            <option key={tc.id} value={tc.id}>
                              {tc.full_name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editClassDraft.room}
                          onChange={(e) => setEditClassDraft({ ...editClassDraft, room: e.target.value })}
                          placeholder="Room"
                          className="px-2.5 py-1.5 rounded-lg border border-[#202938]/15 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          value={editClassDraft.capacity}
                          onChange={(e) => setEditClassDraft({ ...editClassDraft, capacity: e.target.value })}
                          placeholder="Capacity"
                          className="px-2.5 py-1.5 rounded-lg border border-[#202938]/15 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        value={editClassDraft.schedule}
                        onChange={(e) => setEditClassDraft({ ...editClassDraft, schedule: e.target.value })}
                        placeholder="Schedule"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#202938]/15 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingClassId(null)}
                          className="px-3 py-1.5 rounded-full border border-[#202938]/12 dark:border-white/15 text-xs font-semibold"
                        >
                          {tr('cancel')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateClass(c.id)}
                          className="px-3.5 py-1.5 rounded-full bg-[#087A50] text-white text-xs font-semibold"
                        >
                          {tr('save')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-2xl bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] flex items-center justify-center shrink-0">
                            <GraduationCap className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-mono-tabular text-xs font-semibold text-[#087A50] dark:text-[#CFFF35]">
                              {c.class_code} · {c.room}
                            </div>
                            <h3 className="text-base font-bold text-[#202938] dark:text-white mt-0.5 truncate">
                              {lang === 'km' ? c.name_km : c.name}
                            </h3>
                            <div className="text-xs text-[#64716B] dark:text-[#89958E] mt-0.5 truncate">
                              {c.program} · {c.teacher_name || 'Unassigned'}
                            </div>
                          </div>
                        </div>
                        {isStaffOrAdmin && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingClassId(c.id);
                                setEditClassDraft({
                                  name: c.name,
                                  name_km: c.name_km || '',
                                  program: c.program,
                                  grade_level: c.grade_level || '',
                                  teacher_id: c.teacher_id ? String(c.teacher_id) : '',
                                  capacity: String(c.capacity),
                                  room: c.room || '',
                                  schedule: c.schedule || '',
                                });
                              }}
                              aria-label={`Edit class ${c.name}`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-[#1765D8] hover:bg-[#EAF2FF] dark:hover:bg-[#1765D8]/20"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClass(c.id)}
                              aria-label={`Delete class ${c.name}`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-[#B93A25] dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="flex justify-between text-xs mb-1.5 tabular-nums">
                          <span className="text-[#64716B] dark:text-[#89958E] inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {c.schedule}
                          </span>
                          <span className="font-semibold text-[#202938] dark:text-white">
                            {enrolled} / {c.capacity}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#E8F5EE] dark:bg-[#0B1510] overflow-hidden">
                          <div className="h-full bg-[#087A50] dark:bg-[#CFFF35]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() => setSelectedClassDetail(c)}
                          className="min-h-[36px] px-3.5 rounded-full bg-[#F7F9FC] dark:bg-[#0B1510] border border-[#202938]/8 dark:border-white/10 text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] hover:border-[#087A50]/40"
                        >
                          {tr('classDetails')}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Class Details Modal */}
          {selectedClassDetail && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
            >
              <div className="w-full max-w-lg rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/12 p-5 shadow-xl space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono-tabular font-semibold text-[#087A50] dark:text-[#CFFF35]">
                      {selectedClassDetail.class_code} · {selectedClassDetail.program}
                    </div>
                    <h3 className="text-lg font-bold text-[#202938] dark:text-white mt-0.5">
                      {lang === 'km' ? selectedClassDetail.name_km : selectedClassDetail.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedClassDetail(null)}
                    aria-label={tr('close')}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[#89958E] hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-[#F7F9FC] dark:bg-[#0B1510] text-xs">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#087A50] shrink-0" />
                    <span className="truncate">{selectedClassDetail.teacher_name || 'Unassigned'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#1765D8] shrink-0" />
                    <span className="truncate">{selectedClassDetail.room}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#087A50] shrink-0" />
                    <span className="truncate">{selectedClassDetail.schedule}</span>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <Users className="w-4 h-4 text-[#1765D8] shrink-0" />
                    <span>
                      {selectedClassDetail.enrolled_count ?? 0} / {selectedClassDetail.capacity}
                    </span>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#64716B] dark:text-[#89958E] mb-2">
                    {tr('nav_students')}
                  </h4>
                  <div className="max-h-48 overflow-y-auto divide-y divide-[#202938]/6 dark:divide-white/8 text-xs">
                    {students.filter((st) => st.class_id === selectedClassDetail.id).length === 0 ? (
                      <p className="py-4 text-center text-[#89958E]">{tr('noRecords')}</p>
                    ) : (
                      students
                        .filter((st) => st.class_id === selectedClassDetail.id)
                        .map((st) => (
                          <div key={st.id} className="py-2 flex items-center justify-between gap-2">
                            <span className="font-medium truncate">
                              {lang === 'km' && st.full_name_km ? st.full_name_km : st.full_name}
                            </span>
                            <span className="font-mono-tabular text-[#89958E] shrink-0">#{st.student_code}</span>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* CLASS TRANSFERS */}
      {tab === 'transfers' && (
        <div className="space-y-6">
          <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_transfers')}</h2>

          {isStaffOrAdmin && (
            <form
              noValidate
              onSubmit={handleTransferSubmit}
              className="p-5 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 space-y-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[#202938] dark:text-white">
                <ArrowRightLeft className="w-4 h-4 text-[#1765D8]" />
                <span>{tr('newTransfer')}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                    {tr('nav_students')} *
                  </label>
                  <select
                    value={transferForm.student_id}
                    onChange={(e) => {
                      setTransferForm({ ...transferForm, student_id: e.target.value });
                      clearFieldError('transfer_student_id');
                    }}
                    aria-invalid={Boolean(formErrors.transfer_student_id)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.transfer_student_id ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  >
                    <option value="">Select Student</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        #{s.student_code} — {s.full_name}
                      </option>
                    ))}
                  </select>
                  {formErrors.transfer_student_id && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.transfer_student_id}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                    {tr('fromClass')}
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={selectedTransferStudent?.class_name || '—'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#202938]/10 dark:border-white/10 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#64716B] dark:text-[#89958E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                    {tr('toClass')} *
                  </label>
                  <select
                    value={transferForm.to_class_id}
                    onChange={(e) => {
                      setTransferForm({ ...transferForm, to_class_id: e.target.value });
                      clearFieldError('transfer_to_class_id');
                    }}
                    aria-invalid={Boolean(formErrors.transfer_to_class_id)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.transfer_to_class_id ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  >
                    <option value="">Select Destination Class</option>
                    {classes.map((c) => {
                      const available = Math.max(0, c.capacity - (c.enrolled_count ?? 0));
                      return (
                        <option key={c.id} value={c.id} disabled={c.id === selectedTransferStudent?.class_id}>
                          {c.name} ({available} {tr('availableSeats')})
                        </option>
                      );
                    })}
                  </select>
                  {formErrors.transfer_to_class_id && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.transfer_to_class_id}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                    {tr('effectiveDate')} *
                  </label>
                  <input
                    type="date"
                    value={transferForm.effective_date}
                    onChange={(e) => {
                      setTransferForm({ ...transferForm, effective_date: e.target.value });
                      clearFieldError('transfer_effective_date');
                    }}
                    aria-invalid={Boolean(formErrors.transfer_effective_date)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.transfer_effective_date ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {formErrors.transfer_effective_date && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.transfer_effective_date}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  placeholder={tr('transferReason')}
                  value={transferForm.reason}
                  onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] px-5 py-2 rounded-full bg-[#1765D8] hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                >
                  {submitting ? tr('loading') : tr('confirmTransfer')}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[#202938]/8 dark:border-white/10 font-semibold text-sm text-[#202938] dark:text-white">
              {tr('transferHistory')}
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#202938]/8 dark:border-white/10 text-xs font-medium text-[#64716B] dark:text-[#89958E]">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">{tr('fullName')}</th>
                  <th className="py-3 px-4">{tr('fromClass')}</th>
                  <th className="py-3 px-4">{tr('toClass')}</th>
                  <th className="py-3 px-4">{tr('effectiveDate')}</th>
                  <th className="py-3 px-4">{tr('transferReason')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202938]/6 dark:divide-white/8 text-sm">
                {transfers.map((ct) => (
                  <tr key={ct.id}>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#64716B] dark:text-[#89958E]">#{ct.student_code}</td>
                    <td className="py-3 px-4 font-medium text-[#202938] dark:text-white">{ct.student_name}</td>
                    <td className="py-3 px-4 text-xs text-[#64716B] dark:text-[#89958E]">{ct.from_class_name || '—'}</td>
                    <td className="py-3 px-4 text-xs font-semibold text-[#087A50] dark:text-[#CFFF35]">
                      {ct.to_class_name}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums">{ct.effective_date}</td>
                    <td className="py-3 px-4 text-xs text-[#64716B] dark:text-[#89958E]">{ct.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TEACHERS */}
      {tab === 'teachers' && (
        <div className="space-y-5">
          <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_teachers')}</h2>
          {isStaffOrAdmin && (
            <form
              noValidate
              onSubmit={handleCreateTeacher}
              className="grid grid-cols-1 sm:grid-cols-6 gap-3 bg-white dark:bg-[#16221B] p-4 rounded-[20px] border border-[#202938]/8 dark:border-white/10 items-start"
            >
              <div>
                <input
                  type="text"
                  placeholder="Full Name (EN) *"
                  value={teacherForm.full_name}
                  onChange={(e) => {
                    setTeacherForm({ ...teacherForm, full_name: e.target.value });
                    clearFieldError('teacher_full_name');
                  }}
                  aria-invalid={Boolean(formErrors.teacher_full_name)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                    formErrors.teacher_full_name ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                />
                {formErrors.teacher_full_name && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.teacher_full_name}</p>
                )}
              </div>
              <input
                type="text"
                placeholder="Full Name (KM)"
                value={teacherForm.full_name_km}
                onChange={(e) => setTeacherForm({ ...teacherForm, full_name_km: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
              />
              <div>
                <input
                  type="text"
                  placeholder="Specialty *"
                  value={teacherForm.subject_specialty}
                  onChange={(e) => {
                    setTeacherForm({ ...teacherForm, subject_specialty: e.target.value });
                    clearFieldError('teacher_specialty');
                  }}
                  aria-invalid={Boolean(formErrors.teacher_specialty)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                    formErrors.teacher_specialty ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                />
                {formErrors.teacher_specialty && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.teacher_specialty}</p>
                )}
              </div>
              <div>
                <input
                  type="tel"
                  inputMode="tel"
                  placeholder="Phone *"
                  value={teacherForm.phone}
                  onChange={(e) => {
                    setTeacherForm({ ...teacherForm, phone: e.target.value });
                    clearFieldError('teacher_phone');
                  }}
                  aria-invalid={Boolean(formErrors.teacher_phone)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                    formErrors.teacher_phone ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                />
                {formErrors.teacher_phone && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.teacher_phone}</p>
                )}
              </div>
              <div>
                <input
                  type="email"
                  inputMode="email"
                  placeholder="Email *"
                  value={teacherForm.email}
                  onChange={(e) => {
                    setTeacherForm({ ...teacherForm, email: e.target.value });
                    clearFieldError('teacher_email');
                  }}
                  aria-invalid={Boolean(formErrors.teacher_email)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                    formErrors.teacher_email ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                />
                {formErrors.teacher_email && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.teacher_email}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold disabled:opacity-60"
              >
                {submitting ? tr('loading') : tr('add')}
              </button>
            </form>
          )}

          <div className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#202938]/8 dark:border-white/10 text-xs font-medium text-[#64716B] dark:text-[#89958E]">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">{tr('fullName')}</th>
                  <th className="py-3 px-4">Specialty</th>
                  <th className="py-3 px-4">{tr('phone')}</th>
                  <th className="py-3 px-4">{tr('nav_classes')}</th>
                  {isStaffOrAdmin && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202938]/6 dark:divide-white/8 text-sm">
                {teachers.map((tc) => {
                  const isEditing = editingTeacherId === tc.id;
                  return (
                    <tr key={tc.id}>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-[#64716B] dark:text-[#89958E]">{tc.teacher_code}</td>
                      <td className="py-3 px-4 font-medium text-[#202938] dark:text-white">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editTeacherDraft.full_name}
                            onChange={(e) => setEditTeacherDraft({ ...editTeacherDraft, full_name: e.target.value })}
                            className="w-36 px-2.5 py-1.5 rounded-lg border border-[#202938]/15 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs"
                          />
                        ) : (
                          lang === 'km' && tc.full_name_km ? tc.full_name_km : tc.full_name
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#64716B] dark:text-[#89958E]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editTeacherDraft.subject_specialty}
                            onChange={(e) =>
                              setEditTeacherDraft({ ...editTeacherDraft, subject_specialty: e.target.value })
                            }
                            className="w-36 px-2.5 py-1.5 rounded-lg border border-[#202938]/15 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs"
                          />
                        ) : (
                          tc.subject_specialty
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs tabular-nums">
                        {isEditing ? (
                          <div className="flex gap-1">
                            <input
                              type="text"
                              value={editTeacherDraft.phone}
                              onChange={(e) => setEditTeacherDraft({ ...editTeacherDraft, phone: e.target.value })}
                              className="w-24 px-2.5 py-1.5 rounded-lg border border-[#202938]/15 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs"
                            />
                            <input
                              type="email"
                              value={editTeacherDraft.email}
                              onChange={(e) => setEditTeacherDraft({ ...editTeacherDraft, email: e.target.value })}
                              className="w-36 px-2.5 py-1.5 rounded-lg border border-[#202938]/15 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs"
                            />
                          </div>
                        ) : (
                          `${tc.phone} · ${tc.email}`
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold tabular-nums">{tc.class_count ?? 0}</td>
                      {isStaffOrAdmin && (
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateTeacher(tc.id)}
                                  aria-label={`Save teacher ${tc.full_name}`}
                                  className="p-1.5 rounded-lg bg-[#087A50] text-white"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingTeacherId(null)}
                                  aria-label="Cancel teacher edit"
                                  className="p-1.5 rounded-lg bg-[#F7F9FC] dark:bg-[#0B1510] text-[#64716B] dark:text-[#89958E]"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTeacherId(tc.id);
                                    setEditTeacherDraft({
                                      full_name: tc.full_name,
                                      full_name_km: tc.full_name_km || '',
                                      subject_specialty: tc.subject_specialty,
                                      phone: tc.phone,
                                      email: tc.email,
                                    });
                                  }}
                                  aria-label={`Edit teacher ${tc.full_name}`}
                                  className="p-1.5 rounded-lg text-[#1765D8] hover:bg-blue-50 dark:hover:bg-blue-950"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTeacher(tc.id)}
                                  aria-label={`Delete teacher ${tc.full_name}`}
                                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
