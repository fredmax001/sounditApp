import { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ExternalLink, Download, Share, Copy, Check } from 'lucide-react';
import { toast } from 'sonner';
import { isNativeMobileApp, isPWAInstalled } from '@/lib/platform';
import { resolveDeepLink } from '@/lib/deepLinkResolver';
import { copyShareUrl } from '@/lib/nativeShare';

const DISMISS_STORAGE_KEY = 'soundit_smart_app_dismissed_at';
const SESSION_DISMISS_KEY = 'soundit_smart_app_dismissed_session';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const SUPPRESSED_ROUTE_PREFIXES = [
  '/admin',
  '/scan',
  '/validate',
  '/on-site-tools',
  '/download',
  '/unsubscribe',
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type InstalledRelatedApp = {
  platform?: string;
  url?: string;
  id?: string;
};

type BannerMode = 'open' | 'fallback_install' | 'in_app_guide';

function detectMobileContext() {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return {
      isMobile: false,
      isIOS: false,
      isAndroid: false,
      isInAppBrowser: false,
      isIOSSafari: false,
    };
  }
  const ua = navigator.userAgent || '';
  const isIOSDevice =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  const isAndroidDevice = /Android/i.test(ua);
  const isInAppBrowser =
    /MicroMessenger|Weibo|Instagram|FBAN|FBAV|Line\/|BytedanceWebview|TikTok|QQ\//i.test(ua);
  const isIOSSafari =
    isIOSDevice &&
    /WebKit/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|GSA|MicroMessenger|Instagram|FBAN|FBAV/i.test(ua);
  const isMobile =
    isIOSDevice ||
    isAndroidDevice ||
    (window.innerWidth < 768 && /Mobile/i.test(ua));

  return {
    isMobile,
    isIOS: isIOSDevice,
    isAndroid: isAndroidDevice,
    isInAppBrowser,
    isIOSSafari,
  };
}

