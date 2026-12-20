export type SeasonalThemeId = 'christmas' | 'nye' | 'spring_festival' | 'halloween' | 'summer';

export interface SeasonalTheme {
  id: SeasonalThemeId;
  label: string;
  accentColor: string;
  particleColor: string;
  secondaryGlowColor?: string;
  glowRgba: string;
  secondaryGlowRgba?: string;
  borderRgba: string;
}

export const DEFAULT_SPLASH_ACCENT = '#D4E600';

/**
 * December holiday window for the Christmas / Winter Holiday splash edition.
 * Can also be overridden via remote config (`christmas_splash_enabled`) or `?holiday=`.
 */
export const CHRISTMAS_SPLASH_WINDOW = {
  startMonthDay: 1201,
  endMonthDay: 1226,
} as const;

export interface ChristmasSplashConfig {
  christmas_splash_enabled?: boolean | null;
}

export function isChristmasSplashEnabled(
  date: Date = new Date(),
  remoteConfig?: ChristmasSplashConfig | null,
  override?: string | null
): boolean {
  let explicit = override?.trim().toLowerCase() || '';
  if (!explicit && typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('holiday');
    if (param) explicit = param.trim().toLowerCase();
  }

  if (explicit === 'none' || explicit === 'off' || explicit === 'standard') return false;
  if (explicit === 'christmas') return true;
  if (explicit && explicit in SEASONAL_THEMES) return false;

  if (typeof remoteConfig?.christmas_splash_enabled === 'boolean') {
    return remoteConfig.christmas_splash_enabled;
  }

  const md = (date.getMonth() + 1) * 100 + date.getDate();
  return md >= CHRISTMAS_SPLASH_WINDOW.startMonthDay && md <= CHRISTMAS_SPLASH_WINDOW.endMonthDay;
}

export const CHRISTMAS_SPLASH_ENABLED = isChristmasSplashEnabled();

const SEASONAL_THEMES: Record<SeasonalThemeId, SeasonalTheme> = {
  christmas: {
    id: 'christmas',
    label: 'MERRY CHRISTMAS • HOLIDAY EDITION',
    accentColor: '#D4E600',
    particleColor: '#FFFFFF',
    glowRgba: 'rgba(212, 230, 0, 0.24)',
    borderRgba: 'rgba(212, 230, 0, 0.45)',
  },
  nye: {
    id: 'nye',
    label: "NEW YEAR'S EVE • COUNTDOWN EDITION",
    accentColor: '#D4E600',
    particleColor: '#D4E600',
    glowRgba: 'rgba(212, 230, 0, 0.24)',
    borderRgba: 'rgba(212, 230, 0, 0.45)',
  },
  spring_festival: {
    id: 'spring_festival',
    label: 'SPRING FESTIVAL • CELEBRATION EDITION',
    accentColor: '#F59E0B',
    particleColor: '#F59E0B',
    secondaryGlowColor: '#E11D48',
    glowRgba: 'rgba(245, 158, 11, 0.22)',
    secondaryGlowRgba: 'rgba(225, 29, 72, 0.16)',
    borderRgba: 'rgba(245, 158, 11, 0.48)',
  },
  halloween: {
    id: 'halloween',
    label: 'AFTER DARK • HALLOWEEN EDITION',
    accentColor: '#A855F7',
    particleColor: '#A855F7',
    glowRgba: 'rgba(168, 85, 247, 0.22)',
    borderRgba: 'rgba(168, 85, 247, 0.45)',
  },
  summer: {
    id: 'summer',
    label: 'SUMMER SESSIONS • FESTIVAL SEASON',
    accentColor: '#D4E600',
    particleColor: '#D4E600',
    glowRgba: 'rgba(212, 230, 0, 0.22)',
    borderRgba: 'rgba(212, 230, 0, 0.45)',
  },
};

// Explicit fallback lunar CNY celebration windows (Eve -4d through Day 10)
const CNY_RANGES: Record<number, [number, number, number, number]> = {
  2025: [1, 24, 2, 7],
  2026: [2, 12, 2, 26],
  2027: [2, 1, 2, 15],
  2028: [1, 21, 2, 4],
  2029: [2, 8, 2, 22],
  2030: [1, 29, 2, 12],
};

function isInChineseNewYearWindow(date: Date): boolean {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-chinese', {
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(date);
    const lMonthRaw = parts.find((p) => p.type === 'month')?.value || '';
    const lDay = Number(parts.find((p) => p.type === 'day')?.value || 0);
    const lMonth = parseInt(lMonthRaw, 10);
    if (!Number.isNaN(lMonth) && lDay > 0) {
      if (lMonth === 1 && lDay <= 10) return true;
      if (lMonth === 12 && lDay >= 26) return true;
      return false;
    }
  } catch {
    // Fall back to precomputed table when Chinese calendar ICU locale is unavailable
  }

  const y = date.getFullYear();
  const range = CNY_RANGES[y];
  if (!range) return false;
  const [m1, d1, m2, d2] = range;
  const md = (date.getMonth() + 1) * 100 + date.getDate();
  return md >= m1 * 100 + d1 && md <= m2 * 100 + d2;
}

/**
 * Resolves the luxury seasonal splash theme based on the active date (or explicit override).
 * Returns null outside holiday/festival windows for a clean default Sound It splash screen.
 */
export function getActiveSeasonalTheme(
  date: Date = new Date(),
  override?: string | null
): SeasonalTheme | null {
  let explicit = override?.trim().toLowerCase() || '';
  if (!explicit && typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('holiday');
    if (param) explicit = param.trim().toLowerCase();
  }

  if (explicit === 'none' || explicit === 'off' || explicit === 'standard') return null;
  if (explicit === 'cny') explicit = 'spring_festival';
  if (explicit === 'newyear') explicit = 'nye';
  if (explicit && explicit in SEASONAL_THEMES) {
    return SEASONAL_THEMES[explicit as SeasonalThemeId];
  }

  const month = date.getMonth() + 1; // 1..12
  const day = date.getDate();
  const md = month * 100 + day;

  // 1. Christmas: Dec 1 – Dec 26
  if (md >= CHRISTMAS_SPLASH_WINDOW.startMonthDay && md <= CHRISTMAS_SPLASH_WINDOW.endMonthDay) {
    return SEASONAL_THEMES.christmas;
  }

  // 2. New Year's Eve: Dec 27 – Jan 3
  if (md >= 1227 || md <= 103) {
    return SEASONAL_THEMES.nye;
  }

  // 3. Chinese New Year / Spring Festival (dynamic lunar range)
  if (isInChineseNewYearWindow(date)) {
    return SEASONAL_THEMES.spring_festival;
  }

  // 4. Halloween: Oct 20 – Nov 2
  if (md >= 1020 && md <= 1102) {
    return SEASONAL_THEMES.halloween;
  }

  // 5. Summer Festival Season: Jun 1 – Aug 31
  if (month >= 6 && month <= 8) {
    return SEASONAL_THEMES.summer;
  }

  return null;
}
