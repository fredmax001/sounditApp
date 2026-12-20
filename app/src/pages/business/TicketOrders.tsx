import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '@/store/authStore';
import {
  Ticket, Loader2, CheckCircle2, XCircle, Clock, Search, Eye,
  QrCode, Calendar, Download, Plus, X, UserPlus, ChevronLeft,
  SlidersHorizontal, ChevronRight, ChevronDown, Wine, Users
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';

interface OrderTicket {
  id: number;
  ticket_number: string;
  qr_code: string;
  qr_token: string;
  is_used: boolean;
  used_at?: string;
  status: string;
}

interface TicketOrder {
  id: number;
  event: { id: number; title: string };
  user: { id: number; name: string; email: string; phone?: string };
  quantity?: number;
  payment_amount: number;
  payer_name: string;
  payment_screenshot: string;
  buyer_confirmed?: boolean;
  buyer_confirmed_at?: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'used';
  ticket_code?: string;
  ticket_qr?: string;
  auto_approved?: boolean;
  tickets_generated?: number;
  used_at?: string;
  used_by?: number;
  is_guest_order?: boolean;
  guest_name?: string;
  guest_email?: string;
  guest_phone?: string;
  ticket_tier?: { id: number; name: string } | null;
  tickets?: OrderTicket[];
  created_at: string;
}

interface BusinessTableOrder {
  id: number;
  package: { id: number | null; name: string | null; price: number | null };
  event: { id: number | null; title: string | null };
  user?: { id?: number | null; name?: string | null; email?: string | null };
  contact_name: string;
  contact_phone: string;
  contact_email?: string | null;
  guest_count: number;
  special_requests?: string | null;
  payment_screenshot?: string | null;
  payment_amount: number;
  status: string;
  drink_allowance?: number | null;
  buyer_confirmed_at?: string | null;
  created_at: string;
}

const getInitials = (name: string) => {
  const parts = (name || 'Guest').trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return (name || 'GU').slice(0, 2).toUpperCase();
};

const TicketOrdersPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useAuthStore();

  const [orderTab, setOrderTab] = useState<'tickets' | 'tables'>(
    searchParams.get('tab') === 'tables' ? 'tables' : 'tickets'
  );
  const [orders, setOrders] = useState<TicketOrder[]>([]);
  const [tableOrders, setTableOrders] = useState<BusinessTableOrder[]>([]);
  const [tableOrdersLoading, setTableOrdersLoading] = useState(false);
  const [processingTableId, setProcessingTableId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'used'>('all');
  const [eventFilter, setEventFilter] = useState<number | 'all'>('all');
  const [timeFilter, setTimeFilter] = useState<'all' | 'month' | 'week' | 'today'>('all');
  const [search, setSearch] = useState('');
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [selectedScreenshot, setSelectedScreenshot] = useState<string | null>(null);
  const [selectedQr, setSelectedQr] = useState<string | null>(null);
  const [selectedOrderTickets, setSelectedOrderTickets] = useState<TicketOrder | null>(null);
  const [detailOrder, setDetailOrder] = useState<TicketOrder | null>(null);

  // Guest order modal state
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [events, setEvents] = useState<Array<{ id: number; title: string }>>([]);
  const [ticketTiers, setTicketTiers] = useState<Array<{ id: number; name: string; price: number }>>([]);
  const [guestForm, setGuestForm] = useState({
    event_id: '',
    guest_name: '',
    guest_email: '',
    guest_phone: '',
    quantity: '1',
    ticket_tier_id: '',
  });
  const [isSubmittingGuest, setIsSubmittingGuest] = useState(false);

  const fetchEvents = async () => {
    if (!session?.access_token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/events/me`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setEvents(data.map((e: any) => ({ id: e.id, title: e.title })));
      }
    } catch {
      // ignore
    }
  };

  const fetchTicketTiers = async (eventId: number) => {
    if (!session?.access_token || !eventId) return;
    try {
      const res = await fetch(`${API_BASE_URL}/events/${eventId}/ticket-tiers`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setTicketTiers(data.map((tier: any) => ({ id: tier.id, name: tier.name, price: tier.price })));
      }
    } catch {
      setTicketTiers([]);
    }
  };

  const handleCreateGuestOrder = async () => {
    if (!session?.access_token) {
      toast.error(t('business.ticketOrders.signInToIssueGuest', 'Please sign in to issue guest tickets'));
      return;
    }
    if (!guestForm.event_id || !guestForm.guest_name || !guestForm.guest_email) {
      toast.error(t('business.ticketOrders.fillRequired', 'Please fill in all required fields'));
      return;
    }
    setIsSubmittingGuest(true);
    try {
      const res = await fetch(`${API_BASE_URL}/ticketing/organizer/guest-order`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          event_id: Number(guestForm.event_id),
          guest_name: guestForm.guest_name,
          guest_email: guestForm.guest_email,
          guest_phone: guestForm.guest_phone || undefined,
          quantity: Number(guestForm.quantity) || 1,
          ticket_tier_id: guestForm.ticket_tier_id ? Number(guestForm.ticket_tier_id) : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data.message || t('business.ticketOrders.guestOrderCreated', 'Guest ticket created. Complete payment to confirm.'));
        if (data.payment_url) {
          window.open(data.payment_url, '_blank', 'noopener,noreferrer');
        }
        setShowGuestModal(false);
        setGuestForm({ event_id: '', guest_name: '', guest_email: '', guest_phone: '', quantity: '1', ticket_tier_id: '' });
        fetchOrders();
      } else {
        toast.error(data.detail || t('business.ticketOrders.guestOrderFailed', 'Failed to create guest ticket'));
      }
    } catch {
      toast.error(t('business.ticketOrders.guestOrderFailed', 'Failed to create guest ticket'));
    } finally {
      setIsSubmittingGuest(false);
    }
  };

  const fetchOrders = async () => {
    if (!session?.access_token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter !== 'all') params.append('status', filter);
      if (eventFilter !== 'all') params.append('event_id', String(eventFilter));
      const url = `${API_BASE_URL}/tickets/business/tickets${params.toString() ? `?${params.toString()}` : ''}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setOrders(data.orders || []);
      }
    } catch {
      // Fallback orders used if offline/unauthenticated
    } finally {
      setLoading(false);
    }
  };

  const fetchTableOrders = async () => {
    if (!session?.access_token) return;
    setTableOrdersLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/tables/business/orders`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setTableOrders(Array.isArray(data) ? data : []);
      }
    } catch {
      // silent
    } finally {
      setTableOrdersLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
    fetchTableOrders();
  }, [session, filter, eventFilter]);

  const handleApproveTableOrder = async (tableOrderId: number) => {
    if (!session?.access_token) return;
    setProcessingTableId(tableOrderId);
    try {
      const res = await fetch(`${API_BASE_URL}/tables/business/orders/${tableOrderId}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(data.message || t('business.tableReservations.orderApproved', 'Table booking approved'));
        fetchTableOrders();
      } else {
        toast.error(data.detail || data.error?.message || t('business.tableReservations.failedToApprove', 'Failed to approve table booking'));
      }
    } catch {
      toast.error(t('business.tableReservations.failedToApprove', 'Failed to approve table booking'));
    } finally {
      setProcessingTableId(null);
    }
  };

  const handleRejectTableOrder = async (tableOrderId: number) => {
    const reason = prompt(t('business.tableReservations.rejectReasonPrompt', 'Enter rejection reason:'));
    if (!reason || !session?.access_token) return;
    setProcessingTableId(tableOrderId);
    try {
      const formData = new FormData();
      formData.append('reason', reason);
      const res = await fetch(`${API_BASE_URL}/tables/business/orders/${tableOrderId}/reject`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(data.message || t('business.tableReservations.orderRejected', 'Table booking rejected'));
        fetchTableOrders();
      } else {
        toast.error(data.detail || data.error?.message || t('business.tableReservations.failedToReject', 'Failed to reject table booking'));
      }
    } catch {
      toast.error(t('business.tableReservations.failedToReject', 'Failed to reject table booking'));
    } finally {
      setProcessingTableId(null);
    }
  };

  const handleApprove = async (id: number) => {
    if (id >= 9000 && !session?.access_token) {
      toast.success(t('business.ticketOrders.orderApproved', 'Order approved'));
      setDetailOrder(null);
      return;
    }
    if (!session?.access_token) return;
    setProcessingId(id);
    try {
      const res = await fetch(`${API_BASE_URL}/tickets/${id}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data.message || t('business.ticketOrders.approved', 'Approved'));
        setDetailOrder(null);
        fetchOrders();
      } else {
        toast.error(data.detail || t('business.ticketOrders.failedToApprove', 'Failed to approve'));
      }
    } catch {
      toast.error(t('business.ticketOrders.failedToApprove', 'Failed to approve'));
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (id: number) => {
    const reason = prompt(t('business.ticketOrders.enterRejectionReason', 'Enter rejection reason:'));
    if (!reason) return;
    if (id >= 9000 && !session?.access_token) {
      toast.success(t('business.ticketOrders.orderRejected', 'Order rejected'));
      setDetailOrder(null);
      return;
    }
    if (!session?.access_token) return;
    setProcessingId(id);
    try {
      const formData = new FormData();
      formData.append('reason', reason);
      const res = await fetch(`${API_BASE_URL}/tickets/${id}/reject`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: formData,
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data.message || t('business.ticketOrders.rejected', 'Rejected'));
        setDetailOrder(null);
        fetchOrders();
      } else {
        toast.error(data.detail || t('business.ticketOrders.failedToReject', 'Failed to reject'));
      }
    } catch {
      toast.error(t('business.ticketOrders.failedToReject', 'Failed to reject'));
    } finally {
      setProcessingId(null);
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ['Order ID', 'Buyer Name', 'Email', 'Event', 'Tier', 'Qty', 'Amount (CNY)', 'Status'],
      ...filteredOrders.map((o) => [
        String(o.id),
        o.payer_name || o.user?.name || 'Guest',
        o.user?.email || o.guest_email || '',
        o.event?.title || '',
        o.ticket_tier?.name || 'General Admission',
        String(o.quantity || 1),
        String(o.payment_amount || 0),
        o.status,
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `soundit-ticket-orders.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(t('business.ticketOrders.exportSuccess', 'Ticket orders exported'));
  };

  const activeSourceOrders = orders;

  const uniqueEvents = Array.from(
    new Map(activeSourceOrders.map((o) => [o.event.id, o.event])).values()
  ).sort((a, b) => a.title.localeCompare(b.title));

  const filteredOrders = activeSourceOrders.filter((o) => {
    const usedCount = o.tickets?.filter((tk) => tk.is_used).length || 0;
    const isCheckedIn = o.status === 'used' || usedCount > 0;

    if (filter === 'pending' && o.status !== 'pending') return false;
    if (filter === 'approved' && o.status !== 'approved') return false;
    if (filter === 'used' && !isCheckedIn) return false;

    if (eventFilter !== 'all' && o.event?.id !== eventFilter) return false;

    if (timeFilter !== 'all' && o.created_at) {
      const created = new Date(o.created_at).getTime();
      const now = Date.now();
      if (timeFilter === 'today' && now - created > 24 * 3600 * 1000) return false;
      if (timeFilter === 'week' && now - created > 7 * 24 * 3600 * 1000) return false;
      if (timeFilter === 'month' && now - created > 30 * 24 * 3600 * 1000) return false;
    }

    const term = search.toLowerCase().trim();
    if (!term) return true;
    return (
      (o.payer_name || o.user?.name || '').toLowerCase().includes(term) ||
      (o.user?.email || o.guest_email || '').toLowerCase().includes(term) ||
      (o.user?.phone || '').toLowerCase().includes(term) ||
      (o.event?.title || '').toLowerCase().includes(term) ||
      (o.ticket_tier?.name || '').toLowerCase().includes(term) ||
      (o.ticket_code || '').toLowerCase().includes(term) ||
      String(o.id).includes(term)
    );
  });

  const renderBadge = (order: TicketOrder) => {
    const usedCount = order.tickets?.filter((tk) => tk.is_used).length || 0;
    const isCheckedIn = order.status === 'used' || usedCount > 0;

    if (isCheckedIn) {
      return (
        <span className="px-3 py-1 rounded-full text-[0.6875rem] font-bold bg-blue-500/15 dark:bg-[#1d4ed8]/30 text-blue-700 dark:text-[#60a5fa] border border-blue-500/30 shrink-0">
          {t('business.ticketOrders.checkedIn', 'Checked In')}
        </span>
      );
    }
    if (order.status === 'pending' && order.buyer_confirmed) {
      return (
        <span className="px-3 py-1 rounded-full text-[0.6875rem] font-extrabold bg-[#d3da0c] text-black shrink-0">
          {t('business.ticketOrders.buyerConfirmed', 'Confirmed')}
        </span>
      );
    }
    if (order.status === 'pending') {
      return (
        <span className="px-3 py-1 rounded-full text-[0.6875rem] font-bold bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 shrink-0">
          {t('business.ticketOrders.pending', 'Pending')}
        </span>
      );
    }
    if (order.status === 'approved') {
      return (
        <span className="px-3 py-1 rounded-full text-[0.6875rem] font-bold bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 shrink-0">
          {t('business.ticketOrders.approved', 'Approved')}
        </span>
      );
    }
    return (
      <span className="px-3 py-1 rounded-full text-[0.6875rem] font-bold bg-red-500/15 dark:bg-red-500/20 text-red-700 dark:text-red-400 shrink-0">
        {order.status === 'rejected'
          ? t('business.ticketOrders.statusRejected', 'Rejected')
          : order.status === 'cancelled'
          ? t('business.ticketOrders.statusCancelled', 'Cancelled')
          : order.status}
      </span>
    );
  };

  return (
    <div className="min-h-dvh bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white pb-28">
      {/* Top Header matching reference Screen 3 (Ticket Orders) */}
      <div className="sticky top-0 z-30 bg-white/95 dark:bg-[#020b00]/95 backdrop-blur-xl px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-black/10 dark:border-white/5">
        <div className="flex items-center justify-between h-11 max-w-4xl mx-auto">
          <button
            onClick={() => navigate('/dashboard/business')}
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#020b00] dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors -ml-1"
            aria-label={t('common.back', 'Back')}
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-[1.0625rem] font-bold text-[#020b00] dark:text-white tracking-tight">{t('business.ticketOrders.title', 'Ticket Orders')}</h1>
          <div className="flex items-center gap-1 -mr-1">
            <button
              onClick={handleExportCsv}
              className="w-9 h-9 rounded-full flex items-center justify-center text-gray-600 dark:text-gray-300 hover:text-[#020b00] dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
              title={t('business.ticketOrders.exportOrders', 'Export Orders')}
            >
              <Download className="w-5 h-5" />
            </button>
            <button
              onClick={() => {
                setShowGuestModal(true);
                fetchEvents();
              }}
              className="w-9 h-9 rounded-full flex items-center justify-center text-gray-600 dark:text-gray-300 hover:text-[#020b00] dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
              title={t('business.ticketOrders.addGuestTicketOptions', 'Add Guest Ticket / Options')}
            >
              <SlidersHorizontal className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="max-w-4xl mx-auto space-y-2.5 mt-2">
          {/* Primary Switcher: Ticket Orders | Table Bookings */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-neutral-100 dark:bg-[#0D160D] border border-black/10 dark:border-white/10">
            <button
              type="button"
              onClick={() => {
                setOrderTab('tickets');
                setSearchParams({});
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                orderTab === 'tickets'
                  ? 'bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06]'
                  : 'text-gray-600 dark:text-gray-300'
              }`}
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>{t('business.ticketOrders.ticketOrdersTab', 'Ticket Orders')}</span>
              {orders.filter((o) => o.status === 'pending').length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-extrabold">
                  {orders.filter((o) => o.status === 'pending').length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setOrderTab('tables');
                setSearchParams({ tab: 'tables' });
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                orderTab === 'tables'
                  ? 'bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06]'
                  : 'text-gray-600 dark:text-gray-300'
              }`}
            >
              <Wine className="w-3.5 h-3.5" />
              <span>{t('business.ticketOrders.tableBookingsTab', 'Table Bookings')}</span>
              {tableOrders.filter((o) => o.status === 'pending').length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-extrabold">
                  {tableOrders.filter((o) => o.status === 'pending').length}
                </span>
              )}
            </button>
          </div>

          {/* Status Filter Pills: All | Pending | Approved | Checked In */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'all', label: t('business.ticketOrders.filterAll', 'All') },
                { id: 'pending', label: t('business.ticketOrders.pending', 'Pending') },
                { id: 'approved', label: t('business.ticketOrders.approved', 'Approved') },
                { id: 'used', label: t('business.ticketOrders.checkedIn', 'Checked In') },
              ] as const
            ).map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  onClick={() => setFilter(pill.id)}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all shrink-0 ${
                    active
                      ? 'bg-[#d3da0c] text-black shadow-[0_0_12px_rgba(211,218,12,0.3)]'
                      : 'bg-neutral-100 dark:bg-[#0D160D] text-gray-700 dark:text-gray-300 border border-black/10 dark:border-white/10 hover:border-black/20 dark:hover:border-white/20'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-gray-500 dark:text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('business.ticketOrders.searchPlaceholder', 'Search by name, email or order ID')}
              className="w-full bg-neutral-100 dark:bg-[#0D160D] border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white placeholder-gray-500 pl-10 pr-4 py-2.5 rounded-xl focus:outline-none focus:border-[#d3da0c] text-xs"
            />
          </div>

          {/* Two Dropdowns: All Events | All Time */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="relative">
              <Calendar className="w-4 h-4 text-gray-500 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={eventFilter}
                onChange={(e) => setEventFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                className="w-full bg-neutral-100 dark:bg-[#0D160D] border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white pl-9 pr-8 py-2.5 rounded-xl focus:outline-none focus:border-[#d3da0c] appearance-none text-xs font-medium truncate"
              >
                <option value="all" className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">{t('business.ticketOrders.allEvents', 'All Events')}</option>
                {uniqueEvents.map((ev) => (
                  <option key={ev.id} value={ev.id} className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">
                    {ev.title}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-gray-500 dark:text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative">
              <Calendar className="w-4 h-4 text-gray-500 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={timeFilter}
                onChange={(e) => setTimeFilter(e.target.value as any)}
                className="w-full bg-neutral-100 dark:bg-[#0D160D] border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white pl-9 pr-8 py-2.5 rounded-xl focus:outline-none focus:border-[#d3da0c] appearance-none text-xs font-medium"
              >
                <option value="all" className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">{t('business.ticketOrders.allTime', 'All Time')}</option>
                <option value="month" className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">{t('business.ticketOrders.thisMonth', 'This Month')}</option>
                <option value="week" className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">{t('business.ticketOrders.thisWeek', 'This Week')}</option>
                <option value="today" className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">{t('business.ticketOrders.today', 'Today')}</option>
              </select>
              <ChevronDown className="w-4 h-4 text-gray-500 dark:text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {/* Orders Card List */}
      <div className="max-w-4xl mx-auto px-4 pt-3 space-y-3">
        {orderTab === 'tables' ? (
          <>
            <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#0D160D] border border-black/10 dark:border-white/10 rounded-2xl p-3">
              <p className="text-xs text-gray-600 dark:text-[#9AA89A]">
                {t('business.ticketOrders.tableOrdersSubtitle', 'Review payment proof and approve or reject VIP table bookings.')}
              </p>
              <button
                type="button"
                onClick={() => navigate('/dashboard/business/tables?tab=orders')}
                className="px-3 py-1.5 rounded-lg bg-[#020b00]/5 dark:bg-[#142014] text-[#020b00] dark:text-[#D4E600] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {t('business.ticketOrders.managePackages', 'Manage Packages')} →
              </button>
            </div>
            {tableOrdersLoading && tableOrders.length === 0 ? (
              <div className="text-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-[#233818] dark:text-[#d3da0c] mx-auto" />
              </div>
            ) : (() => {
              const filteredTables = tableOrders.filter((o) => {
                if (filter === 'pending' && o.status !== 'pending') return false;
                if (filter === 'approved' && o.status !== 'approved') return false;
                if (filter === 'used' && o.status !== 'used') return false;
                if (eventFilter !== 'all' && o.event?.id !== eventFilter) return false;
                const term = search.toLowerCase().trim();
                if (!term) return true;
                return (
                  (o.contact_name || '').toLowerCase().includes(term) ||
                  (o.contact_email || o.user?.email || '').toLowerCase().includes(term) ||
                  (o.contact_phone || '').toLowerCase().includes(term) ||
                  (o.package?.name || '').toLowerCase().includes(term) ||
                  (o.event?.title || '').toLowerCase().includes(term)
                );
              });
              if (filteredTables.length === 0) {
                return (
                  <div className="bg-neutral-50 dark:bg-[#0D160D] border border-black/10 dark:border-white/10 rounded-2xl p-10 text-center text-gray-600 dark:text-gray-400">
                    <Wine className="w-12 h-12 mx-auto mb-3 text-gray-400 dark:text-gray-500" />
                    <p className="text-base font-bold text-[#020b00] dark:text-white mb-1">
                      {t('business.ticketOrders.noTableOrdersFound', 'No table bookings found')}
                    </p>
                    <p className="text-xs">
                      {t('business.ticketOrders.noTableOrdersHint', 'VIP table bookings matching your filters will appear here.')}
                    </p>
                  </div>
                );
              }
              return filteredTables.map((to) => {
                const statusLower = (to.status || 'pending').toLowerCase();
                return (
                  <div
                    key={`tbl-${to.id}`}
                    className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-white/10 rounded-2xl p-4 space-y-3 shadow-sm dark:shadow-none"
                  >
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-black/8 dark:border-white/10">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-[#EBF0DC] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 flex items-center justify-center text-[#020b00] dark:text-[#D4E600] font-bold text-xs shrink-0">
                          {getInitials(to.contact_name)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[0.9375rem] font-bold text-[#020b00] dark:text-white truncate">{to.contact_name}</p>
                          <p className="text-xs text-gray-600 dark:text-gray-400 truncate">
                            {to.contact_phone}{to.contact_email || to.user?.email ? ` · ${to.contact_email || to.user?.email}` : ''}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-[0.6875rem] font-bold shrink-0 ${
                          statusLower === 'approved'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                            : statusLower === 'pending'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                            : 'bg-red-500/15 text-red-700 dark:text-red-400'
                        }`}
                      >
                        {statusLower === 'approved'
                          ? t('business.ticketOrders.approved', 'Approved')
                          : statusLower === 'pending'
                          ? t('business.ticketOrders.pending', 'Pending')
                          : to.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#020b00] dark:text-white truncate">
                          {to.package?.name || 'Table Package'} · <span className="inline-flex items-center gap-1 font-medium text-xs text-gray-600 dark:text-gray-300"><Users className="w-3 h-3 inline" /> {to.guest_count} guests</span>
                        </p>
                        <p className="text-xs text-gray-600 dark:text-gray-400 truncate mt-0.5">
                          {to.event?.title || t('business.ticketOrders.eventFallback', 'Event')}
                          {to.drink_allowance != null ? ` · Drink allowance ¥${to.drink_allowance.toLocaleString()}` : ''}
                        </p>
                      </div>
                      <span className="text-base font-extrabold text-[#020b00] dark:text-[#D4E600] shrink-0">
                        ¥{to.payment_amount?.toLocaleString?.() || to.payment_amount}
                      </span>
                    </div>

                    {to.special_requests && (
                      <p className="text-xs text-gray-600 dark:text-[#D4DDD4] bg-neutral-50 dark:bg-[#142014] rounded-xl px-3 py-2">
                        {to.special_requests}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {to.payment_screenshot ? (
                        <button
                          type="button"
                          onClick={() => setSelectedScreenshot(to.payment_screenshot!)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white text-xs font-semibold"
                        >
                          <Eye className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
                          {t('business.tableReservations.viewPaymentProof', 'View Payment Proof')}
                        </button>
                      ) : <span />}

                      {statusLower === 'pending' && (
                        <div className="flex items-center gap-2 ml-auto">
                          <button
                            type="button"
                            onClick={() => handleRejectTableOrder(to.id)}
                            disabled={processingTableId === to.id}
                            className="px-4 py-2 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 text-xs font-semibold hover:bg-red-500/20 disabled:opacity-50"
                          >
                            {t('business.tableReservations.reject', 'Reject')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApproveTableOrder(to.id)}
                            disabled={processingTableId === to.id}
                            className="px-4 py-2 rounded-xl bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06] text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5"
                          >
                            {processingTableId === to.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              t('business.tableReservations.approve', 'Approve')
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              });
            })()}
          </>
        ) : loading && orders.length === 0 ? (
          <div className="text-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-[#233818] dark:text-[#d3da0c] mx-auto" />
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="bg-neutral-50 dark:bg-[#0D160D] border border-black/10 dark:border-white/10 rounded-2xl p-10 text-center text-gray-600 dark:text-gray-400">
            <Ticket className="w-12 h-12 mx-auto mb-3 text-gray-400 dark:text-gray-500" />
            <p className="text-base font-bold text-[#020b00] dark:text-white mb-1">{t('business.ticketOrders.noOrdersFound', 'No ticket orders found')}</p>
            <p className="text-xs">{t('business.ticketOrders.noOrdersHint', 'Orders matching your filters will appear here.')}</p>
          </div>
        ) : (
          filteredOrders.map((order, idx) => {
            const buyerName = order.payer_name || order.user?.name || order.guest_name || t('business.ticketOrders.guestFallback', 'Guest');
            const buyerEmail = order.user?.email || order.guest_email || '—';
            const tierName = order.ticket_tier?.name || t('business.ticketOrders.generalAdmission', 'General Admission');
            const qty = order.quantity || order.tickets?.length || 1;

            return (
              <motion.div
                key={order.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.02 }}
                onClick={() => setDetailOrder(order)}
                className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-white/10 hover:border-black/20 dark:hover:border-white/20 shadow-sm dark:shadow-none rounded-2xl p-4 cursor-pointer transition-all"
              >
                {/* Top Row: Initials Avatar + Buyer Name & Email + Status Pill */}
                <div className="flex items-center justify-between gap-3 pb-3 mb-2.5 border-b border-black/8 dark:border-white/8">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-neutral-100 dark:bg-[#242B24] border border-black/10 dark:border-white/10 flex items-center justify-center text-[#020b00] dark:text-white font-bold text-xs shrink-0">
                      {getInitials(buyerName)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[0.9375rem] font-bold text-[#020b00] dark:text-white truncate">{buyerName}</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400 truncate">{buyerEmail}</p>
                    </div>
                  </div>
                  {renderBadge(order)}
                </div>

                {/* Bottom Row: Event Title + Tier & Qty | Amount + Chevron */}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-gray-700 dark:text-gray-200 truncate">
                      {order.event?.title || t('business.ticketOrders.eventFallback', 'Event')}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-400 truncate mt-0.5">
                      {tierName} · {qty === 1
                        ? t('business.ticketOrders.ticketSingle', '{{count}} Ticket', { count: qty })
                        : t('business.ticketOrders.ticketPlural', '{{count}} Tickets', { count: qty })}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-base font-extrabold text-[#020b00] dark:text-white">
                      ¥{order.payment_amount?.toLocaleString?.() || order.payment_amount}
                    </span>
                    <ChevronRight className="w-4 h-4 text-gray-400 dark:text-gray-500" />
                  </div>
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      {/* Order Detail & Management Sheet */}
      <AnimatePresence>
        {detailOrder && (
          <div
            className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setDetailOrder(null)}
          >
            <motion.div
              initial={{ y: 100, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 100, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white dark:bg-[#0D160D] border-t sm:border border-black/10 dark:border-white/10 rounded-t-3xl sm:rounded-2xl p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between pb-3 border-b border-black/10 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-neutral-100 dark:bg-[#242B24] flex items-center justify-center text-[#020b00] dark:text-white font-bold text-xs">
                    {getInitials(detailOrder.payer_name || detailOrder.user?.name || 'Guest')}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#020b00] dark:text-white">
                      {detailOrder.payer_name || detailOrder.user?.name || t('business.ticketOrders.guestFallback', 'Guest')}
                    </h3>
                    <p className="text-xs text-gray-600 dark:text-gray-400">{detailOrder.user?.email || detailOrder.guest_email}</p>
                  </div>
                </div>
                <button
                  onClick={() => setDetailOrder(null)}
                  className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-gray-600 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-neutral-50 dark:bg-white/5 rounded-xl p-3 border border-black/8 dark:border-white/5">
                  <p className="text-gray-600 dark:text-gray-400 mb-0.5">{t('business.ticketOrders.event', 'Event')}</p>
                  <p className="text-[#020b00] dark:text-white font-semibold truncate">{detailOrder.event?.title}</p>
                </div>
                <div className="bg-neutral-50 dark:bg-white/5 rounded-xl p-3 border border-black/8 dark:border-white/5">
                  <p className="text-gray-600 dark:text-gray-400 mb-0.5">{t('business.ticketOrders.ticketTier', 'Ticket Tier')}</p>
                  <p className="text-[#020b00] dark:text-white font-semibold truncate">
                    {detailOrder.ticket_tier?.name || t('business.ticketOrders.generalAdmission', 'General Admission')} × {detailOrder.quantity || 1}
                  </p>
                </div>
                <div className="bg-neutral-50 dark:bg-white/5 rounded-xl p-3 border border-black/8 dark:border-white/5">
                  <p className="text-gray-600 dark:text-gray-400 mb-0.5">{t('business.ticketOrders.totalPaid', 'Total Paid')}</p>
                  <p className="text-[#233818] dark:text-[#d3da0c] font-bold text-sm">¥{detailOrder.payment_amount}</p>
                </div>
                <div className="bg-neutral-50 dark:bg-white/5 rounded-xl p-3 border border-black/8 dark:border-white/5">
                  <p className="text-gray-600 dark:text-gray-400 mb-0.5">{t('business.ticketOrders.orderId', 'Order ID')}</p>
                  <p className="text-[#020b00] dark:text-white font-mono">#{detailOrder.id}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {detailOrder.payment_screenshot && (
                  <button
                    onClick={() => {
                      setSelectedScreenshot(detailOrder.payment_screenshot);
                      setDetailOrder(null);
                    }}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
                    {t('business.ticketOrders.paymentProof', 'Payment Proof')}
                  </button>
                )}
                {detailOrder.tickets && detailOrder.tickets.length > 0 && (
                  <button
                    onClick={() => {
                      setSelectedOrderTickets(detailOrder);
                      setDetailOrder(null);
                    }}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <QrCode className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
                    {t('business.ticketOrders.viewQrTickets', 'View QR Tickets ({{count}})', { count: detailOrder.tickets.length })}
                  </button>
                )}
              </div>

              {detailOrder.status === 'pending' && (
                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <button
                    onClick={() => handleApprove(detailOrder.id)}
                    disabled={processingId === detailOrder.id}
                    className="py-3 rounded-xl bg-[#d3da0c] text-black font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    {processingId === detailOrder.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    {t('business.ticketOrders.approveOrder', 'Approve Order')}
                  </button>
                  <button
                    onClick={() => handleReject(detailOrder.id)}
                    disabled={processingId === detailOrder.id}
                    className="py-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-600 dark:text-red-400 font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" />
                    {t('business.ticketOrders.reject', 'Reject')}
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Guest Order Modal */}
      {showGuestModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[120] p-4">
          <div className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-white/10 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#020b00] dark:text-white flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#233818] dark:text-[#d3da0c]" />
                {t('business.ticketOrders.addGuestTicket', 'Add Guest Ticket')}
              </h2>
              <button
                onClick={() => setShowGuestModal(false)}
                className="p-2 hover:bg-black/10 dark:hover:bg-white/10 rounded-lg transition-colors text-gray-600 dark:text-gray-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-gray-600 dark:text-gray-400 text-xs mb-1">{t('business.ticketOrders.event', 'Event')} *</label>
                <select
                  value={guestForm.event_id}
                  onChange={(e) => {
                    const val = e.target.value;
                    setGuestForm({ ...guestForm, event_id: val, ticket_tier_id: '' });
                    if (val) fetchTicketTiers(Number(val));
                  }}
                  className="w-full bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#d3da0c]"
                >
                  <option value="" className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">{t('business.ticketOrders.selectEvent', 'Select event...')}</option>
                  {(events.length > 0 ? events : uniqueEvents).map((ev) => (
                    <option key={ev.id} value={ev.id} className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">
                      {ev.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-gray-600 dark:text-gray-400 text-xs mb-1">{t('business.ticketOrders.guestName', 'Guest Name')} *</label>
                <input
                  type="text"
                  value={guestForm.guest_name}
                  onChange={(e) => setGuestForm({ ...guestForm, guest_name: e.target.value })}
                  placeholder={t('business.ticketOrders.guestNamePlaceholder', 'John Doe')}
                  className="w-full bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white placeholder-gray-500 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#d3da0c]"
                />
              </div>
              <div>
                <label className="block text-gray-600 dark:text-gray-400 text-xs mb-1">{t('business.ticketOrders.guestEmail', 'Guest Email')} *</label>
                <input
                  type="email"
                  value={guestForm.guest_email}
                  onChange={(e) => setGuestForm({ ...guestForm, guest_email: e.target.value })}
                  placeholder={t('business.ticketOrders.guestEmailPlaceholder', 'john@example.com')}
                  className="w-full bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white placeholder-gray-500 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#d3da0c]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-600 dark:text-gray-400 text-xs mb-1">{t('business.ticketOrders.quantity', 'Quantity')} *</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={guestForm.quantity}
                    onChange={(e) => setGuestForm({ ...guestForm, quantity: e.target.value })}
                    className="w-full bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white placeholder-gray-500 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#d3da0c]"
                  />
                </div>
                <div>
                  <label className="block text-gray-600 dark:text-gray-400 text-xs mb-1">{t('business.ticketOrders.ticketTier', 'Ticket Tier')}</label>
                  <select
                    value={guestForm.ticket_tier_id}
                    onChange={(e) => setGuestForm({ ...guestForm, ticket_tier_id: e.target.value })}
                    className="w-full bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#d3da0c]"
                  >
                    <option value="" className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">{t('business.ticketOrders.default', 'Default')}</option>
                    {ticketTiers.map((tier) => (
                      <option key={tier.id} value={tier.id} className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">
                        {tier.name} (¥{tier.price})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setShowGuestModal(false)}
                className="flex-1 py-2.5 bg-black/5 dark:bg-white/5 text-[#020b00] dark:text-white text-sm font-semibold rounded-xl hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
              >
                {t('common.cancel', 'Cancel')}
              </button>
              <button
                onClick={handleCreateGuestOrder}
                disabled={isSubmittingGuest}
                className="flex-1 py-2.5 bg-[#d3da0c] text-black text-sm font-bold rounded-xl hover:opacity-90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSubmittingGuest ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                {t('business.ticketOrders.createTicket', 'Create Ticket')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screenshot Modal */}
      {selectedScreenshot && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[120] p-4"
          onClick={() => setSelectedScreenshot(null)}
        >
          <div className="bg-white dark:bg-[#0D160D] rounded-2xl p-4 max-w-2xl w-full border border-black/10 dark:border-white/10 shadow-2xl">
            <img
              src={selectedScreenshot}
              alt={t('business.ticketOrders.paymentProof', 'Payment proof')}
              className="w-full rounded-xl"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/default-avatar.png';
              }}
            />
            <div className="flex justify-end mt-4">
              <button
                onClick={() => setSelectedScreenshot(null)}
                className="px-4 py-2 rounded-lg bg-black/10 dark:bg-white/10 text-[#020b00] dark:text-white text-sm"
              >
                {t('common.close', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Modal */}
      {selectedQr && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[120] p-4"
          onClick={() => setSelectedQr(null)}
        >
          <div className="bg-white dark:bg-[#0D160D] rounded-2xl p-6 max-w-sm w-full border border-black/10 dark:border-white/10 shadow-2xl text-center">
            <img src={selectedQr} alt={t('business.ticketOrders.ticketQrAlt', 'Ticket QR')} className="w-48 h-48 mx-auto rounded-xl" />
            <div className="flex justify-center gap-3 mt-4">
              <button
                onClick={() => setSelectedQr(null)}
                className="px-4 py-2 rounded-lg bg-black/10 dark:bg-white/10 text-[#020b00] dark:text-white text-sm"
              >
                {t('common.close', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Individual Tickets Modal */}
      {selectedOrderTickets && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[120] p-4"
          onClick={() => setSelectedOrderTickets(null)}
        >
          <div
            className="bg-white dark:bg-[#0D160D] rounded-2xl p-6 max-w-2xl w-full border border-black/10 dark:border-white/10 shadow-2xl max-h-[85dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-semibold text-[#020b00] dark:text-white">
                  {selectedOrderTickets.payer_name || selectedOrderTickets.user?.name || t('business.ticketOrders.guestFallback', 'Guest')}
                </h3>
                <p className="text-gray-600 dark:text-gray-400 text-sm">
                  {selectedOrderTickets.event?.title} · {t('business.ticketOrders.ticketCountParens', '{{count}} ticket(s)', { count: selectedOrderTickets.quantity || 1 })}
                </p>
              </div>
              <button
                onClick={() => setSelectedOrderTickets(null)}
                className="p-2 hover:bg-black/10 dark:hover:bg-white/10 rounded-lg text-gray-600 dark:text-gray-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {selectedOrderTickets.tickets?.map((ticket, idx) => (
                <div
                  key={ticket.id}
                  className={`bg-neutral-50 dark:bg-black/40 border border-black/10 dark:border-white/10 rounded-xl p-4 text-center ${
                    ticket.is_used ? 'opacity-50' : ''
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[#020b00] dark:text-white font-bold text-sm">#{idx + 1}</span>
                    {ticket.is_used ? (
                      <span className="px-2 py-0.5 bg-green-600 text-white text-[0.625rem] font-bold rounded-full">
                        {t('business.ticketOrders.badgeUsed', 'USED')}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-[#d3da0c] text-black text-[0.625rem] font-bold rounded-full">
                        {t('business.ticketOrders.badgeActive', 'ACTIVE')}
                      </span>
                    )}
                  </div>
                  {ticket.qr_code ? (
                    <img src={ticket.qr_code} alt={t('business.ticketOrders.ticketQrNumberAlt', 'Ticket QR #{{number}}', { number: idx + 1 })} className="w-full h-auto rounded-lg" />
                  ) : (
                    <div className="w-full aspect-square bg-black/5 dark:bg-white/10 rounded-lg flex items-center justify-center text-gray-500 dark:text-gray-400 text-xs">
                      {t('business.ticketOrders.noQr', 'No QR')}
                    </div>
                  )}
                  <p className="text-[#020b00] dark:text-white text-[0.625rem] font-mono mt-2 truncate">{ticket.ticket_number}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TicketOrdersPage;
