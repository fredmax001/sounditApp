import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { App } from '@capacitor/app';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { isNativeMobileApp } from '@/lib/platform';
import {
  persistDeepLinkAttribution,
  resolveDeepLink,
  type ResolvedDeepLink,
} from '@/lib/deepLinkResolver';
import { useAuthStore } from '@/store/authStore';

/**
 * Handles Universal Links (iOS), App Links (Android), custom schemes (`soundit://`),
 * cold-start launch URLs (`App.getLaunchUrl`), and PWA cleanups (`app_handoff=1`).
 */
export function DeepLinkHandler() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const lastHandledRef = useRef<{ url: string; at: number } | null>(null);

  // Strip transient `app_handoff=1` query flag after web fallback roundtrip
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(location.search);
    if (params.has('app_handoff')) {
      params.delete('app_handoff');
      const nextSearch = params.toString();
      const cleaned = `${location.pathname}${nextSearch ? `?${nextSearch}` : ''}${location.hash}`;
      window.history.replaceState(window.history.state, '', cleaned);
    }
  }, [location.pathname, location.search, location.hash]);

  // Capture attribution on initial web load as well
  useEffect(() => {
    if (typeof window === 'undefined' || isNativeMobileApp()) return;
    const resolved = resolveDeepLink(window.location.href);
    if (resolved.valid) {
      persistDeepLinkAttribution(resolved);

      // Auto-dismiss any active splash screen when a Universal Link / App Link arrives
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('soundit:dismiss-splash'));
      }
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!isNativeMobileApp()) return;

    let cancelled = false;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    const handleIncomingUrl = (rawUrl?: string | null) => {
      if (!rawUrl || cancelled) return;

      // Deduplicate identical URL events fired within 1200ms (cold start + resume)
      const now = Date.now();
      if (
        lastHandledRef.current &&
        lastHandledRef.current.url === rawUrl &&
        now - lastHandledRef.current.at < 1200
      ) {
        return;
      }
      lastHandledRef.current = { url: rawUrl, at: now };

      const resolved: ResolvedDeepLink = resolveDeepLink(rawUrl);
      if (!resolved.valid) {
        toast.error(t('deepLink.invalidLink', 'This link is invalid or unsupported.'));
        return;
      }

      persistDeepLinkAttribution(resolved);

      // Auto-dismiss any active splash screen when a Universal Link / App Link arrives
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('soundit:dismiss-splash'));
      }

      const { isAuthenticated } = useAuthStore.getState();
      if (resolved.requiresAuth && !isAuthenticated) {
        navigate('/login', {
          replace: true,
          state: { from: resolved.webPath },
        });
        return;
      }

      if (resolved.webPath && resolved.webPath !== `${location.pathname}${location.search}`) {
        navigate(resolved.webPath);
      }
    };

    // 1. Check cold-start launch URL (app opened from terminated state via Universal/App Link)
    App.getLaunchUrl()
      .then((launch) => {
        if (launch?.url) {
          handleIncomingUrl(launch.url);
        }
      })
      .catch(() => {});

    // 2. Listen for warm/background deep links (`appUrlOpen`)
    App.addListener('appUrlOpen', (data) => {
      handleIncomingUrl(data?.url);
    })
      .then((handle) => {
        if (cancelled) {
          handle.remove().catch(() => {});
        } else {
          listenerHandle = handle;
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (listenerHandle) {
        listenerHandle.remove().catch(() => {});
      }
    };
  }, [navigate, t]);

  return null;
}
