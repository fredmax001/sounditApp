import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, X, ArrowRight, Clock } from 'lucide-react';
import { API_BASE_URL } from '@/config/api';
import { useAuthStore } from '@/store/authStore';
import { useAppDefaults } from '@/hooks/useAppDefaults';
import {
  SURVEY_LOCAL_COMPLETED_KEY,
  SURVEY_LOCAL_DISMISSED_KEY,
} from '@/data/survey2026';

interface SurveyConfigResponse {
  enabled?: boolean;
  popup_enabled?: boolean;
  popup_audience?: 'all' | 'attendees' | 'logged_in';
  popup_delay_seconds?: number;
  already_submitted?: boolean;
  is_attendee?: boolean;
}

const DISMISS_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000; // 3 days for "Remind me later"
const NEVER_SHOW_VALUE = 'never';

const EXCLUDED_PREFIXES = [
  '/survey',
  '/2026-experience',
  '/admin',
  '/onboarding',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/checkout',
  '/scan',
  '/on-site-tools',
  '/validate',
];

const SurveyPromptModal = () => {
  const { t } = useAppDefaults();
  const location = useLocation();
  const navigate = useNavigate();
  const { session, isAuthenticated, isAdmin } = useAuthStore();

  const [visible, setVisible] = useState(false);

  const isExcludedRoute = EXCLUDED_PREFIXES.some((p) => location.pathname.startsWith(p));

  useEffect(() => {
    if (isExcludedRoute || isAdmin()) {
      setVisible(false);
      return;
    }

    try {
      if (localStorage.getItem(SURVEY_LOCAL_COMPLETED_KEY) === 'true') return;
      const dismissed = localStorage.getItem(SURVEY_LOCAL_DISMISSED_KEY);
      if (dismissed === NEVER_SHOW_VALUE) return;
      if (dismissed) {
        const ts = Number(dismissed);
        if (Number.isFinite(ts) && Date.now() - ts < DISMISS_COOLDOWN_MS) return;
      }
    } catch {
      // ignore storage access issues
    }

    let cancelled = false;
    let timerId: number | undefined;

    const headers: Record<string, string> = {};
    if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

    fetch(`${API_BASE_URL}/survey/2026/config`, { headers, credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg: SurveyConfigResponse | null) => {
        if (cancelled || !cfg) return;
        if (!cfg.enabled || !cfg.popup_enabled || cfg.already_submitted) return;
        if (cfg.popup_audience === 'logged_in' && !isAuthenticated) return;
        if (cfg.popup_audience === 'attendees' && !cfg.is_attendee) return;

        const delayMs = Math.max(2000, Number(cfg.popup_delay_seconds ?? 6) * 1000);
        timerId = window.setTimeout(() => {
          if (!cancelled) setVisible(true);
        }, delayMs);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (timerId) window.clearTimeout(timerId);
    };
  }, [isExcludedRoute, isAdmin, isAuthenticated, session?.access_token, location.pathname]);

  const handleLater = () => {
    try {
      localStorage.setItem(SURVEY_LOCAL_DISMISSED_KEY, String(Date.now()));
    } catch {
      // ignore
    }
    setVisible(false);
  };

  const handleNever = () => {
    try {
      localStorage.setItem(SURVEY_LOCAL_DISMISSED_KEY, NEVER_SHOW_VALUE);
    } catch {
      // ignore
    }
    setVisible(false);
  };

  const handleTakeSurvey = () => {
    setVisible(false);
    navigate('/survey?src=popup');
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          data-modal-open="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', damping: 24, stiffness: 280 }}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#111111] border border-black/10 dark:border-white/15 shadow-2xl overflow-hidden text-[#020b00] dark:text-white"
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-[#d3da0c] via-[#bbc10b] to-[#FF2D8F]" />
            <div className="p-6">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#d3da0c]/20 text-[#233818] dark:text-[#d3da0c] text-xs font-bold uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5" />
                  {t('survey.brandHeader', 'SOUND IT EVENTS')}
                </div>
                <button
                  type="button"
                  onClick={handleLater}
                  aria-label={t('common.close', 'Close')}
                  className="p-1.5 rounded-lg text-gray-500 hover:text-black dark:text-gray-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <h2 className="text-xl sm:text-2xl font-display font-bold leading-tight mb-2">
                {t('survey.mainTitle', 'THE 2026 EXPERIENCE – YOUR VOICE, OUR FUTURE')}
              </h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed mb-4">
                {t(
                  'survey.popupBody',
                  'Help us make 2027 even better! Share your thoughts from R&B & Slow Sessions, Beatz of Afrika, and Sound It Party.'
                )}
              </p>

              <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-5">
                <Clock className="w-3.5 h-3.5 text-[#233818] dark:text-[#d3da0c]" />
                <span>{t('survey.popupDuration', 'Takes 3–5 minutes · Shapes 2027 events & artist lineups')}</span>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleTakeSurvey}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#d3da0c] hover:bg-[#bbc10b] text-black font-bold text-sm transition-colors shadow-sm"
                >
                  <span>{t('survey.popupCta', 'Share My 2026 Feedback')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleLater}
                    className="px-3 py-2.5 rounded-xl border border-black/10 dark:border-white/10 text-xs font-medium text-gray-700 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                  >
                    {t('survey.popupLater', 'Remind Me Later')}
                  </button>
                  <button
                    type="button"
                    onClick={handleNever}
                    className="px-3 py-2.5 rounded-xl border border-black/10 dark:border-white/10 text-xs font-medium text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                  >
                    {t('survey.popupNoThanks', "Don't Show Again")}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SurveyPromptModal;
