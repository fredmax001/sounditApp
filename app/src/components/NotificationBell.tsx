import { useState, useEffect, useCallback, useRef } from 'react';
import { Bell, CheckCheck, ChevronRight, Clock, Loader2, ShieldAlert, Send } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/authStore';
import { pushManager } from '@/lib/pushNotifications';
import { queryCache } from '@/lib/queryCache';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';

interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  action_url?: string | null;
  created_at?: string | null;
}

interface PendingActionItem {
  id: string | number;
  type: string;
  title: string;
  description: string;
  created_at?: string | null;
  entity_id?: number | null;
  entity_type?: string | null;
  action_url?: string | null;
}

function formatTimeAgo(iso?: string | null): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function resolveAdminDestination(type?: string | null, actionUrl?: string | null): string {
  if (actionUrl && actionUrl.startsWith('/admin')) {
    return actionUrl;
  }
  const t = (type || '').toLowerCase();
  if (t.includes('event')) return '/admin/events';
  if (t.includes('business') || t.includes('organizer')) return '/admin/businesses';
  if (t.includes('verif')) return '/admin/verification-center';
  if (t.includes('payout') || t.includes('withdraw') || t.includes('payment') || t.includes('sub')) {
    return '/admin/withdrawals';
  }
  if (t.includes('booking')) return '/admin/bookings';
  if (t.includes('report') || t.includes('moderat')) return '/admin/reports';
  if (t.includes('survey')) return '/admin/survey';
  if (t.includes('user')) return '/admin/users';
  return '/admin/notifications';
}

