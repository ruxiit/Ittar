'use client';

import React, { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from 'react';
import { dictionaries, type Dictionary, type Lang } from './dictionaries';

const STORAGE_KEY = 'ittar_lang';
const LANG_EVENT = 'ittar-lang-change';

interface LanguageContextValue {
  lang: Lang;
  dir: 'rtl' | 'ltr';
  setLang: (next: Lang) => void;
  t: Dictionary;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function isValidLang(value: string | null): value is Lang {
  return value === 'ar' || value === 'fr' || value === 'en';
}

function subscribe(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEY) callback();
  };
  const handleCustom = () => callback();
  window.addEventListener('storage', handleStorage);
  window.addEventListener(LANG_EVENT, handleCustom);
  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(LANG_EVENT, handleCustom);
  };
}

function getSnapshot(): Lang {
  if (typeof window === 'undefined') return 'ar';
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isValidLang(stored) ? stored : 'ar';
  } catch {
    return 'ar';
  }
}

function getServerSnapshot(): Lang {
  return 'ar';
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const lang = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const dir: 'rtl' | 'ltr' = lang === 'ar' ? 'rtl' : 'ltr';

  const setLang = useCallback((next: Lang) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    window.dispatchEvent(new Event(LANG_EVENT));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dir = dir;
    root.lang = lang;
    root.dataset.lang = lang;
  }, [dir, lang]);

  const value: LanguageContextValue = {
    lang,
    dir,
    setLang,
    t: dictionaries[lang],
  };

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
