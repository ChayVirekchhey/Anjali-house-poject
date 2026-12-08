import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Download, FileText, Globe, Lock, Moon, Shield, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AuthUser, NotificationItem, StudentItem, UserRole } from '../types';
import { apiRequest, getAuthToken } from '../utils/api';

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
  const [reports, setReports] = useState<{
    classStats: Array<{ id: number; class_code: string; name: string; name_km?: string; capacity: number; enrolled: number; avg_score: number | null }>;
    attendanceBreakdown: Array<{ status: string; count: number }>;
    transferCount: number;
    genderBreakdown: Array<{ gender: string; count: number }>;
  } | null>(null);
  const [exportType, setExportType] = useState<'attendance' | 'grades' | 'students'>('attendance');
  const [exportingFormat, setExportingFormat] = useState<'csv' | 'pdf' | null>(null);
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

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify({
          ...userForm,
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
    }
  };

  const handleSetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setError('');
    setNotice('');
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
    }
  };

  const handleActivateDefaultTeachers = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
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
      a.click();
      URL.revokeObjectURL(url);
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
    try {
      await apiRequest('/settings', { method: 'PUT', body: JSON.stringify({ settings }) });
      setNotice('Organization settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/auth/change-password', { method: 'POST', body: JSON.stringify(passForm) });
      setPassForm({ currentPassword: '', newPassword: '' });
      setNotice('Password changed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change password');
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
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_users')}</h2>

          {unactivatedTeachers.length > 0 && (
            <form
              onSubmit={handleActivateDefaultTeachers}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-4"
            >
              <div className="flex-1 text-xs">
                <div className="font-bold text-amber-900 dark:text-amber-200">
                  Default Teachers Need Initial Password ({unactivatedTeachers.length})
                </div>
                <div className="text-amber-800 dark:text-amber-300 mt-0.5">
                  {unactivatedTeachers.map((t) => t.email).join(' · ')}
                </div>
              </div>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Set default teacher password (min 6)"
                value={bulkTeacherPass}
                onChange={(e) => setBulkTeacherPass(e.target.value)}
                className="px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold whitespace-nowrap"
              >
                Activate Default Teachers
              </button>
            </form>
          )}

          <form
            onSubmit={handleCreateUser}
            className="grid grid-cols-1 sm:grid-cols-6 gap-3 bg-[#F8F9F8] dark:bg-[#161E1A] p-5 rounded-[24px] border border-black/5 dark:border-white/10"
          >
            <input
              type="text"
              required
              placeholder={tr('fullName')}
              value={userForm.full_name}
              onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1E2823] text-sm"
            />
            <input
              type="text"
              required
              placeholder="Username"
              value={userForm.username}
              onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1E2823] text-sm"
            />
            <input
              type="email"
              required
              placeholder={tr('email')}
              value={userForm.email}
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1E2823] text-sm"
            />
            <select
              aria-label="Account Role"
              value={userForm.role}
              onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
              className="px-3 py-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1E2823] text-sm"
            >
              <option value="STAFF">Teacher (Staff)</option>
              <option value="STUDENT">Guardian (Read-Only)</option>
              <option value="ADMIN">Admin</option>
            </select>
            <input
              type="password"
              required
              minLength={6}
              placeholder="Password (min 6)"
              value={userForm.password}
              onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1E2823] text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-full bg-[#1A1F1C] dark:bg-[#087A50] hover:bg-[#087A50] text-white text-xs font-semibold min-h-[44px]"
            >
              {tr('createAccount')}
            </button>
            {userForm.role === 'STUDENT' && (
              <div className="sm:col-span-6">
                <select
                  aria-label={tr('assignChild')}
                  value={userForm.student_id}
                  onChange={(e) => setUserForm({ ...userForm, student_id: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1E2823] text-sm"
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
              onSubmit={handleSetUserPassword}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-[#EAF2FF] dark:bg-blue-950/40 border border-[#1765D8]/30 rounded-xl p-4"
            >
              <div className="flex-1 text-xs">
                <div className="font-bold text-slate-900 dark:text-white">
                  Set Password for {resetTarget.full_name} ({resetTarget.role})
                </div>
                <div className="text-slate-600 dark:text-slate-300 mt-0.5">{resetTarget.email}</div>
              </div>
              <input
                type="password"
                required
                minLength={6}
                placeholder="New password (min 6 chars)"
                value={resetUserPass}
                onChange={(e) => setResetUserPass(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold whitespace-nowrap"
                >
                  {tr('save')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResetTarget(null);
                    setResetUserPass('');
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                >
                  {tr('cancel')}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">{tr('fullName')}</th>
                  <th className="py-3 px-4">Username</th>
                  <th className="py-3 px-4">{tr('email')}</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4 text-right">{tr('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {users.map((u) => {
                  const needsPass = u.has_password === 0;
                  return (
                    <tr key={u.id}>
                      <td className="py-3 px-4 font-medium">{u.full_name}</td>
                      <td className="py-3 px-4 font-mono-tabular text-xs">{u.username}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">{u.email}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-[#087A50]">
                        {u.role}
                        {u.role === 'STUDENT' && (u.linked_students_count ?? 0) > 0 && (
                          <span className="ml-1.5 text-[10px] px-2 py-0.5 rounded-full bg-[#D6F545] text-[#1A1F1C]">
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
                              needsPass ? 'text-amber-600 dark:text-amber-400' : 'text-[#087A50] dark:text-emerald-400'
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

          <div className="rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/5 dark:border-white/10 p-6">
            <h3 className="text-sm font-bold flex items-center gap-2 mb-3">
              <Shield className="w-4 h-4 text-[#087A50]" /> {tr('auditLogTitle')}
            </h3>
            <div className="divide-y divide-black/5 dark:divide-white/10 text-xs">
              {auditLogs.slice(0, 12).map((log) => (
                <div key={log.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <span className="font-mono-tabular font-semibold">{log.action}</span> · {log.entity_type} ·{' '}
                    <span className="text-[#5E6B64] dark:text-[#98A69F]">{log.full_name || 'System'}</span>
                  </div>
                  <span className="text-[#5E6B64] tabular-nums">{log.created_at}</span>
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
            <h2 className="text-xl font-bold text-[#1A1F1C] dark:text-white">{tr('nav_reports')}</h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Report dataset"
                value={exportType}
                onChange={(e) => setExportType(e.target.value as 'attendance' | 'grades' | 'students')}
                className="px-3.5 py-2.5 rounded-full border border-black/10 dark:border-white/10 bg-[#F8F9F8] dark:bg-[#161E1A] text-xs font-semibold min-h-[44px]"
              >
                <option value="attendance">{tr('nav_attendance')}</option>
                <option value="grades">{tr('nav_grades')}</option>
                <option value="students">{tr('nav_students')}</option>
              </select>
              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => handleDownloadReport('csv')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white dark:bg-[#1E2823] border border-black/10 dark:border-white/10 text-[#1A1F1C] dark:text-white text-xs font-semibold min-h-[44px]"
              >
                <Download className="w-4 h-4" />
                {tr('exportExcel')}
              </button>
              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => handleDownloadReport('pdf')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1A1F1C] dark:bg-[#087A50] hover:bg-[#087A50] text-white text-xs font-semibold min-h-[44px]"
              >
                <FileText className="w-4 h-4" />
                {tr('exportPdf')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Total Class Transfers</div>
              <div className="text-2xl font-bold mt-1 tabular-nums">{reports.transferCount}</div>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Gender Distribution</div>
              <div className="text-sm font-semibold mt-2 space-x-3 tabular-nums">
                {reports.genderBreakdown.map((g) => (
                  <span key={g.gender}>{g.gender}: {g.count}</span>
                ))}
              </div>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Attendance Records</div>
              <div className="text-sm font-semibold mt-2 space-x-3 tabular-nums">
                {reports.attendanceBreakdown.map((a) => (
                  <span key={a.status}>{a.status}: {a.count}</span>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">{tr('classLabel')}</th>
                  <th className="py-3 px-4 text-right">Enrolled</th>
                  <th className="py-3 px-4 text-right">Capacity</th>
                  <th className="py-3 px-4 text-right">{tr('averageScore')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {reports.classStats.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-mono-tabular text-xs">{c.class_code}</td>
                    <td className="py-3 px-4 font-medium">{c.name}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{c.enrolled}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{c.capacity}</td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">{c.avg_score ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* NOTIFICATIONS */}
      {tab === 'notifications' && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_notifications')}</h2>
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {notifications.map((n) => (
              <div key={n.id} className="p-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Bell className={`w-4 h-4 mt-0.5 ${n.is_read ? 'text-slate-400' : 'text-[#1765D8]'}`} />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {lang === 'km' && n.title_km ? n.title_km : n.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {lang === 'km' && n.body_km ? n.body_km : n.body}
                    </p>
                    <div className="text-[11px] text-slate-400 mt-1 tabular-nums">{n.created_at}</div>
                  </div>
                </div>
                {isStaffOrAdmin && !n.is_read && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/notifications/${n.id}/read`, { method: 'POST' });
                      await loadData();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#087A50]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Read
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SETTINGS */}
      {tab === 'settings' && (
        <div className="space-y-6">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_settings')}</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
              <h3 className="text-sm font-bold">{tr('languageLabel')} & {tr('themeLabel')}</h3>

              <div className="flex items-center justify-between">
                <span className="text-sm flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#1765D8]" /> {tr('languageLabel')}
                </span>
                <div className="inline-flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md ${lang === 'en' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('km')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md ${lang === 'km' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}
                  >
                    ភាសាខ្មែរ
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm flex items-center gap-2">
                  {theme === 'light' ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-blue-400" />}
                  {tr('themeLabel')}
                </span>
                <div className="inline-flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md ${theme === 'light' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}
                  >
                    {tr('lightMode')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md ${theme === 'dark' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}
                  >
                    {tr('darkMode')}
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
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
                onSubmit={handleChangePassword}
                className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
              >
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#087A50]" /> {tr('changePassword')}
                </h3>
                <input
                  type="password"
                  required
                  placeholder="Current Password"
                  value={passForm.currentPassword}
                  onChange={(e) => setPassForm({ ...passForm, currentPassword: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="New Password (min 6)"
                  value={passForm.newPassword}
                  onChange={(e) => setPassForm({ ...passForm, newPassword: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold"
                >
                  {tr('save')}
                </button>
              </form>
            ) : (
              <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#087A50]" />
                  {lang === 'km' ? 'គណនីសម្រាប់តែមើលប៉ុណ្ណោះ' : 'View-Only Account'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {lang === 'km'
                    ? 'គណនីសិស្ស និងមាតាបិតាមិនអាចកែប្រែទិន្នន័យសាលាបានទេ។ សូមទាក់ទងគ្រូ ឬអ្នកគ្រប់គ្រងប្រសិនបើត្រូវការជំនួយ។'
                    : 'Student & Parent accounts are strictly view-only. Contact an administrator or teacher if you need account changes.'}
                </p>
              </div>
            )}
          </div>

          {isStaffOrAdmin && (
            <form
              onSubmit={handleSaveSettings}
              className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <h3 className="text-sm font-bold">{tr('organizationSettings')}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Organization Name</label>
                  <input
                    type="text"
                    value={settings.organization_name || ''}
                    onChange={(e) => setSettings({ ...settings, organization_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">{tr('phone')}</label>
                  <input
                    type="text"
                    value={settings.phone || ''}
                    onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">{tr('email')}</label>
                  <input
                    type="text"
                    value={settings.email || ''}
                    onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">{tr('address')}</label>
                  <input
                    type="text"
                    value={settings.address || ''}
                    onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[#1A1F1C] dark:bg-[#087A50] hover:bg-[#087A50] text-white text-xs font-semibold min-h-[44px]"
              >
                {tr('save')}
              </button>
            </form>
          )}

          <div className="p-6 rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/5 dark:border-white/10 space-y-2">
            <h3 className="text-sm font-bold flex items-center gap-2 text-[#1A1F1C] dark:text-white">
              <Shield className="w-4 h-4 text-[#087A50]" />
              {tr('childDataPrivacyTitle')}
            </h3>
            <p className="text-xs text-[#5E6B64] dark:text-[#98A69F] leading-relaxed">
              {tr('childDataPrivacyBody')}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
