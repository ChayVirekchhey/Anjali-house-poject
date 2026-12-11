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
import { isValidUsername, normalizeUsernameInput, suggestUsernameFromName } from '../utils/usernameHelpers';
import {
  compactErrors,
  hasFieldErrors,
  validateEmail,
  validateMinLength,
  validateRequired,
  type FieldErrors,
} from '../utils/formValidation';
import { PWAInstallButton } from './PWAComponents';

type AuthScreenMode = 'login' | 'register' | 'forgot' | 'about';
type PortalKind = 'STUDENT' | 'STAFF_ADMIN';

const DEFAULT_TEACHERS = [
  { email: 'sophea@anjalihouse.org', label: 'Chann Sophea (English)' },
  { email: 'dara@anjalihouse.org', label: 'Sok Dara (Computer)' },
  { email: 'bopha@anjalihouse.org', label: 'Keo Bopha (Art)' },
];

export const AuthView: React.FC = () => {
  const {
    lang,
    toggleLang,
    theme,
    toggleTheme,
    tr,
    needsAdminSetup,
    adminEmailHint,
    login,
    loginWithGoogle,
    register,
    claimAdmin,
  } = useApp();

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
  const [usernameManuallyEdited, setUsernameManuallyEdited] = useState(false);

  // Forgot/Reset fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const switchPortal = (nextPortal: PortalKind) => {
    setPortal(nextPortal);
    setError('');
    setNotice('');
    setFieldErrors({});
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
    setUsernameManuallyEdited(false);
    setError('');
    setNotice('');
    setFieldErrors({});
  };

  const selectStaffRole = (nextRole: 'ADMIN' | 'STAFF') => {
    setStaffRole(nextRole);
    setError('');
    setFieldErrors({});
    setIdentifier(nextRole === 'ADMIN' ? adminEmailHint || 'admin@anjalihouse.org' : DEFAULT_TEACHERS[0].email);
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const resolvedTeacherPass = sameForTeachers ? password : teacherSetupPass;
    const errs = compactErrors({
      claimPassword: validateMinLength(password, 6, lang, 'Password', 'ពាក្យសម្ងាត់'),
      claimConfirm:
        validateRequired(confirmPassword, lang, 'Confirm Password', 'បញ្ជាក់ពាក្យសម្ងាត់') ||
        (password !== confirmPassword
          ? lang === 'km'
            ? 'ពាក្យសម្ងាត់មិនផ្គូផ្គងគ្នាទេ។'
            : 'Passwords do not match.'
          : undefined),
      claimTeacherPass:
        !sameForTeachers && resolvedTeacherPass && resolvedTeacherPass.length < 6
          ? lang === 'km'
            ? 'ពាក្យសម្ងាត់គ្រូបង្រៀនត្រូវមានយ៉ាងតិច ៦ តួអក្សរ។'
            : 'Default teacher password must be at least 6 characters.'
          : undefined,
    });
    setFieldErrors(errs);
    if (hasFieldErrors(errs)) return;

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
    const errs = compactErrors({
      identifier: validateRequired(identifier, lang, 'Username or Email', 'ឈ្មោះអ្នកប្រើប្រាស់ ឬអ៊ីមែល'),
      password: validateRequired(password, lang, 'Password', 'ពាក្យសម្ងាត់'),
    });
    setFieldErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await login(identifier, password, portal);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setNotice('');
    setFieldErrors({});
    setSubmitting(true);
    try {
      await loginWithGoogle(portal);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const normalizedUsername = normalizeUsernameInput(regForm.username);
    const errs = compactErrors({
      full_name: validateRequired(regForm.full_name, lang, 'Full Name', 'ឈ្មោះពេញ'),
      username: !isValidUsername(normalizedUsername)
        ? lang === 'km'
          ? 'ឈ្មោះអ្នកប្រើប្រាស់ត្រូវមានយ៉ាងតិច ៣ តួអក្សរឡាតាំង ឬលេខ (គ្មានដកឃ្លា ហើយមិនបាច់មានសញ្ញាចុច . ទេ)។'
          : 'Username must be at least 3 letters or numbers (no spaces; dots are optional).'
        : undefined,
      email: validateEmail(regForm.email, lang),
      regPassword: validateMinLength(regForm.password, 6, lang, 'Password', 'ពាក្យសម្ងាត់'),
      regConfirm:
        validateRequired(regForm.confirmPassword, lang, 'Confirm Password', 'បញ្ជាក់ពាក្យសម្ងាត់') ||
        (regForm.password !== regForm.confirmPassword
          ? lang === 'km'
            ? 'ពាក្យសម្ងាត់មិនផ្គូផ្គងគ្នាទេ។'
            : 'Passwords do not match.'
          : undefined),
    });
    setFieldErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await register({
        full_name: regForm.full_name,
        full_name_km: regForm.full_name_km,
        username: normalizedUsername,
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
    const errs = compactErrors({
      resetEmail: validateEmail(resetEmail, lang),
      resetCode: resetStep === 'verify' ? validateRequired(resetCode, lang, 'Reset Code', 'លេខកូដកំណត់ឡើងវិញ') : undefined,
      newPassword:
        resetStep === 'verify'
          ? validateMinLength(newPassword, 6, lang, 'New Password', 'ពាក្យសម្ងាត់ថ្មី')
          : undefined,
    });
    setFieldErrors(errs);
    if (hasFieldErrors(errs)) return;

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
    <div className="min-h-screen bg-[#F7F9FC] dark:bg-[#0B1510] text-[#202938] dark:text-white flex flex-col justify-between">
      {/* Compact Header */}
      <header className="w-full min-h-[56px] border-b border-[#202938]/8 dark:border-white/10 bg-white dark:bg-[#16221B] px-3 sm:px-6 py-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src={ANJALI_LOGO_PATH}
            alt="Anjali House NGO"
            className="h-8 w-auto object-contain shrink-0"
          />
          <span className="text-xs sm:text-base font-semibold text-[#087A50] dark:text-[#CFFF35] truncate">
            {tr('appName')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => {
              setError('');
              setFieldErrors({});
              setMode(mode === 'about' ? 'login' : 'about');
            }}
            className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-medium text-[#64716B] dark:text-[#89958E] hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            {mode === 'about' ? tr('login') : tr('nav_about')}
          </button>
          <button
            type="button"
            onClick={toggleLang}
            aria-label="Switch language"
            className="min-h-[38px] inline-flex items-center gap-1 sm:gap-1.5 rounded-full border border-[#202938]/10 dark:border-white/15 bg-white dark:bg-[#0B1510] px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5 text-[#087A50] dark:text-[#CFFF35]" />
            <span>{lang === 'en' ? 'ខ្មែរ' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle light or dark mode"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-full border border-[#202938]/10 dark:border-white/15 bg-white dark:bg-[#0B1510] p-2 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[#CFFF35]" />}
          </button>
        </div>
      </header>

      {/* Single-Page Unified Split Container */}
      <main className="flex-1 flex items-center justify-center px-3 sm:px-6 py-6">
        <div className="w-full max-w-5xl rounded-[24px] overflow-hidden shadow-sm border border-[#202938]/8 dark:border-white/10 bg-white dark:bg-[#16221B] grid grid-cols-1 lg:grid-cols-12">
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
          <section className="lg:col-span-6 p-4 sm:p-8 flex flex-col justify-center bg-white dark:bg-[#16221B]">
            {(mode === 'login' || mode === 'register') && (
              <div className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-[#F7F9FC] dark:bg-[#0B1510] p-1">
                <button
                  type="button"
                  onClick={() => switchPortal('STAFF_ADMIN')}
                  className={`min-h-[42px] flex items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 sm:px-3 rounded-full text-[11px] sm:text-xs font-semibold transition-all min-w-0 ${
                    portal === 'STAFF_ADMIN'
                      ? 'bg-[#202938] dark:bg-white text-white dark:text-[#202938] shadow-xs'
                      : 'text-[#64716B] dark:text-[#89958E]'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{lang === 'km' ? 'Admin & គ្រូ' : 'Admin & Teacher'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchPortal('STUDENT')}
                  className={`min-h-[42px] flex items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 sm:px-3 rounded-full text-[11px] sm:text-xs font-semibold transition-all min-w-0 ${
                    portal === 'STUDENT'
                      ? 'bg-[#087A50] text-white shadow-xs'
                      : 'text-[#5E6B64] dark:text-[#9BA8A1]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{lang === 'km' ? 'សិស្ស / អាណាព្យាបាល' : 'Student / Guardian'}</span>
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
              <form noValidate onSubmit={handleClaimAdmin} className="space-y-3.5">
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
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="claim-password" className="block text-xs font-medium mb-1">
                      {tr('password')} *
                    </label>
                    <div className="relative">
                      <input
                        id="claim-password"
                        type={showPass ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          clearFieldError('claimPassword');
                        }}
                        placeholder="Min 6 chars"
                        aria-invalid={Boolean(fieldErrors.claimPassword)}
                        className={`w-full px-3.5 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                          fieldErrors.claimPassword
                            ? 'border-red-500 dark:border-red-400'
                            : 'border-black/10 dark:border-white/10'
                        }`}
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
                    {fieldErrors.claimPassword && (
                      <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                        {fieldErrors.claimPassword}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="claim-confirm" className="block text-xs font-medium mb-1">
                      {tr('confirmPassword')} *
                    </label>
                    <input
                      id="claim-confirm"
                      type={showPass ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        clearFieldError('claimConfirm');
                      }}
                      aria-invalid={Boolean(fieldErrors.claimConfirm)}
                      className={`w-full px-3.5 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                        fieldErrors.claimConfirm
                          ? 'border-red-500 dark:border-red-400'
                          : 'border-black/10 dark:border-white/10'
                      }`}
                    />
                    {fieldErrors.claimConfirm && (
                      <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                        {fieldErrors.claimConfirm}
                      </p>
                    )}
                  </div>
                </div>

                <label className="flex items-center gap-2 rounded-2xl bg-[#F7F9FC] dark:bg-[#0B1510] border border-black/8 dark:border-white/10 px-3.5 py-2.5 text-xs cursor-pointer">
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
                      value={teacherSetupPass}
                      onChange={(e) => {
                        setTeacherSetupPass(e.target.value);
                        clearFieldError('claimTeacherPass');
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                        fieldErrors.claimTeacherPass
                          ? 'border-red-500 dark:border-red-400'
                          : 'border-black/10 dark:border-white/10'
                      }`}
                    />
                    {fieldErrors.claimTeacherPass && (
                      <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                        {fieldErrors.claimTeacherPass}
                      </p>
                    )}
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
                  disabled={submitting}
                  onClick={handleGoogleSignIn}
                  className="w-full min-h-[44px] px-4 rounded-full border border-black/10 dark:border-white/15 bg-white dark:bg-[#1D2722] text-[#1A1F1C] dark:text-[#F1F5F2] font-semibold text-sm transition-colors hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-60 flex items-center justify-center gap-2.5"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  <span>{tr('googleSignIn')}</span>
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
              <form noValidate onSubmit={handleRegister} className="space-y-3.5">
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
                      autoComplete="name"
                      value={regForm.full_name}
                      onChange={(e) => {
                        const nextFullName = e.target.value;
                        setRegForm((prev) => ({
                          ...prev,
                          full_name: nextFullName,
                          username: usernameManuallyEdited
                            ? prev.username
                            : suggestUsernameFromName(nextFullName),
                        }));
                        clearFieldError('full_name');
                        if (!usernameManuallyEdited) clearFieldError('username');
                      }}
                      placeholder="Sokha Chan"
                      aria-invalid={Boolean(fieldErrors.full_name)}
                      className={`w-full px-3.5 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                        fieldErrors.full_name
                          ? 'border-red-500 dark:border-red-400'
                          : 'border-black/10 dark:border-white/10'
                      }`}
                    />
                    {fieldErrors.full_name && (
                      <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                        {fieldErrors.full_name}
                      </p>
                    )}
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
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm"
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
                      autoComplete="username"
                      value={regForm.username}
                      onChange={(e) => {
                        const nextUsername = normalizeUsernameInput(e.target.value);
                        setUsernameManuallyEdited(nextUsername.length > 0);
                        setRegForm({ ...regForm, username: nextUsername });
                        clearFieldError('username');
                      }}
                      aria-describedby="reg-username-hint"
                      aria-invalid={Boolean(fieldErrors.username)}
                      placeholder="sokha123"
                      className={`w-full px-3.5 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                        fieldErrors.username
                          ? 'border-red-500 dark:border-red-400'
                          : 'border-black/10 dark:border-white/10'
                      }`}
                    />
                    {fieldErrors.username ? (
                      <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                        {fieldErrors.username}
                      </p>
                    ) : (
                      <p
                        id="reg-username-hint"
                        className="mt-1 text-[11px] text-[#5E6B64] dark:text-[#9BA8A1]"
                      >
                        {lang === 'km'
                          ? 'អក្សរឡាតាំង ឬលេខ (មិនបាច់មានសញ្ញាចុច . ទេ)'
                          : 'Letters or numbers only (no dot . required)'}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="reg-phone" className="block text-xs font-medium mb-1">
                      {tr('phone')}
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={regForm.phone}
                      onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                      placeholder="+855 12 000 000"
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm"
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
                    inputMode="email"
                    autoComplete="email"
                    value={regForm.email}
                    onChange={(e) => {
                      setRegForm({ ...regForm, email: e.target.value });
                      clearFieldError('email');
                    }}
                    placeholder="sokha@example.com"
                    aria-invalid={Boolean(fieldErrors.email)}
                    className={`w-full px-3.5 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                      fieldErrors.email
                        ? 'border-red-500 dark:border-red-400'
                        : 'border-black/10 dark:border-white/10'
                    }`}
                  />
                  {fieldErrors.email && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                      {fieldErrors.email}
                    </p>
                  )}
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
                        autoComplete="new-password"
                        value={regForm.password}
                        onChange={(e) => {
                          setRegForm({ ...regForm, password: e.target.value });
                          clearFieldError('regPassword');
                        }}
                        placeholder="Min 6 chars"
                        aria-invalid={Boolean(fieldErrors.regPassword)}
                        className={`w-full px-3.5 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                          fieldErrors.regPassword
                            ? 'border-red-500 dark:border-red-400'
                            : 'border-black/10 dark:border-white/10'
                        }`}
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
                    {fieldErrors.regPassword && (
                      <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                        {fieldErrors.regPassword}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="reg-confirm" className="block text-xs font-medium mb-1">
                      {tr('confirmPassword')} *
                    </label>
                    <input
                      id="reg-confirm"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={regForm.confirmPassword}
                      onChange={(e) => {
                        setRegForm({ ...regForm, confirmPassword: e.target.value });
                        clearFieldError('regConfirm');
                      }}
                      aria-invalid={Boolean(fieldErrors.regConfirm)}
                      className={`w-full px-3.5 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                        fieldErrors.regConfirm
                          ? 'border-red-500 dark:border-red-400'
                          : 'border-black/10 dark:border-white/10'
                      }`}
                    />
                    {fieldErrors.regConfirm && (
                      <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                        {fieldErrors.regConfirm}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] px-5 rounded-full bg-[#087A50] hover:bg-[#065E3D] text-white font-semibold text-sm transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{submitting ? tr('loading') : tr('createStudentAccount')}</span>
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setFieldErrors({});
                      setMode('login');
                    }}
                    className="text-xs font-semibold text-[#087A50] dark:text-emerald-400 hover:underline"
                  >
                    {tr('haveAccount')}
                  </button>
                </div>
              </form>
            ) : mode === 'forgot' ? (
              <form noValidate onSubmit={handleForgot} className="space-y-4">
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
                  <label htmlFor="reset-email" className="block text-xs font-medium mb-1">
                    {tr('email')} *
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={resetEmail}
                    onChange={(e) => {
                      setResetEmail(e.target.value);
                      clearFieldError('resetEmail');
                    }}
                    aria-invalid={Boolean(fieldErrors.resetEmail)}
                    className={`w-full px-3.5 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                      fieldErrors.resetEmail
                        ? 'border-red-500 dark:border-red-400'
                        : 'border-black/10 dark:border-white/10'
                    }`}
                  />
                  {fieldErrors.resetEmail && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                      {fieldErrors.resetEmail}
                    </p>
                  )}
                </div>
                {resetStep === 'verify' && (
                  <>
                    <div>
                      <label htmlFor="reset-code" className="block text-xs font-medium mb-1">
                        {tr('resetCode')} *
                      </label>
                      <input
                        id="reset-code"
                        type="text"
                        value={resetCode}
                        onChange={(e) => {
                          setResetCode(e.target.value);
                          clearFieldError('resetCode');
                        }}
                        aria-invalid={Boolean(fieldErrors.resetCode)}
                        className={`w-full px-3.5 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                          fieldErrors.resetCode
                            ? 'border-red-500 dark:border-red-400'
                            : 'border-black/10 dark:border-white/10'
                        }`}
                      />
                      {fieldErrors.resetCode && (
                        <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                          {fieldErrors.resetCode}
                        </p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="reset-new-password" className="block text-xs font-medium mb-1">
                        {tr('newPassword')} *
                      </label>
                      <input
                        id="reset-new-password"
                        type="password"
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          clearFieldError('newPassword');
                        }}
                        aria-invalid={Boolean(fieldErrors.newPassword)}
                        className={`w-full px-3.5 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                          fieldErrors.newPassword
                            ? 'border-red-500 dark:border-red-400'
                            : 'border-black/10 dark:border-white/10'
                        }`}
                      />
                      {fieldErrors.newPassword && (
                        <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                          {fieldErrors.newPassword}
                        </p>
                      )}
                    </div>
                  </>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] px-4 rounded-full bg-[#1A1F1C] dark:bg-white text-white dark:text-[#1A1F1C] font-semibold text-sm disabled:opacity-60"
                >
                  {submitting ? tr('loading') : tr('submit')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFieldErrors({});
                    setMode('login');
                  }}
                  className="w-full min-h-[36px] text-xs text-[#5E6B64] hover:underline"
                >
                  {tr('backToLogin')}
                </button>
              </form>
            ) : (
              <form noValidate onSubmit={handleLogin} className="space-y-4">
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
                                  ? 'border-[#087A50] bg-[#CFFF35] text-[#202938]'
                                  : 'border-[#202938]/10 dark:border-white/10 bg-[#F7F9FC] dark:bg-[#0B1510] text-[#64716B] dark:text-[#89958E]'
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
                    {tr('usernameOrEmail')} *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#5E6B64] absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      id="login-id"
                      type="text"
                      autoComplete="username"
                      placeholder={portal === 'STUDENT' ? 'parent@anjalihouse.org' : 'admin@anjalihouse.org'}
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        clearFieldError('identifier');
                      }}
                      aria-invalid={Boolean(fieldErrors.identifier)}
                      className={`w-full pl-10 pr-3.5 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                        fieldErrors.identifier
                          ? 'border-red-500 dark:border-red-400'
                          : 'border-black/10 dark:border-white/10'
                      }`}
                    />
                  </div>
                  {fieldErrors.identifier && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                      {fieldErrors.identifier}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="login-pass" className="block text-xs font-medium">
                      {tr('password')} *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setFieldErrors({});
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
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearFieldError('password');
                      }}
                      aria-invalid={Boolean(fieldErrors.password)}
                      className={`w-full pl-10 pr-10 py-2.5 rounded-2xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm ${
                        fieldErrors.password
                          ? 'border-red-500 dark:border-red-400'
                          : 'border-black/10 dark:border-white/10'
                      }`}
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
                  {fieldErrors.password && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] px-5 rounded-full bg-[#1A1F1C] dark:bg-white text-white dark:text-[#1A1F1C] font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>{submitting ? tr('loading') : tr('login')}</span>
                </button>

                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
                  <span className="text-[11px] font-medium text-[#5E6B64] dark:text-[#9BA8A1] uppercase">{tr('orDivider')}</span>
                  <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleGoogleSignIn}
                  className="w-full min-h-[44px] px-5 rounded-full border border-black/10 dark:border-white/15 bg-white dark:bg-[#1D2722] text-[#1A1F1C] dark:text-[#F1F5F2] font-semibold text-sm transition-colors hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-60 flex items-center justify-center gap-2.5"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  <span>{tr('googleSignIn')}</span>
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
