import { useTranslation } from 'react-i18next';
import { useThemeStore } from '@/store/themeStore';

/**
 * Unified defaults hook for all Sound It pages.
 * Guarantees reactive i18n (`t`, `i18n`, `language`) and theme (`isDark`, `theme`, `setTheme`, `toggleTheme`)
 * in a single import so new pages automatically support Light/Dark mode and multi-language switching.
 */
export function useAppDefaults() {
  const { t, i18n } = useTranslation();
  const { theme, isDark, setTheme, toggleTheme } = useThemeStore();
  const language = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];

  return {
    t,
    i18n,
    language,
    theme,
    isDark,
    setTheme,
    toggleTheme,
  };
}

export default useAppDefaults;