function isDismissedPersisted(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    if (sessionStorage.getItem(SESSION_DISMISS_KEY) === '1') return true;
    const raw = localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export default function SmartAppBanner() {
  const { t } = useTranslation();
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<BannerMode>('open');
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [relatedApps, setRelatedApps] = useState<InstalledRelatedApp[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

  const mobileCtx = useMemo(() => detectMobileContext(), []);

  const currentResolved = useMemo(() => {
    if (typeof window === 'undefined') return null;
    return resolveDeepLink(window.location.href);
  }, [location.pathname, location.search, location.hash]);

  const isSuppressedRoute = useMemo(() => {
    const p = location.pathname.toLowerCase();
    return SUPPRESSED_ROUTE_PREFIXES.some((prefix) => p.startsWith(prefix));
  }, [location.pathname]);

  // Detect real browser capabilities (PWA beforeinstallprompt & Chromium getInstalledRelatedApps)
  useEffect(() => {
    if (isNativeMobileApp() || isPWAInstalled() || !mobileCtx.isMobile) return;

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setVisible(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    const nav = navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<InstalledRelatedApp[]>;
    };
    if (typeof nav.getInstalledRelatedApps === 'function') {
      nav
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps)) setRelatedApps(apps);
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [mobileCtx.isMobile]);

  // Decide when to display banner (non-blocking after initial render, never after dismissal)
  useEffect(() => {
    if (isNativeMobileApp() || isPWAInstalled() || !mobileCtx.isMobile || isSuppressedRoute) {
      setVisible(false);
      return;
    }

    const params = new URLSearchParams(location.search);
    const cameFromHandoffFallback = params.get('app_handoff') === '1';

    if (cameFromHandoffFallback) {
      // Returned from attempted native app open because native app was not installed:
      // Offer clean install fallback without auto-looping redirects
      setMode('fallback_install');
      setVisible(true);
      return;
    }

    if (isDismissedPersisted()) {
      setVisible(false);
      return;
    }

    const timer = window.setTimeout(() => {
      if (!isDismissedPersisted()) {
        setVisible(true);
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [isSuppressedRoute, location.search, mobileCtx.isMobile]);

  const handleContinueOnWeb = useCallback(() => {
    setVisible(false);
    try {
      sessionStorage.setItem(SESSION_DISMISS_KEY, '1');
      localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore private browsing storage restrictions
    }
  }, []);

  const hasInstalledWebApp = relatedApps.some((a) => a.platform === 'webapp');
  const hasInstalledAndroidApp = relatedApps.some((a) => a.platform === 'play');

  const handleOpenInApp = useCallback(() => {
    if (!currentResolved || !currentResolved.valid) {
      handleContinueOnWeb();
      return;
    }

    if (mobileCtx.isInAppBrowser) {
      // WeChat/Instagram/social WebViews block direct Universal Link / Intent jumps;
      // guide the user cleanly without triggering a broken white error page.
      setMode('in_app_guide');
      return;
    }

    if (mobileCtx.isAndroid) {
      // Chrome / Android native Intent URI opens the exact route if installed,
      // and falls back safely via S.browser_fallback_url if not installed.
      window.location.href = currentResolved.androidIntentUrl;
      return;
    }

    if (mobileCtx.isIOS) {
      // Cross-domain link to app.sounditent.com triggers Apple Universal Links when installed,
      // and 301-returns to exact sounditent.com route with ?app_handoff=1 if not installed.
      window.location.assign(currentResolved.universalTriggerUrl);
      return;
    }

    setMode('fallback_install');
  }, [currentResolved, handleContinueOnWeb, mobileCtx.isAndroid, mobileCtx.isIOS, mobileCtx.isInAppBrowser]);

  const handleInstallPwa = useCallback(async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setDeferredPrompt(null);
          setVisible(false);
          return;
        }
      } catch {
        // Fall through
      }
    }
  }, [deferredPrompt]);

  const handleCopyCurrentLink = useCallback(async () => {
    if (!currentResolved) return;
    const ok = await copyShareUrl(currentResolved.canonicalUrl);
    if (ok) {
      setCopiedLink(true);
      toast.success(t('smartApp.linkCopied', 'Link copied! Paste it in your browser.'));
      setTimeout(() => setCopiedLink(false), 2500);
    }
  }, [currentResolved, t]);

  const subtitleText = useMemo(() => {
    if (mode === 'in_app_guide') {
      return t(
        'smartApp.inAppBrowserHint',
        'Tap the menu (···) at the top corner and choose "Open in Browser" to continue in the Sound It app.'
      );
    }
    if (mode === 'fallback_install') {
      if (deferredPrompt) {
        return t(
          'smartApp.installPwaSubtitle',
          'App not detected. Install Sound It to your home screen for instant launch.'
        );
      }
      if (mobileCtx.isIOS) {
        return t(
          'smartApp.iosAddToHomeHint',
          'Tap Share below and choose "Add to Home Screen" for the full app experience.'
        );
      }
      return t(
        'smartApp.androidFallbackHint',
        'Download the Sound It app or continue right here on the web.'
      );
    }
    if (hasInstalledWebApp && !hasInstalledAndroidApp) {
      return t(
        'smartApp.pwaAvailableSubtitle',
        'Your Sound It app is ready. Open this exact page in the installed app.'
      );
    }
    return t(
      'smartApp.subtitle',
      'Get the best experience by opening this page in the Sound It app.'
    );
  }, [
    deferredPrompt,
    hasInstalledAndroidApp,
    hasInstalledWebApp,
    mobileCtx.isIOS,
    mode,
    t,
  ]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          role="dialog"
          aria-label={t('smartApp.title', 'Continue with Sound It?')}
          initial={{ opacity: 0, y: -24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -24, scale: 0.98 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-x-0 z-[75] px-3 pointer-events-none"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 10px)' }}
        >
          <div className="pointer-events-auto max-w-md mx-auto rounded-2xl bg-[#020b00]/95 backdrop-blur-md border border-[#d3da0c]/35 shadow-[0_14px_40px_rgba(0,0,0,0.55)] p-3.5 text-white">
            <div className="flex items-start gap-3">
              {/* Official Sound It Logo Badge */}
              <div className="w-11 h-11 rounded-xl bg-[#060D06] border border-[#d3da0c]/30 flex items-center justify-center shrink-0 overflow-hidden p-1.5">
                <img
                  src="/logo-dark.png"
                  alt="Sound It"
                  className="w-full h-full object-contain"
                />
              </div>

              {/* Title + Subtitle */}
              <div className="flex-1 min-w-0 pr-5">
                <h2 className="text-sm font-bold text-white leading-snug tracking-tight">
                  {t('smartApp.title', 'Continue with Sound It?')}
                </h2>
                <p className="text-xs text-[#D4DDD4] leading-relaxed mt-0.5 break-words">
                  {subtitleText}
                </p>
              </div>

              {/* Dismiss Button */}
              <button
                type="button"
                onClick={handleContinueOnWeb}
                aria-label={t('smartApp.dismiss', 'Dismiss notification')}
                className="p-1.5 -mr-1 -mt-1 rounded-full text-[#9AA89A] hover:text-white hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Action Row */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {mode === 'open' && (
                <button
                  type="button"
                  onClick={handleOpenInApp}
                  className="flex-1 min-w-[148px] py-2 px-3.5 rounded-xl bg-[#d3da0c] hover:bg-[#c3ca0a] active:scale-[0.99] text-[#020b00] font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                >
                  <span>{t('smartApp.openInApp', 'Open in Sound It')}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}

              {mode === 'fallback_install' && deferredPrompt && (
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  className="flex-1 min-w-[148px] py-2 px-3.5 rounded-xl bg-[#d3da0c] hover:bg-[#c3ca0a] active:scale-[0.99] text-[#020b00] font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('smartApp.installApp', 'Install Sound It')}</span>
                </button>
              )}

              {mode === 'fallback_install' && !deferredPrompt && mobileCtx.isAndroid && (
                <a
                  href="/download/android"
                  download
                  onClick={handleContinueOnWeb}
                  className="flex-1 min-w-[148px] py-2 px-3.5 rounded-xl bg-[#d3da0c] hover:bg-[#c3ca0a] active:scale-[0.99] text-[#020b00] font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('smartApp.downloadApp', 'Get Sound It App')}</span>
                </a>
              )}

              {mode === 'fallback_install' && !deferredPrompt && mobileCtx.isIOS && (
                <div className="flex-1 min-w-[148px] py-2 px-3 rounded-xl bg-[#d3da0c]/15 border border-[#d3da0c]/35 text-[#d3da0c] font-semibold text-[11px] flex items-center justify-center gap-1.5">
                  <Share className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t('smartApp.shareAddToHome', 'Share → Add to Home Screen')}</span>
                </div>
              )}

              {mode === 'in_app_guide' && (
                <button
                  type="button"
                  onClick={handleCopyCurrentLink}
                  className="flex-1 min-w-[148px] py-2 px-3.5 rounded-xl bg-[#d3da0c] hover:bg-[#c3ca0a] active:scale-[0.99] text-[#020b00] font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {copiedLink
                      ? t('smartApp.copied', 'Copied')
                      : t('smartApp.copyLink', 'Copy Link')}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleContinueOnWeb}
                className="py-2 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs transition-colors whitespace-nowrap"
              >
                {t('smartApp.continueOnWeb', 'Continue on Web')}
              </button>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
