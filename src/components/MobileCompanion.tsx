import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  Globe,
  GraduationCap,
  HelpCircle,
  Home,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  Monitor,
  Moon,
  Search,
  Shield,
  Sun,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ANJALI_LOGO_PATH, formatCurrentDateLabel, getGreeting, type TranslationKey } from '../i18n/translations';
import type { DashboardTab } from '../types';
import { apiRequest } from '../utils/api';
import { AppCard, EmptyState, PillButton, SectionHeader, StatusBadge } from './ui/MobilePrimitives';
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
  totalClasses: number;
  presentToday: number;
  absencesToday: number;
  attendanceRate: number;
  averageScore: number;
  attendanceByClass: Array<{
    id: number;
    class_code: string;
    name: string;
    name_km: string;
    schedule: string;
    room: string;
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
  latestNews: Array<{ id: number; title: string; title_km: string; published_at: string }>;
}

type MobileScreen = 'home' | 'profile' | DashboardTab;

export const MobileCompanion: React.FC<MobileCompanionProps> = ({ onExitMobile }) => {
  const { lang, tr, user, toggleLang, toggleTheme, theme, logout } = useApp();
  const isStaffOrAdmin = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [activeScreen, setActiveScreen] = useState<MobileScreen>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [overview, setOverview] = useState<MobileOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [busyStudentId, setBusyStudentId] = useState<number | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiRequest<{ data: MobileOverviewData }>('/dashboard/overview');
      setOverview(res.data);
    } catch {
      // handled cleanly by fallback state
    } finally {
      setLoadingOverview(false);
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

  const displayName =
    (lang === 'km' && user?.full_name_km ? user.full_name_km : user?.full_name) || user?.username || 'User';
  const roleLabel =
    user?.role === 'ADMIN'
      ? lang === 'km'
        ? 'អ្នកគ្រប់គ្រងប្រព័ន្ធ'
        : 'Administrator'
      : user?.role === 'STAFF'
        ? lang === 'km'
          ? 'គ្រូបង្រៀន អញ្ជលី ហៅស៍'
          : 'Anjali House Teacher'
        : lang === 'km'
          ? 'អាណាព្យាបាល (មើលតែប៉ុណ្ណោះ)'
          : 'Guardian · Read-Only';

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
      await loadOverview();
    } finally {
      setBusyStudentId(null);
    }
  };

  const renderHomeScreen = () => {
    const todayClass = overview?.attendanceByClass?.[0];
    const followUps = overview?.followUpStudents || [];
    const leadNews = overview?.latestNews?.[0];

    const quickActions: Array<{ id: DashboardTab; label: string; icon: React.ReactNode }> = [
      { id: 'attendance', label: tr('nav_attendance'), icon: <CheckSquare className="w-5 h-5" /> },
      { id: 'students', label: tr('nav_students'), icon: <Users className="w-5 h-5" /> },
      { id: 'grades', label: tr('nav_grades'), icon: <Award className="w-5 h-5" /> },
      { id: 'news', label: lang === 'km' ? 'ដំណឹង' : 'Notices', icon: <Megaphone className="w-5 h-5" /> },
    ];

    return (
      <div className="px-4 pt-4 space-y-5">
        {/* Greeting + Date Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#5E6B64] dark:text-[#9BA8A1]">{formatCurrentDateLabel(lang)}</p>
            <h1 className="text-xl font-bold text-[#1A1F1C] dark:text-[#F1F5F2] truncate mt-0.5">
              {getGreeting(lang)}, {displayName}
            </h1>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onExitMobile}
              aria-label={tr('webMode')}
              className="min-h-[40px] px-3 rounded-full bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/10 dark:border-white/10 inline-flex items-center gap-1 text-xs font-semibold"
            >
              <Monitor className="w-3.5 h-3.5 text-[#087A50]" />
              <span>{lang === 'km' ? 'វែប' : 'Web'}</span>
            </button>
            <button
              type="button"
              data-testid="theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? tr('darkMode') : tr('lightMode')}
              className="min-h-[40px] min-w-[40px] rounded-full bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/10 dark:border-white/10 inline-flex items-center justify-center"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[#F2B33D]" />}
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setActiveScreen('students');
          }}
          className="relative"
        >
          <Search className="w-4 h-4 text-[#5E6B64] absolute left-4 top-3.5 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr('searchPlaceholder')}
            aria-label={tr('searchPlaceholder')}
            className="w-full min-h-[44px] pl-11 pr-4 rounded-full bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/10 dark:border-white/12 text-sm text-[#1A1F1C] dark:text-[#F1F5F2] placeholder:text-[#5E6B64]"
          />
        </form>

        {/* 4 Quick Actions */}
        <div className="grid grid-cols-4 gap-2">
          {quickActions.map((qa) => (
            <button
              key={qa.id}
              type="button"
              onClick={() => setActiveScreen(qa.id)}
              className="min-w-0 min-h-[76px] p-2 rounded-[16px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 flex flex-col items-center justify-center gap-1.5 hover:border-[#087A50]/50 transition-colors overflow-hidden"
            >
              <div className="w-9 h-9 rounded-xl bg-[#E4F2EC] dark:bg-emerald-950/60 text-[#087A50] dark:text-[#34D399] flex items-center justify-center shrink-0">
                {qa.icon}
              </div>
              <span className="w-full text-[11px] font-semibold text-center leading-tight truncate px-0.5">{qa.label}</span>
            </button>
          ))}
        </div>

        {/* "Today" Class Card + 1 CTA */}
        <section>
          <SectionHeader title={tr('todayClass')} actionLabel={tr('viewAll')} onAction={() => setActiveScreen('classes')} />
          {loadingOverview ? (
            <div className="h-28 rounded-[16px] bg-[#F8F9F8] dark:bg-[#161E1A] animate-pulse" />
          ) : todayClass ? (
            <AppCard className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">
                    {lang === 'km' && todayClass.name_km ? todayClass.name_km : todayClass.name}
                  </div>
                  <div className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] flex items-center gap-1.5 mt-1 tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {todayClass.schedule} · {todayClass.room}
                    </span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#D6F545] text-[#1A1F1C] text-xs font-semibold tabular-nums shrink-0">
                  {overview?.attendanceRate ?? 0}%
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] tabular-nums">
                  {todayClass.enrolled_count} {tr('nav_students')}
                </span>
                <PillButton
                  type="button"
                  variant="brand"
                  onClick={() => setActiveScreen(isStaffOrAdmin ? 'attendance' : 'grades')}
                >
                  <span>{isStaffOrAdmin ? tr('takeAttendanceCta') : tr('viewResultsCta')}</span>
                </PillButton>
              </div>
            </AppCard>
          ) : (
            <EmptyState message={tr('noRecords')} />
          )}
        </section>

        {/* Horizontal "Needs follow-up" Cards */}
        <section>
          <SectionHeader
            title={tr('needsFollowUpHero')}
            actionLabel={tr('nav_attendance')}
            onAction={() => setActiveScreen('attendance')}
          />
          {followUps.length === 0 ? (
            <EmptyState message={tr('allCaughtUp')} />
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 snap-x">
              {followUps.map((f) => {
                const name = lang === 'km' && f.full_name_km ? f.full_name_km : f.full_name;
                return (
                  <AppCard key={f.attendance_id} className="min-w-[240px] max-w-[260px] shrink-0 snap-start space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold truncate">{name}</span>
                      <StatusBadge status={f.status} label={f.status === 'ABSENT' ? tr('absent') : tr('late')} />
                    </div>
                    <div className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] truncate">
                      {lang === 'km' && f.class_name_km ? f.class_name_km : f.class_name || 'Anjali House'} · #{f.student_code}
                    </div>
                    <div className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] truncate tabular-nums">
                      {f.guardian_phone}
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

        {/* Latest Announcement */}
        {leadNews && (
          <section>
            <SectionHeader title={tr('latestNews')} actionLabel={tr('viewAll')} onAction={() => setActiveScreen('news')} />
            <AppCard className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F2B33D]/20 text-[#92400E] dark:text-[#F2B33D] flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold line-clamp-2">
                  {lang === 'km' && leadNews.title_km ? leadNews.title_km : leadNews.title}
                </div>
                <div className="text-[11px] text-[#5E6B64] dark:text-[#9BA8A1] mt-0.5 tabular-nums">{leadNews.published_at}</div>
              </div>
            </AppCard>
          </section>
        )}
      </div>
    );
  };

  const renderProfileScreen = () => (
    <div className="px-4 pt-5 space-y-5">
      {/* Avatar + Name + Role */}
      <AppCard className="flex items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-[#087A50] text-white flex items-center justify-center text-lg font-bold shrink-0 overflow-hidden">
          <img src={ANJALI_LOGO_PATH} alt="Anjali House" className="w-10 h-10 object-contain bg-white rounded-xl p-1" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-bold truncate">{displayName}</h1>
          <p className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] truncate mt-0.5">{roleLabel}</p>
          <p className="text-[11px] text-[#087A50] dark:text-[#34D399] mt-0.5 truncate">{user?.email}</p>
        </div>
      </AppCard>

      {/* 3 Pills: Help, Reports, Activity */}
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

      {/* Grouped Settings */}
      <AppCard className="p-0 overflow-hidden divide-y divide-black/6 dark:divide-white/8">
        <button
          type="button"
          onClick={toggleLang}
          className="w-full min-h-[52px] px-4 flex items-center justify-between text-left hover:bg-black/4 dark:hover:bg-white/4"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <Globe className="w-4 h-4 text-[#087A50]" />
            <span>{tr('languageLabel')}</span>
          </span>
          <span className="text-xs font-semibold text-[#087A50]">{lang === 'km' ? 'ភាសាខ្មែរ' : 'English'}</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="w-full min-h-[52px] px-4 flex items-center justify-between text-left hover:bg-black/4 dark:hover:bg-white/4"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            {theme === 'light' ? <Moon className="w-4 h-4 text-[#087A50]" /> : <Sun className="w-4 h-4 text-[#F2B33D]" />}
            <span>{tr('themeLabel')}</span>
          </span>
          <span className="text-xs font-semibold text-[#5E6B64] dark:text-[#9BA8A1]">
            {theme === 'light' ? tr('lightMode') : tr('darkMode')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen('notifications')}
          className="w-full min-h-[52px] px-4 flex items-center justify-between text-left hover:bg-black/4 dark:hover:bg-white/4"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <Bell className="w-4 h-4 text-[#087A50]" />
            <span>{tr('notificationsLabel')}</span>
          </span>
          <span className="text-xs text-[#5E6B64] dark:text-[#9BA8A1]">›</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen('settings')}
          className="w-full min-h-[52px] px-4 flex items-center justify-between text-left hover:bg-black/4 dark:hover:bg-white/4"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <Shield className="w-4 h-4 text-[#087A50]" />
            <span>{tr('securityLabel')}</span>
          </span>
          <span className="text-xs text-[#5E6B64] dark:text-[#9BA8A1]">›</span>
        </button>

        {user?.role === 'ADMIN' && (
          <button
            type="button"
            onClick={() => setActiveScreen('users')}
            className="w-full min-h-[52px] px-4 flex items-center justify-between text-left hover:bg-black/4 dark:hover:bg-white/4"
          >
            <span className="flex items-center gap-3 text-sm font-medium">
              <Lock className="w-4 h-4 text-[#087A50]" />
              <span>{tr('nav_users')}</span>
            </span>
            <span className="text-xs text-[#5E6B64] dark:text-[#9BA8A1]">›</span>
          </button>
        )}

        <button
          type="button"
          onClick={logout}
          className="w-full min-h-[52px] px-4 flex items-center justify-between text-left text-[#B93A25] dark:text-red-400 hover:bg-red-500/8"
        >
          <span className="flex items-center gap-3 text-sm font-semibold">
            <LogOut className="w-4 h-4" />
            <span>{tr('logout')}</span>
          </span>
        </button>
      </AppCard>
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

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-[#F4F7F3] dark:bg-[#0E1411] text-[#1A1F1C] dark:text-[#F1F5F2] pb-[calc(5rem+env(safe-area-inset-bottom))] flex flex-col">
      {isSubScreen && (
        <header className="sticky top-0 z-30 h-14 bg-[#F8F9F8] dark:bg-[#161E1A] border-b border-black/8 dark:border-white/10 px-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveScreen('home')}
            aria-label="Back to mobile home"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-sm font-semibold truncate">{tr(`nav_${activeScreen}` as TranslationKey)}</span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? tr('darkMode') : tr('lightMode')}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[#F2B33D]" />}
          </button>
        </header>
      )}

      <main className={`flex-1 w-full lg:max-w-lg lg:mx-auto ${isSubScreen ? 'p-4' : ''}`}>
        {renderContent()}
      </main>

      {/* Minimal 4-Tab Bottom Bar (<=15% viewport height, 44px+ targets) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed bottom-0 inset-x-0 z-40 h-16 pb-[env(safe-area-inset-bottom)] bg-[#F8F9F8]/95 dark:bg-[#161E1A]/95 backdrop-blur-md border-t border-black/8 dark:border-white/10 lg:max-w-lg lg:mx-auto lg:rounded-t-2xl"
      >
        <div className="grid grid-cols-4 h-full">
          {bottomTabs.map((tab) => {
            const active = activeScreen === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveScreen(tab.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                  active ? 'text-[#087A50] dark:text-[#D6F545]' : 'text-[#5E6B64] dark:text-[#9BA8A1]'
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
