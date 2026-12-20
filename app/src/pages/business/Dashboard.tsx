import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { useAuthStore } from '@/store/authStore';
import { useEventStore } from '@/store/eventStore';
import { useDashboardStore } from '@/store/dashboardStore';
import {
  Calendar,
  Ticket,
  Loader2,
  Edit,
  Plus,
  BarChart3,
  Wallet,
  X,
  Trash2,
  Check,
  User,
  Image,
  Share2,
  UserPlus,
  Megaphone,
  Images,
  Search,
  Camera,
  ScanLine,
  Users,
  Coins,
  ChevronDown,
  ChevronRight,
  BadgeCheck,
  Wine,
  Lock,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import SubscriptionTrialBanner from '@/components/SubscriptionTrialBanner';
import NativeGettingStartedChecklist from '@/components/onboarding/NativeGettingStartedChecklist';
import VerificationBadge from '@/components/VerificationBadge';
import BroadcastAnnouncementModal from '@/components/BroadcastAnnouncementModal';
import NotificationBell from '@/components/NotificationBell';
import { getBusinessVariant } from '@/lib/roleVariants';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';

interface Event {
  id: string;
  title: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  city?: string;
  venue?: { name?: string };
  flyer_image?: string;
  tickets_sold?: number;
  capacity?: number;
  status?: string;
}

interface OrderTicket {
  id: number;
  ticket_number: string;
  qr_code?: string;
  qr_token?: string;
  is_used: boolean;
  used_at?: string | null;
  status?: string;
}

interface TicketOrder {
  id: number;
  event: { id: number; title: string };
  user: { id: number; name: string; email: string };
  quantity?: number;
  payment_amount: number;
  payer_name: string;
  payment_screenshot: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'used';
  ticket_code?: string;
  ticket_qr?: string;
  auto_approved?: boolean;
  tickets_generated?: number;
  tickets?: OrderTicket[];
  used_at?: string | null;
  created_at: string;
}

const getInitials = (name?: string) => {
  if (!name) return 'SI';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
};

const BusinessDashboard = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { profile, session, businessProfile } = useAuthStore();

  const businessVariant = getBusinessVariant(
    businessProfile?.business_type,
    profile?.role === 'organizer' || businessProfile?.business_type === 'organizer'
  );
  const { events, fetchMyEvents } = useEventStore();
  const { stats: dashboardStats, fetchStats, isLoading: statsLoading } = useDashboardStore();

  const [periodFilter, setPeriodFilter] = useState<'this_month' | 'this_week' | 'all_time'>('this_month');

  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [editEventForm, setEditEventForm] = useState({
    title: '',
    description: '',
    start_date: '',
    end_date: '',
    city: '',
    venue_name: '',
  });
  const [isUpdatingEvent, setIsUpdatingEvent] = useState(false);
  const [isDeletingEvent, setIsDeletingEvent] = useState(false);

  const [ticketOrders, setTicketOrders] = useState<TicketOrder[]>([]);
  const [pendingTableOrders, setPendingTableOrders] = useState<Array<{
    id: number;
    contact_name: string;
    payment_amount: number;
    package?: { name?: string | null };
    event?: { title?: string | null };
  }>>([]);
  const [ticketOrdersLoading, setTicketOrdersLoading] = useState(false);
  const [ticketFilter, setTicketFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'used'>('all');
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [processingOrderId, setProcessingOrderId] = useState<number | null>(null);
  const [selectedScreenshot, setSelectedScreenshot] = useState<string | null>(null);
  const [selectedQr, setSelectedQr] = useState<string | null>(null);
  const [isBroadcastOpen, setIsBroadcastOpen] = useState(false);
  const [revenueUnlocked, setRevenueUnlocked] = useState(
    () => sessionStorage.getItem('biz_revenue_unlocked') !== '0'
  );
  const [showRevenueUnlock, setShowRevenueUnlock] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockLoading, setUnlockLoading] = useState(false);

  const handleEditEvent = (event: Event) => {
    setEditingEvent(event);
    setEditEventForm({
      title: event.title || '',
      description: event.description || '',
      start_date: event.start_date ? new Date(event.start_date).toISOString().slice(0, 16) : '',
      end_date: event.end_date ? new Date(event.end_date).toISOString().slice(0, 16) : '',
      city: event.city || '',
      venue_name: event.venue?.name || '',
    });
  };

  const handleUpdateEvent = async () => {
    if (!session?.access_token || !editingEvent) {
      toast.error(t('business.dashboard.notAuthenticated', 'Not authenticated'));
      return;
    }
    if (!editEventForm.title.trim()) {
      toast.error(t('business.dashboard.pleaseEnterEventTitle', 'Please enter an event title'));
      return;
    }
    setIsUpdatingEvent(true);
    try {
      const response = await fetch(`${API_BASE_URL}/events/${editingEvent.id}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: editEventForm.title,
          description: editEventForm.description,
          start_date: editEventForm.start_date || undefined,
          end_date: editEventForm.end_date || undefined,
          city: editEventForm.city,
          venue_name: editEventForm.venue_name,
        }),
      });
      if (response.ok) {
        toast.success(t('business.dashboard.eventUpdated', 'Event updated successfully!'));
        setEditingEvent(null);
        fetchMyEvents();
      } else {
        const error = await response.json();
        toast.error(error.detail || t('business.dashboard.failedToUpdateEvent', 'Failed to update event'));
      }
    } catch (error) {
      console.error('Update event error:', error);
      toast.error(t('business.dashboard.networkError', 'Network error. Please try again.'));
    } finally {
      setIsUpdatingEvent(false);
    }
  };

  const handleDeleteEvent = async (eventId: string, eventTitle: string) => {
    if (!session?.access_token) {
      toast.error(t('business.dashboard.notAuthenticated', 'Not authenticated'));
      return;
    }
    const confirmed = window.confirm(t('business.dashboard.deleteConfirm', 'Are you sure you want to delete "{{title}}"? This action cannot be undone.', { title: eventTitle }));
    if (!confirmed) return;
    setIsDeletingEvent(true);
    try {
      const response = await fetch(`${API_BASE_URL}/events/${eventId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });
      if (response.ok) {
        toast.success(t('business.dashboard.eventDeleted', 'Event deleted successfully!'));
        fetchMyEvents();
      } else {
        const error = await response.json();
        toast.error(error.detail || t('business.dashboard.failedToDeleteEvent', 'Failed to delete event'));
      }
    } catch (error) {
      console.error('Delete event error:', error);
      toast.error(t('business.dashboard.networkError', 'Network error. Please try again.'));
    } finally {
      setIsDeletingEvent(false);
    }
  };

  const fetchTicketOrders = useCallback(async () => {
    if (!session?.access_token) return;
    setTicketOrdersLoading(true);
    try {
      const params = new URLSearchParams();
      if (ticketFilter !== 'all') params.append('status', ticketFilter);
      if (eventFilter !== 'all') params.append('event_id', eventFilter);
      const query = params.toString() ? `?${params.toString()}` : '';
      const url = `${API_BASE_URL}/tickets/business/tickets${query}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setTicketOrders(data.orders || []);
      } else {
        setTicketOrders([]);
      }
    } catch {
      setTicketOrders([]);
    } finally {
      setTicketOrdersLoading(false);
    }
  }, [session, ticketFilter, eventFilter]);

  const handleUnlockRevenue = async () => {
    if (!unlockPassword.trim()) return;
    setUnlockLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: (profile as any)?.email || '',
          password: unlockPassword,
        }),
      });
      if (res.ok) {
        sessionStorage.setItem('biz_revenue_unlocked', '1');
        setRevenueUnlocked(true);
        setShowRevenueUnlock(false);
        setUnlockPassword('');
        toast.success(t('business.dashboard.revenueUnlocked', 'Revenue unlocked'));
      } else {
        toast.error(t('business.dashboard.incorrectPassword', 'Incorrect password'));
      }
    } catch {
      toast.error(t('business.dashboard.verificationFailed', 'Verification failed'));
    } finally {
      setUnlockLoading(false);
    }
  };

  const handleApproveOrder = async (orderId: number) => {
    if (!session?.access_token) return;
    setProcessingOrderId(orderId);
    try {
      const res = await fetch(`${API_BASE_URL}/tickets/${orderId}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data.message || t('business.dashboard.approve', 'Approve'));
        fetchTicketOrders();
      } else {
        toast.error(data.detail || t('business.dashboard.failedToApprove', 'Failed to approve'));
      }
    } catch {
      toast.error(t('business.dashboard.failedToApprove', 'Failed to approve'));
    } finally {
      setProcessingOrderId(null);
    }
  };

  const handleRejectOrder = async (orderId: number) => {
    const reason = prompt(t('business.dashboard.enterRejectionReason', 'Enter rejection reason:'));
    if (!reason) return;
    if (!session?.access_token) return;
    setProcessingOrderId(orderId);
    try {
      const formData = new FormData();
      formData.append('reason', reason);
      const res = await fetch(`${API_BASE_URL}/tickets/${orderId}/reject`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: formData,
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data.message || t('business.dashboard.reject', 'Reject'));
        fetchTicketOrders();
      } else {
        toast.error(data.detail || t('business.dashboard.failedToReject', 'Failed to reject'));
      }
    } catch {
      toast.error(t('business.dashboard.failedToReject', 'Failed to reject'));
    } finally {
      setProcessingOrderId(null);
    }
  };

  const fetchPendingTableOrders = useCallback(async () => {
    if (!session?.access_token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/tables/business/orders?status=pending`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setPendingTableOrders(Array.isArray(data) ? data : []);
      }
    } catch {
      // silent
    }
  }, [session]);

  useEffect(() => {
    if (session?.access_token) {
      fetchStats(session.access_token);
      fetchMyEvents();
      fetchTicketOrders();
      fetchPendingTableOrders();
    }
  }, [session, fetchStats, fetchMyEvents, fetchTicketOrders, fetchPendingTableOrders]);

  useEffect(() => {
    fetchTicketOrders();
  }, [ticketFilter, eventFilter, fetchTicketOrders]);

  const bizStats = dashboardStats?.business_stats;
  const now = new Date();
  const upcomingEvents = events.filter((e) => {
    if (e.end_date) return new Date(e.end_date) >= now;
    return e.start_date ? new Date(e.start_date) >= now : true;
  });

  const displayName =
    businessProfile?.business_name ||
    (profile as any)?.business_name ||
    (profile?.first_name ? `${profile.first_name} Events` : 'Sound Events');

  const bannerImage =
    (businessProfile as any)?.banner_url ||
    (profile as any)?.background_url ||
    upcomingEvents[0]?.flyer_image ||
    '/onboarding/screen3-event.png';

  const totalEventsCount = bizStats?.total_events ?? events.length;
  const ticketsSoldCount = bizStats?.tickets_sold ?? 0;
  const totalRevenueAmount = bizStats?.total_revenue ?? 0;
  const totalAttendeesCount = (bizStats as any)?.total_attendees ?? (ticketsSoldCount > 0 ? ticketsSoldCount : 0);

  const displayedOrders = ticketOrders;
  const profileInitials =
    displayName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w: string) => w[0]?.toUpperCase() || '')
      .join('') || 'S';

  return (
    <div className="min-h-dvh bg-[#F4F6F0] dark:bg-[#060D06] text-[#060D06] dark:text-white pb-[calc(env(safe-area-inset-bottom,0px)+96px)] lg:pb-12 transition-colors duration-200">
      {/* Custom Mobile Top Bar matching Organizer Dashboard reference */}
      <div className="sticky top-0 z-30 bg-[#F4F6F0]/95 dark:bg-[#060D06]/95 backdrop-blur-xl border-b border-[rgba(6,13,6,0.08)] dark:border-[#D4E600]/[0.14] safe-area-pt">
        <div className="max-w-5xl mx-auto px-4 py-2.5 flex items-center justify-between">
          <Link to="/" className="flex items-center flex-shrink-0">
            <img
              src="/logo-light.png"
              alt="SOUND IT"
              className="h-8 sm:h-9 w-auto object-contain block dark:hidden"
            />
            <img
              src="/logo-dark.png"
              alt="SOUND IT"
              className="h-8 sm:h-9 w-auto object-contain hidden dark:block"
            />
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/dashboard/business/events')}
              aria-label={t('business.dashboard.searchEventsAria', 'Search events')}
              className="w-9 h-9 rounded-full bg-white dark:bg-[#142014] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] flex items-center justify-center text-[#060D06] dark:text-[#D4DDD4]"
            >
              <Search className="w-4 h-4" />
            </button>
            <NotificationBell mobile />
            <button
              onClick={() => navigate('/dashboard/business/profile')}
              className="w-9 h-9 rounded-full border-[1.5px] border-[#060D06] dark:border-[#D4E600] p-[1.5px] bg-[#EBF0DC] dark:bg-[#142014] overflow-hidden flex items-center justify-center"
            >
              {profile?.avatar_url || (businessProfile as any)?.logo_url ? (
                <img
                  src={(businessProfile as any)?.logo_url || profile?.avatar_url}
                  alt={displayName}
                  className="w-full h-full rounded-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              ) : (
                <span className="text-xs font-extrabold text-[#060D06] dark:text-[#D4E600]">
                  {profileInitials}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 pt-4 space-y-5">
        {/* 1-Month Free Trial / Subscription Status Banner */}
        <SubscriptionTrialBanner />
        <NativeGettingStartedChecklist />

        {/* Kicker + Role Switcher Pill */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[0.6875rem] font-extrabold uppercase tracking-[0.14em] text-[#233818] dark:text-[#D4E600]">
              {t('business.dashboard.kicker', 'ORGANIZER DASHBOARD')}
            </span>
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#EBF0DC] text-[#233818] border border-[rgba(6,13,6,0.08)] dark:bg-[#142014] dark:text-[#D4E600] dark:border-[#D4E600]/30">
              {businessVariant.label || t('business.dashboard.eventOrganizerFallback', 'Event Organizer')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#060D06] dark:text-white tracking-tight">
              {displayName}
            </h1>
            {(profile?.is_verified || (businessProfile as any)?.is_verified) && (
              <VerificationBadge size="md" className="shrink-0" />
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#4A554A] dark:text-[#9AA89A] mt-0.5">
            {t('business.dashboard.headerSubtitle', 'Create events, sell tickets and manage your team.')}
          </p>
        </div>

        {/* Cover Banner Card with Edit Button */}
        <div className="relative h-32 sm:h-44 rounded-2xl overflow-hidden border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] bg-[#0D160D] shadow-md">
          <img
            src={bannerImage}
            alt={displayName}
            className="w-full h-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = '/onboarding/screen3-event.png';
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />
          <button
            onClick={() => navigate('/dashboard/business/profile')}
            className="absolute bottom-3 right-3 px-3.5 py-1.5 rounded-xl bg-black/75 hover:bg-black border border-white/15 text-white text-xs font-bold flex items-center gap-1.5 backdrop-blur-md transition-colors"
          >
            <Camera className="w-3.5 h-3.5 text-[#d3da0c]" />
            <span>{t('common.edit', 'Edit')}</span>
          </button>
        </div>

        {/* 4 Primary Action Tiles Row */}
        <div className="grid grid-cols-4 gap-2.5">
          <button
            onClick={() => navigate('/dashboard/business/create-event')}
            className="col-span-1 rounded-2xl bg-[#060D06] hover:opacity-90 text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] p-3 sm:p-4 flex flex-col items-center justify-center gap-1.5 shadow-md dark:shadow-[#D4E600]/20 active:scale-95 transition-all"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
            <span className="text-[0.6875rem] sm:text-xs font-extrabold leading-tight text-center">
              {t('business.dashboard.createEvent', 'Create Event')}
            </span>
          </button>

          <button
            onClick={() => navigate('/scan')}
            className="col-span-1 rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] hover:border-[#233818] dark:hover:border-[#D4E600]/40 p-3 sm:p-4 flex flex-col items-center justify-center gap-1.5 active:scale-95 transition-all shadow-xs dark:shadow-none"
          >
            <ScanLine className="w-5 h-5 text-[#060D06] dark:text-white" />
            <span className="text-[0.6875rem] sm:text-xs font-semibold text-[#060D06] dark:text-[#D4DDD4] leading-tight text-center">
              {t('business.dashboard.scan', 'Scan')}
            </span>
          </button>

          <button
            onClick={() => navigate('/dashboard/business/payouts')}
            className="col-span-1 rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] hover:border-[#233818] dark:hover:border-[#D4E600]/40 p-3 sm:p-4 flex flex-col items-center justify-center gap-1.5 active:scale-95 transition-all shadow-xs dark:shadow-none"
          >
            <Wallet className="w-5 h-5 text-[#060D06] dark:text-white" />
            <span className="text-[0.6875rem] sm:text-xs font-semibold text-[#060D06] dark:text-[#D4DDD4] leading-tight text-center">
              {t('business.dashboard.payouts', 'Payouts')}
            </span>
          </button>

          <button
            onClick={() => navigate('/dashboard/business/staff')}
            className="col-span-1 rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] hover:border-[#233818] dark:hover:border-[#D4E600]/40 p-3 sm:p-4 flex flex-col items-center justify-center gap-1.5 active:scale-95 transition-all shadow-xs dark:shadow-none"
          >
            <Users className="w-5 h-5 text-[#060D06] dark:text-white" />
            <span className="text-[0.6875rem] sm:text-xs font-semibold text-[#060D06] dark:text-[#D4DDD4] leading-tight text-center">
              {t('business.dashboard.team', 'Team')}
            </span>
          </button>
        </div>

        {/* Overview 2x2 Metrics Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#060D06] dark:text-white">{t('business.dashboard.overview', 'Overview')}</h2>
            <div className="relative">
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value as any)}
                aria-label={t('business.dashboard.selectOverviewPeriodAria', 'Select overview period')}
                className="appearance-none bg-[#EBF0DC] dark:bg-[#142014] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] rounded-full pl-3.5 pr-8 py-1.5 text-xs font-semibold text-[#233818] dark:text-[#D4DDD4] focus:outline-none focus:border-[#233818] dark:focus:border-[#D4E600] cursor-pointer"
              >
                <option value="this_month">{t('business.dashboard.periodThisMonth', 'This Month')}</option>
                <option value="this_week">{t('business.dashboard.periodThisWeek', 'This Week')}</option>
                <option value="all_time">{t('business.dashboard.periodAllTime', 'All Time')}</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#233818] dark:text-[#9AA89A] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Total Events */}
            <div
              onClick={() => navigate('/dashboard/business/events')}
              className="rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] p-4 flex flex-col justify-between gap-2.5 cursor-pointer hover:border-[#233818] dark:hover:border-[#D4E600]/40 transition-colors shadow-xs dark:shadow-none"
            >
              <Calendar className="w-5 h-5 text-[#233818] dark:text-[#D4E600]" />
              <div>
                <p className="text-2xl font-extrabold text-[#060D06] dark:text-white leading-tight">
                  {statsLoading ? <Loader2 className="w-5 h-5 animate-spin text-[#233818] dark:text-[#D4E600]" /> : totalEventsCount}
                </p>
                <p className="text-xs text-[#4A554A] dark:text-[#9AA89A] mt-0.5">{t('business.dashboard.totalEvents', 'Total Events')}</p>
              </div>
            </div>

            {/* Tickets Sold */}
            <div
              onClick={() => navigate('/dashboard/business/ticket-orders')}
              className="rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] p-4 flex flex-col justify-between gap-2.5 cursor-pointer hover:border-[#233818] dark:hover:border-[#D4E600]/40 transition-colors shadow-xs dark:shadow-none"
            >
              <Ticket className="w-5 h-5 text-[#233818] dark:text-[#D4E600]" />
              <div>
                <p className="text-2xl font-extrabold text-[#060D06] dark:text-white leading-tight">
                  {statsLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[#233818] dark:text-[#D4E600]" />
                  ) : (
                    ticketsSoldCount.toLocaleString()
                  )}
                </p>
                <p className="text-xs text-[#4A554A] dark:text-[#9AA89A] mt-0.5">{t('business.dashboard.ticketsSold', 'Tickets Sold')}</p>
              </div>
            </div>

            {/* Total Revenue */}
            <div className="rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] p-4 flex flex-col justify-between gap-2.5 shadow-xs dark:shadow-none">
              <div className="flex items-center justify-between">
                <Coins className="w-5 h-5 text-[#233818] dark:text-[#D4E600]" />
                <button
                  onClick={() => {
                    if (revenueUnlocked) {
                      sessionStorage.setItem('biz_revenue_unlocked', '0');
                      setRevenueUnlocked(false);
                    } else {
                      setShowRevenueUnlock(true);
                    }
                  }}
                  className="text-[0.625rem] text-[#233818] dark:text-[#9AA89A] hover:text-[#060D06] dark:hover:text-[#D4E600] flex items-center gap-1"
                  title={revenueUnlocked ? t('business.dashboard.hideRevenue', 'Hide revenue') : t('business.dashboard.unlockRevenue', 'Unlock revenue')}
                >
                  <Lock className="w-3.5 h-3.5" />
                </button>
              </div>
              <div>
                {revenueUnlocked ? (
                  <p className="text-2xl font-extrabold text-[#060D06] dark:text-white leading-tight">
                    ¥{totalRevenueAmount.toLocaleString()}
                  </p>
                ) : (
                  <button onClick={() => setShowRevenueUnlock(true)} className="text-left">
                    <p className="text-2xl font-extrabold text-[#060D06]/60 dark:text-[#9AA89A] tracking-widest leading-tight">
                      ••••••
                    </p>
                  </button>
                )}
                <p className="text-xs text-[#4A554A] dark:text-[#9AA89A] mt-0.5">{t('business.dashboard.totalRevenue', 'Total Revenue')}</p>
              </div>
            </div>

            {/* Attendees */}
            <div
              onClick={() => navigate('/dashboard/business/analytics')}
              className="rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] p-4 flex flex-col justify-between gap-2.5 cursor-pointer hover:border-[#233818] dark:hover:border-[#D4E600]/40 transition-colors shadow-xs dark:shadow-none"
            >
              <Users className="w-5 h-5 text-[#233818] dark:text-[#D4E600]" />
              <div>
                <p className="text-2xl font-extrabold text-[#060D06] dark:text-white leading-tight">
                  {totalAttendeesCount.toLocaleString()}
                </p>
                <p className="text-xs text-[#4A554A] dark:text-[#9AA89A] mt-0.5">{t('business.dashboard.attendees', 'Attendees')}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Pending Table Bookings Alert */}
        {pendingTableOrders.length > 0 && (
          <section className="rounded-2xl border border-amber-500/40 bg-amber-500/10 dark:bg-[#0D160D] dark:border-[#D4E600]/35 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 dark:bg-[#142014] text-amber-700 dark:text-[#D4E600] flex items-center justify-center shrink-0">
                <Wine className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-[#060D06] dark:text-white">
                  {t('business.dashboard.pendingTableBookingsTitle', '{{count}} Table Booking Awaiting Approval', {
                    count: pendingTableOrders.length,
                  })}
                </p>
                <p className="text-xs text-[#4A554A] dark:text-[#D4DDD4] truncate">
                  {pendingTableOrders[0].contact_name} · {pendingTableOrders[0].package?.name || 'Table Package'} • ¥{pendingTableOrders[0].payment_amount?.toLocaleString?.() || pendingTableOrders[0].payment_amount}
                </p>
              </div>
            </div>
            <Link
              to="/dashboard/business/ticket-orders?tab=tables"
              className="px-4 py-2 rounded-xl bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] text-xs font-extrabold hover:opacity-90 transition-opacity shrink-0"
            >
              {t('business.dashboard.reviewTableBookingsCta', 'Review & Approve')} →
            </Link>
          </section>
        )}

        {/* Recent Ticket Orders Section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#060D06] dark:text-white">
              {t('business.dashboard.recentTicketOrders', 'Recent Ticket Orders')}
            </h2>
            <Link
              to="/dashboard/business/ticket-orders"
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#233818] dark:text-[#D4E600]"
            >
              <span>{t('common.viewAll', 'View All')}</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] divide-y divide-[rgba(6,13,6,0.08)] dark:divide-[#D4E600]/[0.10] overflow-hidden shadow-xs dark:shadow-none">
            {ticketOrdersLoading ? (
              <div className="py-10 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#233818] dark:text-[#D4E600]" />
              </div>
            ) : displayedOrders.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#4A554A] dark:text-[#9AA89A]">
                {t('business.dashboard.noOrdersYetShort', 'No ticket orders yet.')}
              </div>
            ) : (
              displayedOrders.slice(0, 5).map((order) => {
                const customerName = order.payer_name || order.user?.name || t('business.dashboard.guestAttendeeFallback', 'Guest Attendee');
                const usedCount = order.tickets?.filter((tk) => tk.is_used).length || 0;
                const totalCount = order.tickets?.length || order.quantity || 1;
                const isCheckedIn =
                  order.status === 'used' || (usedCount > 0 && usedCount === totalCount);

                return (
                  <div
                    key={order.id}
                    onClick={() => navigate('/dashboard/business/ticket-orders')}
                    className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-[#EBF0DC]/40 dark:hover:bg-[#142014]/50 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#EBF0DC] dark:bg-[#142014] flex items-center justify-center text-xs font-extrabold text-[#060D06] dark:text-[#D4E600] shrink-0">
                        {getInitials(customerName)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#060D06] dark:text-white truncate">
                          {customerName}
                        </p>
                        <p className="text-xs text-[#4A554A] dark:text-[#9AA89A] truncate mt-0.5">
                          {order.event?.title || t('business.dashboard.soundItEventFallback', 'Sound It Event')}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="text-sm font-extrabold text-[#233818] dark:text-white">
                        ¥{order.payment_amount}
                      </span>
                      {isCheckedIn ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[0.625rem] font-bold bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/30">
                          {t('business.dashboard.checkedIn', 'Checked In')}
                        </span>
                      ) : order.status === 'approved' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[0.625rem] font-bold bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border border-emerald-500/30">
                          {t('business.dashboard.approved', 'Approved')}
                        </span>
                      ) : order.status === 'rejected' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[0.625rem] font-bold bg-red-500/15 text-red-700 dark:text-red-400 border border-red-500/30">
                          {t('business.dashboard.rejected', 'Rejected')}
                        </span>
                      ) : (
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <span className="px-2.5 py-0.5 rounded-full text-[0.625rem] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-400 border border-amber-500/30">
                            {t('business.dashboard.pending', 'Pending')}
                          </span>
                          {session?.access_token && (
                            <>
                              <button
                                onClick={() => handleApproveOrder(order.id)}
                                disabled={processingOrderId === order.id}
                                className="w-6 h-6 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center"
                                title={t('business.dashboard.approve', 'Approve')}
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleRejectOrder(order.id)}
                                disabled={processingOrderId === order.id}
                                className="w-6 h-6 rounded-md bg-red-500/15 text-red-700 dark:text-red-400 flex items-center justify-center"
                                title={t('business.dashboard.reject', 'Reject')}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Additional Organizer Workspace Tools */}
        <section className="pt-2 space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#233818] dark:text-[#9AA89A]">
            {t('business.dashboard.workspaceMediaTools', 'Workspace & Media Tools')}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              onClick={() => navigate('/dashboard/business/gallery')}
              className="rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] p-3.5 text-left hover:border-[#233818] dark:hover:border-[#D4E600]/40 transition-colors shadow-xs dark:shadow-none"
            >
              <Images className="w-4 h-4 text-[#233818] dark:text-[#D4E600] mb-2" />
              <p className="text-xs font-bold text-[#060D06] dark:text-white">{t('business.dashboard.galleryAndMedia', 'Gallery & Media')}</p>
              <p className="text-[0.625rem] text-[#4A554A] dark:text-[#9AA89A] mt-0.5">{t('business.dashboard.galleryAndMediaDesc', 'Photos & cloud links')}</p>
            </button>

            <button
              onClick={() => navigate('/dashboard/business/promoters')}
              className="rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] p-3.5 text-left hover:border-[#233818] dark:hover:border-[#D4E600]/40 transition-colors shadow-xs dark:shadow-none"
            >
              <Share2 className="w-4 h-4 text-[#233818] dark:text-[#D4E600] mb-2" />
              <p className="text-xs font-bold text-[#060D06] dark:text-white">{t('business.dashboard.promoters', 'Promoters')}</p>
              <p className="text-[0.625rem] text-[#4A554A] dark:text-[#9AA89A] mt-0.5">{t('business.dashboard.referralTracking', 'Referral tracking')}</p>
            </button>

            <button
              onClick={() => navigate('/dashboard/business/analytics')}
              className="rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] p-3.5 text-left hover:border-[#233818] dark:hover:border-[#D4E600]/40 transition-colors shadow-xs dark:shadow-none"
            >
              <BarChart3 className="w-4 h-4 text-[#233818] dark:text-[#D4E600] mb-2" />
              <p className="text-xs font-bold text-[#060D06] dark:text-white">{t('business.dashboard.analytics', 'Analytics')}</p>
              <p className="text-[0.625rem] text-[#4A554A] dark:text-[#9AA89A] mt-0.5">{t('business.dashboard.salesAndInsights', 'Sales & insights')}</p>
            </button>

            <button
              onClick={() => setIsBroadcastOpen(true)}
              className="rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] p-3.5 text-left hover:border-[#233818] dark:hover:border-[#D4E600]/40 transition-colors shadow-xs dark:shadow-none"
            >
              <Megaphone className="w-4 h-4 text-[#233818] dark:text-[#D4E600] mb-2" />
              <p className="text-xs font-bold text-[#060D06] dark:text-white">{t('business.dashboard.broadcast', 'Broadcast')}</p>
              <p className="text-[0.625rem] text-[#4A554A] dark:text-[#9AA89A] mt-0.5">{t('business.dashboard.notifyAttendees', 'Notify attendees')}</p>
            </button>
          </div>
        </section>
      </div>

      {/* Revenue Unlock Modal */}
      {showRevenueUnlock && (
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-[80] p-4"
          onClick={() => setShowRevenueUnlock(false)}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-white/10 rounded-2xl p-6 w-full max-w-sm shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#020b00] dark:text-white">{t('business.dashboard.unlockRevenueTitle', 'Unlock Revenue')}</h3>
              <button
                onClick={() => setShowRevenueUnlock(false)}
                className="w-8 h-8 bg-black/5 dark:bg-white/10 rounded-lg flex items-center justify-center text-gray-500 dark:text-gray-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-gray-600 dark:text-gray-400 text-sm mb-4">
              {t('business.dashboard.unlockRevenueDesc', 'Enter your account password to view total revenue.')}
            </p>
            <input
              type="password"
              value={unlockPassword}
              onChange={(e) => setUnlockPassword(e.target.value)}
              placeholder={t('business.dashboard.enterPasswordPlaceholder', 'Enter password')}
              className="w-full bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 text-[#020b00] dark:text-white text-sm focus:border-[#d3da0c] outline-none mb-4"
              onKeyDown={(e) => e.key === 'Enter' && handleUnlockRevenue()}
            />
            <button
              onClick={handleUnlockRevenue}
              disabled={unlockLoading || !unlockPassword.trim()}
              className="w-full py-3 bg-[#d3da0c] text-black text-sm font-extrabold rounded-xl hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {unlockLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> {t('business.dashboard.verifying', 'Verifying...')}
                </>
              ) : (
                t('business.dashboard.unlockButton', 'Unlock')
              )}
            </button>
          </motion.div>
        </div>
      )}

      {/* Edit Event Modal */}
      {editingEvent && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex flex-col justify-end md:justify-center z-[80] p-0 md:p-4">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/20 rounded-t-2xl md:rounded-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] w-full max-w-lg md:mx-auto max-h-[88dvh] overflow-y-auto shadow-xl"
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-bold text-[#020b00] dark:text-white">
                {t('business.dashboard.editEventTitle', 'Edit Event')}
              </h3>
              <button
                onClick={() => setEditingEvent(null)}
                className="w-8 h-8 bg-black/5 dark:bg-white/10 rounded-lg flex items-center justify-center text-gray-500 dark:text-gray-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-gray-600 dark:text-gray-400 text-xs mb-1.5 block font-medium">
                  {t('business.dashboard.eventTitleLabel', 'Event Title *')}
                </label>
                <input
                  type="text"
                  value={editEventForm.title}
                  onChange={(e) => setEditEventForm((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 text-[#020b00] dark:text-white text-sm focus:border-[#d3da0c] outline-none"
                />
              </div>
              <div>
                <label className="text-gray-600 dark:text-gray-400 text-xs mb-1.5 block font-medium">
                  {t('business.dashboard.descriptionLabel', 'Description')}
                </label>
                <textarea
                  value={editEventForm.description}
                  onChange={(e) =>
                    setEditEventForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  rows={3}
                  className="w-full bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 text-[#020b00] dark:text-white text-sm focus:border-[#d3da0c] outline-none resize-none"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setEditingEvent(null)}
                  className="flex-1 py-3 bg-neutral-100 dark:bg-white/10 text-[#020b00] dark:text-white text-sm font-semibold rounded-xl"
                >
                  {t('business.dashboard.cancel', 'Cancel')}
                </button>
                <button
                  onClick={handleUpdateEvent}
                  disabled={isUpdatingEvent}
                  className="flex-1 py-3 bg-[#d3da0c] text-black text-sm font-extrabold rounded-xl disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isUpdatingEvent ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> {t('business.dashboard.saving', 'Saving...')}
                    </>
                  ) : (
                    t('business.dashboard.saveChanges', 'Save Changes')
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Screenshot Modal */}
      {selectedScreenshot && (
        <div
          className="fixed inset-0 bg-black/90 backdrop-blur-sm flex items-center justify-center z-[80] p-4"
          onClick={() => setSelectedScreenshot(null)}
        >
          <div className="relative max-w-3xl w-full">
            <button
              onClick={() => setSelectedScreenshot(null)}
              className="absolute top-3 right-3 z-10 w-9 h-9 bg-black/60 rounded-full flex items-center justify-center text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <img src={selectedScreenshot} alt={t('business.dashboard.screenshot', 'Screenshot')} className="w-full h-auto rounded-2xl" />
          </div>
        </div>
      )}

      {/* QR Modal */}
      {selectedQr && (
        <div
          className="fixed inset-0 bg-black/90 backdrop-blur-sm flex items-center justify-center z-[80] p-4"
          onClick={() => setSelectedQr(null)}
        >
          <div
            className="bg-white p-6 rounded-2xl text-center max-w-xs w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <img src={selectedQr} alt={t('business.dashboard.ticketQrCode', 'Ticket QR Code')} className="w-full aspect-square mx-auto" />
            <p className="text-black mt-3 font-semibold text-sm">{t('business.dashboard.ticketQrCode', 'Ticket QR Code')}</p>
          </div>
        </div>
      )}

      <BroadcastAnnouncementModal
        isOpen={isBroadcastOpen}
        onClose={() => setIsBroadcastOpen(false)}
      />
    </div>
  );
};

export default BusinessDashboard;
