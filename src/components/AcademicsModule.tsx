import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Check, Eye, Pencil, Plus, Trash2, X } from 'lucide-react';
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

interface AcademicsModuleProps {
  tab: 'attendance' | 'grades' | 'classes' | 'transfers' | 'teachers';
}

export const AcademicsModule: React.FC<AcademicsModuleProps> = ({ tab }) => {
  const { lang, tr, user } = useApp();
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
    if (!student || !student.class_id) {
      setError('Select a student assigned to a class.');
      return;
    }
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
    }
  };

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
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
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_attendance')}</h2>
              {!isStaffOrAdmin && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  <Eye className="w-3 h-3" />
                  {lang === 'km' ? 'មើលបានតែប៉ុណ្ណោះ' : 'View-Only Mode'}
                </span>
              )}
            </div>
            <div className="text-xs font-semibold text-[#087A50] dark:text-emerald-400 tabular-nums">
              {tr('attendanceRate')}: {attSummary.rate}% · {tr('present')}: {attSummary.present} · {tr('absent')}:{' '}
              {attSummary.absent} · {tr('late')}: {attSummary.late}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{tr('date')}</label>
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{tr('classLabel')}</label>
              <select
                value={attClassId}
                onChange={(e) => setAttClassId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === 'km' ? c.name_km : c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{tr('session')}</label>
              <select
                value={attSession}
                onChange={(e) => setAttSession(e.target.value as 'FULL_DAY' | 'MORNING' | 'AFTERNOON')}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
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
                  className="w-full py-2 px-4 rounded-lg bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  {tr('saveAttendance')}
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">{tr('fullName')}</th>
                  <th className="py-3 px-4">{tr('status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {students
                  .filter((s) => !attClassId || s.class_id === Number(attClassId))
                  .map((s) => (
                    <tr key={s.id}>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500">#{s.student_code}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {lang === 'km' && s.full_name_km ? s.full_name_km : s.full_name}
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                          {(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={!isStaffOrAdmin}
                              onClick={() => setAttDraft({ ...attDraft, [s.id]: st })}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                                attDraft[s.id] === st
                                  ? st === 'PRESENT'
                                    ? 'bg-[#087A50] text-white'
                                    : st === 'ABSENT'
                                    ? 'bg-red-600 text-white'
                                    : st === 'LATE'
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-[#1765D8] text-white'
                                  : 'text-slate-600 dark:text-slate-400'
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
            {!isStaffOrAdmin && students.filter((s) => !attClassId || s.class_id === Number(attClassId)).length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'km'
                  ? 'គណនីសិស្ស/អាណាព្យាបាលអាចមើលបានតែប៉ុណ្ណោះ។ ប្រវត្តិវត្តមាននឹងបង្ហាញនៅទីនេះនៅពេលគ្រូភ្ជាប់អត្តសញ្ញាណសិស្សរបស់អ្នក។'
                  : 'Student & Parent accounts are view-only. Attendance history appears here once a teacher or admin links your student profile.'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* GRADES */}
      {tab === 'grades' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_grades')}</h2>
              {!isStaffOrAdmin && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  <Eye className="w-3 h-3" />
                  {lang === 'km' ? 'មើលបានតែប៉ុណ្ណោះ' : 'View-Only Mode'}
                </span>
              )}
            </div>
            <div className="text-sm font-semibold text-[#1765D8] tabular-nums">
              {tr('averageScore')}: {avgScore}%
            </div>
          </div>

          {isStaffOrAdmin && (
            <form
              onSubmit={handleSaveGrade}
              className="grid grid-cols-1 sm:grid-cols-6 gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800"
            >
              <select
                required
                value={gradeForm.student_id}
                onChange={(e) => setGradeForm({ ...gradeForm, student_id: e.target.value })}
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="">Select Student</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.student_code} — {s.full_name}
                  </option>
                ))}
              </select>
              <select
                required
                value={gradeForm.subject_id}
                onChange={(e) => setGradeForm({ ...gradeForm, subject_id: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="">{tr('subject')}</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {lang === 'km' ? sub.name_km : sub.name}
                  </option>
                ))}
              </select>
              <select
                value={gradeForm.semester}
                onChange={(e) => setGradeForm({ ...gradeForm, semester: e.target.value as 'SEMESTER_1' | 'SEMESTER_2' })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="SEMESTER_1">Semester 1</option>
                <option value="SEMESTER_2">Semester 2</option>
              </select>
              <input
                type="number"
                min={0}
                max={100}
                required
                value={gradeForm.score}
                onChange={(e) => setGradeForm({ ...gradeForm, score: e.target.value })}
                placeholder="Score 0-100"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-[#1A1F1C] dark:bg-[#087A50] hover:bg-[#087A50] text-white text-xs font-semibold min-h-[44px]"
              >
                {tr('addGrade')}
              </button>
            </form>
          )}

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">{tr('fullName')}</th>
                  <th className="py-3 px-4">{tr('subject')}</th>
                  <th className="py-3 px-4">{tr('semester')}</th>
                  <th className="py-3 px-4 text-right">{tr('score')}</th>
                  <th className="py-3 px-4 text-right">{tr('gradeLetter')}</th>
                  {isStaffOrAdmin && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {grades.map((g) => {
                  const isEditing = editingGradeId === g.id;
                  return (
                    <tr key={g.id}>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500">#{g.student_code}</td>
                      <td className="py-3 px-4 font-medium">
                        {lang === 'km' && g.student_name_km ? g.student_name_km : g.student_name}
                      </td>
                      <td className="py-3 px-4 text-xs">{lang === 'km' ? g.subject_name_km : g.subject_name}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">{g.semester}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={editGradeDraft.score}
                            onChange={(e) => setEditGradeDraft({ ...editGradeDraft, score: e.target.value })}
                            aria-label="Edit grade score"
                            className="w-20 px-2 py-1 text-right rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                          />
                        ) : (
                          g.score
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-[#087A50] dark:text-emerald-400">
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
                                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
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
                                  className="p-1.5 rounded-lg text-[#1765D8] hover:bg-blue-50 dark:hover:bg-blue-950"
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
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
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
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_classes')}</h2>
            {!isStaffOrAdmin && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <Eye className="w-3 h-3" />
                {lang === 'km' ? 'មើលបានតែប៉ុណ្ណោះ' : 'View-Only Mode'}
              </span>
            )}
          </div>
          {isStaffOrAdmin && (
            <form
              onSubmit={handleCreateClass}
              className="grid grid-cols-1 sm:grid-cols-6 gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800"
            >
              <input
                type="text"
                required
                placeholder="Code (e.g. ENG-2B)"
                value={classForm.class_code}
                onChange={(e) => setClassForm({ ...classForm, class_code: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Class Name (EN)"
                value={classForm.name}
                onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                placeholder="Class Name (KM)"
                value={classForm.name_km}
                onChange={(e) => setClassForm({ ...classForm, name_km: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Program"
                value={classForm.program}
                onChange={(e) => setClassForm({ ...classForm, program: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <select
                value={classForm.teacher_id}
                onChange={(e) => setClassForm({ ...classForm, teacher_id: e.target.value })}
                aria-label="Class Teacher"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="">Assign Teacher</option>
                {teachers.map((tc) => (
                  <option key={tc.id} value={tc.id}>
                    {tc.full_name}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Cap"
                  value={classForm.capacity}
                  onChange={(e) => setClassForm({ ...classForm, capacity: e.target.value })}
                  className="w-20 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  {tr('add')}
                </button>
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
                  className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editClassDraft.name}
                          onChange={(e) => setEditClassDraft({ ...editClassDraft, name: e.target.value })}
                          placeholder="Class Name (EN)"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                        <input
                          type="text"
                          value={editClassDraft.name_km}
                          onChange={(e) => setEditClassDraft({ ...editClassDraft, name_km: e.target.value })}
                          placeholder="Class Name (KM)"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                        <input
                          type="text"
                          value={editClassDraft.program}
                          onChange={(e) => setEditClassDraft({ ...editClassDraft, program: e.target.value })}
                          placeholder="Program"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                        <select
                          value={editClassDraft.teacher_id}
                          onChange={(e) => setEditClassDraft({ ...editClassDraft, teacher_id: e.target.value })}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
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
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          value={editClassDraft.capacity}
                          onChange={(e) => setEditClassDraft({ ...editClassDraft, capacity: e.target.value })}
                          placeholder="Capacity"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        value={editClassDraft.schedule}
                        onChange={(e) => setEditClassDraft({ ...editClassDraft, schedule: e.target.value })}
                        placeholder="Schedule"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingClassId(null)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                        >
                          {tr('cancel')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateClass(c.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#087A50] text-white text-xs font-semibold"
                        >
                          {tr('save')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono-tabular text-xs text-slate-400">
                            {c.class_code} · {c.room}
                          </div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                            {lang === 'km' ? c.name_km : c.name}
                          </h3>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {c.program} · {c.teacher_name || 'Unassigned'}
                          </div>
                        </div>
                        {isStaffOrAdmin && (
                          <div className="flex items-center gap-1">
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
                              className="p-1.5 rounded-lg text-[#1765D8] hover:bg-blue-50 dark:hover:bg-blue-950"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClass(c.id)}
                              aria-label={`Delete class ${c.name}`}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="flex justify-between text-xs mb-1 tabular-nums">
                          <span className="text-slate-500">{c.schedule}</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {enrolled} / {c.capacity}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full bg-[#087A50]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CLASS TRANSFERS */}
      {tab === 'transfers' && (
        <div className="space-y-6">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_transfers')}</h2>

          {isStaffOrAdmin && (
            <form
              onSubmit={handleTransferSubmit}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <ArrowRightLeft className="w-4 h-4 text-[#1765D8]" />
                <span>{tr('newTransfer')}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('nav_students')} *
                  </label>
                  <select
                    required
                    value={transferForm.student_id}
                    onChange={(e) => setTransferForm({ ...transferForm, student_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="">Select Student</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        #{s.student_code} — {s.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('fromClass')}
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={selectedTransferStudent?.class_name || '—'}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('toClass')} *
                  </label>
                  <select
                    required
                    value={transferForm.to_class_id}
                    onChange={(e) => setTransferForm({ ...transferForm, to_class_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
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
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('effectiveDate')} *
                  </label>
                  <input
                    type="date"
                    required
                    value={transferForm.effective_date}
                    onChange={(e) => setTransferForm({ ...transferForm, effective_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  placeholder={tr('transferReason')}
                  value={transferForm.reason}
                  onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#1765D8] hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  {tr('confirmTransfer')}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 font-semibold text-sm">
              {tr('transferHistory')}
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">{tr('fullName')}</th>
                  <th className="py-3 px-4">{tr('fromClass')}</th>
                  <th className="py-3 px-4">{tr('toClass')}</th>
                  <th className="py-3 px-4">{tr('effectiveDate')}</th>
                  <th className="py-3 px-4">{tr('transferReason')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {transfers.map((ct) => (
                  <tr key={ct.id}>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500">#{ct.student_code}</td>
                    <td className="py-3 px-4 font-medium">{ct.student_name}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">{ct.from_class_name || '—'}</td>
                    <td className="py-3 px-4 text-xs font-semibold text-[#087A50] dark:text-emerald-400">
                      {ct.to_class_name}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums">{ct.effective_date}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">{ct.reason || '—'}</td>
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
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_teachers')}</h2>
          {isStaffOrAdmin && (
            <form
              onSubmit={handleCreateTeacher}
              className="grid grid-cols-1 sm:grid-cols-6 gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800"
            >
              <input
                type="text"
                required
                placeholder="Full Name (EN)"
                value={teacherForm.full_name}
                onChange={(e) => setTeacherForm({ ...teacherForm, full_name: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                placeholder="Full Name (KM)"
                value={teacherForm.full_name_km}
                onChange={(e) => setTeacherForm({ ...teacherForm, full_name_km: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Specialty"
                value={teacherForm.subject_specialty}
                onChange={(e) => setTeacherForm({ ...teacherForm, subject_specialty: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Phone"
                value={teacherForm.phone}
                onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={teacherForm.email}
                onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold"
              >
                {tr('add')}
              </button>
            </form>
          )}

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">{tr('fullName')}</th>
                  <th className="py-3 px-4">Specialty</th>
                  <th className="py-3 px-4">{tr('phone')}</th>
                  <th className="py-3 px-4">{tr('nav_classes')}</th>
                  {isStaffOrAdmin && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {teachers.map((tc) => {
                  const isEditing = editingTeacherId === tc.id;
                  return (
                    <tr key={tc.id}>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500">{tc.teacher_code}</td>
                      <td className="py-3 px-4 font-medium">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editTeacherDraft.full_name}
                            onChange={(e) => setEditTeacherDraft({ ...editTeacherDraft, full_name: e.target.value })}
                            className="w-36 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                          />
                        ) : (
                          lang === 'km' && tc.full_name_km ? tc.full_name_km : tc.full_name
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editTeacherDraft.subject_specialty}
                            onChange={(e) =>
                              setEditTeacherDraft({ ...editTeacherDraft, subject_specialty: e.target.value })
                            }
                            className="w-36 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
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
                              className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                            />
                            <input
                              type="email"
                              value={editTeacherDraft.email}
                              onChange={(e) => setEditTeacherDraft({ ...editTeacherDraft, email: e.target.value })}
                              className="w-36 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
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
                                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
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
