import { captureUtmParams } from '@/lib/utm';

/**
 * Canonical web origin & allowlisted Sound It hosts.
 * Strictly enforced to prevent open-redirect attacks when handling external URLs.
 */
export const CANONICAL_HOST = 'sounditent.com';
export const CANONICAL_ORIGIN = 'https://sounditent.com';
export const UNIVERSAL_LINK_HOSTS = [
  'sounditent.com',
  'www.sounditent.com',
  'app.sounditent.com',
] as const;

export const ALLOWED_DEEP_LINK_HOSTS = new Set<string>([
  'sounditent.com',
  'www.sounditent.com',
  'app.sounditent.com',
  'sounditent.cn',
  'www.sounditent.cn',
  // Capacitor internal WebView origins
  'localhost',
  '127.0.0.1',
]);

export const PENDING_INVITE_STORAGE_KEY = 'soundit_pending_invite';
export const PENDING_REFERRAL_STORAGE_KEY = 'soundit_pending_referral';

/** Sensitive transient params that must never be forwarded across shared deep links. */
const STRIPPED_SENSITIVE_PARAMS = new Set([
  'access_token',
  'refresh_token',
  'two_factor_token',
  'id_token',
  'password',
  'secret',
  'app_handoff',
]);

/** Only allow safe identifier characters for entity IDs, slugs, and tokens. */
const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._~%-]{1,160}$/;

export type DeepLinkRouteType =
  | 'home'
  | 'event'
  | 'events'
  | 'artist'
  | 'artists'
  | 'organizer'
  | 'profile'
  | 'business'
  | 'venue'
  | 'ticket'
  | 'tickets'
  | 'invite'
  | 'checkout'
  | 'validate'
  | 'scan'
  | 'discovery'
  | 'recaps'
  | 'notifications'
  | 'auth'
  | 'dashboard'
  | 'admin'
  | 'generic';

export interface ResolvedDeepLink {
  valid: boolean;
  reason?: string;
  originalUrl: string;
  routeType: DeepLinkRouteType;
  entityId?: string;
  pathname: string;
  search: string;
  hash: string;
  /** Full in-app React Router path + preserved safe query string + hash */
  webPath: string;
  /** Canonical HTTPS URL on sounditent.com */
  canonicalUrl: string;
  /** Cross-domain Universal Link trigger URL on app.sounditent.com */
  universalTriggerUrl: string;
  /** Custom URL scheme URI (`soundit://open?path=...`) */
  customSchemeUrl: string;
  /** Chrome Android Intent URI with safe web fallback */
  androidIntentUrl: string;
  requiresAuth: boolean;
  inviteCode?: string;
  referralCode?: string;
}

