import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  Phone,
  RefreshCw,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  X,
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
  attendanceTrend?: Array<{
    date: string;
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    rate: number;
  }>;
  studentsByClass?: Array<{
    id: number;
    name: string;
    name_km: string;
    program: string;
    capacity: number;
    student_count: number;
  }>;
  recentRegistrations?: Array<{
    id: number;
    student_code: string;
    full_name: string;
    full_name_km: string;
    photo_url?: string;
    enrollment_date: string;
    registration_status: string;
    status: string;
    class_name: string | null;
    class_name_km: string | null;
  }>;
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
    category: string;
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
  const [selectedNews, setSelectedNews] = useState<OverviewPayload['latestNews'][number] | null>(null);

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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-44 rounded-[24px] bg-white dark:bg-[#16221B]" />
          <div className="h-44 rounded-[24px] bg-white dark:bg-[#16221B]" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-64 rounded-[24px] bg-white dark:bg-[#16221B]" />
          <div className="h-64 rounded-[24px] bg-white dark:bg-[#16221B]" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-[#B93A25] mx-auto flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <p className="text-sm text-[#202938] dark:text-white">{error || 'Unable to load dashboard metrics.'}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            loadOverview();
          }}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-[#087A50] text-white px-5 text-xs font-semibold"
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
  const trendData = data.attendanceTrend && data.attendanceTrend.length > 0 ? data.attendanceTrend : [];
  const enrollmentRows = data.studentsByClass || [];
  const recentRegistrations = data.recentRegistrations || [];
  const totalTodayAtt = Math.max(1, data.presentToday + data.lateToday + data.excusedToday + data.absencesToday);

  return (
    <div className="space-y-6">
      {/* Greeting Strip */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-[#64716B] dark:text-[#89958E]">{dateLabel}</p>
          <h2 className="text-2xl sm:text-3xl font-light text-[#202938] dark:text-white mt-0.5 tracking-tight">
            {getGreeting(lang)}, <span className="font-semibold">{displayName}</span>
          </h2>
        </div>
        {isStaffOrAdmin ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-[#087A50] hover:bg-[#075638] text-white px-5 text-xs font-semibold transition-colors"
            >
              <span>{tr('takeAttendanceCta')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#16221B] text-[#202938] dark:text-white border border-[#202938]/10 dark:border-white/12 px-5 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              <span>{tr('nav_reports')}</span>
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 text-xs font-semibold text-[#087A50] dark:text-[#CFFF35]">
            {data.studentProfile
              ? `${lang === 'km' && data.studentProfile.full_name_km ? data.studentProfile.full_name_km : data.studentProfile.full_name} · #${data.studentProfile.student_code}`
              : lang === 'km'
                ? 'គណនីអាណាព្យាបាល (មើលតែប៉ុណ្ណោះ)'
                : 'Guardian View-Only Portal'}
          </span>
        )}
      </div>

      {/* 4 Key Numbers in 1 Row on Desktop (lg:grid-cols-4), 2x2 on Tablet (sm/md:grid-cols-2) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
        <button
          type="button"
          onClick={() => onNavigate('students')}
          className="text-left rounded-[22px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-5 shadow-2xs hover:border-[#087A50]/45 transition-colors flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#64716B] dark:text-[#89958E]">
              {isStaffOrAdmin ? tr('totalStudents') : lang === 'km' ? 'សិស្សភ្ជាប់គណនី' : 'Linked Students'}
            </span>
            <span className="w-9 h-9 rounded-2xl bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-3xl sm:text-[36px] leading-none font-semibold text-[#202938] dark:text-white tabular-nums">
              {data.totalStudents}
            </div>
            <div className="text-[12px] text-[#64716B] dark:text-[#89958E] mt-2 tabular-nums">
              {data.pendingRegistrations > 0
                ? `${data.pendingRegistrations} ${tr('pendingApprovals')}`
                : tr('approvedStudents')}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(isStaffOrAdmin ? 'teachers' : 'classes')}
          className="text-left rounded-[22px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-5 shadow-2xs hover:border-[#087A50]/45 transition-colors flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#64716B] dark:text-[#89958E]">{tr('totalTeachers')}</span>
            <span className="w-9 h-9 rounded-2xl bg-[#EAF2FF] dark:bg-[#1765D8]/25 text-[#1765D8] dark:text-blue-300 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-3xl sm:text-[36px] leading-none font-semibold text-[#202938] dark:text-white tabular-nums">
              {data.totalTeachers}
            </div>
            <div className="text-[12px] text-[#64716B] dark:text-[#89958E] mt-2">
              {tr('locationSiemReap')}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('classes')}
          className="text-left rounded-[22px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-5 shadow-2xs hover:border-[#087A50]/45 transition-colors flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#64716B] dark:text-[#89958E]">{tr('totalClasses')}</span>
            <span className="w-9 h-9 rounded-2xl bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-3xl sm:text-[36px] leading-none font-semibold text-[#202938] dark:text-white tabular-nums">
              {data.totalClasses}
            </div>
            <div className="text-[12px] text-[#64716B] dark:text-[#89958E] mt-2 tabular-nums">
              {data.averageScore}% {tr('averageScore')}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          className="text-left rounded-[22px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-5 shadow-2xs hover:border-[#087A50]/45 transition-colors flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#64716B] dark:text-[#89958E]">{tr('attendanceRate')}</span>
            <span className="w-9 h-9 rounded-2xl bg-[#CFFF35] text-[#202938] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-3xl sm:text-[36px] leading-none font-semibold text-[#202938] dark:text-white tabular-nums">
              {data.attendanceRate}%
            </div>
            <div className="text-[12px] text-[#087A50] dark:text-[#CFFF35] mt-2 tabular-nums">
              {data.presentToday} {tr('present')} · {data.absencesToday} {tr('absent')}
            </div>
          </div>
        </button>
      </div>

      {/* Hero Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-[24px] bg-gradient-to-br from-[#075638] via-[#087A50] to-[#0B8F5D] text-white p-6 shadow-sm flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-[13px] font-medium text-white/90">{tr('attendanceOverview')}</div>
              <div className="text-[42px] leading-none font-light mt-2 tabular-nums">
                {data.attendanceRate}%
              </div>
              <p className="text-xs text-white/90 mt-2 tabular-nums">
                {data.presentToday} {tr('present')} · {data.lateToday} {tr('late')} · {data.excusedToday} {tr('excused')} · {data.attendanceRefDate}
              </p>
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#CFFF35] text-[#202938] text-xs font-bold shrink-0 tabular-nums">
              {data.presentToday}/{isStaffOrAdmin ? data.totalStudents : data.presentToday + followUpTotal + data.excusedToday}
            </span>
          </div>

          {/* Stacked Attendance Overview Bar */}
          <div className="space-y-2">
            <div className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden flex">
              <div
                className="bg-[#CFFF35] h-full"
                style={{ width: `${(data.presentToday / totalTodayAtt) * 100}%` }}
                title={`${tr('present')}: ${data.presentToday}`}
              />
              <div
                className="bg-[#F2B33D] h-full"
                style={{ width: `${(data.lateToday / totalTodayAtt) * 100}%` }}
                title={`${tr('late')}: ${data.lateToday}`}
              />
              <div
                className="bg-[#93C5FD] h-full"
                style={{ width: `${(data.excusedToday / totalTodayAtt) * 100}%` }}
                title={`${tr('excused')}: ${data.excusedToday}`}
              />
              <div
                className="bg-[#F87171] h-full"
                style={{ width: `${(data.absencesToday / totalTodayAtt) * 100}%` }}
                title={`${tr('absent')}: ${data.absencesToday}`}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-white/85 tabular-nums">{data.attendanceRefDate}</span>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-full bg-[#202938] text-white px-4 text-xs font-semibold hover:opacity-90 shrink-0"
              >
                <span>{isStaffOrAdmin ? tr('saveAttendance') : tr('nav_attendance')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-[24px] bg-gradient-to-br from-[#EA580C] via-[#F26B1D] to-[#F59E0B] text-white p-6 shadow-sm flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-[13px] font-medium text-white/90">{tr('needsFollowUpHero')}</div>
              <div className="text-[42px] leading-none font-light mt-2 tabular-nums">
                {followUpTotal}
              </div>
              <p className="text-xs text-white/90 mt-2 tabular-nums">
                {data.absencesToday} {tr('absent')} · {data.lateToday} {tr('late')}
              </p>
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/95 text-[#202938] text-xs font-semibold shrink-0">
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
              className="min-h-[40px] inline-flex items-center gap-2 rounded-full bg-white text-[#202938] px-4 text-xs font-semibold hover:bg-white/90 shrink-0"
            >
              <span>{isStaffOrAdmin ? tr('recordAttendance') : tr('nav_qa')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Analytics Charts Row: Attendance Analytics Chart + Student Enrollment Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: Attendance Analytics Chart */}
        <section className="rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#202938] dark:text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35]" />
                <span>{tr('attendanceAnalytics')}</span>
              </h3>
              <p className="text-xs text-[#64716B] dark:text-[#89958E] mt-0.5 tabular-nums">
                {trendData.length > 0
                  ? `${trendData[0].date} → ${trendData[trendData.length - 1].date}`
                  : data.attendanceRefDate}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] text-xs font-bold tabular-nums">
              {data.attendanceRate}%
            </span>
          </div>

          {trendData.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-[#64716B] dark:text-[#89958E]">
              {tr('noRecords')}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="h-44 flex items-end justify-between gap-2 pt-4 px-1">
                {trendData.map((pt) => {
                  const barHeight = Math.max(10, Math.round(pt.rate));
                  return (
                    <div key={pt.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                      <span className="text-[11px] font-semibold text-[#202938] dark:text-white tabular-nums">
                        {Math.round(pt.rate)}%
                      </span>
                      <div className="w-full max-w-[36px] flex-1 flex items-end">
                        <div
                          className="w-full rounded-t-xl bg-gradient-to-t from-[#075638] to-[#087A50] dark:from-[#087A50] dark:to-[#CFFF35] transition-all"
                          style={{ height: `${barHeight}%` }}
                          title={`${pt.date}: ${pt.rate}% (${pt.present}/${pt.total})`}
                        />
                      </div>
                      <span className="text-[10px] text-[#64716B] dark:text-[#89958E] tabular-nums">
                        {pt.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#202938]/8 dark:border-white/8 text-[11px] text-[#64716B] dark:text-[#89958E] tabular-nums">
                <span>{tr('present')}: <strong className="text-[#087A50] dark:text-[#CFFF35]">{data.presentToday}</strong></span>
                <span>{tr('late')}: <strong className="text-amber-600 dark:text-amber-300">{data.lateToday}</strong></span>
                <span>{tr('excused')}: <strong className="text-[#1765D8] dark:text-blue-300">{data.excusedToday}</strong></span>
                <span>{tr('absent')}: <strong className="text-[#B93A25] dark:text-red-400">{data.absencesToday}</strong></span>
              </div>
            </div>
          )}
        </section>

        {/* Chart 2: Student Enrollment Chart */}
        <section className="rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#202938] dark:text-white flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#1765D8] dark:text-blue-300" />
                <span>{tr('studentEnrollmentChart')}</span>
              </h3>
              <p className="text-xs text-[#64716B] dark:text-[#89958E] mt-0.5 tabular-nums">
                {data.totalStudents} {tr('nav_students')} · {data.totalClasses} {tr('nav_classes')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className="text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] hover:underline"
            >
              {tr('viewAll')}
            </button>
          </div>

          <div className="space-y-3">
            {enrollmentRows.slice(0, 6).map((cls) => {
              const cap = Math.max(1, cls.capacity || 30);
              const pct = Math.min(100, Math.round((cls.student_count / cap) * 100));
              return (
                <div key={cls.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#202938] dark:text-white truncate">
                      {lang === 'km' && cls.name_km ? cls.name_km : cls.name}
                    </span>
                    <span className="text-[#64716B] dark:text-[#89958E] tabular-nums shrink-0">
                      <strong className="text-[#202938] dark:text-white">{cls.student_count}</strong> / {cap} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#F7F9FC] dark:bg-[#0B1510] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#087A50] to-[#1765D8] dark:from-[#087A50] dark:to-[#CFFF35]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {enrollmentRows.length === 0 && (
              <p className="py-8 text-center text-xs text-[#64716B] dark:text-[#89958E]">{tr('noRecords')}</p>
            )}
          </div>
        </section>
      </div>

      {/* Attendance by Class — Sparkline Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#202938] dark:text-white">{tr('attendanceByClass')}</h3>
          <button
            type="button"
            onClick={() => onNavigate('classes')}
            className="text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] hover:underline"
          >
            {tr('viewAll')}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
          {data.attendanceByClass.map((cls) => {
            const polyPoints = buildSparklinePoints(cls.sparkline);
            return (
              <button
                key={cls.id}
                type="button"
                onClick={() => onNavigate('attendance')}
                className="text-left rounded-[22px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-5 shadow-2xs hover:border-[#087A50]/40 transition-colors space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-2xl bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#CFFF35] text-[#202938] text-[11px] font-bold tabular-nums">
                    {cls.today_rate}%
                  </span>
                </div>

                <div>
                  <div className="text-sm font-semibold text-[#202938] dark:text-white truncate">
                    {lang === 'km' && cls.name_km ? cls.name_km : cls.name}
                  </div>
                  <div className="text-[12px] text-[#64716B] dark:text-[#89958E] truncate mt-0.5 tabular-nums">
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

                <div className="flex items-center justify-between text-[11px] text-[#64716B] dark:text-[#89958E]">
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

      {/* Bottom Split: Follow-Up + Recent Registrations (Left) & Events, News, Recent Activity (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Students Needing Follow-Up */}
          <div className="rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-[#202938] dark:text-white">
                  {tr('studentsNeedingFollowUp')}
                </h3>
                <p className="text-[13px] text-[#64716B] dark:text-[#89958E] tabular-nums">
                  {filteredFollowUp.length} {lang === 'km' ? 'នាក់សម្រាប់ថ្ងៃនេះ' : 'for today'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="min-h-[36px] px-3 rounded-full bg-[#F7F9FC] dark:bg-[#0B1510] border border-[#202938]/10 dark:border-white/10 text-xs font-semibold hover:bg-black/5"
              >
                {tr('viewAll')}
              </button>
            </div>

            {filteredFollowUp.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-[#087A50] mx-auto" />
                <p className="text-sm text-[#64716B] dark:text-[#89958E]">{tr('allCaughtUp')}</p>
              </div>
            ) : (
              <div className="divide-y divide-[#202938]/6 dark:divide-white/8">
                {filteredFollowUp.slice(0, 6).map((item) => {
                  const stName = lang === 'km' && item.full_name_km ? item.full_name_km : item.full_name;
                  const clsName = lang === 'km' && item.class_name_km ? item.class_name_km : item.class_name || 'Class';
                  const statusText = item.status === 'ABSENT' ? tr('absent') : tr('late');
                  return (
                    <div key={item.attendance_id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-2xl bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] flex items-center justify-center text-xs font-bold overflow-hidden shrink-0">
                          {item.photo_url ? (
                            <img src={item.photo_url} alt={stName} className="w-full h-full object-cover" />
                          ) : (
                            item.full_name.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-[#202938] dark:text-white truncate">{stName}</span>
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
                          <div className="text-[12px] text-[#64716B] dark:text-[#89958E] mt-0.5 truncate">
                            #{item.student_code} · {clsName} {item.note ? `· ${item.note}` : ''}
                          </div>
                          <div className="text-[11px] text-[#64716B] dark:text-[#89958E] inline-flex items-center gap-1 mt-0.5 tabular-nums">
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
                          className="min-h-[40px] px-4 rounded-full bg-[#F7F9FC] dark:bg-[#0B1510] border border-[#202938]/10 dark:border-white/15 text-xs font-semibold text-[#202938] dark:text-white hover:bg-[#CFFF35] hover:text-[#202938] transition-colors shrink-0 disabled:opacity-50"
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

          {/* Recent Registrations */}
          <div className="rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold flex items-center gap-2 text-[#202938] dark:text-white">
                <UserPlus className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35]" />
                <span>{tr('recentRegistrations')}</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate(isStaffOrAdmin ? 'registration' : 'students')}
                className="text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] hover:underline"
              >
                {tr('viewAll')}
              </button>
            </div>
            {recentRegistrations.length === 0 ? (
              <p className="text-xs text-[#64716B] dark:text-[#89958E] py-4">{tr('noRecords')}</p>
            ) : (
              <div className="divide-y divide-[#202938]/6 dark:divide-white/8">
                {recentRegistrations.slice(0, 5).map((st) => (
                  <div key={st.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] flex items-center justify-center text-xs font-bold overflow-hidden shrink-0">
                        {st.photo_url ? (
                          <img src={st.photo_url} alt={st.full_name} className="w-full h-full object-cover" />
                        ) : (
                          st.full_name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#202938] dark:text-white truncate">
                          {lang === 'km' && st.full_name_km ? st.full_name_km : st.full_name}
                        </div>
                        <div className="text-[11px] text-[#64716B] dark:text-[#89958E] truncate tabular-nums">
                          #{st.student_code} · {lang === 'km' && st.class_name_km ? st.class_name_km : st.class_name || 'Unassigned'} · {st.enrollment_date}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                        st.registration_status === 'APPROVED'
                          ? 'bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35]'
                          : st.registration_status === 'PENDING'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-red-500/15 text-[#B93A25] dark:text-red-300'
                      }`}
                    >
                      {st.registration_status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Upcoming Events, Latest Announcements & Recent Activity */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold flex items-center gap-2 text-[#202938] dark:text-white">
                <Calendar className="w-4 h-4 text-[#087A50]" />
                <span>{tr('upcomingEvents')}</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] hover:underline"
              >
                {tr('nav_calendar')}
              </button>
            </div>
            <div className="divide-y divide-[#202938]/6 dark:divide-white/8">
              {data.upcomingEvents.slice(0, 3).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#202938] dark:text-white truncate">
                      {lang === 'km' && ev.title_km ? ev.title_km : ev.title}
                    </div>
                    <div className="text-[12px] text-[#64716B] dark:text-[#89958E] inline-flex items-center gap-2 mt-0.5 tabular-nums">
                      <Clock className="w-3 h-3" />
                      <span>
                        {ev.start_date} · {ev.start_time} · {ev.location}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold flex items-center gap-2 text-[#202938] dark:text-white">
                <BookOpen className="w-4 h-4 text-[#087A50]" />
                <span>{tr('latestNews')}</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('news')}
                className="text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] hover:underline"
              >
                {tr('viewAll')}
              </button>
            </div>
            <div className="divide-y divide-[#202938]/6 dark:divide-white/8 text-xs">
              {data.latestNews.slice(0, 3).map((n) => (
                <div key={n.id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#64716B] dark:text-[#89958E]">
                    <span className="font-semibold text-[#087A50] dark:text-[#CFFF35]">{n.category || tr('nav_news')}</span>
                    <span className="tabular-nums">{n.published_at}</span>
                  </div>
                  <div className="font-semibold text-sm text-[#202938] dark:text-white">
                    {lang === 'km' && n.title_km ? n.title_km : n.title}
                  </div>
                  <p className="text-[12px] text-[#64716B] dark:text-[#89958E] line-clamp-2">
                    {lang === 'km' && n.summary_km ? n.summary_km : n.summary}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedNews(n)}
                    className="text-[11px] font-semibold text-[#087A50] dark:text-[#CFFF35] hover:underline"
                  >
                    {tr('readMore')}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {isStaffOrAdmin && data.recentLogs && data.recentLogs.length > 0 && (
            <div className="rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold flex items-center gap-2 text-[#202938] dark:text-white">
                  <Activity className="w-4 h-4 text-[#1765D8] dark:text-blue-300" />
                  <span>{tr('recentActivity')}</span>
                </h3>
                {user?.role === 'ADMIN' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('users')}
                    className="text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] hover:underline"
                  >
                    {tr('viewAll')}
                  </button>
                )}
              </div>
              <div className="divide-y divide-[#202938]/6 dark:divide-white/8 text-xs">
                {data.recentLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono-tabular font-semibold text-[#202938] dark:text-white">
                        {log.action}
                      </span>
                      <span className="text-[#64716B] dark:text-[#89958E]">
                        {' · '}{log.entity_type}{log.full_name ? ` · ${log.full_name}` : ''}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#64716B] dark:text-[#89958E] tabular-nums shrink-0">
                      {log.created_at.slice(0, 16)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedNews && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={selectedNews.title}
        >
          <div className="w-full max-w-lg rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/15 p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-emerald-300 text-[11px] font-semibold">
                {selectedNews.category || tr('nav_news')}
              </span>
              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                aria-label={tr('close')}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full hover:bg-[#F7F9FC] dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3 className="text-base font-bold text-[#202938] dark:text-white">
              {lang === 'km' && selectedNews.title_km ? selectedNews.title_km : selectedNews.title}
            </h3>
            <div className="text-[11px] text-[#64716B] dark:text-[#89958E] tabular-nums">{selectedNews.published_at}</div>
            <p className="text-xs text-[#202938]/90 dark:text-white/85 leading-relaxed whitespace-pre-line">
              {lang === 'km' && selectedNews.summary_km ? selectedNews.summary_km : selectedNews.summary}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
