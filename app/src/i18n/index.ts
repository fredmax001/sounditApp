import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

// Keep ONLY English in the entry bundle (~426KB raw / ~60KB gzip).
// French and Simplified Chinese are code-split into separate Vite chunks and
// loaded on demand so mobile browsers / WeChat / Instagram never download unused locales.
import en from './locales/en.json';

const SUPPORTED_SHORT_LANGS = new Set(['en', 'fr', 'zh']);

export const normalizeSupportedLanguage = (lng?: string | null): 'en' | 'fr' | 'zh' => {
  const base = (lng || '').trim().toLowerCase().split(/[-_]/)[0];
  if (base === 'zh') return 'zh';
  if (base === 'fr') return 'fr';
  return 'en';
};

const localeLoaders: Record<'fr' | 'zh', () => Promise<{ default: Record<string, unknown> }>> = {
  fr: () => import('./locales/fr.json'),
  zh: () => import('./locales/zh.json'),
};

const pendingLoads: Partial<Record<'fr' | 'zh', Promise<void>>> = {};

export async function ensureLanguageLoaded(rawLng?: string | null): Promise<'en' | 'fr' | 'zh'> {
  const lng = normalizeSupportedLanguage(rawLng);
  if (lng === 'en' || i18n.hasResourceBundle(lng, 'translation')) {
    return lng;
  }

  let loader = pendingLoads[lng];
  if (!loader) {
    loader = localeLoaders[lng]()
      .then((mod) => {
        i18n.addResourceBundle(lng, 'translation', mod.default, true, true);
      })
      .finally(() => {
        delete pendingLoads[lng];
      });
    pendingLoads[lng] = loader;
  }

  await loader;
  return lng;
}

export async function changeAppLanguage(rawLng?: string | null): Promise<'en' | 'fr' | 'zh'> {
  const lng = await ensureLanguageLoaded(rawLng);
  await i18n.changeLanguage(lng);
  return lng;
}

// Normalize any previously persisted regional code (e.g. "zh-CN", "en-US") so i18next
// loads cleanly on all browsers, WeChat webviews, and Capacitor mobile shells.
if (typeof window !== 'undefined') {
  try {
    const storedLng = window.localStorage.getItem('i18nextLng');
    if (storedLng && !SUPPORTED_SHORT_LANGS.has(storedLng)) {
      window.localStorage.setItem('i18nextLng', normalizeSupportedLanguage(storedLng));
    }
  } catch {
    // ignore storage errors
  }
}

const applyDirection = (lng: string) => {
  if (typeof document === 'undefined') return;
  document.documentElement.dir = lng === 'ar' ? 'rtl' : 'ltr';
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
    },
    partialBundledLanguages: true,
    supportedLngs: ['en', 'fr', 'zh'],
    load: 'languageOnly',
    nonExplicitSupportedLngs: true,
    fallbackLng: 'en',
    returnEmptyString: false,
    returnNull: false,
    debug: import.meta.env.DEV,
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ['localStorage', 'navigator', 'htmlTag'],
      caches: ['localStorage'],
      convertDetectedLanguage: (lng: string) => normalizeSupportedLanguage(lng),
    },
  });

const initialLng = normalizeSupportedLanguage(i18n.resolvedLanguage || i18n.language);
applyDirection(initialLng);

i18n.on('languageChanged', (lng) => {
  const norm = normalizeSupportedLanguage(lng);
  applyDirection(norm);
  if (norm !== 'en' && !i18n.hasResourceBundle(norm, 'translation')) {
    void ensureLanguageLoaded(norm).then(() => {
      if (normalizeSupportedLanguage(i18n.language) === norm) {
        i18n.emit('loaded', { [norm]: true });
      }
    });
  }
});

/**
 * Resolves and preloads the initial user locale chunk ONLY if not English.
 * Returns null synchronously for 'en' so English boots with zero extra network/task wait.
 */
export function preloadInitialLocale(): Promise<'en' | 'fr' | 'zh'> | null {
  if (initialLng === 'en' || i18n.hasResourceBundle(initialLng, 'translation')) {
    return null;
  }
  return ensureLanguageLoaded(initialLng);
}

export default i18n;
