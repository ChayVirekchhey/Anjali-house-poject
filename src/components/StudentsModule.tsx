import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit2,
  Eye,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ClassItem, StudentItem } from '../types';
import { apiRequest, getAuthToken, readFileAsDataUrl } from '../utils/api';
import { compactErrors, hasFieldErrors, validateRequired, type FieldErrors } from '../utils/formValidation';
import {
  filterStudentsList,
  paginateList,
  sortStudentsList,
  type SortDirection,
  type StudentSortField,
} from '../utils/studentsTable';

interface StudentsModuleProps {
  mode: 'students' | 'registration';
  initialSearch?: string;
}

type StudentFormErrorKey = 'full_name' | 'date_of_birth' | 'guardian_name' | 'guardian_phone' | 'address';

export const StudentsModule: React.FC<StudentsModuleProps> = ({ mode, initialSearch = '' }) => {
  const { lang, tr, user } = useApp();
  const isStaffOrAdmin = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [students, setStudents] = useState<StudentItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState(initialSearch);
  const [filterClassId, setFilterClassId] = useState('');
  const [filterReg, setFilterReg] = useState(mode === 'registration' ? 'PENDING' : '');
  const [filterGender, setFilterGender] = useState('');
  const [sortField, setSortField] = useState<StudentSortField>('student_code');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [visibleCount, setVisibleCount] = useState(25);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Form Modal
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<StudentFormErrorKey>>({});
  const [editingStudent, setEditingStudent] = useState<StudentItem | null>(null);
  const [formState, setFormState] = useState({
    student_code: '',
    full_name: '',
    full_name_km: '',
    date_of_birth: '2014-01-15',
    gender: 'Female' as 'Male' | 'Female' | 'Other',
    class_id: '',
    guardian_name: '',
    guardian_phone: '',
    address: '',
    enrollment_date: new Date().toISOString().slice(0, 10),
    photo_url: '',
    notes: '',
    registration_status: isStaffOrAdmin ? 'APPROVED' : 'PENDING',
  });

  // Profile Drawer / Modal
  const [profileData, setProfileData] = useState<{
    item: StudentItem;
    attendance: Array<{ id: number; attendance_date: string; session: string; status: string }>;
    grades: Array<{ id: number; subject_name: string; subject_name_km: string; semester: string; score: number; grade_letter: string }>;
    transfers: Array<{ id: number; from_class_name: string | null; to_class_name: string; effective_date: string; reason: string }>;
  } | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  useEffect(() => {
    setFilterReg(mode === 'registration' ? 'PENDING' : '');
    setPage(1);
  }, [mode]);

  useEffect(() => {
    setSearch(initialSearch);
    setPage(1);
  }, [initialSearch]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      qs.set('limit', '250');

      const [stRes, clRes] = await Promise.all([
        apiRequest<{ items: StudentItem[] }>(`/students?${qs.toString()}`),
        apiRequest<{ items: ClassItem[] }>('/classes'),
      ]);
      setStudents(stRes.items);
      setClasses(clRes.items);
      setVisibleCount(25);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load students');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredStudents = useMemo(
    () =>
      filterStudentsList(students, {
        search,
        classId: filterClassId,
        regStatus: filterReg,
        gender: filterGender,
      }),
    [students, search, filterClassId, filterReg, filterGender]
  );

  const sortedStudents = useMemo(
    () => sortStudentsList(filteredStudents, sortField, sortDir),
    [filteredStudents, sortField, sortDir]
  );

  const paginated = useMemo(
    () => paginateList(sortedStudents, page, pageSize),
    [sortedStudents, page, pageSize]
  );

  const toggleSort = (field: StudentSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
    setPage(1);
  };

  const handleExportCsv = async () => {
    setError('');
    setExportingCsv(true);
    try {
      const token = getAuthToken();
      const response = await fetch('/api/reports/export?type=students&format=csv', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        throw new Error('Failed to export CSV');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `anjali-house-students-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(lang === 'km' ? 'បានទាញយកបញ្ជីសិស្ស CSV ដោយជោគជ័យ។' : 'Exported student list CSV.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExportingCsv(false);
    }
  };

  const openCreateForm = () => {
    setEditingStudent(null);
    setFieldErrors({});
    setFormState({
      student_code: '',
      full_name: '',
      full_name_km: '',
      date_of_birth: '2014-05-10',
      gender: 'Female',
      class_id: classes[0]?.id ? String(classes[0].id) : '',
      guardian_name: '',
      guardian_phone: '',
      address: 'Siem Reap, Cambodia',
      enrollment_date: new Date().toISOString().slice(0, 10),
      photo_url: '',
      notes: '',
      registration_status: isStaffOrAdmin && mode === 'students' ? 'APPROVED' : 'PENDING',
    });
    setShowForm(true);
  };

  const openEditForm = (s: StudentItem) => {
    setEditingStudent(s);
    setFieldErrors({});
    setFormState({
      student_code: s.student_code,
      full_name: s.full_name,
      full_name_km: s.full_name_km || '',
      date_of_birth: s.date_of_birth,
      gender: s.gender,
      class_id: s.class_id ? String(s.class_id) : '',
      guardian_name: s.guardian_name,
      guardian_phone: s.guardian_phone,
      address: s.address,
      enrollment_date: s.enrollment_date,
      photo_url: s.photo_url || '',
      notes: s.notes || '',
      registration_status: s.registration_status,
    });
    setShowForm(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setFormState((prev) => ({ ...prev, photo_url: dataUrl }));
    } catch {
      setError(lang === 'km' ? 'មិនអាចអានរូបភាពដែលបានជ្រើសរើសបានទេ។' : 'Could not read selected image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    const nextErrors = compactErrors<StudentFormErrorKey>({
      full_name: validateRequired(formState.full_name, lang, 'Full Name (English)', 'ឈ្មោះពេញ (អង់គ្លេស)'),
      date_of_birth: validateRequired(formState.date_of_birth, lang, 'Date of Birth', 'ថ្ងៃខែឆ្នាំកំណើត'),
      guardian_name: validateRequired(formState.guardian_name, lang, 'Guardian Name', 'ឈ្មោះអាណាព្យាបាល'),
      guardian_phone: validateRequired(formState.guardian_phone, lang, 'Guardian Phone', 'លេខទូរស័ព្ទអាណាព្យាបាល'),
      address: validateRequired(formState.address, lang, 'Address', 'អាសយដ្ឋាន'),
    });
    setFieldErrors(nextErrors);
    if (hasFieldErrors(nextErrors)) {
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...formState,
        class_id: formState.class_id ? Number(formState.class_id) : null,
      };
      if (editingStudent) {
        await apiRequest(`/students/${editingStudent.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setNotice(lang === 'km' ? 'បានកែប្រែព័ត៌មានសិស្សដោយជោគជ័យ។' : 'Student record updated.');
      } else {
        await apiRequest('/students', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice(
          lang === 'km'
            ? 'បានបញ្ជូនពាក្យចុះឈ្មោះសិស្សដោយជោគជ័យ។'
            : 'Student registration saved successfully.'
        );
      }
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save student');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (id: number, decision: 'APPROVED' | 'REJECTED') => {
    setError('');
    try {
      await apiRequest(`/students/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setNotice(`Registration ${decision.toLowerCase()}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleDelete = async (id: number) => {
    setError('');
    try {
      await apiRequest(`/students/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      setNotice(lang === 'km' ? 'បានលុបសិស្សចេញពីបញ្ជី។' : 'Student removed.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete student');
    }
  };

  const openProfile = async (id: number) => {
    try {
      const res = await apiRequest<{
        item: StudentItem;
        attendance: Array<{ id: number; attendance_date: string; session: string; status: string }>;
        grades: Array<{ id: number; subject_name: string; subject_name_km: string; semester: string; score: number; grade_letter: string }>;
        transfers: Array<{ id: number; from_class_name: string | null; to_class_name: string; effective_date: string; reason: string }>;
      }>(`/students/${id}`);
      setProfileData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile');
    }
  };

  const renderSortIcon = (field: StudentSortField) => (
    <ArrowUpDown
      className={`w-3.5 h-3.5 inline-block ml-1 ${
        sortField === field ? 'text-[#087A50] dark:text-[#CFFF35]' : 'opacity-45'
      }`}
    />
  );

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#202938] dark:text-white">
            {mode === 'registration' ? tr('nav_registration') : tr('nav_students')}
          </h2>
          <p className="text-xs text-[#64716B] dark:text-[#89958E] mt-0.5 tabular-nums">
            {filteredStudents.length} / {students.length} {tr('nav_students')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isStaffOrAdmin && (
            <button
              type="button"
              disabled={exportingCsv}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/12 dark:border-white/15 text-[#202938] dark:text-white px-4 py-2.5 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap min-h-[44px]"
            >
              <Download className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35]" />
              <span>{tr('exportCsv')}</span>
            </button>
          )}
          {isStaffOrAdmin ? (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-2 rounded-full bg-[#087A50] hover:bg-[#075638] text-white px-5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              {tr('registerStudent')}
            </button>
          ) : (
            <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-[#EAF2FF] dark:bg-[#1765D8]/25 text-xs font-semibold text-[#1765D8] dark:text-blue-300">
              {tr('viewOnlyBadge')}
            </span>
          )}
        </div>
      </div>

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

      {/* Search & Advanced Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-white dark:bg-[#16221B] p-4 rounded-[20px] border border-[#202938]/8 dark:border-white/10 shadow-[0_2px_8px_rgba(11,21,16,0.03)] dark:shadow-none">
        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 text-[#89958E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={tr('search')}
            aria-label={tr('search')}
            className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-full border border-[#202938]/10 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white placeholder:text-[#89958E] focus:outline-none focus:ring-2 focus:ring-[#087A50]"
          />
        </div>
        <div className="md:col-span-3">
          <select
            aria-label={tr('classLabel')}
            value={filterClassId}
            onChange={(e) => {
              setFilterClassId(e.target.value);
              setPage(1);
            }}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-full border border-[#202938]/10 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
          >
            <option value="">{tr('all')} {tr('nav_classes')}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {lang === 'km' && c.name_km ? c.name_km : c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <select
            aria-label={tr('gender')}
            value={filterGender}
            onChange={(e) => {
              setFilterGender(e.target.value);
              setPage(1);
            }}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-full border border-[#202938]/10 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
          >
            <option value="">{tr('allGenders')}</option>
            <option value="Female">{tr('female')}</option>
            <option value="Male">{tr('male')}</option>
            <option value="Other">{tr('other')}</option>
          </select>
        </div>
        <div className="md:col-span-3 flex items-center gap-1 bg-[#F7F9FC] dark:bg-[#0B1510] p-1 rounded-full border border-[#202938]/8 dark:border-white/10">
          {(['', 'PENDING', 'APPROVED'] as const).map((statusKey) => (
            <button
              key={statusKey || 'ALL'}
              type="button"
              onClick={() => {
                setFilterReg(statusKey);
                setPage(1);
              }}
              className={`flex-1 min-h-[36px] py-1.5 text-xs font-semibold rounded-full transition-colors ${
                filterReg === statusKey
                  ? 'bg-[#087A50] text-white shadow-xs'
                  : 'text-[#64716B] dark:text-[#89958E]'
              }`}
            >
              {statusKey === '' ? tr('all') : statusKey === 'PENDING' ? 'Pending' : 'Approved'}
            </button>
          ))}
        </div>
      </div>

      {/* Responsive List: Mobile Cards (< md) */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="space-y-2.5 animate-pulse" aria-busy="true">
            {[1, 2, 3, 4].map((idx) => (
              <div key={idx} className="h-20 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10" />
            ))}
          </div>
        ) : sortedStudents.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64716B] dark:text-[#89958E] rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10">
            {tr('noRecords')}
          </div>
        ) : (
          <>
            {sortedStudents.slice(0, visibleCount).map((s) => (
              <div
                key={s.id}
                className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-3.5 flex items-center justify-between gap-2.5 shadow-[0_2px_8px_rgba(11,21,16,0.03)] dark:shadow-none"
              >
                <button
                  type="button"
                  onClick={() => openProfile(s.id)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left"
                >
                  <div className="w-11 h-11 rounded-full bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] flex items-center justify-center text-xs font-bold overflow-hidden shrink-0 border border-[#087A50]/25">
                    {s.photo_url ? (
                      <img src={s.photo_url} alt={s.full_name} className="w-full h-full object-cover" />
                    ) : (
                      s.full_name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[#202938] dark:text-white truncate">
                      {lang === 'km' && s.full_name_km ? s.full_name_km : s.full_name}
                    </div>
                    <div className="text-xs text-[#64716B] dark:text-[#89958E] truncate mt-0.5">
                      <span className="font-mono-tabular font-semibold text-[#087A50] dark:text-[#CFFF35]">#{s.student_code}</span>
                      {' · '}
                      <span className="text-[#1765D8] dark:text-blue-300">
                        {lang === 'km' && s.class_name_km ? s.class_name_km : s.class_name || 'Unassigned'}
                      </span>
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  {isStaffOrAdmin && s.registration_status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => handleApprove(s.id, 'APPROVED')}
                      aria-label={`Approve ${s.full_name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#087A50] bg-[#E8F5EE] dark:bg-[#087A50]/25"
                    >
                      <UserCheck className="w-4 h-4" />
                    </button>
                  )}
                  {isStaffOrAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditForm(s)}
                        aria-label={`Edit ${s.full_name}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#1765D8] hover:bg-[#EAF2FF] dark:hover:bg-[#1765D8]/20"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(s.id)}
                        aria-label={`Delete ${s.full_name}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#B93A25] dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => openProfile(s.id)}
                    aria-label={`View profile for ${s.full_name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#89958E] hover:text-[#202938] dark:hover:text-white"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
            {sortedStudents.length > visibleCount && (
              <div className="pt-2 flex flex-col items-center gap-2">
                <span className="text-[11px] text-[#64716B] dark:text-[#89958E] tabular-nums">
                  {tr('showingCount')} {visibleCount} / {sortedStudents.length}
                </span>
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 25)}
                  className="min-h-[44px] px-6 rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/12 text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] hover:border-[#087A50]/50"
                >
                  {tr('showMore')} (+25)
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Desktop & Tablet Table (>= md) with Sorting & Pagination */}
      <div className="hidden md:block rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#64716B]">{tr('loading')}</div>
        ) : paginated.total === 0 ? (
          <div className="p-10 text-center text-sm text-[#64716B] dark:text-[#89958E]">{tr('noRecords')}</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#202938]/8 dark:border-white/10 text-xs font-semibold text-[#64716B] dark:text-[#89958E]">
                    <th className="py-3.5 px-4 whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('student_code')} className="hover:text-[#202938] dark:hover:text-white inline-flex items-center">
                        {tr('studentId')} {renderSortIcon('student_code')}
                      </button>
                    </th>
                    <th className="py-3.5 px-4 whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('full_name')} className="hover:text-[#202938] dark:hover:text-white inline-flex items-center">
                        {tr('fullName')} {renderSortIcon('full_name')}
                      </button>
                    </th>
                    <th className="py-3.5 px-4 whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('gender')} className="hover:text-[#202938] dark:hover:text-white inline-flex items-center">
                        {tr('gender')} {renderSortIcon('gender')}
                      </button>
                    </th>
                    <th className="py-3.5 px-4 whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('class_name')} className="hover:text-[#202938] dark:hover:text-white inline-flex items-center">
                        {tr('classLabel')} {renderSortIcon('class_name')}
                      </button>
                    </th>
                    <th className="py-3.5 px-4 whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('enrollment_date')} className="hover:text-[#202938] dark:hover:text-white inline-flex items-center">
                        {tr('enrollmentDate')} {renderSortIcon('enrollment_date')}
                      </button>
                    </th>
                    <th className="py-3.5 px-4 whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('registration_status')} className="hover:text-[#202938] dark:hover:text-white inline-flex items-center">
                        {tr('status')} {renderSortIcon('registration_status')}
                      </button>
                    </th>
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">{tr('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202938]/6 dark:divide-white/8 text-sm">
                  {paginated.pageItems.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F7F9FC] dark:hover:bg-white/4 transition-colors">
                      <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] whitespace-nowrap">
                        #{s.student_code}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] flex items-center justify-center text-xs font-bold overflow-hidden shrink-0">
                            {s.photo_url ? (
                              <img src={s.photo_url} alt={s.full_name} className="w-full h-full object-cover" />
                            ) : (
                              s.full_name.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-[#202938] dark:text-white truncate">
                              {lang === 'km' && s.full_name_km ? s.full_name_km : s.full_name}
                            </div>
                            <div className="text-[11px] text-[#64716B] dark:text-[#89958E] truncate tabular-nums">
                              {s.guardian_name} · {s.guardian_phone}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#64716B] dark:text-[#89958E] whitespace-nowrap">
                        {s.gender === 'Female' ? tr('female') : s.gender === 'Male' ? tr('male') : tr('other')}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#202938] dark:text-white/90">
                        {lang === 'km' && s.class_name_km ? s.class_name_km : s.class_name || 'Unassigned'}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono-tabular text-[#64716B] dark:text-[#89958E] whitespace-nowrap">
                        {s.enrollment_date}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            s.registration_status === 'APPROVED'
                              ? 'bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35]'
                              : s.registration_status === 'PENDING'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-red-500/15 text-[#B93A25] dark:text-red-300'
                          }`}
                        >
                          {s.registration_status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openProfile(s.id)}
                            aria-label={`View profile for ${s.full_name}`}
                            className="p-2 rounded-lg text-[#64716B] dark:text-[#89958E] hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {isStaffOrAdmin && s.registration_status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApprove(s.id, 'APPROVED')}
                                aria-label={`Approve ${s.full_name}`}
                                className="p-2 rounded-lg text-[#087A50] hover:bg-emerald-50 dark:hover:bg-emerald-950"
                              >
                                <UserCheck className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApprove(s.id, 'REJECTED')}
                                aria-label={`Reject ${s.full_name}`}
                                className="p-2 rounded-lg text-[#B93A25] hover:bg-red-50 dark:hover:bg-red-950"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          {isStaffOrAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditForm(s)}
                                aria-label={`Edit ${s.full_name}`}
                                className="p-2 rounded-lg text-[#1765D8] hover:bg-blue-50 dark:hover:bg-blue-950"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(s.id)}
                                aria-label={`Delete ${s.full_name}`}
                                className="p-2 rounded-lg text-[#B93A25] hover:bg-red-50 dark:hover:bg-red-950"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-[#202938]/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64716B] dark:text-[#89958E]">
              <div className="flex items-center gap-3 tabular-nums">
                <span>
                  {tr('showingCount')} {paginated.startIndex + 1}–{paginated.endIndex} {tr('ofLabel')} {paginated.total}
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>{tr('rowsPerPage')}:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="px-2.5 py-1 rounded-full border border-[#202938]/12 dark:border-white/15 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs font-semibold text-[#202938] dark:text-white"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </label>
              </div>
              <div className="flex items-center gap-2 tabular-nums">
                <button
                  type="button"
                  disabled={paginated.safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[36px] px-3 rounded-full border border-[#202938]/12 dark:border-white/15 inline-flex items-center gap-1 font-semibold disabled:opacity-40 hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{tr('previousPage')}</span>
                </button>
                <span className="font-semibold text-[#202938] dark:text-white px-2">
                  {tr('pageLabel')} {paginated.safePage} / {paginated.totalPages}
                </span>
                <button
                  type="button"
                  disabled={paginated.safePage >= paginated.totalPages}
                  onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                  className="min-h-[36px] px-3 rounded-full border border-[#202938]/12 dark:border-white/15 inline-flex items-center gap-1 font-semibold disabled:opacity-40 hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <span>{tr('nextPage')}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Registration / Edit Modal (Custom Bilingual Validation) */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/12 p-6 shadow-xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-[#202938]/8 dark:border-white/10">
              <h3 className="text-lg font-bold text-[#202938] dark:text-white">
                {editingStudent ? tr('editStudent') : tr('registerStudent')}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Close form"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[#64716B] dark:text-[#89958E] hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form noValidate onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                    {tr('studentId')} (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={Boolean(editingStudent)}
                    value={formState.student_code}
                    onChange={(e) => setFormState({ ...formState, student_code: e.target.value })}
                    placeholder="Auto-generated if empty"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                    {tr('classLabel')}
                  </label>
                  <select
                    value={formState.class_id}
                    onChange={(e) => setFormState({ ...formState, class_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
                  >
                    <option value="">Select class</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.enrolled_count ?? 0}/{c.capacity})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                    {tr('fullName')} <span className="text-[#B93A25]">*</span>
                  </label>
                  <input
                    type="text"
                    value={formState.full_name}
                    onChange={(e) => {
                      setFormState({ ...formState, full_name: e.target.value });
                      if (fieldErrors.full_name) setFieldErrors((p) => ({ ...p, full_name: undefined }));
                    }}
                    aria-invalid={Boolean(fieldErrors.full_name)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      fieldErrors.full_name ? 'border-[#B93A25]' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {fieldErrors.full_name && (
                    <p className="mt-1 text-xs text-[#B93A25] dark:text-red-400">{fieldErrors.full_name}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                    {tr('fullNameKm')}
                  </label>
                  <input
                    type="text"
                    value={formState.full_name_km}
                    onChange={(e) => setFormState({ ...formState, full_name_km: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                    {tr('dob')} <span className="text-[#B93A25]">*</span>
                  </label>
                  <input
                    type="date"
                    value={formState.date_of_birth}
                    onChange={(e) => {
                      setFormState({ ...formState, date_of_birth: e.target.value });
                      if (fieldErrors.date_of_birth) setFieldErrors((p) => ({ ...p, date_of_birth: undefined }));
                    }}
                    aria-invalid={Boolean(fieldErrors.date_of_birth)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      fieldErrors.date_of_birth ? 'border-[#B93A25]' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {fieldErrors.date_of_birth && (
                    <p className="mt-1 text-xs text-[#B93A25] dark:text-red-400">{fieldErrors.date_of_birth}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                    {tr('gender')} <span className="text-[#B93A25]">*</span>
                  </label>
                  <select
                    value={formState.gender}
                    onChange={(e) =>
                      setFormState({ ...formState, gender: e.target.value as 'Male' | 'Female' | 'Other' })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
                  >
                    <option value="Female">{tr('female')}</option>
                    <option value="Male">{tr('male')}</option>
                    <option value="Other">{tr('other')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                    {tr('guardianName')} <span className="text-[#B93A25]">*</span>
                  </label>
                  <input
                    type="text"
                    value={formState.guardian_name}
                    onChange={(e) => {
                      setFormState({ ...formState, guardian_name: e.target.value });
                      if (fieldErrors.guardian_name) setFieldErrors((p) => ({ ...p, guardian_name: undefined }));
                    }}
                    aria-invalid={Boolean(fieldErrors.guardian_name)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      fieldErrors.guardian_name ? 'border-[#B93A25]' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {fieldErrors.guardian_name && (
                    <p className="mt-1 text-xs text-[#B93A25] dark:text-red-400">{fieldErrors.guardian_name}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                    {tr('phone')} <span className="text-[#B93A25]">*</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={formState.guardian_phone}
                    onChange={(e) => {
                      setFormState({ ...formState, guardian_phone: e.target.value });
                      if (fieldErrors.guardian_phone) setFieldErrors((p) => ({ ...p, guardian_phone: undefined }));
                    }}
                    aria-invalid={Boolean(fieldErrors.guardian_phone)}
                    placeholder="+855 12 000 000"
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      fieldErrors.guardian_phone ? 'border-[#B93A25]' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {fieldErrors.guardian_phone && (
                    <p className="mt-1 text-xs text-[#B93A25] dark:text-red-400">{fieldErrors.guardian_phone}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64716B] dark:text-[#89958E] mb-1">
                  {tr('address')} <span className="text-[#B93A25]">*</span>
                </label>
                <input
                  type="text"
                  value={formState.address}
                  onChange={(e) => {
                    setFormState({ ...formState, address: e.target.value });
                    if (fieldErrors.address) setFieldErrors((p) => ({ ...p, address: undefined }));
                  }}
                  aria-invalid={Boolean(fieldErrors.address)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                    fieldErrors.address ? 'border-[#B93A25]' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                />
                {fieldErrors.address && (
                  <p className="mt-1 text-xs text-[#B93A25] dark:text-red-400">{fieldErrors.address}</p>
                )}
              </div>

              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#202938]/15 dark:border-white/15 text-xs font-medium cursor-pointer text-[#202938] dark:text-white hover:bg-[#F7F9FC] dark:hover:bg-[#0B1510]">
                  <Upload className="w-4 h-4" />
                  <span>{tr('photo')}</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handlePhotoUpload} />
                </label>
                {formState.photo_url && (
                  <img src={formState.photo_url} alt="Preview" className="w-10 h-10 rounded-full object-cover border border-[#202938]/15" />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-[#202938]/8 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="min-h-[44px] px-4 py-2 rounded-full border border-[#202938]/12 dark:border-white/12 text-xs font-semibold text-[#202938] dark:text-white"
                >
                  {tr('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
                  {submitting ? '...' : tr('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Profile Modal */}
      {profileData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/12 p-6 shadow-xl my-8 space-y-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] flex items-center justify-center text-lg font-bold overflow-hidden">
                  {profileData.item.photo_url ? (
                    <img src={profileData.item.photo_url} alt={profileData.item.full_name} className="w-full h-full object-cover" />
                  ) : (
                    profileData.item.full_name.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#202938] dark:text-white">
                    {profileData.item.full_name} {profileData.item.full_name_km ? `(${profileData.item.full_name_km})` : ''}
                  </h3>
                  <p className="text-xs text-[#64716B] dark:text-[#89958E] tabular-nums">
                    #{profileData.item.student_code} · {profileData.item.class_name || 'Unassigned'} · {profileData.item.gender}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileData(null)}
                aria-label="Close profile"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[#89958E] hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F7F9FC] dark:bg-[#0B1510] p-4 rounded-2xl">
              <div><span className="text-[#64716B] dark:text-[#89958E]">{tr('dob')}:</span> {profileData.item.date_of_birth}</div>
              <div><span className="text-[#64716B] dark:text-[#89958E]">{tr('guardianName')}:</span> {profileData.item.guardian_name}</div>
              <div><span className="text-[#64716B] dark:text-[#89958E]">{tr('phone')}:</span> {profileData.item.guardian_phone}</div>
              <div><span className="text-[#64716B] dark:text-[#89958E]">{tr('address')}:</span> {profileData.item.address}</div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h4 className="text-xs font-semibold text-[#202938] dark:text-white mb-2">{tr('nav_grades')}</h4>
                {profileData.grades.length === 0 ? (
                  <p className="text-xs text-[#89958E]">No grades recorded yet.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {profileData.grades.map((g) => (
                      <li key={g.id} className="flex justify-between py-1 border-b border-[#202938]/8 dark:border-white/10">
                        <span>{lang === 'km' ? g.subject_name_km : g.subject_name}</span>
                        <span className="font-semibold tabular-nums">{g.score} ({g.grade_letter})</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-[#202938] dark:text-white mb-2">{tr('transferHistory')}</h4>
                {profileData.transfers.length === 0 ? (
                  <p className="text-xs text-[#89958E]">No class transfers.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {profileData.transfers.map((ct) => (
                      <li key={ct.id} className="py-1 border-b border-[#202938]/8 dark:border-white/10">
                        <div className="font-medium">
                          {ct.from_class_name || 'None'} → {ct.to_class_name}
                        </div>
                        <div className="text-[#89958E] tabular-nums">{ct.effective_date}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDeleteId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/12 p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#202938] dark:text-white">{tr('delete')}</h3>
            <p className="text-xs text-[#64716B] dark:text-[#89958E] mt-2">{tr('confirmDelete')}</p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="min-h-[40px] px-4 py-2 rounded-full border border-[#202938]/12 dark:border-white/15 text-xs font-medium"
              >
                {tr('cancel')}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmDeleteId)}
                className="min-h-[40px] px-4 py-2 rounded-full bg-[#B93A25] hover:bg-[#992E1C] text-white text-xs font-semibold"
              >
                {tr('delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