const NotificationBell = ({
  mobile = false,
  className,
}: {
  mobile?: boolean;
  className?: string;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { session, isAuthenticated, isAdmin } = useAuthStore();
  const adminUser = isAdmin();

  const [unreadCount, setUnreadCount] = useState(0);
  const [hasLivePulse, setHasLivePulse] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [pendingActions, setPendingActions] = useState<PendingActionItem[]>([]);

  const containerRef = useRef<HTMLDivElement>(null);

  const fetchUnreadCount = useCallback(async (force = false) => {
    if (!session?.access_token) return;
    if (!force && typeof document !== 'undefined' && document.hidden) return;
    try {
      const headers = { Authorization: `Bearer ${session.access_token}` };
      const [notifData, invites, pendingData] = await Promise.all([
        queryCache
          .fetchJson<{ unread_count?: number }>(
            `notif:unread:${session.user?.id || 'me'}`,
            `${API_BASE_URL}/notifications/unread-count`,
            { headers, ttlMs: 12_000, forceRefresh: force }
          )
          .catch(() => null),
        adminUser
          ? Promise.resolve(null)
          : queryCache
              .fetchJson<Array<{ status?: string }>>(
                `staff:invites:${session.user?.id || 'me'}`,
                `${API_BASE_URL}/business/staff/invitations`,
                { headers, ttlMs: 30_000, forceRefresh: force }
              )
              .catch(() => null),
        adminUser
          ? queryCache
              .fetchJson<{ actions?: PendingActionItem[]; total_count?: number }>(
                `admin:pending-actions:${session.user?.id || 'me'}`,
                `${API_BASE_URL}/admin/pending-actions`,
                { headers, ttlMs: 15_000, forceRefresh: force }
              )
              .catch(() => null)
          : Promise.resolve(null),
      ]);

      let count = Number(notifData?.unread_count || 0);
      if (Array.isArray(invites)) {
        count += invites.filter((i) => i.status === 'Pending').length;
      }
      if (adminUser && pendingData) {
        count += Number(pendingData.total_count ?? pendingData.actions?.length ?? 0);
      }
      setUnreadCount((prev) => {
        if (count > prev) {
          setHasLivePulse(true);
          window.setTimeout(() => setHasLivePulse(false), 3500);
        }
        return count;
      });
    } catch {
      // silent fail
    }
  }, [session?.access_token, session?.user?.id, adminUser]);

  const fetchDropdownData = useCallback(async () => {
    if (!session?.access_token) return;
    setLoadingList(true);
    try {
      const headers = { Authorization: `Bearer ${session.access_token}` };
      const [notifRes, pendingRes] = await Promise.all([
        fetch(`${API_BASE_URL}/notifications/?limit=10`, { headers, credentials: 'include' }).catch(() => null),
        adminUser
          ? fetch(`${API_BASE_URL}/admin/pending-actions`, { headers, credentials: 'include' }).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (notifRes?.ok) {
        const nd = await notifRes.json();
        setNotifications(Array.isArray(nd?.notifications) ? nd.notifications : []);
      }
      if (pendingRes?.ok) {
        const pd = await pendingRes.json();
        setPendingActions(Array.isArray(pd?.actions) ? pd.actions : []);
      }
    } catch {
      // silent fail
    } finally {
      setLoadingList(false);
    }
  }, [session?.access_token, adminUser]);

  useEffect(() => {
    if (isAuthenticated) {
      pushManager.init().catch(() => {});
      fetchUnreadCount(false);
      const interval = setInterval(() => fetchUnreadCount(false), 25000);
      const handleRefresh = () => {
        fetchUnreadCount(true);
        if (isOpen) fetchDropdownData();
      };
      const handleVisibility = () => {
        if (!document.hidden) fetchUnreadCount(true);
      };
      window.addEventListener('notifications-updated', handleRefresh);
      window.addEventListener('notifications-updated-local', handleRefresh);
      document.addEventListener('visibilitychange', handleVisibility);
      return () => {
        clearInterval(interval);
        window.removeEventListener('notifications-updated', handleRefresh);
        window.removeEventListener('notifications-updated-local', handleRefresh);
        document.removeEventListener('visibilitychange', handleVisibility);
      };
    }
  }, [isAuthenticated, fetchUnreadCount, fetchDropdownData, isOpen]);

  useEffect(() => {
    if (isAuthenticated) {
      pushManager.setBadge(unreadCount);
    }
  }, [unreadCount, isAuthenticated]);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const handleClick = () => {
    setHasLivePulse(false);
    if (!adminUser) {
      navigate('/notifications');
      return;
    }
    const next = !isOpen;
    setIsOpen(next);
    if (next) {
      fetchDropdownData();
      fetchUnreadCount(true);
    }
  };

  const handleNotificationItemClick = async (item: NotificationItem) => {
    if (!item.is_read && session?.access_token) {
      try {
        await fetch(`${API_BASE_URL}/notifications/${item.id}/read`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.access_token}` },
          credentials: 'include',
        });
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
        );
        queryCache.invalidatePrefix('notif:unread:');
        window.dispatchEvent(new Event('notifications-updated-local'));
      } catch {
        // ignore read sync failure
      }
    }
    setIsOpen(false);
    navigate(resolveAdminDestination(item.type, item.action_url));
  };

  const handlePendingActionClick = (action: PendingActionItem) => {
    setIsOpen(false);
    navigate(resolveAdminDestination(action.type, action.action_url));
  };

  const handleMarkAllRead = async () => {
    if (!session?.access_token) return;
    try {
      await fetch(`${API_BASE_URL}/notifications/read-all`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
        credentials: 'include',
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      queryCache.invalidatePrefix('notif:unread:');
      window.dispatchEvent(new Event('notifications-updated-local'));
      fetchUnreadCount(true);
    } catch {
      // ignore
    }
  };

  const hasItems = pendingActions.length > 0 || notifications.length > 0;
  const hasUnreadNotifs = notifications.some((n) => !n.is_read);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={handleClick}
        aria-expanded={adminUser ? isOpen : undefined}
        aria-haspopup={adminUser ? 'menu' : undefined}
        aria-label={
          unreadCount > 0
            ? t('notifications.unreadAria', 'Notifications ({{count}} unread)', { count: unreadCount })
            : t('notifications.title', 'Notifications')
        }
        title={t('notifications.viewNotifications', 'View Notifications')}
        className={
          className
            ? `relative ${className}`
            : `relative ${
                mobile
                  ? 'w-9 h-9 rounded-full bg-black/5 dark:bg-[#142014] border border-black/8 dark:border-[#D4E600]/[0.14] flex items-center justify-center text-[#020b00] dark:text-gray-200 hover:text-black dark:hover:text-white active:scale-90 transition-transform'
                  : 'p-2 text-[#020b00] dark:text-gray-300 hover:text-black dark:hover:text-white transition-colors'
              }`
        }
      >
        <Bell className={mobile ? 'w-[18px] h-[18px]' : 'w-4 h-4 sm:w-5 sm:h-5'} />
        {unreadCount > 0 && (
          mobile ? (
            <span
              className={`absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#233818] dark:bg-[#D4E600] border-2 border-white dark:border-[#060D06] ${
                hasLivePulse ? 'animate-pulse' : ''
              }`}
            />
          ) : (
            <span
              className={`absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 text-[0.625rem] flex items-center justify-center text-white font-bold bg-red-500 rounded-full border border-white dark:border-[#060D06]/40 ${
                hasLivePulse ? 'ring-2 ring-[#D4E600] animate-pulse' : ''
              }`}
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )
        )}
      </button>

      {/* Admin Notification Dropdown */}
      {adminUser && isOpen && (
        <div
          role="menu"
          className={`${
            mobile
              ? 'fixed left-3 right-3 top-[calc(env(safe-area-inset-top,0px)+4.25rem)]'
              : 'absolute right-0 top-full mt-2 w-96 max-w-[92vw]'
          } z-[90] rounded-2xl bg-white dark:bg-[#0D130D] border border-black/10 dark:border-white/[0.12] shadow-2xl overflow-hidden text-[#020b00] dark:text-white`}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-black/8 dark:border-[#D4E600]/[0.14] bg-neutral-50 dark:bg-white/[0.02]">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-[#233818] dark:text-[#d3da0c] shrink-0" />
              <span className="text-sm font-semibold truncate">
                {t('notifications.title', 'Notifications')}
              </span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 text-[0.6875rem] tabular-nums">
                  {unreadCount}
                </span>
              )}
            </div>
            {hasUnreadNotifs && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs text-[#233818] dark:text-[#d3da0c] hover:underline shrink-0"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{t('notifications.markAllRead', 'Mark all read')}</span>
              </button>
            )}
          </div>

          {/* Body */}
          <div className="max-h-[min(65vh,420px)] overflow-y-auto divide-y divide-black/5 dark:divide-white/[0.06]">
            {loadingList && !hasItems ? (
              <div className="py-10 flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-[#233818] dark:text-[#d3da0c]" />
              </div>
            ) : !hasItems ? (
              <div className="py-10 px-4 text-center">
                <Bell className="w-7 h-7 text-gray-400 mx-auto mb-2 opacity-60" />
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {t('notifications.empty', 'You are all caught up! No pending notifications.')}
                </p>
              </div>
            ) : (
              <>
                {/* Pending Admin Review Actions */}
                {pendingActions.length > 0 && (
                  <div className="py-1">
                    <div className="px-4 py-1.5 text-[0.625rem] font-semibold uppercase tracking-widest text-[#233818] dark:text-[#d3da0c] bg-black/[0.02] dark:bg-white/[0.02]">
                      {t('admin.dashboardOverview.pendingQueue', 'Pending Review')} ({pendingActions.length})
                    </div>
                    {pendingActions.slice(0, 8).map((action) => (
                      <button
                        key={`pa-${action.type}-${action.id}`}
                        type="button"
                        onClick={() => handlePendingActionClick(action)}
                        className="w-full text-left px-4 py-3 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors flex items-start gap-3"
                      >
                        <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                          <ShieldAlert className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-[#020b00] dark:text-white truncate">
                            {action.title}
                          </p>
                          <p className="text-[0.6875rem] text-gray-600 dark:text-gray-400 truncate mt-0.5">
                            {action.description}
                          </p>
                          {action.created_at && (
                            <p className="text-[0.625rem] text-gray-500 flex items-center gap-1 mt-1">
                              <Clock className="w-3 h-3" />
                              {formatTimeAgo(action.created_at)}
                            </p>
                          )}
                        </div>
                        <ChevronRight className="w-4 h-4 text-gray-400 shrink-0 mt-1" />
                      </button>
                    ))}
                  </div>
                )}

                {/* User / System Notifications */}
                {notifications.length > 0 && (
                  <div className="py-1">
                    {pendingActions.length > 0 && (
                      <div className="px-4 py-1.5 text-[0.625rem] font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400 bg-black/[0.02] dark:bg-white/[0.02]">
                        {t('notifications.recentUpdates', 'Recent Updates')}
                      </div>
                    )}
                    {notifications.map((item) => (
                      <button
                        key={`n-${item.id}`}
                        type="button"
                        onClick={() => handleNotificationItemClick(item)}
                        className={`w-full text-left px-4 py-3 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors flex items-start gap-3 ${
                          !item.is_read ? 'bg-[#d3da0c]/[0.06]' : ''
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                            !item.is_read ? 'bg-[#d3da0c]' : 'bg-transparent'
                          }`}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-[#020b00] dark:text-white truncate">
                            {item.title}
                          </p>
                          <p className="text-[0.6875rem] text-gray-600 dark:text-gray-400 line-clamp-2 mt-0.5">
                            {item.message}
                          </p>
                          {item.created_at && (
                            <p className="text-[0.625rem] text-gray-500 mt-1">
                              {formatTimeAgo(item.created_at)}
                            </p>
                          )}
                        </div>
                        <ChevronRight className="w-4 h-4 text-gray-400 shrink-0 mt-1" />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer link to Broadcasts & Alerts Center */}
          <div className="border-t border-black/8 dark:border-[#D4E600]/[0.14] p-2.5 bg-neutral-50 dark:bg-white/[0.02]">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate('/admin/notifications');
              }}
              className="w-full py-2 px-3 rounded-lg text-xs font-medium text-[#233818] dark:text-[#d3da0c] hover:bg-[#d3da0c]/15 transition-colors flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t('admin.adminLayout.broadcastsAlerts', 'Open Broadcasts & Alerts')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
