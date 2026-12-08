import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Globe,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  User,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ANJALI_LOGO_PATH } from '../i18n/translations';
import { apiRequest } from '../utils/api';
import { PWAInstallButton } from './PWAComponents';

type AuthScreenMode = 'login' | 'register' | 'forgot' | 'about';
type PortalKind = 'STUDENT' | 'STAFF_ADMIN';

const DEFAULT_TEACHERS = [
  { email: 'sophea@anjalihouse.org', label: 'Chann Sophea (English)' },
  { email: 'dara@anjalihouse.org', label: 'Sok Dara (Computer)' },
  { email: 'bopha@anjalihouse.org', label: 'Keo Bopha (Art)' },
];

export const AuthView: React.FC = () => {
  const { lang, toggleLang, theme, toggleTheme, tr, needsAdminSetup, adminEmailHint, login, register, claimAdmin } = useApp();

  const [portal, setPortal] = useState<PortalKind>('STAFF_ADMIN');
  const [staffRole, setStaffRole] = useState<'ADMIN' | 'STAFF'>('ADMIN');
  const [mode, setMode] = useState<AuthScreenMode>('login');
  const [identifier, setIdentifier] = useState(adminEmailHint || 'admin@anjalihouse.org');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [sameForTeachers, setSameForTeachers] = useState(true);
  const [teacherSetupPass, setTeacherSetupPass] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Registration fields (Student / Guardian view-only account)
  const [regForm, setRegForm] = useState({
    full_name: '',
    full_name_km: '',
    username: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  // Forgot/Reset fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const switchPortal = (nextPortal: PortalKind) => {
    setPortal(nextPortal);
    setError('');
    setNotice('');
    if (mode === 'about' || mode === 'forgot') setMode('login');
    if (nextPortal === 'STAFF_ADMIN' && mode === 'register') setMode('login');
    if (nextPortal === 'STUDENT') {
      setIdentifier('parent@anjalihouse.org');
    } else {
      setIdentifier(staffRole === 'ADMIN' ? adminEmailHint || 'admin@anjalihouse.org' : DEFAULT_TEACHERS[0].email);
    }
  };

  const openRegister = () => {
    setPortal('STUDENT');
    setMode('register');
    setError('');
    setNotice('');
  };

  const selectStaffRole = (nextRole: 'ADMIN' | 'STAFF') => {
    setStaffRole(nextRole);
    setError('');
    setIdentifier(nextRole === 'ADMIN' ? adminEmailHint || 'admin@anjalihouse.org' : DEFAULT_TEACHERS[0].email);
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) {
      setError(lang === 'km' ? 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច ៦ តួអក្សរ។' : 'Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError(lang === 'km' ? 'ពាក្យសម្ងាត់មិនផ្គូផ្គងគ្នាទេ។' : 'Passwords do not match.');
      return;
    }
    const resolvedTeacherPass = sameForTeachers ? password : teacherSetupPass;
    if (resolvedTeacherPass && resolvedTeacherPass.length < 6) {
      setError(
        lang === 'km'
          ? 'ពាក្យសម្ងាត់គ្រូបង្រៀនត្រូវមានយ៉ាងតិច ៦ តួអក្សរ។'
          : 'Default teacher password must be at least 6 characters.'
      );
      return;
    }
    setSubmitting(true);
    try {
      await claimAdmin(password, resolvedTeacherPass || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize admin');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(identifier, password, portal);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (regForm.password.length < 6) {
      setError(lang === 'km' ? 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច ៦ តួអក្សរ។' : 'Password must be at least 6 characters.');
      return;
    }
    if (regForm.password !== regForm.confirmPassword) {
      setError(lang === 'km' ? 'ពាក្យសម្ងាត់មិនផ្គូផ្គងគ្នាទេ។' : 'Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await register({
        full_name: regForm.full_name,
        full_name_km: regForm.full_name_km,
        username: regForm.username,
        email: regForm.email,
        phone: regForm.phone,
        password: regForm.password,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      if (resetStep === 'request') {
        const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email: resetEmail }),
        });
        setNotice(res.message);
        setResetStep('verify');
      } else {
        await apiRequest('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ email: resetEmail, code: resetCode, newPassword }),
        });
        setNotice(lang === 'km' ? 'បានកំណត់ពាក្យសម្ងាត់ឡើងវិញដោយជោគជ័យ។' : 'Password updated. You may now sign in.');
        setMode('login');
        setIdentifier(resetEmail);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EEF1EF] dark:bg-[#0E1411] text-[#1A1F1C] dark:text-[#F1F5F2] flex flex-col justify-between">
      {/* Compact Header */}
      <header className="w-full h-14 border-b border-black/8 dark:border-white/10 bg-[#F8F9F8] dark:bg-[#161E1A] px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={ANJALI_LOGO_PATH}
            alt="Anjali House NGO"
            className="h-8 w-auto object-contain shrink-0"
          />
          <span className="text-sm sm:text-base font-semibold text-[#087A50] dark:text-[#34D399] truncate">
            {tr('appName')}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => {
              setError('');
              setMode(mode === 'about' ? 'login' : 'about');
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-full text-xs font-medium text-[#5E6B64] dark:text-[#9BA8A1] hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            {mode === 'about' ? tr('login') : tr('nav_about')}
          </button>
          <button
            type="button"
            onClick={toggleLang}
            aria-label="Switch language"
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full border border-black/10 dark:border-white/15 bg-white dark:bg-[#1D2722] px-3 py-1.5 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5 text-[#087A50]" />
            <span>{lang === 'en' ? 'ខ្មែរ' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle light or dark mode"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full border border-black/10 dark:border-white/15 bg-white dark:bg-[#1D2722] p-2 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[#F2B33D]" />}
          </button>
        </div>
      </header>

      {/* Single-Page Unified Split Container */}
      <main className="flex-1 flex items-center justify-center px-3 sm:px-6 py-6">
        <div className="w-full max-w-5xl rounded-[24px] overflow-hidden shadow-sm border border-black/8 dark:border-white/10 bg-[#F8F9F8] dark:bg-[#161E1A] grid grid-cols-1 lg:grid-cols-12">
          {/* Left Visual Showcase */}
          <section className="lg:col-span-6 relative overflow-hidden bg-[#063E29] text-white">
            <img
              src="/src/assets/images/anjali_campus_hero_1796451008230.jpg"
              alt="Anjali House Campus in Siem Reap"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#05291C]/95 via-[#07442E]/80 to-[#07442E]/45" />

            {/* Mobile banner */}
            <div className="relative z-10 flex lg:hidden items-center gap-3 px-4 py-4">
              <div className="w-12 h-12 rounded-2xl bg-white p-1.5 shadow-sm shrink-0 flex items-center justify-center">
                <img src={ANJALI_LOGO_PATH} alt="Anjali House Official Logo" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#D6F545] tracking-wide truncate">
                  {tr('locationSiemReap')}
                </p>
                <h1 className="text-base font-bold text-white leading-tight truncate">{tr('appName')}</h1>
                <p className="text-[11px] text-white/85 truncate">{tr('tagline')}</p>
              </div>
            </div>

            {/* Desktop showcase */}
            <div className="relative z-10 hidden lg:flex flex-col justify-between h-full min-h-[520px] p-8">
              <div className="inline-flex items-center gap-3 bg-white/95 rounded-2xl px-4 py-2.5 shadow-sm w-fit">
                <img src={ANJALI_LOGO_PATH} alt="Anjali House Official Logo" className="h-11 w-auto object-contain shrink-0" />
                <div className="pr-1">
                  <div className="text-sm font-bold text-[#087A50]">{tr('appName')}</div>
                  <div className="text-[11px] font-medium text-[#5E6B64]">{tr('locationSiemReap')}</div>
                </div>
              </div>

              <div className="space-y-5">
                <div>
                  <span className="inline-block px-3 py-1 rounded-full bg-[#D6F545] text-[#1A1F1C] text-[11px] font-semibold mb-3">
                    {tr('tagline')}
                  </span>
                  <h1 className="text-3xl font-light leading-tight text-white">
                    {tr('appSubtitle')}
                  </h1>
                  <p className="text-sm text-white/85 mt-2">{tr('motto')}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-4 border-t border-white/15">
                  <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 p-3.5">
                    <h2 className="text-xs font-semibold text-white">
                      {lang === 'km' ? 'អ្នកគ្រប់គ្រង និងគ្រូបង្រៀន' : 'Admin & Teachers'}
                    </h2>
                    <p className="text-[11px] text-white/80 mt-1 leading-relaxed">
                      {lang === 'km'
                        ? 'គ្រប់គ្រងថ្នាក់រៀន ស្រង់វត្តមាន លទ្ធផលសិក្សា និងបង្កើតគណនីអាណាព្យាបាល។'
                        : 'Manage classes, attendance, term results, and provision guardian accounts.'}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 p-3.5">
                    <h2 className="text-xs font-semibold text-white">
                      {lang === 'km' ? 'អាណាព្យាបាល (មើលតែប៉ុណ្ណោះ)' : 'Guardians (Read-Only)'}
                    </h2>
                    <p className="text-[11px] text-white/80 mt-1 leading-relaxed">
                      {lang === 'km'
                        ? 'តាមដានវត្តមាន ពិន្ទុ និងសេចក្តីជូនដំណឹងរបស់កូនខ្លួនដោយសុវត្ថិភាព។'
                        : 'View your own child’s attendance, term scores, and announcements safely.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Right Form Side */}
          <section className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-center bg-[#F8F9F8] dark:bg-[#161E1A]">
            {(mode === 'login' || mode === 'register') && (
              <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-full bg-black/5 dark:bg-white/10 p-1">
                <button
                  type="button"
                  onClick={() => switchPortal('STAFF_ADMIN')}
                  className={`min-h-[40px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                    portal === 'STAFF_ADMIN'
                      ? 'bg-[#1A1F1C] dark:bg-white text-white dark:text-[#1A1F1C] shadow-xs'
                      : 'text-[#5E6B64] dark:text-[#9BA8A1]'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'km' ? 'Admin & គ្រូ' : 'Admin & Teacher'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchPortal('STUDENT')}
                  className={`min-h-[40px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                    portal === 'STUDENT'
                      ? 'bg-[#087A50] text-white shadow-xs'
                      : 'text-[#5E6B64] dark:text-[#9BA8A1]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'km' ? 'សិស្ស / អាណាព្យាបាល' : 'Student / Guardian'}</span>
                </button>
              </div>
            )}

            {mode === 'about' ? (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-[#1A1F1C] dark:text-[#F1F5F2]">{tr('childDataPrivacyTitle')}</h2>
                <p className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] leading-relaxed">{tr('childDataPrivacyBody')}</p>
                <div className="rounded-2xl bg-white dark:bg-[#1D2722] border border-black/8 dark:border-white/10 p-4 text-xs space-y-1.5">
                  <div className="font-semibold text-[#087A50]">{tr('appName')} — {tr('locationSiemReap')}</div>
                  <div className="text-[#5E6B64] dark:text-[#9BA8A1]">Wat Bo Village, Sala Kamreuk, Siem Reap · +855 63 963 822</div>
                </div>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full min-h-[44px] rounded-full bg-[#1A1F1C] dark:bg-white text-white dark:text-[#1A1F1C] text-sm font-semibold"
                >
                  {tr('backToLogin')}
                </button>
              </div>
            ) : portal === 'STAFF_ADMIN' && needsAdminSetup ? (
              <form onSubmit={handleClaimAdmin} className="space-y-3.5">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-2xl bg-[#E4F2EC] dark:bg-emerald-950/60 text-[#087A50]">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold">{tr('firstRunTitle')}</h2>
                    <p className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] mt-0.5 leading-relaxed">{tr('firstRunDesc')}</p>
                  </div>
                </div>

                {error && (
                  <div role="alert" className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-[#B93A25] dark:text-red-300">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#5E6B64] dark:text-[#9BA8A1] mb-1">
                    {lang === 'km' ? 'គណនី Admin' : 'Admin Account'}
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={adminEmailHint}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="claim-password" className="block text-xs font-medium mb-1">
                      {tr('password')}
                    </label>
                    <div className="relative">
                      <input
                        id="claim-password"
                        type={showPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 6 chars"
                        className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        aria-label="Toggle password visibility"
                        className="absolute right-3 top-2.5 text-[#5E6B64]"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="claim-confirm" className="block text-xs font-medium mb-1">
                      {tr('confirmPassword')}
                    </label>
                    <input
                      id="claim-confirm"
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 rounded-2xl bg-white dark:bg-[#1D2722] border border-black/8 dark:border-white/10 px-3.5 py-2.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sameForTeachers}
                    onChange={(e) => setSameForTeachers(e.target.checked)}
                    className="rounded border-slate-300 text-[#087A50]"
                  />
                  <span>
                    {lang === 'km'
                      ? 'បើកដំណើរការគណនីគ្រូលំនាំដើម (sophea, dara, bopha) ដោយប្រើពាក្យសម្ងាត់ដូចគ្នា'
                      : 'Also activate default Teachers (sophea, dara, bopha) with this password'}
                  </span>
                </label>

                {!sameForTeachers && (
                  <div>
                    <label htmlFor="claim-teacher-pass" className="block text-xs font-medium mb-1">
                      {lang === 'km' ? 'ពាក្យសម្ងាត់គ្រូលំនាំដើម' : 'Default Teacher Password'}
                    </label>
                    <input
                      id="claim-teacher-pass"
                      type={showPass ? 'text' : 'password'}
                      minLength={6}
                      value={teacherSetupPass}
                      onChange={(e) => setTeacherSetupPass(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] px-4 rounded-full bg-[#1A1F1C] dark:bg-white text-white dark:text-[#1A1F1C] font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {submitting ? '...' : tr('claimAdminBtn')}
                </button>

                <button
                  type="button"
                  onClick={openRegister}
                  className="w-full min-h-[38px] text-xs font-semibold text-[#087A50] dark:text-emerald-400 hover:underline flex items-center justify-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'km'
                      ? 'ចុះឈ្មោះគណនីសិស្ស / អាណាព្យាបាលសម្រាប់សាកល្បង'
                      : 'Register a test Student / Guardian account'}
                  </span>
                </button>
              </form>
            ) : mode === 'register' ? (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-semibold leading-tight">{tr('registerTitle')}</h2>
                    <p className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] mt-0.5">{tr('registerSubtitle')}</p>
                  </div>
                </div>

                {error && (
                  <div role="alert" className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-[#B93A25] dark:text-red-300">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-fullname" className="block text-xs font-medium mb-1">
                      {tr('fullName')} *
                    </label>
                    <input
                      id="reg-fullname"
                      type="text"
                      required
                      value={regForm.full_name}
                      onChange={(e) => setRegForm({ ...regForm, full_name: e.target.value })}
                      placeholder="Sokha Chan"
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-fullname-km" className="block text-xs font-medium mb-1">
                      {tr('fullNameKm')}
                    </label>
                    <input
                      id="reg-fullname-km"
                      type="text"
                      value={regForm.full_name_km}
                      onChange={(e) => setRegForm({ ...regForm, full_name_km: e.target.value })}
                      placeholder="សុខា ចាន់"
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-username" className="block text-xs font-medium mb-1">
                      {tr('usernameLabel')} *
                    </label>
                    <input
                      id="reg-username"
                      type="text"
                      required
                      value={regForm.username}
                      onChange={(e) => setRegForm({ ...regForm, username: e.target.value })}
                      placeholder="sokha.student"
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-phone" className="block text-xs font-medium mb-1">
                      {tr('phone')}
                    </label>
                    <input
                      id="reg-phone"
                      type="text"
                      value={regForm.phone}
                      onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                      placeholder="+855 12 000 000"
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-email" className="block text-xs font-medium mb-1">
                    {tr('email')} *
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    placeholder="sokha@example.com"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-password" className="block text-xs font-medium mb-1">
                      {tr('password')} *
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={regForm.password}
                        onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                        placeholder="Min 6 chars"
                        className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        aria-label="Toggle password visibility"
                        className="absolute right-3 top-2.5 text-[#5E6B64]"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-confirm" className="block text-xs font-medium mb-1">
                      {tr('confirmPassword')} *
                    </label>
                    <input
                      id="reg-confirm"
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={regForm.confirmPassword}
                      onChange={(e) => setRegForm({ ...regForm, confirmPassword: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] px-5 rounded-full bg-[#087A50] hover:bg-[#065E3D] text-white font-semibold text-sm transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{submitting ? '...' : tr('createStudentAccount')}</span>
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setMode('login');
                    }}
                    className="text-xs font-semibold text-[#087A50] dark:text-emerald-400 hover:underline"
                  >
                    {tr('haveAccount')}
                  </button>
                </div>
              </form>
            ) : mode === 'forgot' ? (
              <form onSubmit={handleForgot} className="space-y-4">
                <h2 className="text-xl font-semibold">{tr('resetPassword')}</h2>
                {error && (
                  <div role="alert" className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/50 text-xs text-[#B93A25] dark:text-red-300">
                    {error}
                  </div>
                )}
                {notice && (
                  <div className="p-3 rounded-2xl bg-[#E4F2EC] dark:bg-emerald-950/50 text-xs text-[#087A50] dark:text-emerald-300">
                    {notice}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium mb-1">{tr('email')}</label>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                  />
                </div>
                {resetStep === 'verify' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium mb-1">{tr('resetCode')}</label>
                      <input
                        type="text"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">{tr('newPassword')}</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                      />
                    </div>
                  </>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] px-4 rounded-full bg-[#1A1F1C] dark:bg-white text-white dark:text-[#1A1F1C] font-semibold text-sm"
                >
                  {tr('submit')}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full min-h-[36px] text-xs text-[#5E6B64] hover:underline"
                >
                  {tr('backToLogin')}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <h2 className="text-xl font-semibold leading-tight">
                    {portal === 'STUDENT'
                      ? lang === 'km'
                        ? 'ចូលគណនីអាណាព្យាបាល'
                        : 'Guardian Sign In'
                      : lang === 'km'
                        ? 'ចូលគណនី Admin និងគ្រូបង្រៀន'
                        : 'Admin & Teacher Sign In'}
                  </h2>
                  <p className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] mt-1">{tr('welcomeTitle')}</p>
                </div>

                {portal === 'STAFF_ADMIN' ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => selectStaffRole('ADMIN')}
                        className={`min-h-[40px] py-1.5 px-3 rounded-full border text-xs font-semibold transition-colors ${
                          staffRole === 'ADMIN'
                            ? 'border-[#087A50] bg-[#E4F2EC] dark:bg-emerald-950/60 text-[#087A50] dark:text-emerald-300'
                            : 'border-black/10 dark:border-white/10 text-[#5E6B64] dark:text-[#9BA8A1]'
                        }`}
                      >
                        {lang === 'km' ? 'អ្នកគ្រប់គ្រង (Admin)' : 'Administrator'}
                      </button>
                      <button
                        type="button"
                        onClick={() => selectStaffRole('STAFF')}
                        className={`min-h-[40px] py-1.5 px-3 rounded-full border text-xs font-semibold transition-colors ${
                          staffRole === 'STAFF'
                            ? 'border-[#087A50] bg-[#E4F2EC] dark:bg-emerald-950/60 text-[#087A50] dark:text-emerald-300'
                            : 'border-black/10 dark:border-white/10 text-[#5E6B64] dark:text-[#9BA8A1]'
                        }`}
                      >
                        {lang === 'km' ? 'គ្រូបង្រៀន (Teacher)' : 'Teacher'}
                      </button>
                    </div>

                    {staffRole === 'STAFF' && (
                      <div className="flex flex-wrap gap-1.5">
                        {DEFAULT_TEACHERS.map((tch) => {
                          const selected = identifier.toLowerCase() === tch.email;
                          return (
                            <button
                              key={tch.email}
                              type="button"
                              onClick={() => setIdentifier(tch.email)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                                selected
                                  ? 'border-[#087A50] bg-[#D6F545] text-[#1A1F1C]'
                                  : 'border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-[#5E6B64] dark:text-[#9BA8A1]'
                              }`}
                            >
                              {tch.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#E4F2EC] dark:bg-emerald-950/40 border border-[#087A50]/20 px-3.5 py-2.5 text-xs text-[#065E3D] dark:text-emerald-300 leading-relaxed">
                    {tr('guardianReadOnlyNotice')}
                  </div>
                )}

                {error && (
                  <div role="alert" className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-[#B93A25] dark:text-red-300">
                    {error}
                  </div>
                )}
                {notice && (
                  <div className="p-3 rounded-2xl bg-[#E4F2EC] dark:bg-emerald-950/50 text-xs text-[#087A50] dark:text-emerald-300">
                    {notice}
                  </div>
                )}

                <div>
                  <label htmlFor="login-id" className="block text-xs font-medium mb-1">
                    {tr('usernameOrEmail')}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#5E6B64] absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      id="login-id"
                      type="text"
                      required
                      placeholder={portal === 'STUDENT' ? 'parent@anjalihouse.org' : 'admin@anjalihouse.org'}
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="login-pass" className="block text-xs font-medium">
                      {tr('password')}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setMode('forgot');
                      }}
                      className="text-xs text-[#087A50] dark:text-emerald-400 hover:underline font-medium"
                    >
                      {tr('forgotPassword')}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#5E6B64] absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      id="login-pass"
                      type={showPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1D2722] text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-2.5 text-[#5E6B64] hover:text-[#1A1F1C] dark:hover:text-white"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] px-5 rounded-full bg-[#1A1F1C] dark:bg-white text-white dark:text-[#1A1F1C] font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>{submitting ? '...' : tr('login')}</span>
                </button>

                <div className="flex flex-col items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={openRegister}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087A50] dark:text-emerald-400 hover:underline"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'km'
                        ? 'មិនទាន់មានគណនីសិស្ស/អាណាព្យាបាល? ចុះឈ្មោះនៅទីនេះ'
                        : 'Need a test Student / Guardian account? Register here'}
                    </span>
                  </button>
                  <p className="text-[11px] text-center text-[#5E6B64] dark:text-[#9BA8A1]">
                    {tr('guardianReadOnlyNotice')}
                  </p>
                </div>
              </form>
            )}
          </section>
        </div>
      </main>

      <footer className="py-3 text-center text-[11px] text-[#5E6B64] dark:text-[#9BA8A1]">
        {tr('authFooter')}
      </footer>
    </div>
  );
};
