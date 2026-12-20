import { useEffect, useRef, useState } from 'react';
import { ArrowDown, Loader2 } from 'lucide-react';
import { useAppDefaults } from '@/hooks/useAppDefaults';
import { queryCache } from '@/lib/queryCache';

export const SKIP_SPLASH_ONCE_KEY = 'soundit_skip_splash';
const LAST_REFRESHED_KEY = 'soundit_last_refreshed_at';

const TRIGGER_THRESHOLD_PX = 64;
const MAX_PULL_PX = 96;

function isInsideScrollableChild(target: EventTarget | null): boolean {
  let node = target as HTMLElement | null;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.dataset?.noPullRefresh === 'true') return true;
    const tag = node.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;

    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const overflowX = style.overflowX;
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollTop > 2) {
      return true;
    }
    if ((overflowX === 'auto' || overflowX === 'scroll') && node.scrollWidth > node.clientWidth + 2) {
      // Do not capture horizontal carousels when user may be swiping
      if (node.scrollLeft > 0) return true;
    }
    node = node.parentElement;
  }
  return false;
}

function getDocumentScrollTop(): number {
  return Math.max(
    window.scrollY || 0,
    document.documentElement?.scrollTop || 0,
    document.body?.scrollTop || 0
  );
}

/**
 * Global native-like Pull-to-Refresh gesture for iOS, Android, and Mobile Web/PWA.
 * Activates only when touching from the very top of the page (scrollTop <= 2)
 * outside modals/scrollable inner panes, then clears caches & reloads smoothly.
 */
const PullToRefreshManager = () => {
  const { t } = useAppDefaults();
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>(() => {
    try {
      const ts = Number(sessionStorage.getItem(LAST_REFRESHED_KEY) || 0);
      if (ts > 0) {
        return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      }
    } catch {
      // ignore storage errors
    }
    return '';
  });

  const armedRef = useRef(false);
  const pullingRef = useRef(false);
  const startYRef = useRef(0);
  const startXRef = useRef(0);
  const pullPxRef = useRef(0);
  const thresholdVibratedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isTouchCapable = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (!isTouchCapable) return;

    const reset = () => {
      armedRef.current = false;
      pullingRef.current = false;
      pullPxRef.current = 0;
      thresholdVibratedRef.current = false;
      setPullPx(0);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (refreshing || e.touches.length !== 1) {
        reset();
        return;
      }
      if (getDocumentScrollTop() > 2) {
        reset();
        return;
      }
      if (
        document.body.classList.contains('modal-open') ||
        Boolean(document.querySelector('[data-modal-open="true"], [role="dialog"][aria-modal="true"]'))
      ) {
        reset();
        return;
      }
      if (isInsideScrollableChild(e.target)) {
        reset();
        return;
      }

      armedRef.current = true;
      pullingRef.current = false;
      thresholdVibratedRef.current = false;
      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!armedRef.current || refreshing || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dy = touch.clientY - startYRef.current;
      const dx = touch.clientX - startXRef.current;

      if (!pullingRef.current) {
        if (dy < -4 || Math.abs(dx) > Math.max(16, Math.abs(dy))) {
          reset();
          return;
        }
        if (dy > 12 && getDocumentScrollTop() <= 2) {
          pullingRef.current = true;
        } else {
          return;
        }
      }

      if (dy <= 0) {
        pullPxRef.current = 0;
        setPullPx(0);
        return;
      }

      const damped = Math.min(MAX_PULL_PX, Math.pow(Math.max(0, dy - 12), 0.82) * 1.45);
      pullPxRef.current = damped;
      setPullPx(damped);

      if (damped >= TRIGGER_THRESHOLD_PX && !thresholdVibratedRef.current) {
        thresholdVibratedRef.current = true;
        try {
          navigator.vibrate?.(12);
        } catch {
          // ignore
        }
      }
    };

    const onTouchEnd = () => {
      if (!armedRef.current) return;
      const finalPull = pullPxRef.current;
      armedRef.current = false;
      pullingRef.current = false;

      if (finalPull >= TRIGGER_THRESHOLD_PX && !refreshing) {
        setRefreshing(true);
        setPullPx(TRIGGER_THRESHOLD_PX);
        try {
          queryCache.clear();
          window.dispatchEvent(new Event('notifications-updated'));
          sessionStorage.setItem(SKIP_SPLASH_ONCE_KEY, '1');
          const nowTs = Date.now();
          sessionStorage.setItem(LAST_REFRESHED_KEY, String(nowTs));
          setLastUpdatedLabel(new Date(nowTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        } catch {
          // ignore storage errors
        }
        window.setTimeout(() => {
          window.location.reload();
        }, 220);
      } else {
        reset();
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', reset, { passive: true });

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', reset);
    };
  }, [refreshing]);

  if (pullPx <= 4 && !refreshing) return null;

  const ready = refreshing || pullPx >= TRIGGER_THRESHOLD_PX;
  const translateY = refreshing ? 56 : Math.max(8, pullPx);
  const progress = Math.min(1, pullPx / TRIGGER_THRESHOLD_PX);

  return (
    <div
      aria-live="polite"
      className="fixed left-0 right-0 top-[env(safe-area-inset-top,0px)] z-[120] flex justify-center pointer-events-none"
      style={{
        transform: `translateY(${translateY}px)`,
        opacity: refreshing ? 1 : Math.min(1, progress * 1.15),
        transition: pullingRef.current ? 'none' : 'transform 200ms ease, opacity 200ms ease',
      }}
    >
      <div
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border shadow-lg backdrop-blur-md text-xs font-semibold ${
          ready
            ? 'bg-[#d3da0c] text-black border-[#d3da0c]'
            : 'bg-white/95 dark:bg-[#0D160D]/95 text-[#020b00] dark:text-white border-black/10 dark:border-white/15'
        }`}
      >
        {refreshing ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{t('common.refreshing', 'Refreshing...')}</span>
          </>
        ) : (
          <>
            <ArrowDown
              className="w-4 h-4 transition-transform duration-150"
              style={{ transform: ready ? 'rotate(180deg)' : 'rotate(0deg)' }}
            />
            <span>
              {ready
                ? t('common.releaseToRefresh', 'Release to refresh')
                : t('common.pullToRefresh', 'Pull to refresh')}
            </span>
            {lastUpdatedLabel && (
              <span className="opacity-70 font-normal">
                · {t('common.updatedAt', 'Updated {{time}}', { time: lastUpdatedLabel })}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default PullToRefreshManager;
