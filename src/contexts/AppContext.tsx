import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Language, RolePermissions, UserRole } from '../../shared/domain';
import { ROLE_PERMISSION_MATRIX } from '../../shared/domain';

export interface SessionUser {
  id: string;
  shop_id: string;
  shop_name: string;
  display_name: string;
  email: string;
  role: UserRole;
  language: Language;
  is_demo: boolean;
  permissions: RolePermissions;
}

interface AppContextValue {
  lang: Language;
  setLang: (next: Language) => void;
  toggleLang: () => void;
  user: SessionUser | null;
  loadingSession: boolean;
  refreshSession: () => Promise<void>;
  enterDemoRole: (persona: 'user' | 'admin' | 'staff') => Promise<SessionUser | null>;
  logout: () => Promise<void>;
  liveMessage: string;
  announce: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const LANG_STORAGE_KEY = 'dokaansathi_lang';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'bn' || saved === 'en') return saved;
    } catch {
      // ignore storage failure
    }
    return 'bn';
  });
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [liveMessage, setLiveMessage] = useState('');

  const announce = useCallback((msg: string) => {
    setLiveMessage(msg);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const setLang = useCallback(
    (next: Language) => {
      setLangState(next);
      if (user) {
        fetch('/api/auth?action=language', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ language: next }),
        }).catch(() => {});
      }
    },
    [user]
  );

  const toggleLang = useCallback(() => {
    setLang(lang === 'bn' ? 'en' : 'bn');
  }, [lang, setLang]);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth?action=me', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          setUser({
            ...data.user,
            permissions: ROLE_PERMISSION_MATRIX[data.user.role as UserRole] ?? ROLE_PERMISSION_MATRIX.viewer,
          });
          // Preserve user's explicit local language choice if stored, otherwise use server language
          try {
            const localSaved = localStorage.getItem(LANG_STORAGE_KEY);
            if (!localSaved && (data.user.language === 'bn' || data.user.language === 'en')) {
              setLangState(data.user.language);
            }
          } catch {
            // ignore
          }
        } else {
          setUser(null);
        }
      }
    } catch {
      // keep anonymous
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const enterDemoRole = useCallback(
    async (persona: 'user' | 'admin' | 'staff'): Promise<SessionUser | null> => {
      try {
        const res = await fetch('/api/auth?action=demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ persona }),
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (data.user) {
          const nextUser: SessionUser = {
            ...data.user,
            permissions: ROLE_PERMISSION_MATRIX[data.user.role as UserRole] ?? ROLE_PERMISSION_MATRIX.viewer,
          };
          setUser(nextUser);
          return nextUser;
        }
      } catch {
        // ignore
      }
      return null;
    },
    []
  );

  const logout = useCallback(async () => {
    await fetch('/api/auth?action=logout', {
      method: 'POST',
      credentials: 'include',
    }).catch(() => {});
    setUser(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        user,
        loadingSession,
        refreshSession,
        enterDemoRole,
        logout,
        liveMessage,
        announce,
      }}
    >
      <div className="sr-only" aria-live="polite" role="status">
        {liveMessage}
      </div>
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
