import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Download, FileText, Globe, Lock, Moon, Shield, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AttendanceItem, AuthUser, GradeItem, NotificationItem, StudentItem, UserRole } from '../types';
import { apiRequest, getAuthToken } from '../utils/api';
import {
  compactErrors,
  hasFieldErrors,
  validateEmail,
  validateMinLength,
  validateRequired,
  type FieldErrors,
} from '../utils/formValidation';
import { isValidUsername, normalizeUsernameInput } from '../utils/usernameHelpers';
import { GoogleSheetsPanel } from './GoogleSheetsPanel';
import { EmptyState } from './ui/MobilePrimitives';

interface AdminOpsModuleProps {
  tab: 'users' | 'reports' | 'notifications' | 'settings';
}

export const AdminOpsModule: React.FC<AdminOpsModuleProps> = ({ tab }) => {
  const { lang, setLang, theme, setTheme, tr, user } = useApp();
  const isAdmin = user?.role === 'ADMIN';
  const isStaffOrAdmin = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [users, setUsers] = useState<AuthUser[]>([]);
  const [studentsList, setStudentsList] = useState<StudentItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: number; action: string; entity_type: string; full_name: string; created_at: string }>>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [reports, setReports] = useState<{
    classStats: Array<{ id: number; class_code: string; name: string; name_km?: string; capacity: number; enrolled: number; avg_score: number | null }>;
    attendanceBreakdown: Array<{ status: string; count: number }>;
    transferCount: number;
    genderBreakdown: Array<{ gender: string; count: number }>;
  } | null>(null);
  const [exportType, setExportType] = useState<'attendance' | 'grades' | 'students'>('attendance');
  const [exportingFormat, setExportingFormat] = useState<'csv' | 'pdf' | null>(null);
  const [reportAttendance, setReportAttendance] = useState<AttendanceItem[]>([]);
  const [reportGrades, setReportGrades] = useState<GradeItem[]>([]);
  const [reportStudents, setReportStudents] = useState<StudentItem[]>([]);
  const [loadingReportDataset, setLoadingReportDataset] = useState(false);
  const [settings, setSettings] = useState<Record<string, string>>({});

  const [userForm, setUserForm] = useState({
    full_name: '',
    full_name_km: '',
    username: '',
    email: '',
    role: 'STAFF' as UserRole,
    phone: '',
    password: '',
    student_id: '',
  });
  const [passForm, setPassForm] = useState({ currentPassword: '', newPassword: '' });
  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);
  const [resetUserPass, setResetUserPass] = useState('');
  const [bulkTeacherPass, setBulkTeacherPass] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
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

  const loadData = useCallback(async () => {
    setError('');
    try {
      if (tab === 'users' && isAdmin) {
        const [uRes, aRes, sRes] = await Promise.all([
          apiRequest<{ items: AuthUser[] }>('/users'),
          apiRequest<{ items: Array<{ id: number; action: string; entity_type: string; full_name: string; created_at: string }> }>('/audit-logs'),
          apiRequest<{ items: StudentItem[] }>('/students?limit=200'),
        ]);
        setUsers(uRes.items);
        setAuditLogs(aRes.items);
        setStudentsList(sRes.items);
      } else if (tab === 'reports') {
        const rRes = await apiRequest<{ data: NonNullable<typeof reports> }>('/reports/summary');
        setReports(rRes.data);
      } else if (tab === 'notifications') {
        const nRes = await apiRequest<{ items: NotificationItem[] }>('/notifications');
        setNotifications(nRes.items);
      } else if (tab === 'settings') {
        const sRes = await apiRequest<{ settings: Record<string, string> }>('/settings');
        setSettings(sRes.settings);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    }
  }, [tab, isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (tab !== 'reports') return;
    let cancelled = false;
    setLoadingReportDataset(true);
    const loadDataset = async () => {
      try {
        if (exportType === 'attendance') {
          const res = await apiRequest<{ items: AttendanceItem[] }>('/attendance');
          if (!cancelled) setReportAttendance((res.items || []).slice(0, 20));
        } else if (exportType === 'grades') {
          const res = await apiRequest<{ items: GradeItem[] }>('/grades');
          if (!cancelled) setReportGrades((res.items || []).slice(0, 20));
        } else {
          const res = await apiRequest<{ items: StudentItem[] }>('/students?limit=20');
          if (!cancelled) setReportStudents(res.items || []);
        }
      } catch {
        // handled by summary error if offline
      } finally {
        if (!cancelled) setLoadingReportDataset(false);
      }
    };
    void loadDataset();
    return () => {
      cancelled = true;
    };
  }, [tab, exportType]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const normalizedUsername = normalizeUsernameInput(userForm.username);
    const errs = compactErrors({
      user_full_name: validateRequired(userForm.full_name, lang, 'Full Name', 'ឈ្មោះពេញ'),
      user_username: !isValidUsername(normalizedUsername)
        ? lang === 'km'
          ? 'ឈ្មោះអ្នកប្រើប្រាស់ត្រូវមានយ៉ាងតិច ៣ តួអក្សរឡាតាំង ឬលេខ (គ្មានដកឃ្លា)។'
          : 'Username must be at least 3 letters or numbers (no spaces).'
        : undefined,
      user_email: validateEmail(userForm.email, lang),
      user_password: validateMinLength(userForm.password, 6, lang, 'Password', 'ពាក្យសម្ងាត់'),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify({
          ...userForm,
          username: normalizedUsername,
          student_id: userForm.role === 'STUDENT' && userForm.student_id ? Number(userForm.student_id) : null,
        }),
      });
      setNotice(lang === 'km' ? 'បានបង្កើតគណនីដោយជោគជ័យ។' : 'Account created successfully.');
      setUserForm({
        full_name: '',
        full_name_km: '',
        username: '',
        email: '',
        role: 'STAFF',
        phone: '',
        password: '',
        student_id: '',
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setError('');
    setNotice('');
    const errs = compactErrors({
      reset_user_pass: validateMinLength(resetUserPass, 6, lang, 'Password', 'ពាក្យសម្ងាត់'),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await apiRequest(`/users/${resetTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({ password: resetUserPass, is_active: 1 }),
      });
      setNotice(`Password updated for ${resetTarget.full_name} (${resetTarget.email}).`);
      setResetTarget(null);
      setResetUserPass('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set password');
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivateDefaultTeachers = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const errs = compactErrors({
      bulk_teacher_pass: validateMinLength(bulkTeacherPass, 6, lang, 'Password', 'ពាក្យសម្ងាត់'),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      const res = await apiRequest<{ activatedCount: number }>('/users/activate-teachers', {
        method: 'POST',
        body: JSON.stringify({ password: bulkTeacherPass }),
      });
      setBulkTeacherPass('');
      setNotice(`Activated ${res.activatedCount} default teacher account(s).`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to activate teachers');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadReport = async (format: 'csv' | 'pdf') => {
    setError('');
    setExportingFormat(format);
    try {
      const token = getAuthToken();
      const response = await fetch(`/api/reports/export?type=${exportType}&format=${format}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({ error: 'Export failed' }));
        throw new Error(errData.error || 'Failed to export report');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `anjali-house-${exportType}-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(
        lang === 'km'
          ? `បានទាញយករបាយការណ៍ ${format.toUpperCase()} ដោយជោគជ័យ។`
          : `Downloaded ${exportType} ${format.toUpperCase()} report.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExportingFormat(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const errs = compactErrors({
      org_name: validateRequired(settings.organization_name, lang, 'Organization Name', 'ឈ្មោះស្ថាប័ន'),
      org_email: settings.email?.trim() ? validateEmail(settings.email, lang) : undefined,
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await apiRequest('/settings', { method: 'PUT', body: JSON.stringify({ settings }) });
      setNotice('Organization settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const errs = compactErrors({
      current_password: validateRequired(passForm.currentPassword, lang, 'Current Password', 'ពាក្យសម្ងាត់បច្ចុប្បន្ន'),
      new_password: validateMinLength(passForm.newPassword, 6, lang, 'New Password', 'ពាក្យសម្ងាត់ថ្មី'),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await apiRequest('/auth/change-password', { method: 'POST', body: JSON.stringify(passForm) });
      setPassForm({ currentPassword: '', newPassword: '' });
      setNotice('Password changed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change password');
    } finally {
      setSubmitting(false);
    }
  };

  const unactivatedTeachers = users.filter((u) => u.role === 'STAFF' && u.has_password === 0);

  return (
    <div className="space-y-6">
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

      {/* USERS & AUDIT LOGS */}
      {tab === 'users' && (
        <div className="space-y-6">
          <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_users')}</h2>

          {unactivatedTeachers.length > 0 && (
            <form
              noValidate
              onSubmit={handleActivateDefaultTeachers}
              className="flex flex-col sm:flex-row items-stretch sm:items-start gap-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-4"
            >
              <div className="flex-1 text-xs">
                <div className="font-bold text-amber-900 dark:text-amber-200">
                  Default Teachers Need Initial Password ({unactivatedTeachers.length})
                </div>
                <div className="text-amber-800 dark:text-amber-300 mt-0.5">
                  {unactivatedTeachers.map((t) => t.email).join(' · ')}
                </div>
              </div>
              <div>
                <input
                  type="password"
                  placeholder="Set default teacher password (min 6) *"
                  value={bulkTeacherPass}
                  onChange={(e) => {
                    setBulkTeacherPass(e.target.value);
                    clearFieldError('bulk_teacher_pass');
                  }}
                  aria-invalid={Boolean(formErrors.bulk_teacher_pass)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-white dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                    formErrors.bulk_teacher_pass ? 'border-red-500 dark:border-red-400' : 'border-amber-300 dark:border-amber-800'
                  }`}
                />
                {formErrors.bulk_teacher_pass && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.bulk_teacher_pass}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60"
              >
                {submitting ? tr('loading') : 'Activate Default Teachers'}
              </button>
            </form>
          )}

          <form
            noValidate
            onSubmit={handleCreateUser}
            className="grid grid-cols-1 sm:grid-cols-6 gap-3 bg-white dark:bg-[#16221B] p-5 rounded-[24px] border border-[#202938]/8 dark:border-white/10 items-start"
          >
            <div>
              <input
                type="text"
                placeholder={`${tr('fullName')} *`}
                value={userForm.full_name}
                onChange={(e) => {
                  setUserForm({ ...userForm, full_name: e.target.value });
                  clearFieldError('user_full_name');
                }}
                aria-invalid={Boolean(formErrors.user_full_name)}
                className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                  formErrors.user_full_name ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                }`}
              />
              {formErrors.user_full_name && (
                <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.user_full_name}</p>
              )}
            </div>
            <div>
              <input
                type="text"
                placeholder="Username *"
                value={userForm.username}
                onChange={(e) => {
                  setUserForm({ ...userForm, username: normalizeUsernameInput(e.target.value) });
                  clearFieldError('user_username');
                }}
                aria-invalid={Boolean(formErrors.user_username)}
                className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                  formErrors.user_username ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                }`}
              />
              {formErrors.user_username && (
                <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.user_username}</p>
              )}
            </div>
            <div>
              <input
                type="email"
                inputMode="email"
                placeholder={`${tr('email')} *`}
                value={userForm.email}
                onChange={(e) => {
                  setUserForm({ ...userForm, email: e.target.value });
                  clearFieldError('user_email');
                }}
                aria-invalid={Boolean(formErrors.user_email)}
                className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                  formErrors.user_email ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                }`}
              />
              {formErrors.user_email && (
                <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.user_email}</p>
              )}
            </div>
            <select
              aria-label="Account Role"
              value={userForm.role}
              onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
              className="px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
            >
              <option value="STAFF">Teacher (Staff)</option>
              <option value="STUDENT">Guardian (Read-Only)</option>
              <option value="ADMIN">Admin</option>
            </select>
            <div>
              <input
                type="password"
                placeholder="Password (min 6) *"
                value={userForm.password}
                onChange={(e) => {
                  setUserForm({ ...userForm, password: e.target.value });
                  clearFieldError('user_password');
                }}
                aria-invalid={Boolean(formErrors.user_password)}
                className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                  formErrors.user_password ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                }`}
              />
              {formErrors.user_password && (
                <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.user_password}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2.5 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold min-h-[44px] disabled:opacity-60"
            >
              {submitting ? tr('loading') : tr('createAccount')}
            </button>
            {userForm.role === 'STUDENT' && (
              <div className="sm:col-span-6">
                <select
                  aria-label={tr('assignChild')}
                  value={userForm.student_id}
                  onChange={(e) => setUserForm({ ...userForm, student_id: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm"
                >
                  <option value="">{tr('assignChild')} (Optional)</option>
                  {studentsList.map((st) => (
                    <option key={st.id} value={st.id}>
                      #{st.student_code} — {lang === 'km' && st.full_name_km ? st.full_name_km : st.full_name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </form>

          {resetTarget && (
            <form
              noValidate
              onSubmit={handleSetUserPassword}
              className="flex flex-col sm:flex-row items-stretch sm:items-start gap-3 bg-[#EAF2FF] dark:bg-blue-950/40 border border-[#1765D8]/30 rounded-xl p-4"
            >
              <div className="flex-1 text-xs">
                <div className="font-bold text-slate-900 dark:text-white">
                  Set Password for {resetTarget.full_name} ({resetTarget.role})
                </div>
                <div className="text-slate-600 dark:text-slate-300 mt-0.5">{resetTarget.email}</div>
              </div>
              <div>
                <input
                  type="password"
                  placeholder="New password (min 6 chars) *"
                  value={resetUserPass}
                  onChange={(e) => {
                    setResetUserPass(e.target.value);
                    clearFieldError('reset_user_pass');
                  }}
                  aria-invalid={Boolean(formErrors.reset_user_pass)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-white dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                    formErrors.reset_user_pass ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                />
                {formErrors.reset_user_pass && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.reset_user_pass}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                >
                  {submitting ? tr('loading') : tr('save')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResetTarget(null);
                    setResetUserPass('');
                    clearFieldError('reset_user_pass');
                  }}
                  className="min-h-[40px] px-3 py-2 rounded-full border border-slate-300 dark:border-slate-700 text-xs font-medium"
                >
                  {tr('cancel')}
                </button>
              </div>
            </form>
          )}

          {/* Mobile User Cards */}
          <div className="md:hidden space-y-3">
            {users.map((u) => {
              const needsPass = u.has_password === 0;
              return (
                <div
                  key={`m-user-${u.id}`}
                  className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#202938] dark:text-white truncate">{u.full_name}</div>
                      <div className="text-xs font-mono-tabular text-[#64716B] dark:text-[#89958E] truncate">
                        @{u.username}
                      </div>
                      <div className="text-xs text-[#64716B] dark:text-[#89958E] truncate mt-0.5">{u.email}</div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] text-[11px] font-bold">
                        {u.role}
                      </span>
                      {u.role === 'STUDENT' && (u.linked_students_count ?? 0) > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#CFFF35] text-[#202938] text-[10px] font-bold">
                          {u.linked_students_count} child
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-[#202938]/6 dark:border-white/8">
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget(u);
                        setResetUserPass('');
                      }}
                      className={`flex-1 min-h-[40px] px-3 rounded-full text-xs font-semibold border ${
                        needsPass
                          ? 'border-amber-400/50 text-amber-600 dark:text-amber-300'
                          : 'border-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35]'
                      }`}
                    >
                      {needsPass ? 'Activate Password' : 'Reset Password'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/users/${u.id}`, {
                          method: 'PUT',
                          body: JSON.stringify({ is_active: u.is_active ? 0 : 1 }),
                        });
                        await loadData();
                      }}
                      className={`min-h-[40px] px-4 rounded-full text-xs font-semibold ${
                        needsPass
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          : u.is_active
                            ? 'bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-emerald-300'
                            : 'bg-red-500/15 text-red-600 dark:text-red-300'
                      }`}
                    >
                      {needsPass ? 'Needs Password' : u.is_active ? 'Active' : 'Disabled'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop User Table */}
          <div className="hidden md:block rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#202938]/8 dark:border-white/10 text-xs font-medium text-[#64716B] dark:text-[#89958E]">
                  <th className="py-3 px-4">{tr('fullName')}</th>
                  <th className="py-3 px-4">Username</th>
                  <th className="py-3 px-4">{tr('email')}</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4 text-right">{tr('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202938]/6 dark:divide-white/8 text-sm">
                {users.map((u) => {
                  const needsPass = u.has_password === 0;
                  return (
                    <tr key={u.id}>
                      <td className="py-3 px-4 font-medium text-[#202938] dark:text-white">{u.full_name}</td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-[#202938] dark:text-white">{u.username}</td>
                      <td className="py-3 px-4 text-xs text-[#64716B] dark:text-[#89958E]">{u.email}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-[#087A50] dark:text-[#CFFF35]">
                        {u.role}
                        {u.role === 'STUDENT' && (u.linked_students_count ?? 0) > 0 && (
                          <span className="ml-1.5 text-[10px] px-2 py-0.5 rounded-full bg-[#CFFF35] text-[#202938]">
                            {u.linked_students_count} child
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right text-xs">
                        <div className="inline-flex items-center gap-3 justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(u);
                              setResetUserPass('');
                            }}
                            className={`font-semibold hover:underline ${
                              needsPass ? 'text-amber-600 dark:text-amber-400' : 'text-[#087A50] dark:text-[#CFFF35]'
                            }`}
                          >
                            {needsPass ? 'Activate Password' : 'Reset Password'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/users/${u.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({ is_active: u.is_active ? 0 : 1 }),
                              });
                              await loadData();
                            }}
                            className={
                              needsPass
                                ? 'text-amber-600 font-semibold'
                                : u.is_active
                                  ? 'text-[#087A50] font-semibold'
                                  : 'text-red-600 font-semibold'
                            }
                          >
                            {needsPass ? 'Needs Password' : u.is_active ? 'Active' : 'Disabled'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-6">
            <h3 className="text-sm font-bold flex items-center gap-2 mb-3 text-[#202938] dark:text-white">
              <Shield className="w-4 h-4 text-[#087A50]" /> {tr('auditLogTitle')}
            </h3>
            <div className="divide-y divide-[#202938]/6 dark:divide-white/8 text-xs">
              {auditLogs.slice(0, 12).map((log) => (
                <div key={log.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <span className="font-mono-tabular font-semibold text-[#202938] dark:text-white">{log.action}</span> · {log.entity_type} ·{' '}
                    <span className="text-[#64716B] dark:text-[#89958E]">{log.full_name || 'System'}</span>
                  </div>
                  <span className="text-[#64716B] dark:text-[#89958E] tabular-nums">{log.created_at}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* REPORTS */}
      {tab === 'reports' && reports && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_reports')}</h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Report dataset"
                value={exportType}
                onChange={(e) => setExportType(e.target.value as 'attendance' | 'grades' | 'students')}
                className="px-3.5 py-2.5 rounded-full border border-[#202938]/12 dark:border-white/12 bg-white dark:bg-[#16221B] text-xs font-semibold min-h-[44px] text-[#202938] dark:text-white"
              >
                <option value="attendance">{tr('nav_attendance')}</option>
                <option value="grades">{tr('nav_grades')}</option>
                <option value="students">{tr('nav_students')}</option>
              </select>
              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => handleDownloadReport('csv')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/12 dark:border-white/12 text-[#202938] dark:text-white text-xs font-semibold min-h-[44px]"
              >
                <Download className="w-4 h-4" />
                {tr('exportExcel')}
              </button>
              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => handleDownloadReport('pdf')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold min-h-[44px]"
              >
                <FileText className="w-4 h-4" />
                {tr('exportPdf')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10">
              <div className="text-xs text-[#64716B] dark:text-[#89958E]">Total Class Transfers</div>
              <div className="text-2xl font-bold mt-1 tabular-nums text-[#202938] dark:text-white">{reports.transferCount}</div>
            </div>
            <div className="p-5 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10">
              <div className="text-xs text-[#64716B] dark:text-[#89958E]">Gender Distribution</div>
              <div className="text-sm font-semibold mt-2 space-x-3 tabular-nums text-[#202938] dark:text-white">
                {reports.genderBreakdown.map((g) => (
                  <span key={g.gender}>{g.gender}: {g.count}</span>
                ))}
              </div>
            </div>
            <div className="p-5 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10">
              <div className="text-xs text-[#64716B] dark:text-[#89958E]">Attendance Records</div>
              <div className="text-sm font-semibold mt-2 space-x-3 tabular-nums text-[#202938] dark:text-white">
                {reports.attendanceBreakdown.map((a) => (
                  <span key={a.status}>{a.status}: {a.count}</span>
                ))}
              </div>
            </div>
          </div>

          {/* Mobile Class Stats Cards */}
          <div className="md:hidden grid grid-cols-1 gap-3">
            {reports.classStats.map((c) => (
              <div
                key={`m-rep-cls-${c.id}`}
                className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-mono-tabular font-semibold text-[#087A50] dark:text-[#CFFF35]">
                    {c.class_code}
                  </div>
                  <div className="text-sm font-bold text-[#202938] dark:text-white truncate mt-0.5">
                    {lang === 'km' && c.name_km ? c.name_km : c.name}
                  </div>
                  <div className="text-xs text-[#64716B] dark:text-[#89958E] tabular-nums mt-0.5">
                    Enrolled: {c.enrolled} / {c.capacity}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-[#64716B] dark:text-[#89958E]">{tr('averageScore')}</div>
                  <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full bg-[#CFFF35] text-[#202938] text-xs font-bold tabular-nums">
                    {c.avg_score ?? '—'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Class Stats Table */}
          <div className="hidden md:block rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-x-auto max-w-full">
            <table className="w-full min-w-[520px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#202938]/8 dark:border-white/10 text-xs font-medium text-[#64716B] dark:text-[#89958E]">
                  <th className="py-3 px-4 whitespace-nowrap">Code</th>
                  <th className="py-3 px-4 whitespace-nowrap">{tr('classLabel')}</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Enrolled</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Capacity</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">{tr('averageScore')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202938]/6 dark:divide-white/8 text-sm">
                {reports.classStats.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-mono-tabular text-xs whitespace-nowrap">{c.class_code}</td>
                    <td className="py-3 px-4 font-medium text-[#202938] dark:text-white">{lang === 'km' && c.name_km ? c.name_km : c.name}</td>
                    <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">{c.enrolled}</td>
                    <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">{c.capacity}</td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap text-[#087A50] dark:text-[#CFFF35]">{c.avg_score ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Live Dataset Preview matching selected dropdown */}
          <div className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-hidden">
            <div className="px-4 py-3 border-b border-[#202938]/8 dark:border-white/10 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#202938] dark:text-white">
                {exportType === 'attendance'
                  ? tr('nav_attendance')
                  : exportType === 'grades'
                    ? tr('nav_grades')
                    : tr('nav_students')}
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {loadingReportDataset
                  ? tr('loading')
                  : exportType === 'attendance'
                    ? `${reportAttendance.length} rows`
                    : exportType === 'grades'
                      ? `${reportGrades.length} rows`
                      : `${reportStudents.length} rows`}
              </span>
            </div>

            {loadingReportDataset ? (
              <div className="p-6 text-center text-xs text-slate-500">{tr('loading')}</div>
            ) : exportType === 'attendance' ? (
              <div className="overflow-x-auto max-w-full">
                <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('date')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('fullName')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('classLabel')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('session')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reportAttendance.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">{tr('noRecords')}</td>
                      </tr>
                    ) : (
                      reportAttendance.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2.5 px-4 tabular-nums whitespace-nowrap">{row.attendance_date}</td>
                          <td className="py-2.5 px-4 font-medium">
                            {lang === 'km' && row.student_name_km ? row.student_name_km : row.student_name}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{row.class_name}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap">{row.session}</td>
                          <td className="py-2.5 px-4 font-semibold whitespace-nowrap">{row.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : exportType === 'grades' ? (
              <div className="overflow-x-auto max-w-full">
                <table className="w-full min-w-[560px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('fullName')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('classLabel')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('subject')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('semester')}</th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap">{tr('score')}</th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap">{tr('gradeLetter')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reportGrades.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-500">{tr('noRecords')}</td>
                      </tr>
                    ) : (
                      reportGrades.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2.5 px-4 font-medium">
                            {lang === 'km' && row.student_name_km ? row.student_name_km : row.student_name}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{row.class_name}</td>
                          <td className="py-2.5 px-4">
                            {lang === 'km' && row.subject_name_km ? row.subject_name_km : row.subject_name}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">{row.semester}</td>
                          <td className="py-2.5 px-4 text-right tabular-nums font-semibold">{row.score}</td>
                          <td className="py-2.5 px-4 text-right font-bold text-[#087A50]">{row.grade_letter}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto max-w-full">
                <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('studentId')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('fullName')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('classLabel')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('guardianName')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{tr('status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reportStudents.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">{tr('noRecords')}</td>
                      </tr>
                    ) : (
                      reportStudents.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2.5 px-4 font-mono-tabular whitespace-nowrap">#{row.student_code}</td>
                          <td className="py-2.5 px-4 font-medium">
                            {lang === 'km' && row.full_name_km ? row.full_name_km : row.full_name}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                            {lang === 'km' && row.class_name_km ? row.class_name_km : row.class_name || 'Unassigned'}
                          </td>
                          <td className="py-2.5 px-4">{row.guardian_name}</td>
                          <td className="py-2.5 px-4 font-semibold whitespace-nowrap">{row.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <GoogleSheetsPanel dataset={exportType} />
        </div>
      )}

      {/* NOTIFICATIONS */}
      {tab === 'notifications' && (() => {
        const unreadCount = notifications.filter((n) => !n.is_read).length;
        const visibleNotifs = notifFilter === 'unread' ? notifications.filter((n) => !n.is_read) : notifications;
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_notifications')}</h2>
                {unreadCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#CFFF35] text-[#202938] text-[11px] font-bold tabular-nums">
                    {unreadCount} {tr('unreadLabel')}
                  </span>
                )}
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 rounded-full">
                <button
                  type="button"
                  onClick={() => setNotifFilter('all')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                    notifFilter === 'all' ? 'bg-[#087A50] text-white' : 'text-[#64716B] dark:text-[#89958E]'
                  }`}
                >
                  {tr('all')} ({notifications.length})
                </button>
                <button
                  type="button"
                  onClick={() => setNotifFilter('unread')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                    notifFilter === 'unread' ? 'bg-[#087A50] text-white' : 'text-[#64716B] dark:text-[#89958E]'
                  }`}
                >
                  {tr('unreadLabel')} ({unreadCount})
                </button>
              </div>
            </div>

            {visibleNotifs.length === 0 ? (
              <EmptyState message={tr('allCaughtUp')} />
            ) : (
              <div className="space-y-2.5">
                {visibleNotifs.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-[20px] p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      n.is_read
                        ? 'bg-white dark:bg-[#16221B] border-[#202938]/8 dark:border-white/10'
                        : 'bg-[#E8F5EE]/50 dark:bg-[#087A50]/18 border-[#087A50]/35 dark:border-[#CFFF35]/35'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 ${
                          n.is_read
                            ? 'bg-[#F7F9FC] dark:bg-[#0B1510] text-[#89958E]'
                            : 'bg-[#087A50] text-white'
                        }`}
                      >
                        <Bell className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-[#202938] dark:text-white leading-snug">
                          {lang === 'km' && n.title_km ? n.title_km : n.title}
                          {!n.is_read && (
                            <span
                              className="inline-block w-2 h-2 rounded-full bg-[#CFFF35] ring-2 ring-[#087A50] ml-2 align-middle"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="text-xs text-[#64716B] dark:text-[#89958E] mt-1 leading-relaxed">
                          {lang === 'km' && n.body_km ? n.body_km : n.body}
                        </p>
                        <div className="text-[11px] text-[#64716B] dark:text-[#89958E] mt-1.5 tabular-nums">
                          {n.created_at}
                        </div>
                      </div>
                    </div>
                    {isStaffOrAdmin && !n.is_read && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/notifications/${n.id}/read`, { method: 'POST' });
                          await loadData();
                        }}
                        className="self-end sm:self-center min-h-[38px] px-3.5 rounded-full bg-[#087A50] hover:bg-[#075638] text-white inline-flex items-center gap-1.5 text-xs font-semibold shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> {tr('markAsRead')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* SETTINGS */}
      {tab === 'settings' && (
        <div className="space-y-6">
          <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_settings')}</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-6 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 space-y-5">
              <h3 className="text-sm font-bold text-[#202938] dark:text-white">
                {tr('languageLabel')} & {tr('themeLabel')}
              </h3>

              <div className="flex items-center justify-between gap-2">
                <span className="text-sm flex items-center gap-2 text-[#202938] dark:text-white">
                  <Globe className="w-4 h-4 text-[#087A50]" /> {tr('languageLabel')}
                </span>
                <div className="inline-flex gap-1 p-1 bg-[#F7F9FC] dark:bg-[#0B1510] border border-[#202938]/8 dark:border-white/10 rounded-full">
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                      lang === 'en' ? 'bg-[#087A50] text-white' : 'text-[#64716B] dark:text-[#89958E]'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('km')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                      lang === 'km' ? 'bg-[#087A50] text-white' : 'text-[#64716B] dark:text-[#89958E]'
                    }`}
                  >
                    ភាសាខ្មែរ
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-sm flex items-center gap-2 text-[#202938] dark:text-white">
                  {theme === 'light' ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-[#CFFF35]" />}
                  {tr('themeLabel')}
                </span>
                <div className="inline-flex gap-1 p-1 bg-[#F7F9FC] dark:bg-[#0B1510] border border-[#202938]/8 dark:border-white/10 rounded-full">
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                      theme === 'light' ? 'bg-[#087A50] text-white' : 'text-[#64716B] dark:text-[#89958E]'
                    }`}
                  >
                    {tr('lightMode')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                      theme === 'dark' ? 'bg-[#087A50] text-white' : 'text-[#64716B] dark:text-[#89958E]'
                    }`}
                  >
                    {tr('darkMode')}
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-[#202938]/8 dark:border-white/10">
                <a
                  href="/api/docs"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-xs font-semibold text-[#1765D8] hover:underline"
                >
                  <FileText className="w-4 h-4" />
                  {tr('apiDocumentation')} (OpenAPI 3.0)
                </a>
              </div>
            </div>

            {isStaffOrAdmin ? (
              <form
                noValidate
                onSubmit={handleChangePassword}
                className="p-6 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 space-y-4"
              >
                <h3 className="text-sm font-bold flex items-center gap-2 text-[#202938] dark:text-white">
                  <Lock className="w-4 h-4 text-[#087A50]" /> {tr('changePassword')}
                </h3>
                <div>
                  <input
                    type="password"
                    placeholder="Current Password *"
                    value={passForm.currentPassword}
                    onChange={(e) => {
                      setPassForm({ ...passForm, currentPassword: e.target.value });
                      clearFieldError('current_password');
                    }}
                    aria-invalid={Boolean(formErrors.current_password)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.current_password ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {formErrors.current_password && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.current_password}</p>
                  )}
                </div>
                <div>
                  <input
                    type="password"
                    placeholder="New Password (min 6) *"
                    value={passForm.newPassword}
                    onChange={(e) => {
                      setPassForm({ ...passForm, newPassword: e.target.value });
                      clearFieldError('new_password');
                    }}
                    aria-invalid={Boolean(formErrors.new_password)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.new_password ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {formErrors.new_password && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.new_password}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold disabled:opacity-60"
                >
                  {submitting ? tr('loading') : tr('save')}
                </button>
              </form>
            ) : (
              <div className="p-6 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 space-y-2">
                <h3 className="text-sm font-bold flex items-center gap-2 text-[#202938] dark:text-white">
                  <Shield className="w-4 h-4 text-[#087A50]" />
                  {lang === 'km' ? 'គណនីសម្រាប់តែមើលប៉ុណ្ណោះ' : 'View-Only Account'}
                </h3>
                <p className="text-xs text-[#64716B] dark:text-[#89958E] leading-relaxed">
                  {lang === 'km'
                    ? 'គណនីសិស្ស និងមាតាបិតាមិនអាចកែប្រែទិន្នន័យសាលាបានទេ។ សូមទាក់ទងគ្រូ ឬអ្នកគ្រប់គ្រងប្រសិនបើត្រូវការជំនួយ។'
                    : 'Student & Parent accounts are strictly view-only. Contact an administrator or teacher if you need account changes.'}
                </p>
              </div>
            )}
          </div>

          {isStaffOrAdmin && (
            <form
              noValidate
              onSubmit={handleSaveSettings}
              className="p-6 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 space-y-4"
            >
              <h3 className="text-sm font-bold text-[#202938] dark:text-white">{tr('organizationSettings')}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#64716B] dark:text-[#89958E] mb-1">Organization Name *</label>
                  <input
                    type="text"
                    value={settings.organization_name || ''}
                    onChange={(e) => {
                      setSettings({ ...settings, organization_name: e.target.value });
                      clearFieldError('org_name');
                    }}
                    aria-invalid={Boolean(formErrors.org_name)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.org_name ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {formErrors.org_name && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.org_name}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs text-[#64716B] dark:text-[#89958E] mb-1">{tr('phone')}</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={settings.phone || ''}
                    onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#64716B] dark:text-[#89958E] mb-1">{tr('email')}</label>
                  <input
                    type="email"
                    inputMode="email"
                    value={settings.email || ''}
                    onChange={(e) => {
                      setSettings({ ...settings, email: e.target.value });
                      clearFieldError('org_email');
                    }}
                    aria-invalid={Boolean(formErrors.org_email)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.org_email ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {formErrors.org_email && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.org_email}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs text-[#64716B] dark:text-[#89958E] mb-1">{tr('address')}</label>
                  <input
                    type="text"
                    value={settings.address || ''}
                    onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold min-h-[44px] disabled:opacity-60"
              >
                {submitting ? tr('loading') : tr('save')}
              </button>
            </form>
          )}

          {isStaffOrAdmin && <GoogleSheetsPanel dataset={exportType} />}

          <div className="p-6 rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 space-y-2">
            <h3 className="text-sm font-bold flex items-center gap-2 text-[#202938] dark:text-white">
              <Shield className="w-4 h-4 text-[#087A50]" />
              {tr('childDataPrivacyTitle')}
            </h3>
            <p className="text-xs text-[#64716B] dark:text-[#89958E] leading-relaxed">
              {tr('childDataPrivacyBody')}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
