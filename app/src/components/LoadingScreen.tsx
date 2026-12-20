import { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar';
import { ExternalLink } from 'lucide-react';
import {
  BottomSnowdrift,
  HolidayDecorations,
  SeasonalBadge,
  WordmarkSnowCaps,
} from './intro/HolidayDecorations';
import {
  CHRISTMAS_SPLASH_ENABLED,
  getActiveSeasonalTheme,
  isChristmasSplashEnabled,
} from '@/lib/seasonalTheme';
import { applyTheme, useThemeStore } from '@/store/themeStore';

interface IntroSettings {
  enabled?: boolean;
  logo_url?: string;
  title?: string;
  tagline?: string;
  show_ad?: boolean;
  ad_image_url?: string;
  ad_title?: string;
  ad_link_url?: string;
  ad_badge?: string;
  duration_seconds?: number;
  christmas_splash_enabled?: boolean;
}

interface LoadingScreenProps {
  settings?: IntroSettings | null;
  onFinish?: () => void;
}

export const DEFAULT_SPLASH_TAGLINE = 'YOUR GATEWAY TO ENTERTAINMENT IN CHINA.';

const BLOCKED_BRAND_PATTERN = /\b(ladida+a?|deck\s*salone)\b|com\.ladidaa\.app|ladidaa:\/\//i;

function isBlockedForeignBrand(value?: string | null): boolean {
  if (!value) return false;
  return BLOCKED_BRAND_PATTERN.test(value);
}

export function sanitizeIntroSettings(raw?: IntroSettings | null): IntroSettings {
  if (!raw || typeof raw !== 'object') return {};
  const cleaned: IntroSettings = { ...raw };

  if (isBlockedForeignBrand(cleaned.title)) {
    cleaned.title = '';
  }
  if (isBlockedForeignBrand(cleaned.tagline)) {
    cleaned.tagline = DEFAULT_SPLASH_TAGLINE;
  }
  if (isBlockedForeignBrand(cleaned.logo_url)) {
    cleaned.logo_url = '';
  }
  if (
    isBlockedForeignBrand(cleaned.ad_title) ||
    isBlockedForeignBrand(cleaned.ad_badge) ||
    isBlockedForeignBrand(cleaned.ad_link_url) ||
    isBlockedForeignBrand(cleaned.ad_image_url)
  ) {
    cleaned.show_ad = false;
    cleaned.ad_title = '';
    cleaned.ad_badge = '';
    cleaned.ad_link_url = '';
    cleaned.ad_image_url = '';
  }

  return cleaned;
}

/**
 * SCREEN 1: LUXURY EDITORIAL SPLASH SCREEN (iOS, Android & PWA)
 * - Full-bleed #060D06 obsidian canvas extending behind the translucent status bar
 * - Single frosted dark Skip pill safely below status bar inset (no status-bar holiday banners)
 * - Centered brand lockup: optional Seasonal Badge (24px above emblem), Drum Emblem, SOUND It wordmark, tagline
 * - GPU canvas bokeh particle layer tinted by date-driven seasonal accent (zero Unicode emojis)
 * - Bottom #D4E600 circular progress ring + Loading Sound It... above bottom safe area
 */
const LoadingScreen = ({ settings, onFinish }: LoadingScreenProps) => {
  const safeSettings = sanitizeIntroSettings(settings);
  const [showAdCard, setShowAdCard] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [logoSrc, setLogoSrc] = useState(() => safeSettings.logo_url || '/intro_drum.png');
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const seasonalTheme = useMemo(() => getActiveSeasonalTheme(), []);
  const christmasEnabled = useMemo(
    () =>
      isChristmasSplashEnabled(
        new Date(),
        typeof safeSettings.christmas_splash_enabled === 'boolean'
          ? { christmas_splash_enabled: safeSettings.christmas_splash_enabled }
          : { christmas_splash_enabled: CHRISTMAS_SPLASH_ENABLED }
      ),
    [safeSettings.christmas_splash_enabled]
  );
  const glowTint = christmasEnabled
    ? 'rgba(212, 230, 0, 0.20)'
    : seasonalTheme?.glowRgba || 'rgba(212, 230, 0, 0.22)';

  useEffect(() => {
    setLogoSrc(safeSettings.logo_url || '/intro_drum.png');
  }, [safeSettings.logo_url]);

  const hasAd = Boolean(safeSettings.show_ad && safeSettings.ad_image_url);
  const totalDuration = hasAd
    ? Math.max(Number(safeSettings.duration_seconds || 3.0) * 1000, 3000)
    : 1900;

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      StatusBar.setOverlaysWebView({ overlay: true }).catch(() => undefined);
      StatusBar.setStyle({ style: StatusBarStyle.Dark }).catch(() => undefined);
      StatusBar.setBackgroundColor({ color: '#060D06' }).catch(() => undefined);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          SplashScreen.hide().catch(() => undefined);
        });
      });
    }

    return () => {
      if (Capacitor.isNativePlatform()) {
        applyTheme(useThemeStore.getState().isDark);
      }
    };
  }, []);

  useEffect(() => {
    let tAd: ReturnType<typeof setTimeout> | null = null;
    if (hasAd) {
      tAd = setTimeout(() => {
        setShowAdCard(true);
      }, 1000);
    }

    const tExit = setTimeout(() => {
      setIsExiting(true);
    }, totalDuration - 300);

    const tFinish = setTimeout(() => {
      onFinishRef.current?.();
    }, totalDuration);

    return () => {
      if (tAd) clearTimeout(tAd);
      clearTimeout(tExit);
      clearTimeout(tFinish);
    };
  }, [hasAd, totalDuration]);

  const handleSkip = () => {
    if (isExiting) return;
    setIsExiting(true);
    setTimeout(() => {
      onFinishRef.current?.();
    }, 200);
  };

  const handleAdClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (safeSettings.ad_link_url) {
      if (safeSettings.ad_link_url.startsWith('http://') || safeSettings.ad_link_url.startsWith('https://')) {
        window.open(safeSettings.ad_link_url, '_blank', 'noopener,noreferrer');
      } else {
        window.location.href = safeSettings.ad_link_url;
      }
    }
    handleSkip();
  };

  const customTitle = safeSettings.title;
  const rawTagline = safeSettings.tagline?.trim();
  const tagline =
    rawTagline &&
    rawTagline.toLowerCase() !== '5 years of excellence in entertainment'
      ? rawTagline
      : DEFAULT_SPLASH_TAGLINE;

  const useChristmasBaseArtwork = christmasEnabled && !safeSettings.logo_url;

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: isExiting ? 0 : 1, scale: isExiting ? 1.015 : 1 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      onClick={handleSkip}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-between text-white select-none overflow-hidden cursor-pointer ${
        isExiting ? 'pointer-events-none' : ''
      }`}
      style={{
        backgroundColor: '#060D06',
        height: '100dvh',
      }}
    >
      {/* Full-Bleed Static Christmas Splash Artwork Base Layer (z-index: 1) */}
      {useChristmasBaseArtwork && (
        <img
          src="/images/holiday/splash_christmas_base.png"
          alt="Sound It Holiday Splash"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100dvh',
            objectFit: 'cover',
            objectPosition: 'center',
            zIndex: 1,
          }}
        />
      )}

      {/* GPU Canvas Ambient Snowfall / Bokeh Particle Overlay Layer (z-index: 10, Zero Emojis) */}
      <HolidayDecorations theme={seasonalTheme} christmasMode={christmasEnabled} />

      {/* Clean Top-Right Interactive Frosted Skip Pill Safely Below Status Bar (z-index: 50) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleSkip();
        }}
        className="fixed backdrop-blur-md active:scale-95 transition-transform cursor-pointer"
        style={{
          top: 'calc(env(safe-area-inset-top, 0px) + 12px)',
          right: '16px',
          zIndex: 50,
          backgroundColor: 'rgba(22, 24, 29, 0.78)',
          borderWidth: '1px',
          borderStyle: 'solid',
          borderColor: 'rgba(255, 255, 255, 0.14)',
          borderRadius: '999px',
          paddingLeft: '16px',
          paddingRight: '16px',
          paddingTop: '7px',
          paddingBottom: '7px',
          color: '#FFFFFF',
          fontSize: '13px',
          fontWeight: 500,
          lineHeight: 1.2,
        }}
      >
        Skip
      </button>

      {/* Subtle Ambient Glow Layer Behind Centre Lockup (standard / non-static modes) */}
      {!useChristmasBaseArtwork && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ zIndex: 2 }}>
          <div
            className="w-80 h-80 sm:w-96 sm:h-96 rounded-full"
            style={{
              background: `radial-gradient(circle, ${glowTint} 0%, rgba(212, 230, 0, 0.06) 45%, transparent 72%)`,
            }}
          />
        </div>
      )}

      {/* Centered Brand Stack (or Admin Sponsor Ad spacer when using static Christmas base) */}
      <div className="relative z-20 flex-1 flex flex-col items-center justify-center px-6 max-w-md w-full text-center">
        {!useChristmasBaseArtwork && (
          <>
            {/* Optional Date-Driven Seasonal Badge */}
            {!christmasEnabled && <SeasonalBadge theme={seasonalTheme} />}

            {/* 1. #D4E600 Vertical Djembe Drum Emblem */}
            <motion.div
              initial={{ opacity: 0, scale: 0.88, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex items-center justify-center mb-5"
            >
              <motion.div
                animate={{ scale: [1, 1.03, 1] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                className="relative inline-flex items-center justify-center"
              >
                <img
                  src={logoSrc}
                  alt="Sound It Drum Emblem"
                  onError={() => {
                    if (logoSrc !== '/intro_drum.png') {
                      setLogoSrc('/intro_drum.png');
                    }
                  }}
                  className="h-32 sm:h-36 w-auto object-contain drop-shadow-[0_0_30px_rgba(212,230,0,0.45)]"
                />
              </motion.div>
            </motion.div>

            {/* 2. #D4E600 SOUND It Wordmark */}
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center justify-center"
            >
              {customTitle ? (
                <h1 className="text-3xl sm:text-4xl font-black text-[#D4E600] tracking-wider mb-3 drop-shadow-[0_0_24px_rgba(212,230,0,0.45)]">
                  {customTitle}
                </h1>
              ) : (
                <div className="relative inline-block mb-3.5">
                  <img
                    src="/intro_sound.png"
                    alt="SOUND It"
                    className="h-12 sm:h-14 w-auto object-contain drop-shadow-[0_0_24px_rgba(212,230,0,0.45)]"
                  />
                  <WordmarkSnowCaps visible={christmasEnabled} />
                </div>
              )}
            </motion.div>

            {/* 3. Wide-Tracked Tagline */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center"
            >
              <p
                className="text-[10.5px] sm:text-xs font-extrabold uppercase text-[#D4E600] px-1 leading-relaxed text-center whitespace-nowrap"
                style={{
                  letterSpacing: '1.8px',
                  textShadow: '0 2px 12px rgba(0, 0, 0, 0.85)',
                }}
              >
                {tagline}
              </p>
            </motion.div>
          </>
        )}

        {/* Optional Sponsor / Intro Ad Banner (if enabled by Admin) */}
        <AnimatePresence>
          {hasAd && showAdCard && (
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              onClick={handleAdClick}
              className="mt-5 w-full bg-[#0D160D]/95 hover:bg-[#142014] border border-[#D4E600]/35 hover:border-[#D4E600] rounded-2xl p-3 shadow-2xl backdrop-blur-xl transition-all cursor-pointer group text-left relative overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D4E600]/15 text-[#D4E600] text-[0.625rem] font-bold uppercase tracking-wider">
                  {safeSettings.ad_badge || 'Featured Sponsor'}
                </span>
                {safeSettings.ad_link_url && (
                  <span className="text-[#9AA89A] group-hover:text-white flex items-center gap-1 text-[0.6875rem] font-medium transition-colors">
                    <span>Visit</span>
                    <ExternalLink className="w-3 h-3" />
                  </span>
                )}
              </div>
              <div className="relative w-full h-28 rounded-xl overflow-hidden mb-2 bg-black/40">
                <img
                  src={safeSettings.ad_image_url}
                  alt={safeSettings.ad_title || 'Advertisement'}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              {safeSettings.ad_title && (
                <p className="text-white text-sm font-bold line-clamp-1 group-hover:text-[#D4E600] transition-colors">
                  {safeSettings.ad_title}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom #D4E600 Progress Ring & Status Text Above Gathered Snow / Bottom Safe Area */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.25 }}
        className="flex flex-col items-center gap-3 z-30 pointer-events-none"
        style={{
          paddingBottom: christmasEnabled
            ? 'calc(env(safe-area-inset-bottom, 0px) + 52px)'
            : 'calc(env(safe-area-inset-bottom, 0px) + 28px)',
        }}
      >
        <div className="relative flex items-center justify-center">
          <div
            className="w-8 h-8 rounded-full border-[2.5px] border-[#D4E600]/20 border-t-[#D4E600] animate-spin"
            style={{
              animationDuration: '0.85s',
              boxShadow: '0 0 14px rgba(212, 230, 0, 0.22)',
            }}
          />
        </div>
        <p
          className="m-0 whitespace-nowrap font-medium tracking-wider"
          style={{ color: '#9AA89A', fontSize: '13px' }}
        >
          Loading Sound It...
        </p>
      </motion.div>

      {/* Dynamic Snowbank only when not using the pre-composed Christmas static base artwork */}
      <BottomSnowdrift visible={christmasEnabled && !useChristmasBaseArtwork} />
    </motion.div>
  );
};

export default LoadingScreen;
