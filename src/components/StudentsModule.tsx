import React, { useCallback, useEffect, useState } from 'react';
import { Check, Edit2, Eye, Plus, Search, Trash2, Upload, UserCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ClassItem, StudentItem } from '../types';
import { apiRequest, readFileAsDataUrl } from '../utils/api';

interface StudentsModuleProps {
  mode: 'students' | 'registration';
  initialSearch?: string;
}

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

  // Form Modal
  const [showForm, setShowForm] = useState(false);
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
  }, [mode]);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      qs.set('limit', '200');
      if (search) qs.set('search', search);
      if (filterClassId) qs.set('classId', filterClassId);
      if (filterReg) qs.set('registrationStatus', filterReg);

      const [stRes, clRes] = await Promise.all([
        apiRequest<{ items: StudentItem[] }>(`/students?${qs.toString()}`),
        apiRequest<{ items: ClassItem[] }>('/classes'),
      ]);
      setStudents(stRes.items);
      setClasses(clRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load students');
    } finally {
      setLoading(false);
    }
  }, [search, filterClassId, filterReg]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateForm = () => {
    setEditingStudent(null);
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
      setError('Could not read selected image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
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

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {mode === 'registration' ? tr('nav_registration') : tr('nav_students')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {students.length} {tr('nav_students')}
          </p>
        </div>

        {isStaffOrAdmin ? (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 rounded-full bg-[#1A1F1C] dark:bg-[#087A50] hover:bg-[#087A50] text-white px-5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            {tr('registerStudent')}
          </button>
        ) : (
          <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
            {lang === 'km' ? 'សម្រាប់តែមើលប៉ុណ្ណោះ' : 'View-Only Mode'}
          </span>
        )}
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

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr('search')}
            aria-label={tr('search')}
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#1765D8]"
          />
        </div>
        <div className="md:col-span-4">
          <select
            aria-label={tr('classLabel')}
            value={filterClassId}
            onChange={(e) => setFilterClassId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          >
            <option value="">{tr('all')} {tr('nav_classes')}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {lang === 'km' && c.name_km ? c.name_km : c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3 flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
          {(['', 'PENDING', 'APPROVED'] as const).map((statusKey) => (
            <button
              key={statusKey || 'ALL'}
              type="button"
              onClick={() => setFilterReg(statusKey)}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                filterReg === statusKey
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {statusKey === '' ? tr('all') : statusKey === 'PENDING' ? 'Pending' : 'Approved'}
            </button>
          ))}
        </div>
      </div>

      {/* Responsive List: Mobile Cards (< md) + Desktop Table (>= md) */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {tr('loading')}
          </div>
        ) : students.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {tr('noRecords')}
          </div>
        ) : (
          students.map((s) => (
            <div
              key={s.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3"
            >
              <button
                type="button"
                onClick={() => openProfile(s.id)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left"
              >
                <div className="w-11 h-11 rounded-full bg-[#E8F5EE] dark:bg-emerald-950 text-[#087A50] dark:text-emerald-300 flex items-center justify-center text-xs font-bold overflow-hidden shrink-0 border border-emerald-200 dark:border-emerald-800">
                  {s.photo_url ? (
                    <img src={s.photo_url} alt={s.full_name} className="w-full h-full object-cover" />
                  ) : (
                    s.full_name.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {lang === 'km' && s.full_name_km ? s.full_name_km : s.full_name}
                  </div>
                  <div className="text-xs text-[#1765D8] dark:text-blue-400 truncate mt-0.5">
                    {lang === 'km' && s.class_name_km ? s.class_name_km : s.class_name || 'Unassigned'}
                    <span className="text-slate-400 font-mono-tabular"> · #{s.student_code}</span>
                  </div>
                </div>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                {isStaffOrAdmin && s.registration_status === 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => handleApprove(s.id, 'APPROVED')}
                    aria-label={`Approve ${s.full_name}`}
                    className="p-2 rounded-lg text-[#087A50] bg-emerald-50 dark:bg-emerald-950"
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
                      className="p-2 rounded-lg text-[#1765D8] hover:bg-blue-50 dark:hover:bg-blue-950"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(s.id)}
                      aria-label={`Delete ${s.full_name}`}
                      className="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => openProfile(s.id)}
                  aria-label={`View profile for ${s.full_name}`}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700"
                >
                  <Eye className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/5 dark:border-white/10 overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#5E6B64]">{tr('loading')}</div>
        ) : students.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5E6B64] dark:text-[#98A69F]">{tr('noRecords')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">{tr('studentId')}</th>
                  <th className="py-3 px-4">{tr('fullName')}</th>
                  <th className="py-3 px-4">{tr('classLabel')}</th>
                  <th className="py-3 px-4">{tr('guardianName')}</th>
                  <th className="py-3 px-4">{tr('status')}</th>
                  <th className="py-3 px-4 text-right">{tr('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                      #{s.student_code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#E8F5EE] dark:bg-emerald-950 text-[#087A50] dark:text-emerald-300 flex items-center justify-center text-xs font-bold overflow-hidden shrink-0">
                          {s.photo_url ? (
                            <img src={s.photo_url} alt={s.full_name} className="w-full h-full object-cover" />
                          ) : (
                            s.full_name.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div>
                          <div className="font-medium text-slate-900 dark:text-white">
                            {lang === 'km' && s.full_name_km ? s.full_name_km : s.full_name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {s.gender} · {s.date_of_birth}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                      {lang === 'km' && s.class_name_km ? s.class_name_km : s.class_name || 'Unassigned'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      <div>{s.guardian_name}</div>
                      <div className="text-slate-400 tabular-nums">{s.guardian_phone}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span
                        className={
                          s.registration_status === 'APPROVED'
                            ? 'text-[#087A50] dark:text-emerald-400'
                            : s.registration_status === 'PENDING'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {s.registration_status}
                      </span>
                      <span className="text-slate-400 font-normal"> · {s.status}</span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openProfile(s.id)}
                          aria-label={`View profile for ${s.full_name}`}
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {isStaffOrAdmin && s.registration_status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApprove(s.id, 'APPROVED')}
                              aria-label={`Approve ${s.full_name}`}
                              className="p-1.5 rounded-lg text-[#087A50] hover:bg-emerald-50 dark:hover:bg-emerald-950"
                            >
                              <UserCheck className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApprove(s.id, 'REJECTED')}
                              aria-label={`Reject ${s.full_name}`}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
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
                              className="p-1.5 rounded-lg text-[#1765D8] hover:bg-blue-50 dark:hover:bg-blue-950"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(s.id)}
                              aria-label={`Delete ${s.full_name}`}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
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
        )}
      </div>

      {/* Registration / Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingStudent ? tr('editStudent') : tr('registerStudent')}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Close form"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {tr('studentId')} (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={Boolean(editingStudent)}
                    value={formState.student_code}
                    onChange={(e) => setFormState({ ...formState, student_code: e.target.value })}
                    placeholder="Auto-generated if empty"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {tr('classLabel')}
                  </label>
                  <select
                    value={formState.class_id}
                    onChange={(e) => setFormState({ ...formState, class_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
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
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {tr('fullName')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.full_name}
                    onChange={(e) => setFormState({ ...formState, full_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {tr('fullNameKm')}
                  </label>
                  <input
                    type="text"
                    value={formState.full_name_km}
                    onChange={(e) => setFormState({ ...formState, full_name_km: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {tr('dob')} *
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.date_of_birth}
                    onChange={(e) => setFormState({ ...formState, date_of_birth: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {tr('gender')} *
                  </label>
                  <select
                    value={formState.gender}
                    onChange={(e) =>
                      setFormState({ ...formState, gender: e.target.value as 'Male' | 'Female' | 'Other' })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="Female">{tr('female')}</option>
                    <option value="Male">{tr('male')}</option>
                    <option value="Other">{tr('other')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {tr('guardianName')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.guardian_name}
                    onChange={(e) => setFormState({ ...formState, guardian_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {tr('phone')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.guardian_phone}
                    onChange={(e) => setFormState({ ...formState, guardian_phone: e.target.value })}
                    placeholder="+855 12 000 000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {tr('address')} *
                </label>
                <input
                  type="text"
                  required
                  value={formState.address}
                  onChange={(e) => setFormState({ ...formState, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Upload className="w-4 h-4" />
                  <span>{tr('photo')}</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handlePhotoUpload} />
                </label>
                {formState.photo_url && (
                  <img src={formState.photo_url} alt="Preview" className="w-10 h-10 rounded-full object-cover border" />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  {tr('cancel')}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold"
                >
                  <Check className="w-4 h-4" />
                  {tr('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Profile Modal */}
      {profileData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl my-8 space-y-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-[#E8F5EE] dark:bg-emerald-950 text-[#087A50] flex items-center justify-center text-lg font-bold overflow-hidden">
                  {profileData.item.photo_url ? (
                    <img src={profileData.item.photo_url} alt={profileData.item.full_name} className="w-full h-full object-cover" />
                  ) : (
                    profileData.item.full_name.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {profileData.item.full_name} {profileData.item.full_name_km ? `(${profileData.item.full_name_km})` : ''}
                  </h3>
                  <p className="text-xs text-slate-500 tabular-nums">
                    #{profileData.item.student_code} · {profileData.item.class_name || 'Unassigned'} · {profileData.item.gender}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileData(null)}
                aria-label="Close profile"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl">
              <div><span className="text-slate-500">{tr('dob')}:</span> {profileData.item.date_of_birth}</div>
              <div><span className="text-slate-500">{tr('guardianName')}:</span> {profileData.item.guardian_name}</div>
              <div><span className="text-slate-500">{tr('phone')}:</span> {profileData.item.guardian_phone}</div>
              <div><span className="text-slate-500">{tr('address')}:</span> {profileData.item.address}</div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">{tr('nav_grades')}</h4>
                {profileData.grades.length === 0 ? (
                  <p className="text-xs text-slate-400">No grades recorded yet.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {profileData.grades.map((g) => (
                      <li key={g.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                        <span>{lang === 'km' ? g.subject_name_km : g.subject_name}</span>
                        <span className="font-semibold tabular-nums">{g.score} ({g.grade_letter})</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">{tr('transferHistory')}</h4>
                {profileData.transfers.length === 0 ? (
                  <p className="text-xs text-slate-400">No class transfers.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {profileData.transfers.map((ct) => (
                      <li key={ct.id} className="py-1 border-b border-slate-100 dark:border-slate-800">
                        <div className="font-medium">
                          {ct.from_class_name || 'None'} → {ct.to_class_name}
                        </div>
                        <div className="text-slate-400 tabular-nums">{ct.effective_date}</div>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{tr('delete')}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">{tr('confirmDelete')}</p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                {tr('cancel')}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmDeleteId)}
                className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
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
