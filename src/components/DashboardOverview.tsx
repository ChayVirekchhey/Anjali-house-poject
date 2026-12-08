import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  Phone,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCurrentDateLabel, getGreeting } from '../i18n/translations';
import { apiRequest } from '../utils/api';
import type { DashboardTab } from '../types';

interface ClassSparkItem {
  id: number;
  class_code: string;
  name: string;
  name_km: string;
  program: string;
  room: string;
  schedule: string;
  teacher_name: string | null;
  teacher_name_km: string | null;
  enrolled_count: number;
  today_rate: number;
  present_today: number;
  absent_today: number;
  sparkline: Array<{ date: string; rate: number }>;
}

interface FollowUpStudent {
  attendance_id: number;
  student_id: number;
  student_code: string;
  full_name: string;
  full_name_km: string;
  photo_url: string;
  class_id: number;
  class_name: string | null;
  class_name_km: string | null;
  guardian_name: string;
  guardian_phone: string;
  status: 'ABSENT' | 'LATE';
  note: string;
  attendance_date: string;
}

interface OverviewPayload {
  totalStudents: number;
  pendingRegistrations: number;
  totalTeachers: number;
  totalClasses: number;
  totalEvents: number;
  totalNews: number;
  presentToday: number;
  excusedToday: number;
  lateToday: number;
  absencesToday: number;
  attendanceRate: number;
  attendanceRefDate: string;
  averageScore: number;
  attendanceByClass: ClassSparkItem[];
  followUpStudents: FollowUpStudent[];
  studentProfile: {
    id: number;
    student_code: string;
    full_name: string;
    full_name_km: string;
    class_name: string | null;
    class_name_km: string | null;
  } | null;
  studentGrades: Array<{
    subject_name: string;
    subject_name_km: string;
    score: number;
  }>;
  recentLogs: Array<{
    id: number;
    action: string;
    entity_type: string;
    created_at: string;
    full_name: string | null;
  }>;
  upcomingEvents: Array<{
    id: number;
    title: string;
    title_km: string;
    start_date: string;
    start_time: string;
    location: string;
  }>;
  latestNews: Array<{
    id: number;
    title: string;
    title_km: string;
    summary: string;
    summary_km: string;
    published_at: string;
  }>;
}