export function isValidSegment(segment?: string | null): boolean {
  if (!segment) return false;
  if (segment === '.' || segment === '..' || segment.includes('..')) return false;
  if (!SAFE_SEGMENT_RE.test(segment)) return false;
  try {
    const decoded = decodeURIComponent(segment);
    if (/[<>'"`\\{}|\^\[\]]|[\x00-\x1f\x7f]/.test(decoded) || decoded.includes('..')) {
      return false;
    }
  } catch {
    return false;
  }
  return true;
}

/**
 * Normalizes a custom-scheme (`soundit://...`) or HTTPS Sound It URL into a standard URL.
 * Returns null if the URL uses a disallowed scheme or external non-Sound-It domain.
 */
function parseSoundItInputUrl(rawInput: string): URL | null {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return null;

  // Reject dangerous or non-supported schemes upfront
  if (/^(javascript|data|vbscript|file|blob):/i.test(trimmed)) {
    return null;
  }
  // Reject protocol-relative open redirects (`//evil.com`), backslashes, or dot-segment traversal before URL normalization
  if (trimmed.startsWith('//') || /(?:^|\/)\.\.(?:\/|$)|%2e%2e|%5c|\\/i.test(trimmed)) {
    return null;
  }

  // Relative path input (`/events/123?ref=abc`)
  if (trimmed.startsWith('/')) {
    try {
      return new URL(trimmed, CANONICAL_ORIGIN);
    } catch {
      return null;
    }
  }

  // Custom URL scheme (`soundit://open?path=/events/14`, `soundit://events/14`, `soundit://sounditent.com/events/14`)
  if (/^soundit:\/\//i.test(trimmed)) {
    try {
      const custom = new URL(trimmed.replace(/^soundit:\/\//i, 'https://'));
      const hostLower = custom.hostname.toLowerCase();

      if (hostLower === 'open') {
        const pathParam = custom.searchParams.get('path') || custom.searchParams.get('url');
        if (pathParam) {
          // Recursively validate the embedded path/URL (enforcing same-domain / relative check)
          return parseSoundItInputUrl(pathParam);
        }
        return new URL(`${custom.pathname}${custom.search}${custom.hash}`, CANONICAL_ORIGIN);
      }

      if (ALLOWED_DEEP_LINK_HOSTS.has(hostLower)) {
        return new URL(`${custom.pathname}${custom.search}${custom.hash}`, CANONICAL_ORIGIN);
      }

      // Support `soundit://events/14` where host is the first route segment
      const combinedPath = `/${hostLower}${custom.pathname === '/' ? '' : custom.pathname}`;
      return new URL(`${combinedPath}${custom.search}${custom.hash}`, CANONICAL_ORIGIN);
    } catch {
      return null;
    }
  }

  // Standard HTTPS / HTTP / Capacitor origin URLs
  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol !== 'https:' && protocol !== 'http:' && protocol !== 'capacitor:') {
      return null;
    }
    const hostLower = parsed.hostname.toLowerCase();
    if (!ALLOWED_DEEP_LINK_HOSTS.has(hostLower)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Strips duplicate slashes, rejects directory traversal, and keeps safe query params.
 */
function sanitizePathname(rawPath: string): string | null {
  const collapsed = ('/' + (rawPath || '')).replace(/\/{2,}/g, '/');
  if (collapsed.includes('..') || /[\x00-\x1f\x7f]/.test(collapsed)) {
    return null;
  }
  if (collapsed.length > 1 && collapsed.endsWith('/')) {
    return collapsed.slice(0, -1);
  }
  return collapsed || '/';
}

function buildSanitizedSearch(params: URLSearchParams): {
  search: string;
  inviteCode?: string;
  referralCode?: string;
} {
  const clean = new URLSearchParams();
  let inviteCode: string | undefined;
  let referralCode: string | undefined;

  params.forEach((value, key) => {
    const lowerKey = key.toLowerCase();
    if (STRIPPED_SENSITIVE_PARAMS.has(lowerKey)) return;
    if (value.length > 512) return;

    if ((lowerKey === 'invite' || lowerKey === 'invite_code') && isValidSegment(value)) {
      inviteCode = value;
    }
    if ((lowerKey === 'ref' || lowerKey === 'referral' || lowerKey === 'referral_code') && isValidSegment(value)) {
      referralCode = value;
    }
    clean.append(key, value);
  });

  const qs = clean.toString();
  return {
    search: qs ? `?${qs}` : '',
    inviteCode,
    referralCode,
  };
}

/**
 * Resolves ANY incoming Sound It URL into a validated, canonical in-app destination
 * plus platform opening targets (iOS Universal Link trigger, Android Intent URI, custom scheme).
 */
export function resolveDeepLink(rawUrl: string): ResolvedDeepLink {
  const fallbackInvalid = (reason: string): ResolvedDeepLink => ({
    valid: false,
    reason,
    originalUrl: rawUrl,
    routeType: 'home',
    pathname: '/',
    search: '',
    hash: '',
    webPath: '/',
    canonicalUrl: `${CANONICAL_ORIGIN}/`,
    universalTriggerUrl: `https://app.sounditent.com/?app_handoff=1`,
    customSchemeUrl: `soundit://open?path=${encodeURIComponent('/')}`,
    androidIntentUrl: `intent://${CANONICAL_HOST}/#Intent;scheme=https;package=app.sounditent.com;S.browser_fallback_url=${encodeURIComponent(`${CANONICAL_ORIGIN}/?app_handoff=1`)};end`,
    requiresAuth: false,
  });

  const parsed = parseSoundItInputUrl(rawUrl);
  if (!parsed) {
    return fallbackInvalid('Disallowed host or malformed URL');
  }

  const rawNormalizedPath = sanitizePathname(parsed.pathname);
  if (!rawNormalizedPath) {
    return fallbackInvalid('Unsafe pathname');
  }

  const { search, inviteCode: queryInvite, referralCode } = buildSanitizedSearch(parsed.searchParams);
  const hash = parsed.hash && /^#[a-zA-Z0-9_-]{1,80}$/.test(parsed.hash) ? parsed.hash : '';

  const segments = rawNormalizedPath.split('/').filter(Boolean);
  const first = (segments[0] || '').toLowerCase();
  const second = segments[1];

  let pathname = rawNormalizedPath;
  let routeType: DeepLinkRouteType = 'generic';
  let entityId: string | undefined;
  let inviteCode = queryInvite;
  let requiresAuth = false;

  if (segments.length === 0) {
    routeType = 'home';
    pathname = '/';
  } else if (first === 'events' || first === 'event') {
    if (second) {
      if (!isValidSegment(second)) return fallbackInvalid('Invalid event identifier');
      routeType = 'event';
      entityId = second;
      pathname = `/events/${second}`;
    } else {
      routeType = 'events';
      pathname = '/events';
    }
  } else if (first === 'organizers' || first === 'organizer') {
    if (second) {
      if (!isValidSegment(second)) return fallbackInvalid('Invalid organizer identifier');
      routeType = 'organizer';
      entityId = second;
      pathname = `/organizers/${second}`;
    } else {
      routeType = 'discovery';
      pathname = '/discovery';
    }
  } else if (first === 'profiles' || first === 'profile') {
    if (second === 'edit' && first === 'profile') {
      routeType = 'profile';
      pathname = '/profile/edit';
      requiresAuth = true;
    } else if (second) {
      if (!isValidSegment(second)) return fallbackInvalid('Invalid profile identifier');
      routeType = 'profile';
      entityId = second;
      pathname = `/profiles/${second}`;
    } else {
      routeType = 'profile';
      pathname = '/profile';
    }
  } else if (first === 'artists' || first === 'artist') {
    if (second) {
      if (!isValidSegment(second)) return fallbackInvalid('Invalid artist identifier');
      routeType = 'artist';
      entityId = second;
      pathname = `/artists/${second}`;
    } else {
      routeType = 'artists';
      pathname = '/artists';
    }
  } else if (first === 'business') {
    if (second) {
      if (!isValidSegment(second)) return fallbackInvalid('Invalid business identifier');
      routeType = 'business';
      entityId = second;
      pathname = `/business/${second}`;
    } else {
      routeType = 'discovery';
      pathname = '/discovery';
    }
  } else if (first === 'venues' || first === 'venue') {
    if (second) {
      if (!isValidSegment(second)) return fallbackInvalid('Invalid venue identifier');
      routeType = 'venue';
      entityId = second;
      pathname = `/venues/${second}`;
    } else {
      routeType = 'discovery';
      pathname = '/discovery';
    }
  } else if (first === 'tickets' || first === 'ticket') {
    requiresAuth = true;
    if (second === 'receipt' && segments[2]) {
      if (!isValidSegment(segments[2])) return fallbackInvalid('Invalid receipt identifier');
      routeType = 'ticket';
      entityId = segments[2];
      pathname = `/tickets/receipt/${segments[2]}`;
    } else if (second) {
      if (!isValidSegment(second)) return fallbackInvalid('Invalid ticket identifier');
      routeType = 'ticket';
      entityId = second;
      pathname = `/ticket/${second}`;
    } else {
      routeType = 'tickets';
      pathname = '/tickets';
    }
  } else if (first === 'invite') {
    routeType = 'invite';
    if (second) {
      if (!isValidSegment(second)) return fallbackInvalid('Invalid invitation code');
      entityId = second;
      inviteCode = inviteCode || second;
      pathname = `/invite/${second}`;
    } else {
      pathname = '/invite';
    }
  } else if (first === 'checkout') {
    requiresAuth = true;
    if (second && !isValidSegment(second)) return fallbackInvalid('Invalid checkout identifier');
    routeType = 'checkout';
    entityId = second;
    pathname = second ? `/events/${second}` : '/events';
  } else if (first === 'validate') {
    if (second && !isValidSegment(second)) return fallbackInvalid('Invalid validation token');
    routeType = 'validate';
    entityId = second;
    requiresAuth = true;
  } else if (first === 'scan' || first === 'on-site-tools') {
    routeType = 'scan';
  } else if (first === 'city-guide' || first === 'discovery') {
    routeType = 'discovery';
  } else if (first === 'recaps' || first === 'community' || first === 'reels') {
    routeType = 'recaps';
  } else if (first === 'notifications') {
    routeType = 'notifications';
    if (second && !isValidSegment(second)) return fallbackInvalid('Invalid notification identifier');
    entityId = second;
  } else if (first === 'dashboard' || first === 'orders' || first === 'table-bookings' || first === 'followers') {
    routeType = 'dashboard';
    requiresAuth = true;
  } else if (first === 'admin') {
    routeType = 'admin';
    requiresAuth = true;
  } else if (first === 'login' || first === 'register' || first === 'forgot-password' || first === 'reset-password' || first === 'verify-email') {
    routeType = 'auth';
  }

  const webPath = `${pathname}${search}${hash}`;
  const canonicalUrl = `${CANONICAL_ORIGIN}${webPath}`;

  // Cross-domain trigger URL adds `app_handoff=1` only for the fallback roundtrip check
  const handoffJoiner = search ? '&' : '?';
  const universalTriggerUrl = `https://app.sounditent.com${pathname}${search}${handoffJoiner}app_handoff=1${hash}`;
  const fallbackWebUrl = `${CANONICAL_ORIGIN}${pathname}${search}${handoffJoiner}app_handoff=1${hash}`;

  const customSchemeUrl = `soundit://open?path=${encodeURIComponent(webPath)}`;
  const androidIntentUrl =
    `intent://${CANONICAL_HOST}${pathname}${search}` +
    `#Intent;scheme=https;package=app.sounditent.com;` +
    `S.browser_fallback_url=${encodeURIComponent(fallbackWebUrl)};end`;

  return {
    valid: true,
    originalUrl: rawUrl,
    routeType,
    entityId,
    pathname,
    search,
    hash,
    webPath,
    canonicalUrl,
    universalTriggerUrl,
    customSchemeUrl,
    androidIntentUrl,
    requiresAuth,
    inviteCode,
    referralCode,
  };
}

/**
 * Persists attribution (UTM, referral codes, invitation tokens) from a resolved
 * deep link before navigation or auth redirects occur.
 */
export function persistDeepLinkAttribution(resolved: ResolvedDeepLink): void {
  if (!resolved.valid || typeof window === 'undefined') return;
  try {
    captureUtmParams();
    if (resolved.inviteCode) {
      sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, resolved.inviteCode);
      localStorage.setItem(PENDING_INVITE_STORAGE_KEY, resolved.inviteCode);
    }
    if (resolved.referralCode) {
      sessionStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, resolved.referralCode);
      localStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, resolved.referralCode);
    }
  } catch {
    // Ignore storage quota/private mode errors
  }
}
