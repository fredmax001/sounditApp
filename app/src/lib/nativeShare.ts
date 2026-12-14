import { Share as CapShare } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';
import { slugify } from '@/lib/slug';

export interface NativeShareItem {
  type: 'event' | 'artist' | 'vendor' | 'business' | 'user' | 'reel' | 'post';
  id: string | number;
  slug?: string;
  title: string;
  subtitle?: string;
  image?: string;
  date?: string;
  time?: string;
  location?: string;
  city?: string;
  description?: string;
  price?: string;
  rating?: number;
  verified?: boolean;
  role?: string;
  tags?: string[];
  url?: string;
}

const CANONICAL_WEB_ORIGIN = 'https://sounditent.com';

export function buildCanonicalShareUrl(item: NativeShareItem): string {
  if (item.url) {
    return item.url
      .replace(/^capacitor:\/\/localhost/i, CANONICAL_WEB_ORIGIN)
      .replace(/^http:\/\/localhost(:\d+)?/i, CANONICAL_WEB_ORIGIN);
  }
  const slug = item.slug || slugify(item.title) || item.id;
  switch (item.type) {
    case 'event':
      return `${CANONICAL_WEB_ORIGIN}/events/${item.id || slug}`;
    case 'artist':
      return `${CANONICAL_WEB_ORIGIN}/artists/${slug}`;
    case 'vendor':
      return `${CANONICAL_WEB_ORIGIN}/vendors/${slug}`;
    case 'business':
    case 'user':
      return `${CANONICAL_WEB_ORIGIN}/profiles/${slug}`;
    case 'reel':
      return `${CANONICAL_WEB_ORIGIN}/recaps?id=${item.id}`;
    case 'post':
      return `${CANONICAL_WEB_ORIGIN}/recaps?post=${item.id}`;
    default:
      return `${CANONICAL_WEB_ORIGIN}/events/${slug}`;
  }
}

export async function copyShareUrl(url: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = url;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.focus();
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Triggers the iOS / Android native share sheet (or Web Share API on mobile PWA)
 * immediately on tap so AirDrop, Messages, Mail, WeChat contacts, WhatsApp, etc.
 * receive the canonical HTTPS URL and generate a rich OpenGraph preview card.
 *
 * Returns `true` if handled natively (shared or user dismissed sheet),
 * or `false` if native sharing is unavailable (desktop browser fallback).
 */
export async function triggerNativeShare(item: NativeShareItem): Promise<boolean> {
  const url = buildCanonicalShareUrl(item);
  const parts = [item.title];
  if (item.subtitle) parts.push(item.subtitle);
  if (item.date) parts.push(item.date);
  if (item.location) parts.push(item.location);
  const text = parts.filter(Boolean).join(' • ');

  if (Capacitor.isNativePlatform()) {
    try {
      await CapShare.share({
        title: item.title,
        text,
        url,
        dialogTitle: item.title,
      });
      return true;
    } catch (err: any) {
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('cancel') || msg.includes('abort') || msg.includes('dismiss')) {
        return true;
      }
      // Fall through to Web Share / fallback
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: item.title,
        text,
        url,
      });
      return true;
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return true;
      }
      // Desktop Chrome/Firefox sometimes reject `NotAllowedError` / `AbortError` -> fallback modal
    }
  }

  return false;
}