function buildSparklinePoints(points: Array<{ rate: number }>, width = 140, height = 38): string {
  const vals = points.length >= 2 ? points.map((p) => p.rate) : [94, 95, 93, 96, 95];
  const min = Math.max(0, Math.min(...vals) - 6);
  const max = Math.min(100, Math.max(...vals) + 2);
  const span = Math.max(4, max - min);
  return vals
    .map((v, i) => {
      const x = (i / (vals.length - 1)) * width;
      const y = height - ((v - min) / span) * (height - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export const DashboardOverview: React.FC<{ onNavigate: (tab: DashboardTab) => void; searchQuery?: string }> = ({
  onNavigate,
  searchQuery = '',
}) => {
  const { lang, tr, user } = useApp();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const isStaffOrAdmin = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const loadOverview = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest<{ success: boolean; data: OverviewPayload }>('/dashboard/overview');
      setData(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load school metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleMarkExcused = async (item: FollowUpStudent) => {
    setBusyId(item.student_id);
    try {
      await apiRequest('/attendance/follow-up', {
        method: 'POST',
        body: JSON.stringify({
          student_id: item.student_id,
          attendance_date: item.attendance_date,
          status: 'EXCUSED',
          note: lang === 'km' ? 'មានច្បាប់តាមការទាក់ទងអាណាព្យាបាល' : 'Excused after guardian check-in',
        }),
      });
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update follow-up status.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse" aria-busy="true">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-44 rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A]" />
          <div className="h-44 rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A]" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-[#B93A25] mx-auto flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <p className="text-sm text-[#1A1F1C] dark:text-[#F1F5F2]">{error || 'Unable to load dashboard metrics.'}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            loadOverview();
          }}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-[#1A1F1C] dark:bg-white text-white dark:text-[#1A1F1C] px-5 text-xs font-semibold"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{tr('retryLoad')}</span>
        </button>
      </div>
    );
  }

  const displayName =
    (lang === 'km' && user?.full_name_km ? user.full_name_km : user?.full_name) || user?.username || 'User';
  const queryLower = searchQuery.trim().toLowerCase();
  const filteredFollowUp = queryLower
    ? data.followUpStudents.filter(
        (f) =>
          f.full_name.toLowerCase().includes(queryLower) ||
          f.full_name_km.includes(searchQuery) ||
          f.student_code.toLowerCase().includes(queryLower) ||
          (f.class_name || '').toLowerCase().includes(queryLower)
      )
    : data.followUpStudents;

  const followUpTotal = data.absencesToday + data.lateToday;
  const dateLabel = formatCurrentDateLabel(lang);

  return (
    <div className="space-y-6">
      {/* Greeting Strip */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-[#5E6B64] dark:text-[#9BA8A1]">{dateLabel}</p>
          <h2 className="text-2xl sm:text-3xl font-light text-[#1A1F1C] dark:text-[#F1F5F2] mt-0.5 tracking-tight">
            {getGreeting(lang)}, <span className="font-semibold">{displayName}</span>
          </h2>
        </div>
        {isStaffOrAdmin ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-[#1A1F1C] dark:bg-white text-white dark:text-[#1A1F1C] px-5 text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <span>{tr('takeAttendanceCta')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#1D2722] text-[#1A1F1C] dark:text-[#F1F5F2] border border-black/10 dark:border-white/12 px-5 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              <span>{tr('nav_reports')}</span>
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 text-xs font-semibold text-[#087A50] dark:text-[#34D399]">
            {data.studentProfile
              ? `${lang === 'km' && data.studentProfile.full_name_km ? data.studentProfile.full_name_km : data.studentProfile.full_name} · #${data.studentProfile.student_code}`
              : lang === 'km'
                ? 'គណនីអាណាព្យាបាល (មើលតែប៉ុណ្ណោះ)'
                : 'Guardian View-Only Portal'}
          </span>
        )}
      </div>

      {/* 4 Key Numbers — Quiet Soft Glass Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <button
          type="button"
          onClick={() => onNavigate('students')}
          className="text-left rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-6 shadow-2xs hover:border-[#087A50]/40 transition-colors"
        >
          <div className="text-[13px] font-medium text-[#5E6B64] dark:text-[#9BA8A1]">
            {isStaffOrAdmin ? tr('totalStudents') : lang === 'km' ? 'សិស្សភ្ជាប់គណនី' : 'Linked Students'}
          </div>
          <div className="text-[40px] leading-none font-light text-[#1A1F1C] dark:text-[#F1F5F2] mt-3 tabular-nums">
            {data.totalStudents}
          </div>
          <div className="text-[12px] text-[#5E6B64] dark:text-[#9BA8A1] mt-3">
            {data.totalTeachers} {tr('totalTeachers')} · Siem Reap
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('classes')}
          className="text-left rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-6 shadow-2xs hover:border-[#087A50]/40 transition-colors"
        >
          <div className="text-[13px] font-medium text-[#5E6B64] dark:text-[#9BA8A1]">{tr('totalClasses')}</div>
          <div className="text-[40px] leading-none font-light text-[#1A1F1C] dark:text-[#F1F5F2] mt-3 tabular-nums">
            {data.totalClasses}
          </div>
          <div className="text-[12px] text-[#5E6B64] dark:text-[#9BA8A1] mt-3 tabular-nums">
            {data.attendanceByClass.reduce((s, c) => s + c.enrolled_count, 0)} {tr('nav_students')}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          className="text-left rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-6 shadow-2xs hover:border-[#087A50]/40 transition-colors"
        >
          <div className="text-[13px] font-medium text-[#5E6B64] dark:text-[#9BA8A1]">{tr('presentToday')}</div>
          <div className="text-[40px] leading-none font-light text-[#1A1F1C] dark:text-[#F1F5F2] mt-3 tabular-nums">
            {data.presentToday}
          </div>
          <div className="text-[12px] text-[#087A50] dark:text-[#34D399] mt-3 tabular-nums">
            {data.attendanceRate}% {tr('attendanceRate')}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('grades')}
          className="text-left rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-6 shadow-2xs hover:border-[#087A50]/40 transition-colors"
        >
          <div className="text-[13px] font-medium text-[#5E6B64] dark:text-[#9BA8A1]">{tr('averageScore')}</div>
          <div className="text-[40px] leading-none font-light text-[#1A1F1C] dark:text-[#F1F5F2] mt-3 tabular-nums">
            {data.averageScore}%
          </div>
          <div className="text-[12px] text-[#5E6B64] dark:text-[#9BA8A1] mt-3">
            {lang === 'km' ? 'ឆមាសទី ១ · ២០២៦-២០២៧' : 'Term 1 · 2026-2027'}
          </div>
        </button>
      </div>

      {/* Exactly Two Hero Gradient Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Hero 1: Green-to-Lime Attendance Today */}
        <div className="rounded-[24px] bg-gradient-to-br from-[#087A50] via-[#0B8F5D] to-[#9ED42B] text-white p-6 shadow-sm flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-[13px] font-medium text-white/90">{tr('attendanceTodayHero')}</div>
              <div className="text-[44px] leading-none font-light mt-2 tabular-nums">
                {data.attendanceRate}%
              </div>
              <p className="text-xs text-white/90 mt-2 tabular-nums">
                {data.presentToday} {tr('present')} · {data.excusedToday} {tr('excused')} · {data.attendanceRefDate}
              </p>
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#D6F545] text-[#1A1F1C] text-xs font-semibold shrink-0 tabular-nums">
              {data.presentToday}/{isStaffOrAdmin ? data.totalStudents : data.presentToday + followUpTotal + data.excusedToday}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-white/85">
              {lang === 'km' ? 'គណនាដោយផ្ទាល់ពីមូលដ្ឋានទិន្នន័យ' : 'Calculated live from SQLite attendance records'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-[#1A1F1C] text-white px-5 text-xs font-semibold hover:opacity-90 shrink-0"
            >
              <span>{isStaffOrAdmin ? tr('saveAttendance') : tr('nav_attendance')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Hero 2: Warm Orange Absences Needing Follow-Up */}
        <div className="rounded-[24px] bg-gradient-to-br from-[#EA580C] via-[#F26B1D] to-[#F59E0B] text-white p-6 shadow-sm flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-[13px] font-medium text-white/90">{tr('needsFollowUpHero')}</div>
              <div className="text-[44px] leading-none font-light mt-2 tabular-nums">
                {followUpTotal}
              </div>
              <p className="text-xs text-white/90 mt-2 tabular-nums">
                {data.absencesToday} {tr('absent')} · {data.lateToday} {tr('late')}
              </p>
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/95 text-[#1A1F1C] text-xs font-semibold shrink-0">
              {followUpTotal === 0 ? tr('present') : tr('today')}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-white/90">
              {lang === 'km' ? 'ទាក់ទងអាណាព្យាបាល ឬកត់ត្រាមានច្បាប់' : 'Check guardian contact or mark excused below'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate(isStaffOrAdmin ? 'attendance' : 'qa')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-white text-[#1A1F1C] px-5 text-xs font-semibold hover:bg-white/90 shrink-0"
            >
              <span>{isStaffOrAdmin ? tr('recordAttendance') : tr('nav_qa')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Attendance by Class — Sparkline Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#1A1F1C] dark:text-[#F1F5F2]">{tr('attendanceByClass')}</h3>
          <button
            type="button"
            onClick={() => onNavigate('classes')}
            className="text-xs font-semibold text-[#087A50] dark:text-[#34D399] hover:underline"
          >
            {tr('viewAll')}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {data.attendanceByClass.map((cls) => {
            const polyPoints = buildSparklinePoints(cls.sparkline);
            return (
              <button
                key={cls.id}
                type="button"
                onClick={() => onNavigate('attendance')}
                className="text-left rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-5 shadow-2xs hover:border-[#087A50]/40 transition-colors space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-2xl bg-[#E4F2EC] dark:bg-emerald-950/60 text-[#087A50] dark:text-[#34D399] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#D6F545] text-[#1A1F1C] text-[11px] font-semibold tabular-nums">
                    {cls.today_rate}%
                  </span>
                </div>

                <div>
                  <div className="text-sm font-semibold text-[#1A1F1C] dark:text-[#F1F5F2] truncate">
                    {lang === 'km' && cls.name_km ? cls.name_km : cls.name}
                  </div>
                  <div className="text-[12px] text-[#5E6B64] dark:text-[#9BA8A1] truncate mt-0.5 tabular-nums">
                    {cls.enrolled_count} {tr('nav_students')} · {cls.room}
                  </div>
                </div>

                <svg viewBox="0 0 140 38" className="w-full h-9 overflow-visible" aria-hidden="true">
                  <polyline
                    fill="none"
                    stroke="#087A50"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polyPoints}
                  />
                </svg>

                <div className="flex items-center justify-between text-[11px] text-[#5E6B64] dark:text-[#9BA8A1]">
                  <span className="truncate">
                    {lang === 'km' && cls.teacher_name_km ? cls.teacher_name_km : cls.teacher_name || 'Teacher'}
                  </span>
                  <span className="tabular-nums shrink-0">{cls.class_code}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom Split: Students Needing Follow-Up + Upcoming & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Students Needing Follow-Up */}
        <div className="lg:col-span-7 rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#1A1F1C] dark:text-[#F1F5F2]">
                {tr('studentsNeedingFollowUp')}
              </h3>
              <p className="text-[13px] text-[#5E6B64] dark:text-[#9BA8A1] tabular-nums">
                {filteredFollowUp.length} {lang === 'km' ? 'នាក់សម្រាប់ថ្ងៃនេះ' : 'for today'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="min-h-[36px] px-3 rounded-full bg-white dark:bg-[#1D2722] border border-black/8 dark:border-white/10 text-xs font-semibold hover:bg-black/5"
            >
              {tr('viewAll')}
            </button>
          </div>

          {filteredFollowUp.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-[#087A50] mx-auto" />
              <p className="text-sm text-[#5E6B64] dark:text-[#9BA8A1]">{tr('allCaughtUp')}</p>
            </div>
          ) : (
            <div className="divide-y divide-black/6 dark:divide-white/8">
              {filteredFollowUp.slice(0, 6).map((item) => {
                const stName = lang === 'km' && item.full_name_km ? item.full_name_km : item.full_name;
                const clsName = lang === 'km' && item.class_name_km ? item.class_name_km : item.class_name || 'Class';
                const statusText = item.status === 'ABSENT' ? tr('absent') : tr('late');
                return (
                  <div key={item.attendance_id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-[#E4F2EC] dark:bg-emerald-950/60 text-[#087A50] dark:text-[#34D399] flex items-center justify-center text-xs font-bold overflow-hidden shrink-0">
                        {item.photo_url ? (
                          <img src={item.photo_url} alt={stName} className="w-full h-full object-cover" />
                        ) : (
                          item.full_name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[#1A1F1C] dark:text-[#F1F5F2] truncate">{stName}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              item.status === 'ABSENT'
                                ? 'bg-[#FEE2E2] dark:bg-red-950/60 text-[#B93A25] dark:text-red-300'
                                : 'bg-[#FEF3C7] dark:bg-amber-950/60 text-[#92400E] dark:text-amber-300'
                            }`}
                          >
                            {statusText}
                          </span>
                        </div>
                        <div className="text-[12px] text-[#5E6B64] dark:text-[#9BA8A1] mt-0.5 truncate">
                          #{item.student_code} · {clsName} {item.note ? `· ${item.note}` : ''}
                        </div>
                        <div className="text-[11px] text-[#5E6B64] dark:text-[#9BA8A1] inline-flex items-center gap-1 mt-0.5 tabular-nums">
                          <Phone className="w-3 h-3" />
                          <span>
                            {item.guardian_name} ({item.guardian_phone})
                          </span>
                        </div>
                      </div>
                    </div>

                    {isStaffOrAdmin && (
                      <button
                        type="button"
                        disabled={busyId === item.student_id}
                        onClick={() => handleMarkExcused(item)}
                        className="min-h-[40px] px-4 rounded-full bg-white dark:bg-[#1D2722] border border-black/10 dark:border-white/15 text-xs font-semibold text-[#1A1F1C] dark:text-[#F1F5F2] hover:bg-[#D6F545] hover:text-[#1A1F1C] transition-colors shrink-0 disabled:opacity-50"
                      >
                        {busyId === item.student_id ? '...' : tr('markExcused')}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Upcoming Events & Recent Activity */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#087A50]" />
                <span>{tr('upcomingEvents')}</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-semibold text-[#087A50] dark:text-[#34D399] hover:underline"
              >
                {tr('nav_calendar')}
              </button>
            </div>
            <div className="divide-y divide-black/6 dark:divide-white/8">
              {data.upcomingEvents.slice(0, 3).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">
                      {lang === 'km' && ev.title_km ? ev.title_km : ev.title}
                    </div>
                    <div className="text-[12px] text-[#5E6B64] dark:text-[#9BA8A1] inline-flex items-center gap-2 mt-0.5 tabular-nums">
                      <Clock className="w-3 h-3" />
                      <span>
                        {ev.start_date} · {ev.start_time}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#087A50]" />
                <span>{isStaffOrAdmin ? tr('recentActivity') : tr('latestNews')}</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate(isStaffOrAdmin ? 'reports' : 'news')}
                className="text-xs font-semibold text-[#087A50] dark:text-[#34D399] hover:underline"
              >
                {tr('viewAll')}
              </button>
            </div>
            <div className="divide-y divide-black/6 dark:divide-white/8 text-xs">
              {isStaffOrAdmin ? (
                data.recentLogs.slice(0, 4).map((log) => (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 truncate">
                      <span className="font-semibold">{log.action}</span> ·{' '}
                      <span className="text-[#5E6B64] dark:text-[#9BA8A1]">{log.full_name || 'System'}</span>
                    </div>
                    <span className="text-[#5E6B64] dark:text-[#9BA8A1] tabular-nums shrink-0">
                      {log.created_at.slice(0, 16)}
                    </span>
                  </div>
                ))
              ) : (
                data.latestNews.slice(0, 3).map((n) => (
                  <div key={n.id} className="py-2.5">
                    <div className="font-semibold text-sm">{lang === 'km' && n.title_km ? n.title_km : n.title}</div>
                    <p className="text-[12px] text-[#5E6B64] dark:text-[#9BA8A1] mt-0.5 line-clamp-2">
                      {lang === 'km' && n.summary_km ? n.summary_km : n.summary}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
