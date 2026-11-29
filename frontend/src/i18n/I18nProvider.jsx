import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import en from './en.js';
import te from './te.js';
import { setFormatLocale } from '../utils/format';

const DICTIONARIES = { en, te };
const STORAGE_KEY = 'cwm_language';
const I18nContext = createContext(null);

function readStoredLanguage() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'te' || stored === 'en' ? stored : 'en';
  } catch {
    return 'en';
  }
}

/** Replaces {name} placeholders with values. */
function interpolate(text, vars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, key) => (vars[key] !== undefined ? String(vars[key]) : m));
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(readStoredLanguage);

  useEffect(() => {
    document.documentElement.lang = lang === 'te' ? 'te' : 'en';
    setFormatLocale(lang);
  }, [lang]);
  setFormatLocale(lang);

  const setLang = useCallback((next) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* private mode: keep it for this visit only */
    }
  }, []);

  const t = useCallback(
    (key, vars) => {
      const text = DICTIONARIES[lang][key] ?? DICTIONARIES.en[key] ?? key;
      return interpolate(text, vars);
    },
    [lang]
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
