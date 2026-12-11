import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  Eye,
  Globe,
  GraduationCap,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Info,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Newspaper,
  Phone,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sun,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ANJALI_LOGO_PATH, formatCurrentDateLabel, getGreeting, type TranslationKey } from '../i18n/translations';
import type { DashboardTab, StudentItem } from '../types';
import { apiRequest } from '../utils/api';
import { filterClassesByQuery, getRoleDisplayLabel, getUserInitials } from '../utils/dashboardHelpers';
import {
  AppCard,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PillButton,
  SectionHeader,
  SkeletonList,
  StatusBadge,
} from './ui/MobilePrimitives';
import { StudentsModule } from './StudentsModule';
import { AcademicsModule } from './AcademicsModule';
import { CalendarModule } from './CalendarModule';
import { CommunityModule } from './CommunityModule';
import { LocationMap } from './LocationMap';
import { AdminOpsModule } from './AdminOpsModule';

interface MobileCompanionProps {
  onExitMobile: () => void;
}

interface MobileOverviewData {
  totalStudents: number;
  pendingRegistrations: number;
  totalTeachers: number;
  totalClasses: number;
  upcomingClassesCount?: number;
  totalEvents: number;
  totalNews: number;
  unreadNotificationsCount?: number;
  presentToday: number;
  excusedToday: number;
  lateToday: number;
  absencesToday: number;
  attendanceRate: number;
  attendanceRefDate: string;
  averageScore: number;
  attendanceByClass: Array<{
    id: number;
    class_code: string;
    name: string;
    name_km: string;
    program: string;
    schedule: string;
    room: string;
    teacher_name: string | null;
    teacher_name_km: string | null;
    enrolled_count: number;
    today_rate: number;
  }>;
  followUpStudents: Array<{
    attendance_id: number;
    student_id: number;
    student_code: string;
    full_name: string;
    full_name_km: string;
    class_name: string | null;
    class_name_km: string | null;
    guardian_name: string;
    guardian_phone: string;
    status: 'ABSENT' | 'LATE';
    attendance_date: string;
  }>;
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
  upcomingEvents: Array<{
    id: number;
    title: string;
    title_km: string;
    start_date: string;
    start_time: string;
    location: string;
    category_name?: string;
    category_name_km?: string;
    category_color?: string;
  }>;
  latestNews: Array<{
    id: number;
    title: string;
    title_km: string;
    summary?: string;
    summary_km?: string;
    category?: string;
    image_url?: string;
    published_at: string;
  }>;
}

type MobileScreen = 'home' | 'profile' | DashboardTab;

