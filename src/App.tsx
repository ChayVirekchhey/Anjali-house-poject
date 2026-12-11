import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  Globe,
  GraduationCap,
  HelpCircle,
  Image as ImageIcon,
  Info,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Moon,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Smartphone,
  Sun,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from './context/AppContext';
import { ANJALI_LOGO_PATH, formatCurrentDateLabel, type TranslationKey } from './i18n/translations';
import type { ClassItem, DashboardTab, StudentItem } from './types';
import { apiRequest } from './utils/api';
import { AuthView } from './components/AuthView';
import { DashboardOverview } from './components/DashboardOverview';
import { StudentsModule } from './components/StudentsModule';
import { AcademicsModule } from './components/AcademicsModule';
import { CalendarModule } from './components/CalendarModule';
import { CommunityModule } from './components/CommunityModule';
import { LocationMap } from './components/LocationMap';
import { AdminOpsModule } from './components/AdminOpsModule';
import { MobileCompanion } from './components/MobileCompanion';
import { OfflineIndicator, PWAInstallButton } from './components/PWAComponents';

interface NavDef {
  id: DashboardTab;
  labelKey: TranslationKey;
  icon: React.ReactNode;
  roles?: Array<'ADMIN' | 'STAFF' | 'STUDENT'>;
}

const NAV_ITEMS: NavDef[] = [
  { id: 'dashboard', labelKey: 'nav_dashboard', icon: <LayoutDashboard className="w-5 h-5" /> },
  { id: 'students', labelKey: 'nav_students', icon: <Users className="w-5 h-5" /> },
  { id: 'registration', labelKey: 'nav_registration', icon: <UserPlus className="w-5 h-5" />, roles: ['ADMIN', 'STAFF'] },
  { id: 'attendance', labelKey: 'nav_attendance', icon: <CheckSquare className="w-5 h-5" /> },
  { id: 'grades', labelKey: 'nav_grades', icon: <BookOpen className="w-5 h-5" /> },
  { id: 'classes', labelKey: 'nav_classes', icon: <GraduationCap className="w-5 h-5" /> },
  { id: 'transfers', labelKey: 'nav_transfers', icon: <ArrowRightLeft className="w-5 h-5" />, roles: ['ADMIN', 'STAFF'] },
  { id: 'teachers', labelKey: 'nav_teachers', icon: <UserCheck className="w-5 h-5" />, roles: ['ADMIN', 'STAFF'] },
  { id: 'calendar', labelKey: 'nav_calendar', icon: <CalendarDays className="w-5 h-5" /> },
  { id: 'news', labelKey: 'nav_news', icon: <Newspaper className="w-5 h-5" /> },
  { id: 'events', labelKey: 'nav_events', icon: <Calendar className="w-5 h-5" /> },
  { id: 'gallery', labelKey: 'nav_gallery', icon: <ImageIcon className="w-5 h-5" /> },
  { id: 'qa', labelKey: 'nav_qa', icon: <HelpCircle className="w-5 h-5" /> },
  { id: 'location', labelKey: 'nav_location', icon: <MapPin className="w-5 h-5" /> },
  { id: 'contact', labelKey: 'nav_contact', icon: <Mail className="w-5 h-5" /> },
  { id: 'about', labelKey: 'nav_about', icon: <Info className="w-5 h-5" /> },
  { id: 'reports', labelKey: 'nav_reports', icon: <BarChart3 className="w-5 h-5" />, roles: ['ADMIN', 'STAFF'] },
  { id: 'users', labelKey: 'nav_users', icon: <UserCog className="w-5 h-5" />, roles: ['ADMIN'] },
  { id: 'notifications', labelKey: 'nav_notifications', icon: <Bell className="w-5 h-5" /> },
  { id: 'settings', labelKey: 'nav_settings', icon: <Settings className="w-5 h-5" /> },
];

