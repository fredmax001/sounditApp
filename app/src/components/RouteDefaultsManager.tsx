import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { applyTheme, getSystemTheme, useThemeStore } from '@/store/themeStore';
import { useAnalytics } from '@/hooks/useAnalytics';

/**
 * Router-level defaults guard mounted inside <Router> in App.tsx.
 * Ensures every route — including standalone pages or newly added pages —
 * automatically receives:
 *   1. Persisted Light/Dark/System theme classes and meta theme-color
 *   2. Active i18n document lang & dir attributes
 *   3. Unified route analytics tracking
 */
const RouteDefaultsManager = () => {
  const location = useLocation();
  const { i18n } = useTranslation();
  const theme = useThemeStore((state) => state.theme);

  useAnalytics();

  // Keep active theme synchronized on every route transition
  useEffect(() => {
    const resolvedDark = theme === 'dark' || (theme === 'system' && getSystemTheme());
    applyTheme(resolvedDark);
  }, [theme, location.pathname]);

  // Keep <html lang> and text direction synchronized with active language
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const shortLang = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];
    const htmlLang = shortLang === 'zh' ? 'zh-CN' : shortLang;
    document.documentElement.lang = htmlLang;
    document.documentElement.dir = shortLang === 'ar' ? 'rtl' : 'ltr';
  }, [i18n.language, i18n.resolvedLanguage, location.pathname]);

  return null;
};

export default RouteDefaultsManager;