export const MobileCompanion: React.FC<MobileCompanionProps> = ({ onExitMobile }) => {
  const { lang, setLang, tr, user, toggleLang, toggleTheme, theme, setTheme, logout } = useApp();
  const isStaffOrAdmin = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [activeScreen, setActiveScreen] = useState<MobileScreen>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<StudentItem[]>([]);
  const [searchingStudents, setSearchingStudents] = useState(false);
  const [overview, setOverview] = useState<MobileOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [overviewError, setOverviewError] = useState('');
  const [busyStudentId, setBusyStudentId] = useState<number | null>(null);
  const [expandedNews, setExpandedNews] = useState<MobileOverviewData['latestNews'][number] | null>(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Pull-to-refresh tracking
  const pullStartY = useRef<number | null>(null);
  const [pullOffset, setPullOffset] = useState(0);

  const loadOverview = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    }
    setOverviewError('');
    try {
      const res = await apiRequest<{ data: MobileOverviewData }>('/dashboard/overview');
      setOverview(res.data);
    } catch (err) {
      setOverviewError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoadingOverview(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [activeScreen, loadOverview]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeScreen]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || activeScreen !== 'home') {
      setSearchResults([]);
      setSearchingStudents(false);
      return;
    }
    let cancelled = false;
    setSearchingStudents(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{ items: StudentItem[] }>(
          `/students?search=${encodeURIComponent(q)}&limit=8`
        );
        if (!cancelled) setSearchResults(res.items || []);
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearchingStudents(false);
      }
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, activeScreen]);

  const displayName =
    (lang === 'km' && user?.full_name_km ? user.full_name_km : user?.full_name) || user?.username || 'User';
  const roleLabel = getRoleDisplayLabel(user?.role, lang);
  const initials = getUserInitials(user?.full_name || user?.username);
  const unreadCount = overview?.unreadNotificationsCount ?? 0;

  const handleMarkExcused = async (studentId: number, attendanceDate: string) => {
    setBusyStudentId(studentId);
    try {
      await apiRequest('/attendance/follow-up', {
        method: 'POST',
        body: JSON.stringify({
          student_id: studentId,
          attendance_date: attendanceDate,
          status: 'EXCUSED',
          note: 'Excused on mobile',
        }),
      });
      await loadOverview(true);
    } finally {
      setBusyStudentId(null);
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (activeScreen === 'home' && window.scrollY <= 2) {
      pullStartY.current = e.touches[0]?.clientY ?? null;
    } else {
      pullStartY.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pullStartY.current === null || refreshing) return;
    const dy = (e.touches[0]?.clientY ?? 0) - pullStartY.current;
    if (dy > 0 && window.scrollY <= 2) {
      setPullOffset(Math.min(56, Math.round(dy * 0.45)));
    }
  };

  const handleTouchEnd = () => {
    if (pullOffset >= 44 && !refreshing) {
      void loadOverview(true);
    }
    pullStartY.current = null;
    setPullOffset(0);
  };

  const renderHomeScreen = () => {
    const todayClasses = overview?.attendanceByClass || [];
    const followUps = overview?.followUpStudents || [];
    const newsItems = overview?.latestNews || [];
    const upcomingEvents = overview?.upcomingEvents || [];
    const matchedClasses = filterClassesByQuery(todayClasses, searchQuery);

    const quickActions: Array<{
      id: DashboardTab;
      label: string;
      icon: React.ReactNode;
      tone: string;
    }> = [
      {
        id: 'attendance',
        label: tr('nav_attendance'),
        icon: <CheckSquare className="w-5 h-5" />,
        tone: 'bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35]',
      },
      {
        id: 'students',
        label: tr('nav_students'),
        icon: <Users className="w-5 h-5" />,
        tone: 'bg-[#EAF2FF] dark:bg-[#1765D8]/25 text-[#1765D8] dark:text-blue-300',
      },
      {
        id: 'grades',
        label: tr('nav_grades'),
        icon: <Award className="w-5 h-5" />,
        tone: 'bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#34D399]',
      },
      {
        id: 'news',
        label: lang === 'km' ? 'ដំណឹង' : 'Notices',
        icon: <Megaphone className="w-5 h-5" />,
        tone: 'bg-[#FEF3C7] dark:bg-amber-950/50 text-[#92400E] dark:text-amber-300',
      },
    ];

    const statsGrid = [
      {
        label: tr('totalStudents'),
        value: String(overview?.totalStudents ?? 0),
        icon: <Users className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35]" />,
        onClick: () => setActiveScreen('students'),
      },
      {
        label: tr('totalTeachers'),
        value: String(overview?.totalTeachers ?? 0),
        icon: <UserCheck className="w-4 h-4 text-[#1765D8] dark:text-blue-300" />,
        onClick: () => setActiveScreen(isStaffOrAdmin ? 'teachers' : 'classes'),
      },
      {
        label: tr('attendanceRate'),
        value: `${overview?.attendanceRate ?? 0}%`,
        icon: <CheckCircle2 className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35]" />,
        onClick: () => setActiveScreen('attendance'),
      },
      {
        label: tr('presentToday'),
        value: String(overview?.presentToday ?? 0),
        icon: <CheckSquare className="w-4 h-4 text-[#087A50] dark:text-emerald-300" />,
        onClick: () => setActiveScreen('attendance'),
      },
      {
        label: tr('absencesToday'),
        value: String(overview?.absencesToday ?? 0),
        icon: <Clock className="w-4 h-4 text-[#B93A25] dark:text-red-400" />,
        onClick: () => setActiveScreen('attendance'),
      },
      {
        label: tr('upcomingClasses'),
        value: String(overview?.upcomingClassesCount ?? overview?.totalClasses ?? 0),
        icon: <GraduationCap className="w-4 h-4 text-[#1765D8] dark:text-blue-300" />,
        onClick: () => setActiveScreen('classes'),
      },
    ];

    return (
      <div
        className="px-4 pt-4 space-y-5 animate-screen-enter"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {(pullOffset > 12 || refreshing) && (
          <div className="flex items-center justify-center gap-2 py-1 text-[11px] font-semibold text-[#087A50] dark:text-[#CFFF35]">
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? tr('refreshing') : tr('pullToRefreshHint')}</span>
          </div>
        )}

        {/* Mobile Top Utility Header + Full-Width Personalized Greeting */}
        <header className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label={tr('menuLabel')}
                className="min-h-[44px] min-w-[44px] rounded-2xl bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 inline-flex items-center justify-center shrink-0 hover:border-[#087A50]/40"
              >
                <Menu className="w-5 h-5 text-[#202938] dark:text-white" />
              </button>
              <button
                type="button"
                onClick={() => setActiveScreen('profile')}
                aria-label={tr('mobileProfile')}
                className="w-10 h-10 rounded-2xl bg-[#087A50] text-white font-bold text-xs flex items-center justify-center shrink-0 ring-2 ring-[#CFFF35]/60 shadow-xs"
              >
                {initials}
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveScreen('notifications')}
                aria-label={tr('nav_notifications')}
                className="relative min-h-[44px] min-w-[44px] rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 inline-flex items-center justify-center hover:border-[#087A50]/40 transition-colors"
              >
                <Bell className="w-4 h-4 text-[#202938] dark:text-white" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#CFFF35] text-[#202938] text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={toggleLang}
                aria-label={tr('languageLabel')}
                className="min-h-[44px] px-3 rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 inline-flex items-center gap-1 text-xs font-bold text-[#087A50] dark:text-[#CFFF35] whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{lang === 'en' ? 'ខ្មែរ' : 'EN'}</span>
              </button>
              <button
                type="button"
                data-testid="theme-toggle"
                onClick={toggleTheme}
                aria-label={theme === 'light' ? tr('darkMode') : tr('lightMode')}
                className="min-h-[44px] min-w-[44px] rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 inline-flex items-center justify-center"
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[#CFFF35]" />}
              </button>
            </div>
          </div>

          <div className="space-y-0.5">
            <p className="text-[11px] font-medium text-[#64716B] dark:text-[#89958E]">
              {formatCurrentDateLabel(lang)}
            </p>
            <h1 className="text-[19px] font-bold text-[#202938] dark:text-white leading-snug">
              {getGreeting(lang)}, <span className="text-[#087A50] dark:text-[#CFFF35]">{displayName}</span>
            </h1>
          </div>
        </header>

        {/* Role Context Strip */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#075638] dark:bg-[#16221B] border border-[#087A50]/40 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={ANJALI_LOGO_PATH}
              alt="Anjali House"
              className="w-7 h-7 rounded-lg bg-white p-0.5 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">{roleLabel}</div>
              <div className="text-[11px] text-white/75 truncate">
                {overview?.studentProfile
                  ? `${lang === 'km' && overview.studentProfile.full_name_km ? overview.studentProfile.full_name_km : overview.studentProfile.full_name} · #${overview.studentProfile.student_code}`
                  : `${tr('appName')} · ${tr('locationSiemReap')}`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview(true)}
            disabled={refreshing}
            aria-label={tr('refreshData')}
            className="min-h-[36px] px-2.5 rounded-full bg-white/12 hover:bg-white/20 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{tr('refreshData')}</span>
          </button>
        </div>

        {/* Modern Rounded Search Bar + Live Suggestions */}
        <div className="space-y-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setActiveScreen('students');
            }}
            className="relative"
          >
            <Search className="w-4 h-4 text-[#89958E] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('searchPlaceholder')}
              aria-label={tr('searchPlaceholder')}
              className="w-full min-h-[46px] pl-11 pr-11 rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/12 text-sm text-[#202938] dark:text-white placeholder:text-[#89958E] shadow-2xs [&::-webkit-search-cancel-button]:appearance-none"
            />
            {searchQuery.trim().length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full text-[#89958E] hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </form>

          {searchQuery.trim().length > 0 && (
            <AppCard className="p-3 space-y-2 border-[#087A50]/30">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#087A50] dark:text-[#CFFF35]">
                  {lang === 'km' ? 'លទ្ធផលស្វែងរក' : 'Search Suggestions'}
                </span>
                {(searchResults.length > 0 || matchedClasses.length > 0) && (
                  <button
                    type="button"
                    onClick={() => setActiveScreen('students')}
                    className="text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] hover:underline"
                  >
                    {tr('viewAll')}
                  </button>
                )}
              </div>

              {searchingStudents ? (
                <div className="px-2 py-3 text-xs text-[#64716B] dark:text-[#89958E]">{tr('loading')}</div>
              ) : searchResults.length === 0 && matchedClasses.length === 0 ? (
                <div className="px-2 py-3 text-xs text-[#64716B] dark:text-[#89958E]">{tr('noRecords')}</div>
              ) : (
                <div className="divide-y divide-[#202938]/6 dark:divide-white/8">
                  {matchedClasses.slice(0, 3).map((c) => (
                    <button
                      key={`cls-${c.id}`}
                      type="button"
                      onClick={() => setActiveScreen('classes')}
                      className="w-full min-h-[48px] py-2 px-2 flex items-center justify-between gap-2 text-left hover:bg-[#F7F9FC] dark:hover:bg-white/5 rounded-xl"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] flex items-center justify-center shrink-0">
                          <GraduationCap className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {lang === 'km' && c.name_km ? c.name_km : c.name}
                          </div>
                          <div className="text-[11px] text-[#64716B] dark:text-[#89958E] truncate">
                            {c.class_code} · {c.room} · {c.enrolled_count} {tr('nav_students')}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35] shrink-0" />
                    </button>
                  ))}
                  {searchResults.map((st) => (
                    <button
                      key={`st-${st.id}`}
                      type="button"
                      onClick={() => {
                        setSearchQuery(st.student_code);
                        setActiveScreen('students');
                      }}
                      className="w-full min-h-[48px] py-2 px-2 flex items-center justify-between gap-2 text-left hover:bg-[#F7F9FC] dark:hover:bg-white/5 rounded-xl"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#CFFF35] flex items-center justify-center text-[11px] font-bold shrink-0 overflow-hidden">
                          {st.photo_url ? (
                            <img src={st.photo_url} alt={st.full_name} className="w-full h-full object-cover" />
                          ) : (
                            getUserInitials(st.full_name)
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {lang === 'km' && st.full_name_km ? `${st.full_name_km} (${st.full_name})` : st.full_name}
                          </div>
                          <div className="text-[11px] text-[#64716B] dark:text-[#89958E] truncate">
                            #{st.student_code} · {lang === 'km' && st.class_name_km ? st.class_name_km : st.class_name || 'Unassigned'}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </AppCard>
          )}
        </div>

        {/* 4 Quick Actions */}
        <section aria-label={tr('quickActions')}>
          <div className="grid grid-cols-4 gap-1.5 min-[360px]:gap-2">
            {quickActions.map((qa) => (
              <button
                key={qa.id}
                type="button"
                onClick={() => setActiveScreen(qa.id)}
                className="min-w-0 min-h-[78px] p-1.5 min-[360px]:p-2 rounded-[18px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 shadow-[0_2px_8px_rgba(11,21,16,0.03)] dark:shadow-none flex flex-col items-center justify-center gap-1.5 hover:border-[#087A50]/50 active:scale-[0.98] transition-all"
              >
                <div className={`w-9 h-9 min-[360px]:w-10 min-[360px]:h-10 rounded-xl flex items-center justify-center shrink-0 ${qa.tone}`}>
                  {qa.icon}
                </div>
                <span className="w-full text-[10px] min-[360px]:text-[11px] font-semibold text-center leading-tight truncate px-0.5">
                  {qa.label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {overviewError ? (
          <ErrorState message={overviewError} retryLabel={tr('retryLoad')} onRetry={() => void loadOverview(true)} />
        ) : (
          <>
            {/* Real Backend Dashboard Statistics */}
            <section>
              <SectionHeader
                title={isStaffOrAdmin ? tr('nav_dashboard') : tr('personalOverview')}
                subtitle={overview?.attendanceRefDate}
              />
              {loadingOverview ? (
                <SkeletonList count={2} heightClass="h-20" />
              ) : (
                <div className="grid grid-cols-2 min-[380px]:grid-cols-3 gap-2.5">
                  {statsGrid.map((stat) => (
                    <button
                      key={stat.label}
                      type="button"
                      onClick={stat.onClick}
                      className="min-h-[80px] p-3 rounded-[18px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 text-left flex flex-col justify-between hover:border-[#087A50]/40 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1">
                        {stat.icon}
                        <span className="text-lg font-bold text-[#202938] dark:text-white tabular-nums">
                          {stat.value}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-[#64716B] dark:text-[#89958E] leading-tight line-clamp-2">
                        {stat.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Student / Guardian Results Snapshot (STUDENT role) */}
            {!isStaffOrAdmin && overview?.studentGrades && overview.studentGrades.length > 0 && (
              <section>
                <SectionHeader
                  title={tr('subjectPerformance')}
                  actionLabel={tr('viewResultsCta')}
                  onAction={() => setActiveScreen('grades')}
                />
                <AppCard className="divide-y divide-[#202938]/6 dark:divide-white/8 p-0 overflow-hidden">
                  {overview.studentGrades.map((g, idx) => (
                    <div key={`${g.subject_name}-${idx}`} className="px-4 py-3 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">
                        {lang === 'km' && g.subject_name_km ? g.subject_name_km : g.subject_name}
                      </span>
                      <span className="text-xs font-bold text-[#087A50] dark:text-[#CFFF35] tabular-nums">
                        {g.score}%
                      </span>
                    </div>
                  ))}
                </AppCard>
              </section>
            )}

            {/* Today's Classes Carousel */}
            <section>
              <SectionHeader
                title={tr('todayClass')}
                actionLabel={tr('viewAll')}
                onAction={() => setActiveScreen('classes')}
              />
              {loadingOverview ? (
                <SkeletonList count={1} heightClass="h-36" />
              ) : todayClasses.length > 0 ? (
                <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 snap-x">
                  {todayClasses.map((cls) => (
                    <div
                      key={cls.id}
                      className="min-w-[285px] max-w-[310px] shrink-0 snap-start rounded-[22px] bg-gradient-to-br from-[#075638] to-[#087A50] dark:from-[#16221B] dark:to-[#0F241A] border border-[#087A50]/40 text-white p-4 space-y-3 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[#CFFF35] truncate">
                            {cls.class_code} · {cls.room}
                          </div>
                          <h3 className="text-sm font-bold text-white truncate mt-0.5">
                            {lang === 'km' && cls.name_km ? cls.name_km : cls.name}
                          </h3>
                          <p className="text-[11px] text-white/80 truncate mt-0.5">
                            {tr('teacherLabel')}:{' '}
                            {lang === 'km' && cls.teacher_name_km
                              ? cls.teacher_name_km
                              : cls.teacher_name || 'Anjali Staff'}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-[#CFFF35] text-[#202938] text-xs font-bold tabular-nums shrink-0">
                          {cls.today_rate}%
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-white/85 tabular-nums">
                        <span className="inline-flex items-center gap-1 truncate">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>{cls.schedule}</span>
                        </span>
                        <span className="shrink-0">
                          · {cls.enrolled_count} {tr('nav_students')}
                        </span>
                      </div>

                      <div className="pt-1 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveScreen('classes')}
                          className="min-h-[38px] px-3 rounded-full bg-white/12 hover:bg-white/20 text-[11px] font-semibold text-white whitespace-nowrap"
                        >
                          {tr('classDetails')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveScreen(isStaffOrAdmin ? 'attendance' : 'grades')}
                          className="min-h-[38px] px-3.5 rounded-full bg-[#CFFF35] text-[#202938] text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap hover:brightness-95"
                        >
                          <span>{isStaffOrAdmin ? tr('takeAttendanceCta') : tr('viewResultsCta')}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState message={tr('noRecords')} />
              )}
            </section>

            {/* Needs Follow-Up + Unresolved Notices/Tasks */}
            <section>
              <SectionHeader
                title={tr('needsFollowUpHero')}
                actionLabel={tr('nav_attendance')}
                onAction={() => setActiveScreen('attendance')}
              />
              <div className="grid grid-cols-2 gap-2.5 mb-3">
                <button
                  type="button"
                  onClick={() => setActiveScreen('notifications')}
                  className="p-3 rounded-[18px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 text-left flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#64716B] dark:text-[#89958E] truncate">
                      {tr('unresolvedNotices')}
                    </div>
                    <div className="text-base font-bold text-[#1765D8] dark:text-blue-300 tabular-nums mt-0.5">
                      {unreadCount}
                    </div>
                  </div>
                  <Bell className="w-4 h-4 text-[#1765D8] shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveScreen(isStaffOrAdmin ? 'registration' : 'attendance')}
                  className="p-3 rounded-[18px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 text-left flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#64716B] dark:text-[#89958E] truncate">
                      {isStaffOrAdmin ? tr('pendingApprovals') : tr('importantTasks')}
                    </div>
                    <div className="text-base font-bold text-[#087A50] dark:text-[#CFFF35] tabular-nums mt-0.5">
                      {isStaffOrAdmin ? overview?.pendingRegistrations ?? 0 : followUps.length}
                    </div>
                  </div>
                  <CheckSquare className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35] shrink-0" />
                </button>
              </div>

              {followUps.length === 0 ? (
                <EmptyState
                  message={tr('allCaughtUp')}
                  icon={<CheckCircle2 className="w-5 h-5" />}
                />
              ) : (
                <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 snap-x">
                  {followUps.map((f) => {
                    const name = lang === 'km' && f.full_name_km ? f.full_name_km : f.full_name;
                    return (
                      <AppCard
                        key={f.attendance_id}
                        className="min-w-[248px] max-w-[268px] shrink-0 snap-start space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#202938] dark:text-white truncate">{name}</span>
                          <StatusBadge status={f.status} label={f.status === 'ABSENT' ? tr('absent') : tr('late')} />
                        </div>
                        <div className="text-xs text-[#64716B] dark:text-[#89958E] truncate">
                          {lang === 'km' && f.class_name_km ? f.class_name_km : f.class_name || 'Anjali House'} · #
                          {f.student_code}
                        </div>
                        <div className="text-xs text-[#64716B] dark:text-[#89958E] flex items-center gap-1.5 tabular-nums">
                          <Phone className="w-3 h-3 shrink-0" />
                          <span className="truncate">{f.guardian_phone}</span>
                        </div>
                        {isStaffOrAdmin && (
                          <PillButton
                            type="button"
                            variant="secondary"
                            disabled={busyStudentId === f.student_id}
                            onClick={() => handleMarkExcused(f.student_id, f.attendance_date)}
                            className="w-full"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#087A50]" />
                            <span>{busyStudentId === f.student_id ? '...' : tr('markExcused')}</span>
                          </PillButton>
                        )}
                      </AppCard>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Latest Announcements */}
            <section>
              <SectionHeader title={tr('latestNews')} actionLabel={tr('viewAll')} onAction={() => setActiveScreen('news')} />
              {newsItems.length === 0 ? (
                <EmptyState message={tr('noRecords')} />
              ) : (
                <div className="space-y-2.5">
                  {newsItems.slice(0, 2).map((n) => (
                    <AppCard key={n.id} className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#64716B] dark:text-[#89958E] tabular-nums">
                        <span className="font-semibold text-[#087A50] dark:text-[#CFFF35]">
                          {n.category || tr('nav_news')}
                        </span>
                        <span>{n.published_at}</span>
                      </div>
                      <h3 className="text-sm font-bold text-[#202938] dark:text-white leading-snug">
                        {lang === 'km' && n.title_km ? n.title_km : n.title}
                      </h3>
                      {(n.summary || n.summary_km) && (
                        <p className="text-xs text-[#64716B] dark:text-[#89958E] line-clamp-2 leading-relaxed">
                          {lang === 'km' && n.summary_km ? n.summary_km : n.summary}
                        </p>
                      )}
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setExpandedNews(n)}
                          className="text-xs font-semibold text-[#1765D8] dark:text-blue-300 hover:underline inline-flex items-center gap-1 min-h-[32px]"
                        >
                          <span>{tr('readMore')}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </AppCard>
                  ))}
                </div>
              )}
            </section>

            {/* Upcoming Events */}
            <section>
              <SectionHeader
                title={tr('upcomingEvents')}
                actionLabel={tr('nav_calendar')}
                onAction={() => setActiveScreen('calendar')}
              />
              {upcomingEvents.length === 0 ? (
                <EmptyState message={tr('noRecords')} />
              ) : (
                <div className="space-y-2.5">
                  {upcomingEvents.slice(0, 3).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setActiveScreen('calendar')}
                      className="w-full text-left rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-3.5 flex items-center gap-3 hover:border-[#087A50]/40 transition-colors"
                    >
                      <div
                        className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 text-white"
                        style={{ backgroundColor: ev.category_color || '#1765D8' }}
                      >
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold text-[#1765D8] dark:text-blue-300 truncate">
                          {lang === 'km' && ev.category_name_km ? ev.category_name_km : ev.category_name || tr('nav_events')}
                        </div>
                        <div className="text-xs font-bold text-[#202938] dark:text-white truncate mt-0.5">
                          {lang === 'km' && ev.title_km ? ev.title_km : ev.title}
                        </div>
                        <div className="text-[11px] text-[#64716B] dark:text-[#89958E] truncate mt-0.5 tabular-nums">
                          {ev.start_date} · {ev.start_time} · {ev.location}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* Announcement Read More Modal */}
        {expandedNews && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          >
            <div className="w-full max-w-md rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/12 p-5 shadow-xl space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold text-[#087A50] dark:text-[#CFFF35]">
                    {expandedNews.category || tr('nav_news')} · {expandedNews.published_at}
                  </div>
                  <h3 className="text-base font-bold text-[#202938] dark:text-white mt-1">
                    {lang === 'km' && expandedNews.title_km ? expandedNews.title_km : expandedNews.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedNews(null)}
                  aria-label={tr('close')}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[#89958E] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#202938]/85 dark:text-white/85 leading-relaxed">
                {lang === 'km' && expandedNews.summary_km
                  ? expandedNews.summary_km
                  : expandedNews.summary || tr('nav_news')}
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <PillButton type="button" variant="secondary" onClick={() => setExpandedNews(null)}>
                  {tr('close')}
                </PillButton>
                <PillButton
                  type="button"
                  variant="brand"
                  onClick={() => {
                    setExpandedNews(null);
                    setActiveScreen('news');
                  }}
                >
                  {tr('viewAll')}
                </PillButton>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderProfileScreen = () => (
    <div className="px-4 pt-5 space-y-5 animate-screen-enter">
      {/* Avatar + Personal Info Card */}
      <AppCard className="space-y-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#087A50] text-white flex items-center justify-center text-lg font-bold shrink-0 overflow-hidden ring-2 ring-[#CFFF35]/60">
            <img src={ANJALI_LOGO_PATH} alt="Anjali House" className="w-12 h-12 object-contain bg-white rounded-xl p-1" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-bold text-[#202938] dark:text-white truncate">{displayName}</h1>
              {!isStaffOrAdmin && <StatusBadge status="EXCUSED" label={tr('viewOnlyBadge')} />}
            </div>
            <p className="text-xs text-[#64716B] dark:text-[#89958E] truncate mt-0.5">{roleLabel}</p>
            <p className="text-[11px] font-medium text-[#087A50] dark:text-[#CFFF35] mt-0.5 truncate">
              @{user?.username}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 pt-3 border-t border-[#202938]/8 dark:border-white/10 text-xs">
          <div className="flex items-center gap-2.5 text-[#202938] dark:text-white/90">
            <Mail className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35] shrink-0" />
            <span className="truncate">{user?.email}</span>
          </div>
          {user?.phone && (
            <div className="flex items-center gap-2.5 text-[#202938] dark:text-white/90 tabular-nums">
              <Phone className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35] shrink-0" />
              <span>{user.phone}</span>
            </div>
          )}
        </div>
      </AppCard>

      {/* 3 Quick Action Pills */}
      <div className="grid grid-cols-3 gap-2">
        <PillButton type="button" variant="secondary" onClick={() => setActiveScreen('qa')}>
          <HelpCircle className="w-3.5 h-3.5 text-[#087A50]" />
          <span>{tr('helpLabel')}</span>
        </PillButton>
        <PillButton
          type="button"
          variant="secondary"
          onClick={() => setActiveScreen(isStaffOrAdmin ? 'reports' : 'grades')}
        >
          <BarChart3 className="w-3.5 h-3.5 text-[#087A50]" />
          <span>{isStaffOrAdmin ? tr('nav_reports') : tr('mobileResults')}</span>
        </PillButton>
        <PillButton type="button" variant="secondary" onClick={() => setActiveScreen('calendar')}>
          <Calendar className="w-3.5 h-3.5 text-[#087A50]" />
          <span>{tr('activityLabel')}</span>
        </PillButton>
      </div>

      {/* Preferences: Language & Theme Switchers */}
      <AppCard className="space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#64716B] dark:text-[#89958E]">
          {tr('accountSettings')}
        </h2>

        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2.5 text-sm font-medium">
            <Globe className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35]" />
            <span>{tr('languageLabel')}</span>
          </span>
          <div className="inline-flex p-1 rounded-full bg-[#F7F9FC] dark:bg-[#0B1510] border border-[#202938]/10 dark:border-white/10">
            <button
              type="button"
              onClick={() => setLang('km')}
              className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors ${
                lang === 'km' ? 'bg-[#087A50] text-white' : 'text-[#64716B] dark:text-[#89958E]'
              }`}
            >
              ខ្មែរ
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors ${
                lang === 'en' ? 'bg-[#087A50] text-white' : 'text-[#64716B] dark:text-[#89958E]'
              }`}
            >
              EN
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2.5 text-sm font-medium">
            {theme === 'light' ? (
              <Sun className="w-4 h-4 text-[#087A50]" />
            ) : (
              <Moon className="w-4 h-4 text-[#CFFF35]" />
            )}
            <span>{tr('themeLabel')}</span>
          </span>
          <div className="inline-flex p-1 rounded-full bg-[#F7F9FC] dark:bg-[#0B1510] border border-[#202938]/10 dark:border-white/10">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors ${
                theme === 'light' ? 'bg-[#087A50] text-white' : 'text-[#64716B] dark:text-[#89958E]'
              }`}
            >
              {tr('lightMode')}
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors ${
                theme === 'dark' ? 'bg-[#087A50] text-white' : 'text-[#64716B] dark:text-[#89958E]'
              }`}
            >
              {tr('darkMode')}
            </button>
          </div>
        </div>
      </AppCard>

      {/* Navigation List */}
      <AppCard className="p-0 overflow-hidden divide-y divide-[#202938]/6 dark:divide-white/8">
        <button
          type="button"
          onClick={() => setActiveScreen('notifications')}
          className="w-full min-h-[52px] px-4 flex items-center justify-between text-left hover:bg-[#F7F9FC] dark:hover:bg-white/4"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <Bell className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35]" />
            <span>{tr('notificationsLabel')}</span>
          </span>
          <span className="flex items-center gap-2 text-xs text-[#64716B] dark:text-[#89958E]">
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#CFFF35] text-[#202938] text-[10px] font-bold tabular-nums">
                {unreadCount}
              </span>
            )}
            <span>›</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen('location')}
          className="w-full min-h-[52px] px-4 flex items-center justify-between text-left hover:bg-[#F7F9FC] dark:hover:bg-white/4"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <MapPin className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35]" />
            <span>{tr('nav_location')}</span>
          </span>
          <span className="text-xs text-[#64716B] dark:text-[#89958E]">›</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen('settings')}
          className="w-full min-h-[52px] px-4 flex items-center justify-between text-left hover:bg-[#F7F9FC] dark:hover:bg-white/4"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <Shield className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35]" />
            <span>{tr('securityLabel')}</span>
          </span>
          <span className="text-xs text-[#64716B] dark:text-[#89958E]">›</span>
        </button>

        <button
          type="button"
          onClick={onExitMobile}
          className="w-full min-h-[52px] px-4 flex items-center justify-between text-left hover:bg-[#F7F9FC] dark:hover:bg-white/4"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <Monitor className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35]" />
            <span>{tr('webMode')}</span>
          </span>
          <span className="text-xs text-[#64716B] dark:text-[#89958E]">›</span>
        </button>

        {user?.role === 'ADMIN' && (
          <button
            type="button"
            onClick={() => setActiveScreen('users')}
            className="w-full min-h-[52px] px-4 flex items-center justify-between text-left hover:bg-[#F7F9FC] dark:hover:bg-white/4"
          >
            <span className="flex items-center gap-3 text-sm font-medium">
              <Lock className="w-4 h-4 text-[#087A50] dark:text-[#CFFF35]" />
              <span>{tr('nav_users')}</span>
            </span>
            <span className="text-xs text-[#64716B] dark:text-[#89958E]">›</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setConfirmLogoutOpen(true)}
          className="w-full min-h-[52px] px-4 flex items-center justify-between text-left text-[#B93A25] dark:text-red-400 hover:bg-red-500/8"
        >
          <span className="flex items-center gap-3 text-sm font-semibold">
            <LogOut className="w-4 h-4" />
            <span>{tr('logout')}</span>
          </span>
        </button>
      </AppCard>

      <ConfirmDialog
        open={confirmLogoutOpen}
        title={tr('confirmLogoutTitle')}
        message={tr('confirmLogoutBody')}
        confirmLabel={tr('logout')}
        cancelLabel={tr('cancel')}
        tone="danger"
        onConfirm={() => {
          setConfirmLogoutOpen(false);
          logout();
        }}
        onCancel={() => setConfirmLogoutOpen(false)}
      />
    </div>
  );

  const renderContent = () => {
    if (activeScreen === 'home') return renderHomeScreen();
    if (activeScreen === 'profile') return renderProfileScreen();
    if (activeScreen === 'students' || activeScreen === 'registration') {
      return <StudentsModule mode={activeScreen} initialSearch={searchQuery} />;
    }
    if (
      activeScreen === 'attendance' ||
      activeScreen === 'grades' ||
      activeScreen === 'classes' ||
      activeScreen === 'transfers' ||
      activeScreen === 'teachers'
    ) {
      return <AcademicsModule tab={activeScreen} />;
    }
    if (activeScreen === 'calendar') return <CalendarModule />;
    if (activeScreen === 'location') return <LocationMap />;
    if (
      activeScreen === 'news' ||
      activeScreen === 'events' ||
      activeScreen === 'gallery' ||
      activeScreen === 'qa' ||
      activeScreen === 'contact' ||
      activeScreen === 'about'
    ) {
      return <CommunityModule tab={activeScreen} />;
    }
    return <AdminOpsModule tab={activeScreen as 'users' | 'reports' | 'notifications' | 'settings'} />;
  };

  const bottomTabs: Array<{ id: MobileScreen; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: tr('mobileHome'), icon: <Home className="w-5 h-5" /> },
    { id: 'classes', label: tr('mobileClasses'), icon: <GraduationCap className="w-5 h-5" /> },
    {
      id: isStaffOrAdmin ? 'qa' : 'grades',
      label: isStaffOrAdmin ? tr('mobileMessages') : tr('mobileResults'),
      icon: isStaffOrAdmin ? <MessageSquare className="w-5 h-5" /> : <Award className="w-5 h-5" />,
    },
    { id: 'profile', label: tr('mobileProfile'), icon: <Users className="w-5 h-5" /> },
  ];

  const isSubScreen = activeScreen !== 'home' && activeScreen !== 'profile';

  const drawerNavItems: Array<{
    id: MobileScreen;
    label: string;
    icon: React.ReactNode;
    roles?: Array<'ADMIN' | 'STAFF' | 'STUDENT'>;
  }> = [
    { id: 'home', label: tr('mobileHome'), icon: <Home className="w-4 h-4" /> },
    { id: 'students', label: tr('nav_students'), icon: <Users className="w-4 h-4" /> },
    { id: 'registration', label: tr('nav_registration'), icon: <UserPlus className="w-4 h-4" />, roles: ['ADMIN', 'STAFF'] },
    { id: 'attendance', label: tr('nav_attendance'), icon: <CheckSquare className="w-4 h-4" /> },
    { id: 'grades', label: tr('nav_grades'), icon: <BookOpen className="w-4 h-4" /> },
    { id: 'classes', label: tr('nav_classes'), icon: <GraduationCap className="w-4 h-4" /> },
    { id: 'transfers', label: tr('nav_transfers'), icon: <ArrowRightLeft className="w-4 h-4" />, roles: ['ADMIN', 'STAFF'] },
    { id: 'teachers', label: tr('nav_teachers'), icon: <UserCheck className="w-4 h-4" />, roles: ['ADMIN', 'STAFF'] },
    { id: 'calendar', label: tr('nav_calendar'), icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'news', label: tr('nav_news'), icon: <Newspaper className="w-4 h-4" /> },
    { id: 'events', label: tr('nav_events'), icon: <Calendar className="w-4 h-4" /> },
    { id: 'gallery', label: tr('nav_gallery'), icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'qa', label: tr('nav_qa'), icon: <HelpCircle className="w-4 h-4" /> },
    { id: 'reports', label: tr('nav_reports'), icon: <BarChart3 className="w-4 h-4" />, roles: ['ADMIN', 'STAFF'] },
    { id: 'users', label: tr('nav_users'), icon: <UserCog className="w-4 h-4" />, roles: ['ADMIN'] },
    { id: 'notifications', label: tr('nav_notifications'), icon: <Bell className="w-4 h-4" /> },
    { id: 'location', label: tr('nav_location'), icon: <MapPin className="w-4 h-4" /> },
    { id: 'contact', label: tr('nav_contact'), icon: <Mail className="w-4 h-4" /> },
    { id: 'about', label: tr('nav_about'), icon: <Info className="w-4 h-4" /> },
    { id: 'settings', label: tr('nav_settings'), icon: <Settings className="w-4 h-4" /> },
  ];

  const visibleDrawerItems = drawerNavItems.filter(
    (item) => !item.roles || (user?.role && item.roles.includes(user.role))
  );

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-[#F7F9FC] dark:bg-[#0B1510] text-[#202938] dark:text-white pb-[calc(5.2rem+env(safe-area-inset-bottom))] flex flex-col">
      {/* Mobile Slide-Out Hamburger Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label={tr('menuLabel')}
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-white dark:bg-[#16221B] border-r border-[#202938]/10 dark:border-white/10 flex flex-col shadow-2xl">
            <div className="px-4 py-4 border-b border-[#202938]/8 dark:border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={ANJALI_LOGO_PATH}
                  alt="Anjali House"
                  className="w-9 h-9 rounded-xl bg-[#F7F9FC] dark:bg-[#0B1510] p-1 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#087A50] dark:text-[#CFFF35] truncate">{tr('appName')}</div>
                  <div className="text-[11px] text-[#64716B] dark:text-[#89958E] truncate">{roleLabel}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={tr('close')}
                className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleDrawerItems.map((item) => {
                const isActive = activeScreen === item.id;
                return (
                  <button
                    key={`m-drawer-${item.id}`}
                    type="button"
                    onClick={() => {
                      setActiveScreen(item.id);
                      setDrawerOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3.5 rounded-2xl flex items-center gap-3 text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#087A50] dark:bg-[#CFFF35] text-white dark:text-[#202938]'
                        : 'text-[#202938] dark:text-white/90 hover:bg-[#F7F9FC] dark:hover:bg-white/5'
                    }`}
                  >
                    <span className="shrink-0">{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-[#202938]/8 dark:border-white/10 space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onExitMobile();
                }}
                className="w-full min-h-[44px] px-3.5 rounded-2xl flex items-center gap-3 text-xs font-semibold text-[#1765D8] dark:text-blue-300 hover:bg-[#EAF2FF] dark:hover:bg-blue-950/30"
              >
                <Monitor className="w-4 h-4 shrink-0" />
                <span>{tr('webMode')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setConfirmLogoutOpen(true);
                }}
                className="w-full min-h-[44px] px-3.5 rounded-2xl flex items-center gap-3 text-xs font-semibold text-[#B93A25] dark:text-red-400 hover:bg-red-500/10"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>{tr('logout')}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {isSubScreen && (
        <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-[#16221B]/95 backdrop-blur-md border-b border-[#202938]/8 dark:border-white/10 px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveScreen('home')}
              aria-label="Back to mobile home"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={tr('menuLabel')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
          <span className="text-sm font-bold truncate">{tr(`nav_${activeScreen}` as TranslationKey)}</span>
          <div className="flex items-center gap-1 shrink-0">
            {!isStaffOrAdmin && (
              <span
                aria-label={tr('viewOnlyBadge')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#EAF2FF] dark:bg-[#1765D8]/25 text-[#1765D8] dark:text-blue-300 text-[10px] font-bold"
              >
                <Eye className="w-3 h-3" />
              </span>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? tr('darkMode') : tr('lightMode')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[#CFFF35]" />}
            </button>
          </div>
        </header>
      )}

      <main className={`flex-1 w-full lg:max-w-lg lg:mx-auto ${isSubScreen ? 'p-4 animate-screen-enter' : ''}`}>
        {renderContent()}
      </main>

      {/* Fixed 4-Tab Bottom Navigation (<=15% viewport height, 44px+ targets) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed bottom-0 inset-x-0 z-40 h-16 pb-[env(safe-area-inset-bottom)] bg-white/95 dark:bg-[#16221B]/95 backdrop-blur-md border-t border-[#202938]/8 dark:border-white/10 lg:max-w-lg lg:mx-auto lg:rounded-t-2xl"
      >
        <div className="grid grid-cols-4 h-full">
          {bottomTabs.map((tab) => {
            const active = activeScreen === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveScreen(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                  active ? 'text-[#087A50] dark:text-[#CFFF35]' : 'text-[#64716B] dark:text-[#89958E]'
                }`}
              >
                {tab.icon}
                <span className="truncate max-w-full px-1">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
