import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import type { AuthUser, Language, ThemeMode } from '../types';
import { apiRequest, getAuthToken, setAuthToken } from '../utils/api';
import { t, type TranslationKey } from '../i18n/translations';
import { auth, clearWorkspaceAccessToken, googleProvider } from '../firebase';
import { syncUserProfileToFirestore } from '../services/firestoreSync';

interface AppContextValue {
  lang: Language;
  setLang: (l: Language) => void;
  toggleLang: () => void;
  tr: (key: TranslationKey) => string;
  theme: ThemeMode;
  setTheme: (m: ThemeMode) => void;
  toggleTheme: () => void;
  user: AuthUser | null;
  firebaseUser: FirebaseUser | null;
  firebaseAuthReady: boolean;
  needsAdminSetup: boolean;
  adminEmailHint: string;
  loadingAuth: boolean;
  login: (identifier: string, password: string, portal?: 'STAFF_ADMIN' | 'STUDENT') => Promise<void>;
  loginWithGoogle: (portal?: 'STAFF_ADMIN' | 'STUDENT') => Promise<void>;
  register: (payload: {
    full_name: string;
    full_name_km?: string;
    username: string;
    email: string;
    phone?: string;
    password: string;
  }) => Promise<void>;
  claimAdmin: (password: string, teacherPassword?: string) => Promise<void>;
  logout: () => void;
  refreshBootstrapStatus: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Khmer is the runtime default unless explicitly switched by the user
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('anjali_lang');
      return saved === 'en' ? 'en' : 'km';
    } catch {
      return 'km';
    }
  });

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('anjali_theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [user, setUser] = useState<AuthUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [adminEmailHint, setAdminEmailHint] = useState('admin@anjalihouse.org');
  const [loadingAuth, setLoadingAuth] = useState(true);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('anjali_theme', theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang === 'km' ? 'km' : 'en';
    try {
      localStorage.setItem('anjali_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setFirebaseAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const refreshBootstrapStatus = useCallback(async () => {
    try {
      const token = getAuthToken();
      const [bootRes, meRes] = await Promise.all([
        apiRequest<{ success: boolean; needsAdminSetup: boolean; adminEmail: string }>('/auth/bootstrap-status'),
        token
          ? apiRequest<{ success: boolean; user: AuthUser }>('/auth/me').catch(() => {
              setAuthToken(null);
              return null;
            })
          : Promise.resolve(null),
      ]);
      setNeedsAdminSetup(bootRes.needsAdminSetup);
      setAdminEmailHint(bootRes.adminEmail || 'admin@anjalihouse.org');
      if (meRes?.user) {
        setUser(meRes.user);
      }
    } catch {
      // ignore
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    refreshBootstrapStatus();
  }, [refreshBootstrapStatus]);

  const login = async (identifier: string, password: string, portal?: 'STAFF_ADMIN' | 'STUDENT') => {
    const res = await apiRequest<{ success: boolean; token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, ...(portal ? { portal } : {}) }),
    });
    setAuthToken(res.token);
    setUser(res.user);
  };

  const loginWithGoogle = async (portal?: 'STAFF_ADMIN' | 'STUDENT') => {
    const cred = await signInWithPopup(auth, googleProvider);
    const idToken = await cred.user.getIdToken();
    try {
      const res = await apiRequest<{ success: boolean; token: string; user: AuthUser }>('/auth/firebase', {
        method: 'POST',
        body: JSON.stringify({ idToken, ...(portal ? { portal } : {}) }),
      });
      await syncUserProfileToFirestore({
        displayName: res.user.full_name,
        displayNameKm: res.user.full_name_km,
        preferredLang: lang,
        phone: res.user.phone,
      }).catch(() => undefined);
      setAuthToken(res.token);
      setUser(res.user);
    } catch (err) {
      await signOut(auth).catch(() => undefined);
      throw err;
    }
  };

  const register = async (payload: {
    full_name: string;
    full_name_km?: string;
    username: string;
    email: string;
    phone?: string;
    password: string;
  }) => {
    const res = await apiRequest<{ success: boolean; token: string; user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    setUser(res.user);
  };

  const claimAdmin = async (password: string, teacherPassword?: string) => {
    const res = await apiRequest<{ success: boolean; token: string; user: AuthUser }>('/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify({ password, ...(teacherPassword ? { teacherPassword } : {}) }),
    });
    setAuthToken(res.token);
    setUser(res.user);
    setNeedsAdminSetup(false);
  };

  const logout = () => {
    clearWorkspaceAccessToken();
    setAuthToken(null);
    setUser(null);
    void signOut(auth).catch(() => undefined);
  };

  const tr = useCallback((key: TranslationKey) => t(lang, key), [lang]);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang: setLangState,
        toggleLang: () => setLangState((prev) => (prev === 'en' ? 'km' : 'en')),
        tr,
        theme,
        setTheme: setThemeState,
        toggleTheme: () => setThemeState((prev) => (prev === 'light' ? 'dark' : 'light')),
        user,
        firebaseUser,
        firebaseAuthReady,
        needsAdminSetup,
        adminEmailHint,
        loadingAuth,
        login,
        loginWithGoogle,
        register,
        claimAdmin,
        logout,
        refreshBootstrapStatus,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
