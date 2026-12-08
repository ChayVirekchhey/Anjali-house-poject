import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckSquare,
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
  Search,
  Settings,
  Smartphone,
  Sun,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useApp } from './context/AppContext';
import { ANJALI_LOGO_PATH, formatCurrentDateLabel, type TranslationKey } from './i18n/translations';
import type { DashboardTab } from './types';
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
    if (!user) {
      setActiveTab('dashboard');
      setGlobalSearch('');
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [user, mobileCompanionMode, activeTab]);

  const enterMobileMode = () => {
    if (typeof window !== 'undefined') window.sessionStorage.setItem('anjali_ui_mode', 'mobile');
    setMobileCompanionMode(true);
  };

  const exitMobileMode = () => {
    if (typeof window !== 'undefined') window.sessionStorage.setItem('anjali_ui_mode', 'desktop');
    setMobileCompanionMode(false);
  };

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#EEF1EF] dark:bg-[#0E1411] gap-4">
        <img src={ANJALI_LOGO_PATH} alt="Anjali House" className="h-16 w-auto object-contain" />
        <p className="text-sm text-[#5E6B64] dark:text-[#9BA8A1]">{tr('loading')}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthView />
        <OfflineIndicator />
      </>
    );
  }

  if (mobileCompanionMode) {
    return (
      <>
        <MobileCompanion onExitMobile={exitMobileMode} />
        <OfflineIndicator />
      </>
    );
  }

  const visibleNavItems = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));
  const todayLabel = formatCurrentDateLabel(lang);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
    <div className="min-h-screen w-full overflow-x-clip flex bg-[#EEF1EF] dark:bg-[#0E1411] text-[#1A1F1C] dark:text-[#F1F5F2]">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Slim Icon Sidebar (Desktop 72px rail, tablet/mobile slide-out) */}
      <aside
        aria-label="Main Navigation"
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 lg:w-[76px] shrink-0 bg-[#F8F9F8] dark:bg-[#161E1A] border-r border-black/8 dark:border-white/10 flex flex-col items-stretch lg:items-center py-4 transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none lg:translate-x-0 lg:pointer-events-auto'
        }`}
      >
        <div className="px-4 lg:px-0 pb-4 border-b border-black/6 dark:border-white/8 flex items-center justify-between lg:justify-center w-full">
          <button
            type="button"
            onClick={() => {
              setActiveTab('dashboard');
              setMobileMenuOpen(false);
            }}
            aria-label={tr('appName')}
            title={`${tr('appName')} · ${tr('tagline')}`}
            className="flex items-center gap-2.5 lg:justify-center"
          >
            <div className="w-11 h-11 rounded-2xl bg-white dark:bg-[#1D2722] border border-black/8 dark:border-white/10 p-1.5 flex items-center justify-center shrink-0">
              <img src={ANJALI_LOGO_PATH} alt="Anjali House" className="w-full h-full object-contain" />
            </div>
            <span className="lg:hidden text-sm font-bold text-[#087A50] dark:text-[#34D399] truncate">{tr('appName')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 lg:px-2 py-3 space-y-1.5 w-full flex flex-col lg:items-center">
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
                className={`min-h-[44px] w-full lg:w-11 lg:h-11 flex items-center lg:justify-center gap-3 px-3.5 lg:px-0 rounded-2xl text-xs font-semibold transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-[#1A1F1C] dark:bg-[#D6F545] text-white dark:text-[#1A1F1C] shadow-xs'
                    : 'text-[#5E6B64] dark:text-[#9BA8A1] hover:bg-black/5 dark:hover:bg-white/8 hover:text-[#1A1F1C] dark:hover:text-white'
                }`}
              >
                {item.icon}
                <span className="lg:hidden truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-3 lg:px-2 pt-3 border-t border-black/6 dark:border-white/8 w-full flex lg:justify-center">
          <button
            type="button"
            onClick={logout}
            aria-label={tr('logout')}
            title={tr('logout')}
            className="min-h-[44px] w-full lg:w-11 lg:h-11 flex items-center lg:justify-center gap-2.5 px-3.5 lg:px-0 rounded-2xl text-xs font-semibold text-[#B93A25] dark:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="w-5 h-5" />
            <span className="lg:hidden">{tr('logout')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Soft Glass Top Bar */}
        <header className="sticky top-0 z-30 min-h-[64px] bg-[#EEF1EF]/90 dark:bg-[#0E1411]/90 backdrop-blur-md border-b border-black/6 dark:border-white/8 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="hidden sm:block shrink-0">
              <h1 className="text-base font-semibold text-[#1A1F1C] dark:text-[#F1F5F2] leading-tight">
                {tr(`nav_${activeTab}` as TranslationKey)}
              </h1>
              <div className="text-[12px] text-[#5E6B64] dark:text-[#9BA8A1]">{todayLabel}</div>
            </div>

            <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-sm ml-0 sm:ml-4">
              <Search className="w-4 h-4 text-[#5E6B64] absolute left-3.5 top-3 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={tr('searchPlaceholder')}
                aria-label={tr('searchPlaceholder')}
                className="w-full min-h-[40px] pl-10 pr-4 py-2 rounded-full bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 text-xs text-[#1A1F1C] dark:text-[#F1F5F2] placeholder:text-[#5E6B64]"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />

            <button
              type="button"
              onClick={enterMobileMode}
              aria-label={tr('mobileMode')}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 px-3.5 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#087A50]" />
              <span className="hidden md:inline">{tr('mobileMode')}</span>
            </button>

            <button
              type="button"
              onClick={toggleLang}
              aria-label="Switch language"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 px-3.5 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-[#087A50]" />
              <span>{lang === 'en' ? 'ខ្មែរ' : 'EN'}</span>
            </button>

            <button
              type="button"
              data-testid="theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? tr('darkMode') : tr('lightMode')}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[#F2B33D]" />}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label={tr('nav_notifications')}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5"
            >
              <Bell className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="hidden md:flex items-center gap-2.5 pl-2 pr-3 py-1 rounded-full bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5"
            >
              <div className="w-7 h-7 rounded-full bg-[#087A50] text-white flex items-center justify-center text-xs font-bold shrink-0">
                {user.full_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="text-left leading-tight">
                <div className="text-xs font-semibold whitespace-nowrap">
                  {lang === 'km' && user.full_name_km ? user.full_name_km : user.full_name}
                </div>
                <div className="text-[11px] text-[#5E6B64] dark:text-[#9BA8A1]">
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
