/**
 * Smart Notification Engine - Frontend Behaviour Tracker
 * Logs weighted interactions to build 30-day rolling click affinity profiles.
 */
import { API_BASE_URL } from '@/config/api';

export interface ActivityPayload {
  action_type:
    | 'view_event'
    | 'save_event'
    | 'ticket_click'
    | 'view_artist'
    | 'follow_artist'
    | 'follow_venue'
    | 'view_venue'
    | 'notification_click'
    | 'city_filter_change'
    | 'view'
    | 'like'
    | 'share'
    | 'follow'
    | 'unfollow'
    | 'watch'
    | 'save'
    | 'purchase'
    | 'attend';
  entity_type: 'event' | 'artist' | 'dj' | 'venue' | 'city' | 'reel' | 'community_post' | 'product';
  entity_id?: number | string;
  category?: string;
  city?: string;
  genres?: string[];
  metadata?: Record<string, any>;
}

const recentEvents = new Set<string>();

function readToken(): string | null {
  try {
    const direct = localStorage.getItem('auth-token') || localStorage.getItem('token');
    if (direct) return direct;
    const rawStore = localStorage.getItem('auth-storage');
    if (rawStore) {
      const parsed = JSON.parse(rawStore);
      return parsed?.state?.session?.access_token || null;
    }
  } catch {
    return null;
  }
  return null;
}

export const trackActivity = async (payload: ActivityPayload): Promise<void> => {
  const token = readToken();
  if (!token) return;

  const isPassiveView =
    payload.action_type === 'view' ||
    payload.action_type === 'view_event' ||
    payload.action_type === 'view_artist' ||
    payload.action_type === 'view_venue';

  const key = `${payload.action_type}:${payload.entity_type}:${payload.entity_id || ''}:${payload.city || ''}`;
  if (isPassiveView && recentEvents.has(key)) {
    return;
  }
  if (isPassiveView) {
    recentEvents.add(key);
    setTimeout(() => recentEvents.delete(key), 60000);
  }

  try {
    const numId = typeof payload.entity_id === 'string' ? parseInt(payload.entity_id, 10) : payload.entity_id;
    await fetch(`${API_BASE_URL}/activity/track`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action_type: payload.action_type,
        entity_type: payload.entity_type,
        entity_id: isNaN(numId as any) ? null : numId,
        category: payload.category,
        city: payload.city,
        genres: payload.genres,
        metadata: payload.metadata,
      }),
      keepalive: true,
    });
  } catch {
    // Non-blocking telemetry
  }
};