export default function App() {
  const { user, loadingAuth, lang, toggleLang, theme, toggleTheme, tr, logout } = useApp();
  const [activeTab, setActiveTab] = useState<DashboardTab>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchResultsOpen, setSearchResultsOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchStudents, setSearchStudents] = useState<StudentItem[]>([]);
  const [searchClasses, setSearchClasses] = useState<ClassItem[]>([]);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [mobileCompanionMode, setMobileCompanionMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.sessionStorage.getItem('anjali_ui_mode');
    if (saved === 'mobile') return true;
    if (saved === 'desktop') return false;
    const isStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches;
    const isPhoneScreen = window.innerWidth < 768 || (window.innerWidth < 960 && window.innerHeight < 520);
    return Boolean(isStandalone || isPhoneScreen);
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      const saved = window.sessionStorage.getItem('anjali_ui_mode');
      if (saved === 'mobile' || saved === 'desktop') return;
      const isStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches;
      const isPhoneScreen = window.innerWidth < 768 || (window.innerWidth < 960 && window.innerHeight < 520);
      setMobileCompanionMode(Boolean(isStandalone || isPhoneScreen));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    if (!user) {
      setActiveTab('dashboard');
      setGlobalSearch('');
      setSearchResultsOpen(false);
      setUnreadNotifications(0);
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [user, mobileCompanionMode, activeTab]);

  useEffect(() => {
    if (!user || mobileCompanionMode) return;
    let cancelled = false;
    apiRequest<{ data?: { unreadNotificationsCount?: number } }>('/dashboard/overview')
      .then((res) => {
        if (!cancelled) setUnreadNotifications(res.data?.unreadNotificationsCount ?? 0);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user, mobileCompanionMode, activeTab]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onPointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchResultsOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    const q = globalSearch.trim();
    if (!user || mobileCompanionMode || q.length < 2) {
      setSearchStudents([]);
      setSearchClasses([]);
      setSearchLoading(false);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const [stRes, clRes] = await Promise.all([
          apiRequest<{ items: StudentItem[] }>(`/students?search=${encodeURIComponent(q)}&limit=8`),
          apiRequest<{ items: ClassItem[] }>('/classes'),
        ]);
        if (cancelled) return;
        const qLower = q.toLowerCase();
        setSearchStudents(stRes.items || []);
        setSearchClasses(
          (clRes.items || []).filter(
            (c) =>
              c.name.toLowerCase().includes(qLower) ||
              (c.name_km || '').includes(q) ||
              c.class_code.toLowerCase().includes(qLower)
          )
        );
      } catch {
        if (!cancelled) {
          setSearchStudents([]);
          setSearchClasses([]);
        }
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [globalSearch, user, mobileCompanionMode]);

  const enterMobileMode = () => {
    if (typeof window !== 'undefined') window.sessionStorage.setItem('anjali_ui_mode', 'mobile');
    setMobileCompanionMode(true);
  };

  const exitMobileMode = () => {
    if (typeof window !== 'undefined') window.sessionStorage.setItem('anjali_ui_mode', 'desktop');
    setMobileCompanionMode(false);
  };

  const quotaBanner = mapsQuotaExceeded ? (
    <div
      role="status"
      className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
    >
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F7F9FC] dark:bg-[#0B1510]">
        {quotaBanner}
        <div className="flex-1 flex flex-col items-center justify-center gap-4">
          <img src={ANJALI_LOGO_PATH} alt="Anjali House" className="h-16 w-auto object-contain" />
          <p className="text-sm text-[#64716B] dark:text-[#89958E]">{tr('loading')}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        {quotaBanner}
        <AuthView />
        <OfflineIndicator />
      </>
    );
  }

  if (mobileCompanionMode) {
    return (
      <>
        {quotaBanner}
        <MobileCompanion onExitMobile={exitMobileMode} />
        <OfflineIndicator />
      </>
    );
  }

  const visibleNavItems = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));
  const todayLabel = formatCurrentDateLabel(lang);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchResultsOpen(false);
    setActiveTab('students');
  };

  const renderPage = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardOverview onNavigate={setActiveTab} searchQuery={globalSearch} />;
      case 'students':
      case 'registration':
        return <StudentsModule mode={activeTab} initialSearch={globalSearch} />;
      case 'attendance':
      case 'grades':
      case 'classes':
      case 'transfers':
      case 'teachers':
        return <AcademicsModule tab={activeTab} />;
      case 'calendar':
        return <CalendarModule />;
      case 'location':
        return <LocationMap />;
      case 'news':
      case 'events':
      case 'gallery':
      case 'qa':
      case 'contact':
      case 'about':
        return <CommunityModule tab={activeTab} />;
      case 'users':
      case 'reports':
      case 'notifications':
      case 'settings':
        return <AdminOpsModule tab={activeTab} />;
      default:
        return <DashboardOverview onNavigate={setActiveTab} searchQuery={globalSearch} />;
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip flex bg-[#F7F9FC] dark:bg-[#0B1510] text-[#202938] dark:text-white">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Collapsible Labeled Desktop Sidebar (w-64 expanded, w-[76px] collapsed rail; tablet slide-out drawer) */}
      <aside
        aria-label="Main Navigation"
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen shrink-0 bg-white dark:bg-[#16221B] border-r border-[#202938]/8 dark:border-white/10 flex flex-col items-stretch py-4 transition-all duration-200 w-64 ${
          sidebarCollapsed ? 'lg:w-[76px] lg:items-center' : 'lg:w-64'
        } ${
          mobileMenuOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none lg:translate-x-0 lg:pointer-events-auto'
        }`}
      >
        <div
          className={`px-4 pb-4 border-b border-[#202938]/8 dark:border-white/8 flex items-center justify-between w-full gap-2 ${
            sidebarCollapsed ? 'lg:px-2 lg:justify-center' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setActiveTab('dashboard');
              setMobileMenuOpen(false);
            }}
            aria-label={tr('appName')}
            title={`${tr('appName')} · ${tr('tagline')}`}
            className="flex items-center gap-2.5 min-w-0"
          >
            <div className="w-10 h-10 rounded-2xl bg-[#F7F9FC] dark:bg-[#0B1510] border border-[#202938]/8 dark:border-white/10 p-1.5 flex items-center justify-center shrink-0">
              <img src={ANJALI_LOGO_PATH} alt="Anjali House" className="w-full h-full object-contain" />
            </div>
            <div className={`text-left min-w-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <div className="text-sm font-bold text-[#087A50] dark:text-[#CFFF35] truncate leading-tight">
                {tr('appName')}
              </div>
              <div className="text-[11px] text-[#64716B] dark:text-[#89958E] truncate">
                {tr('locationSiemReap')}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label={tr('collapseSidebar')}
              title={tr('collapseSidebar')}
              className="hidden lg:flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-[#64716B] dark:text-[#89958E] hover:bg-[#F7F9FC] dark:hover:bg-white/8 shrink-0"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label={tr('expandSidebar')}
            title={tr('expandSidebar')}
            className="hidden lg:flex mt-2 min-h-[36px] min-w-[44px] items-center justify-center rounded-xl text-[#64716B] dark:text-[#89958E] hover:bg-[#F7F9FC] dark:hover:bg-white/8"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}

        <nav className={`flex-1 overflow-y-auto px-3 py-3 space-y-1 w-full flex flex-col ${sidebarCollapsed ? 'lg:px-2 lg:items-center' : ''}`}>
          {visibleNavItems.map((item) => {
            const isActive = activeTab === item.id;
            const label = tr(item.labelKey);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                aria-label={label}
                title={label}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[42px] w-full flex items-center gap-3 px-3.5 rounded-2xl text-xs font-semibold transition-all whitespace-nowrap ${
                  sidebarCollapsed ? 'lg:w-11 lg:h-11 lg:px-0 lg:justify-center' : ''
                } ${
                  isActive
                    ? 'bg-[#087A50] dark:bg-[#CFFF35] text-white dark:text-[#202938] shadow-xs'
                    : 'text-[#64716B] dark:text-[#89958E] hover:bg-[#F7F9FC] dark:hover:bg-white/8 hover:text-[#202938] dark:hover:text-white'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className={`px-3 pt-3 border-t border-[#202938]/8 dark:border-white/8 w-full flex ${sidebarCollapsed ? 'lg:px-2 lg:justify-center' : ''}`}>
          <button
            type="button"
            onClick={logout}
            aria-label={tr('logout')}
            title={tr('logout')}
            className={`min-h-[44px] w-full flex items-center gap-2.5 px-3.5 rounded-2xl text-xs font-semibold text-[#B93A25] dark:text-red-400 hover:bg-red-500/10 transition-colors ${
              sidebarCollapsed ? 'lg:w-11 lg:h-11 lg:px-0 lg:justify-center' : ''
            }`}
          >
            <LogOut className="w-5 h-5 shrink-0" />
            <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{tr('logout')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {quotaBanner}
        {/* Soft Glass Top Bar */}
        <header className="sticky top-0 z-30 min-h-[64px] bg-[#F7F9FC]/90 dark:bg-[#0B1510]/90 backdrop-blur-md border-b border-[#202938]/8 dark:border-white/8 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="hidden sm:block shrink-0 min-w-0">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[11px] font-medium text-[#64716B] dark:text-[#89958E]">
                <button
                  type="button"
                  onClick={() => setActiveTab('dashboard')}
                  className="hover:text-[#087A50] dark:hover:text-[#CFFF35] transition-colors"
                >
                  {tr('homeBreadcrumb')}
                </button>
                <ChevronRight className="w-3 h-3 shrink-0" />
                <span className="text-[#087A50] dark:text-[#CFFF35] font-semibold truncate">
                  {tr(`nav_${activeTab}` as TranslationKey)}
                </span>
              </nav>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold text-[#202938] dark:text-white leading-tight truncate">
                  {tr(`nav_${activeTab}` as TranslationKey)}
                </h1>
                <span className="hidden xl:inline text-[11px] text-[#64716B] dark:text-[#89958E]">· {todayLabel}</span>
              </div>
            </div>

            <div ref={searchBoxRef} className="relative flex-1 min-w-[160px] max-w-sm ml-0 sm:ml-4">
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search className="w-4 h-4 text-[#89958E] absolute left-3.5 top-3 pointer-events-none" />
                <input
                  type="search"
                  value={globalSearch}
                  onFocus={() => {
                    if (globalSearch.trim().length >= 2) setSearchResultsOpen(true);
                  }}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setGlobalSearch(nextVal);
                    setSearchResultsOpen(nextVal.trim().length >= 2);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setSearchResultsOpen(false);
                  }}
                  placeholder={tr('searchPlaceholder')}
                  aria-label={tr('searchPlaceholder')}
                  className="w-full min-h-[40px] pl-10 pr-9 py-2 rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 text-xs text-[#202938] dark:text-white placeholder:text-[#89958E] [&::-webkit-search-cancel-button]:appearance-none"
                />
                {globalSearch.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setGlobalSearch('');
                      setSearchResultsOpen(false);
                    }}
                    aria-label="Clear global search"
                    className="absolute right-2 top-1.5 min-h-[28px] min-w-[28px] flex items-center justify-center rounded-full text-[#5E6B64] hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              {searchResultsOpen && globalSearch.trim().length >= 2 && (
                <div
                  role="region"
                  aria-label="Global search results"
                  className="absolute left-0 right-0 mt-2 rounded-2xl bg-white dark:bg-[#161E1A] border border-black/10 dark:border-white/15 shadow-xl z-50 max-h-80 overflow-y-auto p-2 space-y-1"
                >
                  {searchLoading ? (
                    <div className="px-3 py-3 text-xs text-[#5E6B64] dark:text-[#9BA8A1]">
                      {tr('loading')}
                    </div>
                  ) : searchStudents.length === 0 && searchClasses.length === 0 ? (
                    <div className="px-3 py-3 text-xs text-[#5E6B64] dark:text-[#9BA8A1]">
                      {tr('noRecords')}
                    </div>
                  ) : (
                    <>
                      {searchClasses.slice(0, 3).map((cls) => (
                        <button
                          key={`global-cls-${cls.id}`}
                          type="button"
                          onClick={() => {
                            setSearchResultsOpen(false);
                            setActiveTab('classes');
                          }}
                          className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left hover:bg-[#EEF1EF] dark:hover:bg-white/5"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">
                              {lang === 'km' && cls.name_km ? cls.name_km : cls.name}
                            </div>
                            <div className="text-[11px] text-[#5E6B64] dark:text-[#9BA8A1]">
                              {cls.class_code} · {tr('nav_classes')}
                            </div>
                          </div>
                          <span className="text-xs text-[#087A50] font-semibold">›</span>
                        </button>
                      ))}
                      {searchStudents.map((st) => (
                        <button
                          key={`global-st-${st.id}`}
                          type="button"
                          onClick={() => {
                            setGlobalSearch(st.student_code);
                            setSearchResultsOpen(false);
                            setActiveTab('students');
                          }}
                          className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left hover:bg-[#EEF1EF] dark:hover:bg-white/5"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">
                              {lang === 'km' && st.full_name_km ? `${st.full_name_km} (${st.full_name})` : st.full_name}
                            </div>
                            <div className="text-[11px] text-[#5E6B64] dark:text-[#9BA8A1] truncate">
                              #{st.student_code} · {lang === 'km' && st.class_name_km ? st.class_name_km : st.class_name || 'Unassigned'}
                            </div>
                          </div>
                          <span className="text-xs text-[#087A50] font-semibold">›</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />

            <button
              type="button"
              onClick={enterMobileMode}
              aria-label={tr('mobileMode')}
              title={tr('mobileMode')}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 px-2.5 lg:px-3.5 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#087A50] dark:text-[#CFFF35]" />
              <span className="hidden lg:inline">{tr('mobileMode')}</span>
            </button>

            <button
              type="button"
              onClick={toggleLang}
              aria-label="Switch language"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 px-3.5 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-[#087A50] dark:text-[#CFFF35]" />
              <span>{lang === 'en' ? 'ខ្មែរ' : 'EN'}</span>
            </button>

            <button
              type="button"
              data-testid="theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? tr('darkMode') : tr('lightMode')}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[#CFFF35]" />}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label={tr('nav_notifications')}
              className="relative min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#CFFF35] text-[#202938] text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              aria-label={user.full_name}
              className="hidden md:flex items-center gap-2.5 px-1.5 lg:pl-2 lg:pr-3 py-1 rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5"
            >
              <div className="w-7 h-7 rounded-full bg-[#087A50] text-white flex items-center justify-center text-xs font-bold shrink-0">
                {user.full_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="hidden lg:block text-left leading-tight">
                <div className="text-xs font-semibold whitespace-nowrap">
                  {lang === 'km' && user.full_name_km ? user.full_name_km : user.full_name}
                </div>
                <div className="text-[11px] text-[#64716B] dark:text-[#89958E]">
                  {user.role === 'ADMIN' ? 'Admin' : user.role === 'STAFF' ? 'Teacher' : 'Guardian · View Only'}
                </div>
              </div>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{renderPage()}</main>
      </div>

      <OfflineIndicator />
    </div>
  );
}
