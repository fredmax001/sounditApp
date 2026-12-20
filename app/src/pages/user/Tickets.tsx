import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import { Calendar, MapPin, Clock, X, Download, Share2, Check, Loader2, Ticket, Package, ChevronLeft, ChevronRight, ExternalLink, Star, CheckCircle2, Upload, AlertCircle, Copy, Mail, Phone, MessageCircle } from 'lucide-react';
import MobilePageHeader from '@/components/MobilePageHeader';
import { useTicketStore } from '@/store/ticketStore';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/config/api';
import { WEB_ORIGIN } from '@/lib/appUrl';

interface TicketOrder {
  id: number;
  event: {
    id: number;
    title: string;
    start_date: string;
    flyer_image?: string;
    refund_policy?: string | null;
    refunds_allowed?: boolean;
    organizer_name?: string | null;
    organizer_wechat?: string | null;
    organizer_email?: string | null;
    organizer_phone?: string | null;
  };
  payment_amount: number;
  quantity?: number;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'used';
  ticket_code?: string;
  ticket_qr?: string;
  tickets_generated?: number;
  auto_approved?: boolean;
  rejection_reason?: string;
  cancel_reason?: string | null;
  cancelled_at?: string | null;
  payer_name?: string | null;
  payment_screenshot?: string | null;
  ticket_tier_name?: string | null;
  created_at: string;
}

interface ProductOrder {
  id: number;
  product: {
    id: number;
    name: string;
    image_url?: string;
    vendor?: {
      id: number;
      business_name?: string;
    } | null;
  };
  payment_amount: number;
  status: 'pending' | 'approved' | 'rejected' | 'used';
  order_code?: string;
  order_qr_code?: string;
  rejection_reason?: string;
  created_at: string;
}

interface TableBookingItem {
  id: number;
  package: {
    id: number | null;
    name: string | null;
    price: number | null;
    included_items?: string[];
  };
  event: {
    id: number | null;
    title: string | null;
    start_date: string | null;
    end_date?: string | null;
    flyer_image?: string | null;
    city?: string | null;
  };
  guest_count: number;
  payment_amount: number;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'used';
  rejection_reason?: string | null;
  ticket_code?: string | null;
  ticket_qr?: string | null;
  drink_allowance?: number | null;
  tickets?: Array<{
    id: number;
    ticket_number: string;
    qr_token?: string;
    qr_code?: string;
    is_used?: boolean;
  }>;
  created_at: string;
}

type TicketsTab = 'upcoming' | 'completed' | 'cancellation';

const Tickets = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isAuthenticated = !!(localStorage.getItem('auth-token') || localStorage.getItem('token'));
  const { tickets, fetchUserTickets, isLoading } = useTicketStore();
  const [selectedTicket, setSelectedTicket] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TicketsTab>('upcoming');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [ticketOrders, setTicketOrders] = useState<TicketOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<TicketOrder | null>(null);

  const [productOrders, setProductOrders] = useState<ProductOrder[]>([]);
  const [productOrdersLoading, setProductOrdersLoading] = useState(false);
  const [selectedProductOrder, setSelectedProductOrder] = useState<ProductOrder | null>(null);

  const [tableBookings, setTableBookings] = useState<TableBookingItem[]>([]);
  const [tableBookingsLoading, setTableBookingsLoading] = useState(false);
  const [selectedTableBooking, setSelectedTableBooking] = useState<TableBookingItem | null>(null);

  // Individual tickets for a selected order (when quantity > 1)
  const [orderIndividualTickets, setOrderIndividualTickets] = useState<Array<{id: number; ticket_number: string; qr_token: string; qr_code: string}>>([]);
  const [loadingOrderTickets, setLoadingOrderTickets] = useState(false);

  // Cancel booking flow: confirm -> reason -> success
  const [cancelFlow, setCancelFlow] = useState<{ order: TicketOrder; step: 'confirm' | 'reason' | 'success' } | null>(null);
  const [cancelReasonIdx, setCancelReasonIdx] = useState<number | null>(null);
  const [cancelOtherText, setCancelOtherText] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  // Leave a review flow (completed event tickets)
  const [reviewTarget, setReviewTarget] = useState<{ eventId: number; title: string; image?: string; date?: string } | null>(null);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Missing payment proof upload flow for pending paid orders
  const [proofTargetOrder, setProofTargetOrder] = useState<TicketOrder | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [isUploadingProof, setIsUploadingProof] = useState(false);

  useEffect(() => {
    if (!proofFile) {
      setProofPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(proofFile);
    setProofPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [proofFile]);

  useEffect(() => {
    fetchUserTickets();
    fetchTicketOrders();
    fetchProductOrders();
    fetchTableBookings();
  }, [fetchUserTickets]);

  // Refresh when the buyer returns to this tab (e.g. organizer approved while away)
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchUserTickets();
        fetchTicketOrders();
        fetchProductOrders();
        fetchTableBookings();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchTicketOrders = async () => {
    const token = localStorage.getItem('auth-token') || localStorage.getItem('token');
    if (!token) return;
    setOrdersLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/tickets/my-orders`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setTicketOrders(data.orders || []);
    } catch {
      // silent fail
    } finally {
      setOrdersLoading(false);
    }
  };

  const fetchProductOrders = async () => {
    const token = localStorage.getItem('auth-token') || localStorage.getItem('token');
    if (!token) return;
    setProductOrdersLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/product-orders/my-orders`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setProductOrders(data.orders || []);
    } catch {
      // silent fail
    } finally {
      setProductOrdersLoading(false);
    }
  };

  const fetchTableBookings = async () => {
    const token = localStorage.getItem('auth-token') || localStorage.getItem('token');
    if (!token) return;
    setTableBookingsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/tables/my-bookings`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setTableBookings(Array.isArray(data) ? data : []);
      }
    } catch {
      // silent fail
    } finally {
      setTableBookingsLoading(false);
    }
  };

  const now = new Date();
  const tableBookingIds = new Set(tableBookings.map((b) => b.id));
  const standaloneTickets = tickets.filter((t: any) => !t.table_order_id || !tableBookingIds.has(Number(t.table_order_id)));
  const activeTickets = standaloneTickets.filter(t => {
    const eventDate = t.event ? new Date(t.event.start_date) : null;
    return !t.is_used && (!eventDate || eventDate > now);
  });
  const pastTickets = standaloneTickets.filter(t => {
    const eventDate = t.event ? new Date(t.event.start_date) : null;
    return t.is_used || (eventDate && eventDate <= now);
  });

  const activeTicketOrders = ticketOrders.filter(o => {
    const eventDate = o.event ? new Date(o.event.start_date) : null;
    return o.status === 'approved' && eventDate && eventDate > now;
  });
  const pendingTicketOrders = ticketOrders.filter(o => o.status === 'pending');
  const pastTicketOrders = ticketOrders.filter(o => {
    const eventDate = o.event ? new Date(o.event.start_date) : null;
    return o.status === 'approved' && eventDate && eventDate <= now;
  });
  const cancelledTicketOrders = ticketOrders.filter(o => o.status === 'cancelled' || o.status === 'rejected');

  const isTablePast = (b: TableBookingItem) => {
    const ticketsAllUsed = (b.tickets?.length || 0) > 0 && b.tickets!.every((tk) => tk.is_used);
    if (ticketsAllUsed || b.status === 'used') return true;
    const refStr = b.event?.end_date || b.event?.start_date;
    if (!refStr) return false;
    const endMs = b.event?.end_date ? new Date(refStr).getTime() : new Date(refStr).getTime() + 24 * 3600 * 1000;
    return endMs <= now.getTime();
  };
  const upcomingTableBookings = tableBookings.filter(b => b.status === 'pending' || (b.status === 'approved' && !isTablePast(b)));
  const completedTableBookings = tableBookings.filter(b => b.status === 'used' || (b.status === 'approved' && isTablePast(b)));
  const cancelledTableBookings = tableBookings.filter(b => b.status === 'rejected' || b.status === 'cancelled');

  const activeProductOrders = productOrders.filter(o => o.status === 'pending' || o.status === 'approved');
  const usedProductOrders = productOrders.filter(o => o.status === 'used');
  const rejectedProductOrders = productOrders.filter(o => o.status === 'rejected');

  const upcomingItems = [...upcomingTableBookings, ...activeTickets, ...activeTicketOrders, ...pendingTicketOrders, ...activeProductOrders];
  const completedItems = [...completedTableBookings, ...pastTickets, ...pastTicketOrders, ...usedProductOrders];
  const cancellationItems = [...cancelledTableBookings, ...cancelledTicketOrders, ...rejectedProductOrders];

  const currentItems = activeTab === 'upcoming' ? upcomingItems : activeTab === 'completed' ? completedItems : cancellationItems;

  const handleShare = async (item: typeof tickets[0] | TicketOrder | ProductOrder | TableBookingItem) => {
    const isProduct = isProductOrder(item);
    const isOrder = isTicketOrder(item);
    const eventId = isProduct ? null : (item as TicketOrder | typeof tickets[0]).event?.id;
    const shareUrl = eventId ? `${WEB_ORIGIN}/events/${eventId}` : `${WEB_ORIGIN}/events`;
    const shareData = {
      title: isProduct
        ? item.product?.name || t('user.tickets.thisEvent')
        : item.event?.title || t('user.tickets.thisEvent'),
      text: t('user.tickets.shareText', {
        title: isProduct
          ? item.product?.name || t('user.tickets.thisEvent')
          : item.event?.title || t('user.tickets.thisEvent'),
        date: !isProduct && item.event?.start_date
          ? new Date(item.event.start_date).toLocaleDateString()
          : t('user.tickets.tba'),
        location: isOrder ? t('user.tickets.tba') : isProduct
          ? (item.product?.vendor?.business_name || t('user.tickets.tba'))
          : (item as typeof tickets[0]).event?.city || t('user.tickets.tba')
      }),
      url: shareUrl
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(`${shareData.text}\n${shareData.url}`);
        toast.success(t('user.tickets.ticketInfoCopied'));
      }
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') {
        toast.error(t('user.tickets.failedToShareTicket'));
      }
    }
  };

  const handleDownload = async (ticketId: string) => {
    setDownloadingId(ticketId);

    try {
      const token = localStorage.getItem('auth-token') || localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/payments/tickets/${ticketId}/download`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        const ticket = tickets.find(t => t.id === ticketId);
        if (ticket) {
          const ticketData = t('user.tickets.downloadText', {
            ticketNumber: ticket.ticket_number,
            title: ticket.event?.title || t('user.tickets.na'),
            date: ticket.event?.start_date ? new Date(ticket.event.start_date).toLocaleString() : t('user.tickets.na'),
            location: ticket.event?.city || t('user.tickets.na'),
            tier: ticket.ticket_tier?.name || t('user.tickets.standard')
          }).trim();

          const blob = new Blob([ticketData], { type: 'text/plain' });
          const url = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `ticket-${ticket.ticket_number}.txt`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.URL.revokeObjectURL(url);

          toast.success(t('user.tickets.ticketInfoDownloaded'));
        } else {
          throw new Error('Ticket not found');
        }
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ticket-${ticketId}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      toast.success(t('user.tickets.ticketPdfDownloaded'));
    } catch {
      toast.error(t('user.tickets.failedToDownloadTicket'));
    } finally {
      setDownloadingId(null);
    }
  };

  const getTicketStatus = (ticket: typeof tickets[0]) => {
    if (ticket.is_used) return 'used';
    const event = ticket.event as any;
    if (!event) return 'active';
    // Use end_date if available; fallback to 24h after start_date if no end_date is provided
    const eventEnd = event.end_date
      ? new Date(event.end_date)
      : (event.start_date ? new Date(new Date(event.start_date).getTime() + 24 * 3600 * 1000) : null);
    if (eventEnd && eventEnd <= now) return 'expired';
    return 'active';
  };

  const getTicketOrderStatus = (order: TicketOrder) => {
    if (order.status === 'rejected') return 'rejected';
    if (order.status === 'pending') return 'pending';
    if (order.status === 'cancelled') return 'cancelled';
    if (order.status === 'used') return 'used';
    const event = order.event as any;
    if (!event) return 'active';
    const eventEnd = event.end_date
      ? new Date(event.end_date)
      : (event.start_date ? new Date(new Date(event.start_date).getTime() + 24 * 3600 * 1000) : null);
    if (eventEnd && eventEnd <= now) return 'expired';
    return 'active';
  };

  const getTableBookingStatus = (booking: TableBookingItem) => {
    if (booking.status === 'rejected') return 'rejected';
    if (booking.status === 'pending') return 'pending';
    if (booking.status === 'cancelled') return 'cancelled';
    if (booking.status === 'used') return 'used';
    return isTablePast(booking) ? 'expired' : 'active';
  };

  const getProductOrderStatus = (order: ProductOrder) => {
    if (order.status === 'rejected') return 'rejected';
    if (order.status === 'pending') return 'pending';
    if (order.status === 'used') return 'used';
    return 'active';
  };

  const getStatusDisplay = (status: string) => {
    switch (status) {
      case 'active':
        return { text: t('user.tickets.statusActive'), class: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border border-emerald-500/30' };
      case 'used':
        return { text: t('user.tickets.statusUsed', 'Used'), class: 'bg-black/5 dark:bg-white/10 text-gray-700 dark:text-gray-300' };
      case 'expired':
        return { text: t('user.tickets.statusExpired'), class: 'bg-red-500/15 text-red-700 dark:text-red-400 border border-red-500/30' };
      case 'pending':
        return { text: t('user.tickets.statusPendingApproval') || 'Pending Approval', class: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30' };
      case 'rejected':
        return { text: t('user.tickets.statusRejected', 'Rejected'), class: 'bg-red-500/15 text-red-700 dark:text-red-400 border border-red-500/30' };
      case 'cancelled':
        return { text: t('user.tickets.statusCancelled', 'Cancelled'), class: 'bg-black/5 dark:bg-white/10 text-gray-700 dark:text-gray-300' };
      default:
        return { text: status, class: 'bg-black/5 dark:bg-white/10 text-gray-700 dark:text-gray-300' };
    }
  };

  const openOrderQr = async (ticketOrder: TicketOrder) => {
    setSelectedOrder(ticketOrder);
    // Always fetch individual tickets: the backend self-heals legacy approved
    // orders by generating Ticket rows + QR codes on first view.
    setLoadingOrderTickets(true);
    setOrderIndividualTickets([]);
    try {
      const token = localStorage.getItem('auth-token');
      const res = await fetch(
        `${API_BASE_URL}/tickets/my-orders/${ticketOrder.id}/tickets`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const data = await res.json();
        setOrderIndividualTickets(data.tickets || []);
      }
    } catch {}
    setLoadingOrderTickets(false);
  };

  const isTicketOrder = (item: any): item is TicketOrder => 'ticket_code' in item && !('package' in item);
  const isProductOrder = (item: any): item is ProductOrder => 'order_code' in item;
  const isTableBooking = (item: any): item is TableBookingItem => 'package' in item && 'guest_count' in item;

  const openItem = (item: typeof tickets[0] | TicketOrder | ProductOrder | TableBookingItem) => {
    if (isTableBooking(item)) {
      setSelectedTableBooking(item);
    } else if (isProductOrder(item)) {
      if (item.order_qr_code) setSelectedProductOrder(item);
    } else if (isTicketOrder(item)) {
      openOrderQr(item);
    } else {
      setSelectedTicket(String(item.id));
    }
  };

  const token = () => localStorage.getItem('auth-token') || localStorage.getItem('token');

  const canCancelOrder = (order: TicketOrder) => {
    if (order.status !== 'pending' && order.status !== 'approved') return false;
    if (!order.event?.start_date) return true;
    return new Date(order.event.start_date) > new Date();
  };

  const handleUploadMissingProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofTargetOrder || !proofFile) {
      toast.error(t('user.tickets.selectScreenshotFirst', 'Please choose your payment screenshot first.'));
      return;
    }
    const authToken = token();
    if (!authToken) return;
    setIsUploadingProof(true);
    try {
      const formData = new FormData();
      formData.append('payment_screenshot', proofFile);
      const res = await fetch(`${API_BASE_URL}/tickets/my-orders/${proofTargetOrder.id}/upload-proof`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.detail || t('user.tickets.uploadProofFailed', 'Failed to upload screenshot'));
        return;
      }
      toast.success(t('user.tickets.uploadProofSuccess', 'Payment screenshot uploaded! Organizer notified for approval.'));
      setProofTargetOrder(null);
      setProofFile(null);
      setSelectedOrder(null);
      await fetchTicketOrders();
    } catch {
      toast.error(t('user.tickets.uploadProofFailed', 'Failed to upload screenshot'));
    } finally {
      setIsUploadingProof(false);
    }
  };

  const openCancelFlow = (order: TicketOrder) => {
    setCancelReasonIdx(null);
    setCancelOtherText('');
    setCancelFlow({ order, step: 'confirm' });
  };

  const submitCancellation = async () => {
    if (!cancelFlow || cancelReasonIdx === null) return;
    const reasons = t('kit.cancel.reasons', { returnObjects: true }) as string[];
    const reason = cancelReasonIdx === reasons.length - 1
      ? cancelOtherText.trim()
      : reasons[cancelReasonIdx];
    if (!reason) return;

    setIsCancelling(true);
    try {
      const res = await fetch(`${API_BASE_URL}/tickets/my-orders/${cancelFlow.order.id}/cancel?reason=${encodeURIComponent(reason)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token()}` }
      });
      if (!res.ok) throw new Error('cancel failed');
      setCancelFlow(prev => prev ? { ...prev, step: 'success' } : null);
      fetchTicketOrders();
    } catch {
      toast.error(t('kit.cancel.failed'));
    } finally {
      setIsCancelling(false);
    }
  };

  const openReview = (eventId?: number | null, title?: string | null, image?: string | null, date?: string | null) => {
    if (!eventId) return;
    setReviewTarget({ eventId, title: title || '', image: image || undefined, date: date || undefined });
    setReviewRating(0);
    setReviewText('');
  };

  const submitReview = async () => {
    if (!reviewTarget || reviewRating === 0) return;
    setIsSubmittingReview(true);
    try {
      const res = await fetch(`${API_BASE_URL}/events/${reviewTarget.eventId}/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token()}`
        },
        body: JSON.stringify({ rating: reviewRating, comment: reviewText.trim() || null })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || err?.detail || 'review failed');
      }
      toast.success(t('kit.review.submitted'));
      setReviewTarget(null);
    } catch (e) {
      toast.error((e as Error).message || t('kit.review.failed'));
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const isLoadingAll = (isLoading || ordersLoading || productOrdersLoading || tableBookingsLoading) && upcomingItems.length === 0 && completedItems.length === 0 && cancellationItems.length === 0;

  const tabs: { id: TicketsTab; label: string; count: number }[] = [
    { id: 'upcoming', label: t('kit.tickets.upcoming'), count: upcomingItems.length },
    { id: 'completed', label: t('kit.tickets.completed'), count: completedItems.length },
    { id: 'cancellation', label: t('kit.tickets.cancellation'), count: cancellationItems.length },
  ];

  const emptyContent: Record<TicketsTab, { title: string; desc: string }> = {
    upcoming: { title: t('kit.tickets.emptyUpcoming'), desc: t('kit.tickets.emptyUpcomingDesc') },
    completed: { title: t('kit.tickets.emptyCompleted'), desc: t('kit.tickets.emptyCompletedDesc') },
    cancellation: { title: t('kit.tickets.emptyCancellation'), desc: t('kit.tickets.emptyCancellationDesc') },
  };

  return (
    <div className="min-h-dvh bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white pb-28 transition-colors duration-200">
      {/* Header */}
      <MobilePageHeader wide title={t('kit.tickets.title')}>
          {/* Tab bar with accent underline */}
          <div className="flex -mb-3" role="tablist" aria-label={t('kit.tickets.title')}>
            {tabs.map(tab => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex-1 min-h-[44px] pb-3 text-sm font-medium transition-colors ${activeTab === tab.id ? 'text-[#020b00] dark:text-[#d3da0c]' : 'text-gray-500 hover:text-[#020b00] dark:hover:text-gray-300'}`}
              >
                <span className="flex items-center justify-center gap-1.5">
                  {tab.label}
                  {tab.count > 0 && (
                    <span className={`min-w-5 h-5 px-1 rounded-full text-[0.625rem] font-bold flex items-center justify-center ${activeTab === tab.id ? 'bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black' : 'bg-black/5 dark:bg-white/10 text-gray-500 dark:text-gray-400'}`}>
                      {tab.count}
                    </span>
                  )}
                </span>
                {activeTab === tab.id && (
                  <motion.span layoutId="tickets-tab-underline" className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-[#020b00] dark:bg-[#d3da0c]" />
                )}
              </button>
            ))}
          </div>
      </MobilePageHeader>

      <section className="py-4">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          {!isAuthenticated && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white dark:bg-[#0D160D] rounded-2xl p-8 text-center border border-[#d3da0c]/40 dark:border-[#233818]/25 dark:border-[#D4E600]/30 shadow-sm dark:shadow-none mb-8"
            >
              <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-[#d3da0c]/15 dark:bg-[#d3da0c]/10 flex items-center justify-center">
                <Ticket className="w-7 h-7 text-[#233818] dark:text-[#d3da0c]" />
              </div>
              <h3 className="text-2xl font-bold text-[#020b00] dark:text-white mb-2">{t('user.tickets.accessTitle', 'Access Your Event Tickets')}</h3>
              <p className="text-gray-600 dark:text-gray-300 max-w-md mx-auto mb-6 text-sm">
                {t('user.tickets.accessSubtitle', 'Sign in to view your tickets, QR passes, and event entry details.')}
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link
                  to="/login?redirect=/tickets"
                  className="w-full sm:w-auto px-8 py-3 bg-[#d3da0c] text-black font-bold rounded-xl hover:bg-[#bbc10b] transition-all shadow-lg shadow-[#d3da0c]/20"
                >
                  {t('user.tickets.signInToView', 'Sign In to View Tickets')}
                </Link>
                <button
                  onClick={() => {
                    window.location.href = window.location.href.replace('http://', 'https://') + (window.location.href.indexOf('?') >= 0 ? '&' : '?') + '_t=' + Date.now();
                  }}
                  className="w-full sm:w-auto px-6 py-3 bg-black/5 dark:bg-white/10 text-[#020b00] dark:text-white font-medium rounded-xl hover:bg-black/10 dark:hover:bg-white/20 transition-all border border-black/10 dark:border-white/10 flex items-center justify-center gap-2"
                >
                  <ExternalLink className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
                  {t('user.tickets.openInDefaultBrowser', 'Open in Default Browser')}
                </button>
              </div>
            </motion.div>
          )}

          {/* Loading skeletons */}
          {isLoadingAll && (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex gap-3 bg-white dark:bg-[#0D160D] rounded-2xl border border-black/8 dark:border-white/5 p-3 animate-pulse shadow-xs">
                  <div className="w-20 h-20 rounded-xl bg-black/5 dark:bg-white/5 shrink-0" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-4 bg-black/5 dark:bg-white/5 rounded w-2/3" />
                    <div className="h-3 bg-black/5 dark:bg-white/5 rounded w-1/3" />
                    <div className="h-3 bg-black/5 dark:bg-white/5 rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!isLoadingAll && currentItems.length > 0 && (
            <div className="space-y-3">
              {currentItems.map((item, index) => {
                const tableBooking = isTableBooking(item) ? item : null;
                const productOrder = !tableBooking && isProductOrder(item) ? item : null;
                const ticketOrder = !tableBooking && !productOrder && isTicketOrder(item) ? item : null;
                const regularTicket = !tableBooking && !productOrder && !ticketOrder ? item as typeof tickets[0] : null;

                const status = tableBooking
                  ? getTableBookingStatus(tableBooking)
                  : productOrder
                  ? getProductOrderStatus(productOrder)
                  : ticketOrder
                    ? getTicketOrderStatus(ticketOrder)
                    : getTicketStatus(regularTicket!);
                const statusDisplay = getStatusDisplay(status);
                const eventDate = tableBooking?.event?.start_date
                  ? new Date(tableBooking.event.start_date)
                  : ticketOrder?.event
                  ? new Date(ticketOrder.event.start_date)
                  : regularTicket?.event
                    ? new Date(regularTicket.event.start_date)
                    : null;

                const title = tableBooking
                  ? tableBooking.event?.title || tableBooking.package?.name || t('user.tickets.event')
                  : productOrder
                  ? productOrder.product?.name || t('user.tickets.event')
                  : ticketOrder
                    ? ticketOrder.event?.title || t('user.tickets.event')
                    : regularTicket!.event?.title || t('user.tickets.event');
                const image = tableBooking
                  ? tableBooking.event?.flyer_image
                  : productOrder
                  ? productOrder.product?.image_url
                  : ticketOrder
                    ? ticketOrder.event?.flyer_image
                    : regularTicket!.event?.flyer_image;
                const price = tableBooking
                  ? tableBooking.payment_amount
                  : productOrder
                  ? productOrder.payment_amount
                  : ticketOrder
                    ? ticketOrder.payment_amount
                    : null;

                const tagPills: string[] = [];
                if (tableBooking) {
                  tagPills.push(`${tableBooking.package?.name || 'VIP Table'} · VIP Table`);
                  if (tableBooking.guest_count > 0) tagPills.push(`×${tableBooking.guest_count}`);
                } else if (ticketOrder) {
                  tagPills.push(ticketOrder.ticket_tier_name || t('user.tickets.standard'));
                  if (ticketOrder.quantity && ticketOrder.quantity > 1) tagPills.push(`×${ticketOrder.quantity}`);
                } else if (regularTicket) {
                  tagPills.push(regularTicket.ticket_tier?.name || t('user.tickets.standard'));
                } else if (productOrder) {
                  tagPills.push(productOrder.product?.vendor?.business_name || t('user.tickets.tba'));
                }

                const canViewTicket = tableBooking
                  ? !['rejected', 'cancelled'].includes(tableBooking.status)
                  : !!productOrder
                  ? !!productOrder.order_qr_code
                  : ticketOrder
                    ? !['rejected', 'cancelled'].includes(ticketOrder.status)
                    : true;

                return (
                  <motion.div
                    key={tableBooking ? `table-${tableBooking.id}` : productOrder ? `product-${productOrder.id}` : ticketOrder ? `order-${ticketOrder.id}` : `ticket-${regularTicket!.id}`}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(index * 0.05, 0.3) }}
                    className="flex gap-3 bg-white dark:bg-[#0D160D] rounded-2xl border border-black/8 dark:border-white/5 p-3 hover:border-[#d3da0c]/40 transition-colors shadow-xs"
                  >
                    {/* Poster thumbnail */}
                    <Link
                      to={!productOrder && (tableBooking?.event?.id || ticketOrder?.event?.id || regularTicket?.event?.id) ? `/events/${tableBooking?.event?.id || ticketOrder?.event?.id || regularTicket?.event?.id}` : '#'}
                      className="shrink-0"
                      onClick={e => { if (productOrder) e.preventDefault(); }}
                    >
                      <div className="w-20 h-20 rounded-xl overflow-hidden bg-black/5 dark:bg-white/5 flex items-center justify-center relative border border-black/5 dark:border-white/5">
                        {image ? (
                          <img src={image} alt={title} loading="lazy" className="w-full h-full object-cover" />
                        ) : (
                          <Ticket className="w-6 h-6 text-gray-400" />
                        )}
                        <span className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[0.5625rem] font-bold ${statusDisplay.class}`}>
                          {statusDisplay.text}
                        </span>
                      </div>
                    </Link>

                    {/* Details */}
                    <div className="flex-1 min-w-0">
                      <Link
                        to={!productOrder && (tableBooking?.event?.id || ticketOrder?.event?.id || regularTicket?.event?.id) ? `/events/${tableBooking?.event?.id || ticketOrder?.event?.id || regularTicket?.event?.id}` : '#'}
                        onClick={e => { if (productOrder) e.preventDefault(); }}
                        className="block"
                      >
                        <h3 className="text-sm font-semibold text-[#020b00] dark:text-white truncate mb-1">{title}</h3>
                      </Link>

                      {tagPills.length > 0 && (
                        <div className="flex flex-wrap gap-1 mb-1.5">
                          {tagPills.slice(0, 2).map((pill, idx) => (
                            <span key={idx} className="px-2 py-0.5 bg-black/5 dark:bg-white/5 text-gray-600 dark:text-gray-400 text-[0.625rem] rounded-full">
                              {pill}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-gray-500 text-xs">
                        {eventDate && (
                          <>
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-[#020b00] dark:text-[#d3da0c]" />
                              {eventDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3 text-[#020b00] dark:text-[#d3da0c]" />
                              {eventDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </>
                        )}
                        {productOrder && (
                          <span className="flex items-center gap-1">
                            <Package className="w-3 h-3 text-[#020b00] dark:text-[#d3da0c]" />
                            {new Date(productOrder.created_at).toLocaleDateString()}
                          </span>
                        )}
                        {price != null && price > 0 && (
                          <span className="text-[#020b00] dark:text-[#d3da0c] font-bold">¥{price}</span>
                        )}
                      </div>

                      {(tableBooking?.status === 'rejected' || ticketOrder?.status === 'rejected' || productOrder?.status === 'rejected') && (tableBooking?.rejection_reason || ticketOrder?.rejection_reason || productOrder?.rejection_reason) && (
                        <p className="text-red-500 dark:text-red-400 text-[0.6875rem] mt-1 truncate">Reason: {tableBooking?.rejection_reason || ticketOrder?.rejection_reason || productOrder?.rejection_reason}</p>
                      )}

                      {ticketOrder?.status === 'pending' && !ticketOrder.payment_screenshot && (ticketOrder.payment_amount || 0) > 0 && (
                        <div className="mt-2 p-2 rounded-lg bg-amber-500/12 border border-amber-500/35 flex items-center gap-1.5 text-[0.6875rem] text-amber-800 dark:text-amber-300 font-medium">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {t('user.tickets.screenshotMissingBanner', 'Upload payment screenshot for organizer approval')}
                          </span>
                        </div>
                      )}

                      {/* Actions */}
                      <div className="flex items-center flex-wrap gap-1.5 mt-2.5">
                        {ticketOrder?.status === 'pending' && !ticketOrder.payment_screenshot && (ticketOrder.payment_amount || 0) > 0 && (
                          <button
                            onClick={() => {
                              setProofFile(null);
                              setProofTargetOrder(ticketOrder);
                            }}
                            className="h-8 px-3 rounded-lg bg-amber-500 text-black text-[0.6875rem] font-bold hover:bg-amber-400 transition-all flex items-center gap-1 whitespace-nowrap shadow-xs"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            {t('user.tickets.uploadProofBtn', 'Upload Screenshot')}
                          </button>
                        )}
                        {canViewTicket && (
                          <button
                            onClick={() => openItem(item)}
                            className="h-8 px-3 rounded-lg bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black text-[0.6875rem] font-bold hover:opacity-90 transition-all flex items-center gap-1 whitespace-nowrap shadow-xs"
                          >
                            {t('kit.tickets.viewTicket')}
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleShare(item)}
                          aria-label={t('user.tickets.shareText', 'Share')}
                          className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-gray-600 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white transition-colors shrink-0"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        {regularTicket && (
                          <button
                            onClick={() => handleDownload(String(regularTicket.id))}
                            disabled={downloadingId === String(regularTicket.id)}
                            aria-label="Download"
                            className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-gray-600 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white transition-colors disabled:opacity-50 shrink-0"
                          >
                            {downloadingId === String(regularTicket.id) ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Download className="w-4 h-4" />
                            )}
                          </button>
                        )}
                        <div className="flex-1" />
                        {tableBooking && (
                          <button
                            onClick={() => navigate('/table-bookings')}
                            className="h-8 px-2.5 rounded-lg bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white text-[0.6875rem] font-semibold hover:bg-neutral-200 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
                          >
                            {t('user.tickets.tableDetails', 'Table & Drinks')}
                          </button>
                        )}
                        {ticketOrder && (
                          <button
                            onClick={() => navigate(`/tickets/receipt/${ticketOrder.id}`)}
                            className="h-8 px-2.5 rounded-lg bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white text-[0.6875rem] font-semibold hover:bg-neutral-200 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
                          >
                            {t('receipt.title', 'E-Receipt')}
                          </button>
                        )}
                        {activeTab === 'upcoming' && ticketOrder && canCancelOrder(ticketOrder) && (
                          <button
                            onClick={() => openCancelFlow(ticketOrder)}
                            className="h-8 px-2.5 rounded-lg border border-red-500/40 text-red-600 dark:text-red-400 text-[0.6875rem] font-semibold hover:bg-red-500/10 transition-colors whitespace-nowrap"
                          >
                            {ticketOrder.event?.refunds_allowed
                              ? t('user.tickets.applyForRefund', 'Apply for Refund')
                              : t('user.tickets.refundPolicy', 'Refund Policy')}
                          </button>
                        )}
                        {activeTab === 'completed' && !productOrder && (
                          <button
                            onClick={() => openReview(
                              ticketOrder ? ticketOrder.event?.id : (regularTicket?.event?.id != null ? Number(regularTicket.event.id) : null),
                              ticketOrder ? ticketOrder.event?.title : regularTicket?.event?.title,
                              ticketOrder ? ticketOrder.event?.flyer_image : regularTicket?.event?.flyer_image,
                              ticketOrder ? ticketOrder.event?.start_date : regularTicket?.event?.start_date,
                            )}
                            className="h-8 px-2.5 rounded-lg border border-[#020b00] dark:border-[#d3da0c]/50 text-[#020b00] dark:text-[#d3da0c] text-[0.6875rem] font-semibold hover:bg-black/5 dark:hover:bg-[#d3da0c]/10 transition-colors whitespace-nowrap"
                          >
                            {t('kit.review.title')}
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {!isLoadingAll && currentItems.length === 0 && (
            <div className="text-center py-20 px-6">
              <div className="w-24 h-24 mx-auto mb-6 rounded-full bg-neutral-100 dark:bg-[#0D160D] border border-black/10 dark:border-white/10 flex items-center justify-center">
                <Ticket className="w-10 h-10 text-[#020b00] dark:text-[#d3da0c]" />
              </div>
              <h3 className="text-xl font-semibold text-[#020b00] dark:text-white mb-2">{emptyContent[activeTab].title}</h3>
              <p className="text-gray-500 dark:text-gray-400 mb-6 text-sm">{emptyContent[activeTab].desc}</p>
              {activeTab === 'upcoming' && (
                <Link
                  to="/events"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black font-semibold rounded-xl hover:opacity-90 transition-all min-h-[44px] shadow-sm"
                >
                  {t('kit.tickets.findEvents')}
                  <ChevronRight className="w-5 h-5" />
                </Link>
              )}
            </div>
          )}
        </div>
      </section>

      <AnimatePresence>
        {(selectedTicket || selectedOrder || selectedProductOrder || selectedTableBooking) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            onClick={() => { setSelectedTicket(null); setSelectedOrder(null); setSelectedProductOrder(null); setSelectedTableBooking(null); setOrderIndividualTickets([]); }}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-white/10 shadow-2xl rounded-2xl p-6 sm:p-8 max-w-md w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-semibold text-[#020b00] dark:text-white">
                  {selectedTableBooking
                    ? `${selectedTableBooking.package?.name || 'VIP Table'} · ${selectedTableBooking.guest_count} ${t('user.tickets.tickets')}`
                    : t('user.tickets.yourTicket')}
                </h3>
                <button
                  onClick={() => { setSelectedTicket(null); setSelectedOrder(null); setSelectedProductOrder(null); setSelectedTableBooking(null); setOrderIndividualTickets([]); }}
                  className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center text-gray-600 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {selectedTableBooking ? (
                selectedTableBooking.status === 'pending' ? (
                  <div className="rounded-2xl p-6 text-center space-y-3 bg-[#EBF0DC] dark:bg-[#142014] border border-[#233818]/20 dark:border-[#D4E600]/25">
                    <div className="w-14 h-14 mx-auto rounded-full bg-[#233818]/10 dark:bg-[#D4E600]/15 flex items-center justify-center">
                      <Clock className="w-7 h-7 text-[#233818] dark:text-[#D4E600]" />
                    </div>
                    <p className="text-base font-bold text-[#060D06] dark:text-white">
                      {t('user.tickets.tableUnderReviewTitle', 'Table Booking Under Review')}
                    </p>
                    <p className="text-sm text-[#060D06]/80 dark:text-[#D4DDD4]">
                      {t('user.tickets.qrAfterApproval')}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="text-center">
                      <p className="text-[#020b00] dark:text-white font-semibold mb-1">
                        {selectedTableBooking.event?.title || t('user.tickets.event')}
                      </p>
                      <p className="text-gray-600 dark:text-gray-400 text-xs">
                        {selectedTableBooking.package?.name} · {selectedTableBooking.tickets?.length || selectedTableBooking.guest_count} {t('user.tickets.tickets')}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-3 max-h-[55dvh] overflow-y-auto pr-1">
                      {(selectedTableBooking.tickets || []).map((tk, idx) => (
                        <div key={tk.id} className="bg-white border border-black/10 rounded-xl p-3">
                          <p className="text-center text-black text-xs font-semibold mb-1.5">
                            #{idx + 1}
                          </p>
                          <QRCodeSVG
                            value={tk.ticket_number}
                            size={150}
                            className="w-full h-auto"
                            level="H"
                            minVersion={6}
                            marginSize={1}
                          />
                          <p className="text-center text-black text-[0.625rem] font-mono mt-1.5 truncate">
                            {tk.ticket_number}
                          </p>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTableBooking(null);
                        navigate('/table-bookings');
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06] text-xs font-bold"
                    >
                      {t('user.tickets.viewTablePassAndDrinks', 'View VIP Table Pass & Drinks')} →
                    </button>
                  </div>
                )
              ) : selectedProductOrder ? (
                <>
                  <div className="bg-white border border-black/10 rounded-2xl p-5 mb-6">
                    {selectedProductOrder.order_code ? (
                      <QRCodeSVG
                        value={selectedProductOrder.order_code}
                        size={220}
                        className="w-full h-auto"
                        level="H"
                        minVersion={6}
                        marginSize={1}
                      />
                    ) : selectedProductOrder.order_qr_code ? (
                      <img src={selectedProductOrder.order_qr_code} alt="Order QR" className="w-full h-auto" />
                    ) : (
                      <div className="text-center text-black">{t('user.tickets.noQrAvailable')}</div>
                    )}
                  </div>
                  <div className="text-center">
                    <p className="text-[#020b00] dark:text-white font-semibold mb-1">
                      {selectedProductOrder.product?.name || t('user.tickets.event')}
                    </p>
                    <p className="text-[#233818] dark:text-[#d3da0c] text-sm mt-2 font-mono">{selectedProductOrder.order_code}</p>
                  </div>
                </>
              ) : selectedOrder ? (
                <>
                  {selectedOrder.status === 'pending' ? (
                    <div className="bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 rounded-2xl p-5 mb-2 text-center space-y-3">
                      <div className="w-12 h-12 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
                        <Clock className="w-6 h-6" />
                      </div>
                      <h4 className="text-base font-bold text-[#060D06] dark:text-white">
                        {t('user.tickets.paymentUnderReview', 'Payment Proof Under Review')}
                      </h4>
                      <p className="text-xs text-[#4A554A] dark:text-[#9AA89A]">
                        {selectedOrder.event?.title || t('user.tickets.event')}
                        {selectedOrder.quantity && selectedOrder.quantity > 1 ? ` · ×${selectedOrder.quantity}` : ''}
                      </p>
                      <p className="text-sm text-[#060D06]/80 dark:text-[#D4DDD4]">
                        {t('user.tickets.qrAfterApproval')}
                      </p>
                      {!selectedOrder.payment_screenshot && (selectedOrder.payment_amount || 0) > 0 && (
                        <button
                          onClick={() => {
                            setProofFile(null);
                            setProofTargetOrder(selectedOrder);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 text-black text-xs font-bold hover:bg-amber-400 transition-colors"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {t('user.tickets.uploadProofBtn', 'Upload Screenshot')}
                        </button>
                      )}
                    </div>
                  ) : selectedOrder.quantity > 1 ? (
                    <>
                      <div className="mb-4">
                        <p className="text-[#020b00] dark:text-white font-semibold text-center mb-1">
                          {selectedOrder.event?.title || t('user.tickets.event')}
                        </p>
                        <p className="text-gray-600 dark:text-gray-400 text-sm text-center">
                          {selectedOrder.quantity} {selectedOrder.quantity > 1 ? t('user.tickets.tickets') : t('user.tickets.ticket')}
                        </p>
                      </div>
                      {loadingOrderTickets ? (
                        <div className="flex justify-center py-8">
                          <Loader2 className="w-8 h-8 text-[#233818] dark:text-[#d3da0c] animate-spin" />
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-4 max-h-[60dvh] overflow-y-auto pr-1">
                          {orderIndividualTickets.map((ticket, idx) => (
                            <div key={ticket.id} className="bg-white border border-black/10 rounded-xl p-3">
                              <p className="text-center text-black text-xs font-semibold mb-2">
                                #{idx + 1}
                              </p>
                              {ticket.ticket_number ? (
                                <QRCodeSVG
                                  value={ticket.ticket_number}
                                  size={160}
                                  className="w-full h-auto"
                                  level="H"
                                  minVersion={6}
                                  marginSize={1}
                                />
                              ) : ticket.qr_code ? (
                                <img src={ticket.qr_code} alt={`Ticket QR #${idx + 1}`} className="w-full h-auto" />
                              ) : null}
                              <p className="text-center text-black text-[0.625rem] font-mono mt-2 truncate">
                                {ticket.ticket_number}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="bg-white border border-black/10 rounded-2xl p-5 mb-6">
                        {(selectedOrder.ticket_code || orderIndividualTickets[0]?.ticket_number) ? (
                          <QRCodeSVG
                            value={selectedOrder.ticket_code || orderIndividualTickets[0]?.ticket_number}
                            size={220}
                            className="w-full h-auto"
                            level="H"
                            minVersion={6}
                            marginSize={1}
                          />
                        ) : selectedOrder.ticket_qr ? (
                          <img src={selectedOrder.ticket_qr} alt="Ticket QR" className="w-full h-auto" />
                        ) : loadingOrderTickets ? (
                          <div className="flex justify-center py-8">
                            <Loader2 className="w-8 h-8 text-[#233818] dark:text-[#d3da0c] animate-spin" />
                          </div>
                        ) : orderIndividualTickets.length > 0 && orderIndividualTickets[0].qr_code ? (
                          <img src={orderIndividualTickets[0].qr_code} alt="Ticket QR" className="w-full h-auto" />
                        ) : (
                          <QRCodeSVG
                            value={`ORDER-${selectedOrder.id}`}
                            size={220}
                            className="w-full h-auto"
                            level="H"
                            minVersion={6}
                            marginSize={1}
                          />
                        )}
                      </div>
                      <div className="text-center">
                        <p className="text-[#020b00] dark:text-white font-semibold mb-1">
                          {selectedOrder.event?.title || t('user.tickets.event')}
                        </p>
                        <p className="text-[#233818] dark:text-[#d3da0c] text-sm mt-2 font-mono">{selectedOrder.ticket_code || orderIndividualTickets[0]?.ticket_number || ''}</p>
                        <p className="text-gray-500 text-xs mt-2">{t('receipt.scanHint', 'Show this QR at the entrance — staff scan to validate.')}</p>
                      </div>
                    </>
                  )}
                </>
              ) : (() => {
                const ticket = tickets.find(t => String(t.id) === selectedTicket);
                if (!ticket) return null;
                return (
                  <>
                    <div className="bg-white border border-black/10 rounded-2xl p-5 mb-6">
                      <QRCodeSVG
                        value={ticket.ticket_number}
                        size={220}
                        className="w-full h-auto"
                        level="H"
                        minVersion={6}
                        marginSize={1}
                      />
                    </div>
                    <div className="text-center">
                      <p className="text-[#020b00] dark:text-white font-semibold mb-1">
                        {ticket.event?.title || t('user.tickets.event')}
                      </p>
                      <p className="text-gray-600 dark:text-gray-400 text-sm">
                        {ticket.ticket_tier?.name || t('user.tickets.standard')}
                      </p>
                      <p className="text-[#233818] dark:text-[#d3da0c] text-sm mt-2">{ticket.ticket_number}</p>
                    </div>
                    <div className="mt-6 flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm">
                      <Check className="w-4 h-4 text-green-600 dark:text-green-500" />
                      <span>{t('user.tickets.showQrAtEntrance')}</span>
                    </div>
                  </>
                );
              })()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cancel booking flow: confirm -> reason -> success */}
      {createPortal(
      <AnimatePresence>
        {cancelFlow && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setCancelFlow(null)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              className="bg-white dark:bg-[#0D160D] rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 w-full sm:max-w-md border-t sm:border border-black/10 dark:border-white/10 max-h-[85dvh] overflow-y-auto shadow-2xl text-[#020b00] dark:text-white"
              onClick={e => e.stopPropagation()}
            >
              {cancelFlow.step === 'confirm' && (
                <>
                  <div className="flex items-center gap-3 mb-4">
                    {cancelFlow.order.event?.flyer_image && (
                      <img src={cancelFlow.order.event.flyer_image} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0" />
                    )}
                    <div className="min-w-0">
                      <h3 className="text-lg font-bold text-[#020b00] dark:text-white">{t('kit.cancel.confirmTitle')}</h3>
                      <p className="text-gray-500 dark:text-gray-400 text-sm truncate">{cancelFlow.order.event?.title}</p>
                    </div>
                  </div>
                  <p className="text-gray-600 dark:text-gray-400 text-sm mb-3">
                    {cancelFlow.order.event?.refunds_allowed
                      ? t('kit.cancel.confirmDesc')
                      : t('user.tickets.refundOrganizerDirectDesc', 'Refunds are handled directly by the event organizer. Review the refund policy and contact them below.')}
                  </p>
                  <div className="text-xs text-[#060D06]/80 dark:text-[#D4DDD4] bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 rounded-xl px-3.5 py-2.5 mb-3">
                    <span className="font-semibold block mb-1">{t('user.tickets.refundPolicyTitle', 'Event Refund Policy')}</span>
                    <p>
                      {cancelFlow.order.event?.refund_policy
                        ? t('kit.cancel.refundNote', { policy: cancelFlow.order.event.refund_policy })
                        : t('kit.cancel.refundUnknown')}
                    </p>
                  </div>
                  {(cancelFlow.order.event?.organizer_wechat || cancelFlow.order.event?.organizer_email || cancelFlow.order.event?.organizer_phone) && (
                    <div className="bg-[#EBF0DC] dark:bg-[#142014] border border-[#060D06]/10 dark:border-[#D4E600]/25 rounded-xl px-3.5 py-3 mb-5 space-y-2">
                      <p className="text-xs font-bold text-[#233818] dark:text-[#D4E600]">
                        {t('user.tickets.contactOrganizerDirect', 'Contact Organizer Directly')}
                        {cancelFlow.order.event?.organizer_name ? ` — ${cancelFlow.order.event.organizer_name}` : ''}
                      </p>
                      {cancelFlow.order.event?.organizer_wechat && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(cancelFlow.order.event.organizer_wechat || '');
                            toast.success(t('user.tickets.copiedOrganizerContact', 'Copied to clipboard'));
                          }}
                          className="w-full flex items-center justify-between text-xs text-[#060D06] dark:text-white bg-white/80 dark:bg-black/25 rounded-lg px-2.5 py-2 hover:opacity-90"
                        >
                          <span className="flex items-center gap-1.5 truncate"><MessageCircle className="w-3.5 h-3.5 shrink-0" /> WeChat: {cancelFlow.order.event.organizer_wechat}</span>
                          <Copy className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        </button>
                      )}
                      {cancelFlow.order.event?.organizer_email && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(cancelFlow.order.event.organizer_email || '');
                            toast.success(t('user.tickets.copiedOrganizerContact', 'Copied to clipboard'));
                          }}
                          className="w-full flex items-center justify-between text-xs text-[#060D06] dark:text-white bg-white/80 dark:bg-black/25 rounded-lg px-2.5 py-2 hover:opacity-90"
                        >
                          <span className="flex items-center gap-1.5 truncate"><Mail className="w-3.5 h-3.5 shrink-0" /> {cancelFlow.order.event.organizer_email}</span>
                          <Copy className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        </button>
                      )}
                      {cancelFlow.order.event?.organizer_phone && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(cancelFlow.order.event.organizer_phone || '');
                            toast.success(t('user.tickets.copiedOrganizerContact', 'Copied to clipboard'));
                          }}
                          className="w-full flex items-center justify-between text-xs text-[#060D06] dark:text-white bg-white/80 dark:bg-black/25 rounded-lg px-2.5 py-2 hover:opacity-90"
                        >
                          <span className="flex items-center gap-1.5 truncate"><Phone className="w-3.5 h-3.5 shrink-0" /> {cancelFlow.order.event.organizer_phone}</span>
                          <Copy className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        </button>
                      )}
                    </div>
                  )}
                  <div className="flex gap-3">
                    <button
                      onClick={() => setCancelFlow(null)}
                      className="flex-1 min-h-[44px] bg-neutral-100 dark:bg-white/5 text-[#020b00] dark:text-white text-sm font-semibold rounded-xl hover:bg-neutral-200 dark:hover:bg-white/10 transition-colors"
                    >
                      {cancelFlow.order.event?.refunds_allowed ? t('kit.cancel.dontCancel') : t('common.close', 'Close')}
                    </button>
                    {cancelFlow.order.event?.refunds_allowed && (
                      <button
                        onClick={() => setCancelFlow(prev => prev ? { ...prev, step: 'reason' } : null)}
                        className="flex-1 min-h-[44px] bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black text-sm font-bold rounded-xl hover:opacity-90 transition-all shadow-sm"
                      >
                        {t('kit.cancel.yesCancel')}
                      </button>
                    )}
                  </div>
                </>
              )}

              {cancelFlow.step === 'reason' && (
                <>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold text-[#020b00] dark:text-white">{t('kit.cancel.title')}</h3>
                    <button onClick={() => setCancelFlow(null)} className="p-1.5 bg-neutral-100 dark:bg-white/5 rounded-full text-gray-500 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">{t('kit.cancel.reasonTitle')}</p>
                  <div className="space-y-1 mb-4">
                    {(t('kit.cancel.reasons', { returnObjects: true }) as string[]).map((reason, idx) => {
                      const isLast = idx === (t('kit.cancel.reasons', { returnObjects: true }) as string[]).length - 1;
                      const selected = cancelReasonIdx === idx;
                      return (
                        <div key={idx}>
                          <button
                            onClick={() => setCancelReasonIdx(idx)}
                            className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left transition-colors min-h-[44px] ${selected ? 'bg-[#d3da0c]/15 border border-[#020b00] dark:border-[#d3da0c]/40 text-[#020b00] dark:text-[#d3da0c]' : 'bg-black/5 dark:bg-white/5 border border-transparent hover:bg-black/10 dark:hover:bg-white/10 text-[#020b00] dark:text-white'}`}
                          >
                            <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${selected ? 'border-[#020b00] dark:border-[#d3da0c]' : 'border-gray-400 dark:border-gray-600'}`}>
                              {selected && <span className="w-2.5 h-2.5 rounded-full bg-[#020b00] dark:bg-[#d3da0c]" />}
                            </span>
                            <span className="text-sm font-medium">{reason}</span>
                          </button>
                          {isLast && selected && (
                            <textarea
                              autoFocus
                              value={cancelOtherText}
                              onChange={e => setCancelOtherText(e.target.value)}
                              placeholder={t('kit.cancel.otherPlaceholder')}
                              rows={2}
                              className="w-full mt-2 px-3 py-2.5 rounded-xl bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white text-sm placeholder:text-gray-400 dark:placeholder:text-gray-600 focus:border-[#020b00] dark:focus:border-[#d3da0c]/60 focus:outline-none resize-none"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <button
                    onClick={submitCancellation}
                    disabled={isCancelling || cancelReasonIdx === null || (cancelReasonIdx === (t('kit.cancel.reasons', { returnObjects: true }) as string[]).length - 1 && !cancelOtherText.trim())}
                    className="w-full min-h-[48px] bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black text-sm font-bold rounded-xl hover:opacity-90 transition-all disabled:opacity-40 flex items-center justify-center gap-2 shadow-sm"
                  >
                    {isCancelling && <Loader2 className="w-4 h-4 animate-spin" />}
                    {t('kit.cancel.submit')}
                  </button>
                </>
              )}

              {cancelFlow.step === 'success' && (
                <>
                  <div className="flex flex-col items-center text-center py-2">
                    <div className="w-16 h-16 rounded-full bg-[#d3da0c]/15 flex items-center justify-center mb-4">
                      <CheckCircle2 className="w-9 h-9 text-[#020b00] dark:text-[#d3da0c]" />
                    </div>
                    <h3 className="text-xl font-bold text-[#020b00] dark:text-white mb-1">{t('kit.cancel.successTitle')}</h3>
                    <p className="text-gray-600 dark:text-gray-400 text-sm mb-2">{t('kit.cancel.successDesc')}</p>
                    <p className="text-gray-500 text-xs mb-4">{t('kit.cancel.refundTimeline')}</p>
                    {(cancelFlow.order.event?.organizer_wechat || cancelFlow.order.event?.organizer_email || cancelFlow.order.event?.organizer_phone) && (
                      <div className="w-full text-left bg-[#EBF0DC] dark:bg-[#142014] border border-[#060D06]/10 dark:border-[#D4E600]/25 rounded-xl px-3.5 py-3 mb-5 space-y-2">
                        <p className="text-xs font-bold text-[#233818] dark:text-[#D4E600]">
                          {t('user.tickets.contactOrganizerDirect', 'Contact Organizer Directly')}
                          {cancelFlow.order.event?.organizer_name ? ` — ${cancelFlow.order.event.organizer_name}` : ''}
                        </p>
                        {cancelFlow.order.event?.organizer_wechat && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(cancelFlow.order.event.organizer_wechat || '');
                              toast.success(t('user.tickets.copiedOrganizerContact', 'Copied to clipboard'));
                            }}
                            className="w-full flex items-center justify-between text-xs text-[#060D06] dark:text-white bg-white/80 dark:bg-black/25 rounded-lg px-2.5 py-2 hover:opacity-90"
                          >
                            <span className="flex items-center gap-1.5 truncate"><MessageCircle className="w-3.5 h-3.5 shrink-0" /> WeChat: {cancelFlow.order.event.organizer_wechat}</span>
                            <Copy className="w-3.5 h-3.5 shrink-0 opacity-70" />
                          </button>
                        )}
                        {cancelFlow.order.event?.organizer_email && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(cancelFlow.order.event.organizer_email || '');
                              toast.success(t('user.tickets.copiedOrganizerContact', 'Copied to clipboard'));
                            }}
                            className="w-full flex items-center justify-between text-xs text-[#060D06] dark:text-white bg-white/80 dark:bg-black/25 rounded-lg px-2.5 py-2 hover:opacity-90"
                          >
                            <span className="flex items-center gap-1.5 truncate"><Mail className="w-3.5 h-3.5 shrink-0" /> {cancelFlow.order.event.organizer_email}</span>
                            <Copy className="w-3.5 h-3.5 shrink-0 opacity-70" />
                          </button>
                        )}
                        {cancelFlow.order.event?.organizer_phone && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(cancelFlow.order.event.organizer_phone || '');
                              toast.success(t('user.tickets.copiedOrganizerContact', 'Copied to clipboard'));
                            }}
                            className="w-full flex items-center justify-between text-xs text-[#060D06] dark:text-white bg-white/80 dark:bg-black/25 rounded-lg px-2.5 py-2 hover:opacity-90"
                          >
                            <span className="flex items-center gap-1.5 truncate"><Phone className="w-3.5 h-3.5 shrink-0" /> {cancelFlow.order.event.organizer_phone}</span>
                            <Copy className="w-3.5 h-3.5 shrink-0 opacity-70" />
                          </button>
                        )}
                      </div>
                    )}
                    <div className="flex gap-3 w-full">
                      <button
                        onClick={() => { setCancelFlow(null); setActiveTab('cancellation'); }}
                        className="flex-1 min-h-[44px] bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black text-sm font-bold rounded-xl hover:opacity-90 transition-all shadow-sm"
                      >
                        {t('kit.cancel.viewBooking')}
                      </button>
                      <button
                        onClick={() => setCancelFlow(null)}
                        className="flex-1 min-h-[44px] bg-neutral-100 dark:bg-white/5 text-[#020b00] dark:text-white text-sm font-semibold rounded-xl hover:bg-neutral-200 dark:hover:bg-white/10 transition-colors"
                      >
                        {t('kit.cancel.ok')}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body)}

      {/* Leave a review modal */}
      {createPortal(
      <AnimatePresence>
        {reviewTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setReviewTarget(null)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              className="bg-white dark:bg-[#0D160D] rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 w-full sm:max-w-md border-t sm:border border-black/10 dark:border-white/10 max-h-[85dvh] overflow-y-auto shadow-2xl text-[#020b00] dark:text-white"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-[#020b00] dark:text-white">{t('kit.review.title')}</h3>
                <button onClick={() => setReviewTarget(null)} className="p-1.5 bg-neutral-100 dark:bg-white/5 rounded-full text-gray-500 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Event summary card */}
              <div className="flex items-center gap-3 bg-neutral-100 dark:bg-white/5 rounded-2xl p-3 mb-5">
                {reviewTarget.image && (
                  <img src={reviewTarget.image} alt="" className="w-14 h-14 rounded-xl object-cover shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#020b00] dark:text-white truncate">{reviewTarget.title}</p>
                  {reviewTarget.date && (
                    <p className="text-xs text-gray-500">{new Date(reviewTarget.date).toLocaleDateString()}</p>
                  )}
                </div>
              </div>

              <p className="text-sm text-gray-700 dark:text-gray-300 mb-1">{t('kit.review.heading', { event: reviewTarget.title })}</p>
              <p className="text-xs text-gray-500 mb-4">{t('kit.review.subtitle')}</p>

              {/* Star selector */}
              <div className="flex justify-center gap-2 mb-5" role="radiogroup" aria-label={t('kit.review.starLabel')}>
                {[1, 2, 3, 4, 5].map(star => (
                  <button
                    key={star}
                    onClick={() => setReviewRating(star)}
                    aria-label={`${star}/5`}
                    className="p-1 transition-transform active:scale-90"
                  >
                    <Star
                      className={`w-9 h-9 transition-colors ${star <= reviewRating ? 'text-[#233818] dark:text-[#d3da0c] fill-[#d3da0c]' : 'text-gray-300 dark:text-gray-600'}`}
                    />
                  </button>
                ))}
              </div>

              <label className="block text-xs text-gray-500 mb-1.5">{t('kit.review.write')}</label>
              <textarea
                value={reviewText}
                onChange={e => setReviewText(e.target.value)}
                placeholder={t('kit.review.placeholder')}
                rows={4}
                className="w-full px-3 py-2.5 rounded-xl bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white text-sm placeholder:text-gray-500 dark:placeholder:text-gray-600 focus:border-[#d3da0c]/60 focus:outline-none resize-none mb-5"
              />

              <div className="flex gap-3">
                <button
                  onClick={() => setReviewTarget(null)}
                  className="flex-1 min-h-[44px] bg-black/5 dark:bg-white/5 text-[#020b00] dark:text-white text-sm font-semibold rounded-xl hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                >
                  {t('kit.review.later')}
                </button>
                <button
                  onClick={submitReview}
                  disabled={isSubmittingReview || reviewRating === 0}
                  className="flex-1 min-h-[44px] bg-[#d3da0c] text-black text-sm font-bold rounded-xl hover:bg-[#bbc10b] transition-colors disabled:opacity-40 flex items-center justify-center gap-2"
                >
                  {isSubmittingReview && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t('kit.review.submit')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {proofTargetOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            onClick={() => setProofTargetOrder(null)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-white/10 shadow-2xl rounded-2xl p-6 max-w-sm w-full text-[#020b00] dark:text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-bold">{t('user.tickets.uploadProofTitle', 'Upload Payment Screenshot')}</h3>
                <button
                  onClick={() => setProofTargetOrder(null)}
                  className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400 mb-4">
                {t('user.tickets.uploadProofSubtitle', 'Upload your WeChat Pay or Alipay payment screenshot for Order #{{id}} so the organizer can verify and approve your ticket.', { id: proofTargetOrder.id })}
              </p>
              <form onSubmit={handleUploadMissingProof} className="space-y-4">
                <label className="flex flex-col items-center justify-center w-full min-h-[9rem] p-3 border-2 border-dashed border-black/20 dark:border-white/25 rounded-xl cursor-pointer hover:border-[#020b00] dark:hover:border-[#d3da0c]/60 bg-neutral-50 dark:bg-white/5">
                  {proofFile && proofPreviewUrl ? (
                    <div className="flex flex-col items-center gap-2 text-center">
                      <img src={proofPreviewUrl} alt="Payment proof" className="h-24 w-auto max-w-full rounded-lg object-contain border border-black/10" />
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{proofFile.name}</span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center text-center py-2">
                      <Upload className="w-7 h-7 text-[#233818] dark:text-[#d3da0c] mb-2" />
                      <span className="text-xs font-semibold">{t('eventDetail.uploadScreenshotGuide', 'Tap to upload WeChat / Alipay payment screenshot')}</span>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setProofTargetOrder(null)}
                    className="flex-1 min-h-[42px] bg-black/5 dark:bg-white/5 rounded-xl text-sm font-semibold"
                  >
                    {t('common.cancel', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={isUploadingProof || !proofFile}
                    className="flex-1 min-h-[42px] bg-[#d3da0c] text-black rounded-xl text-sm font-bold hover:bg-[#bbc10b] disabled:opacity-40 flex items-center justify-center gap-2"
                  >
                    {isUploadingProof && <Loader2 className="w-4 h-4 animate-spin" />}
                    {t('user.tickets.submitProofBtn', 'Submit Proof')}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body)}
    </div>
  );
};

export default Tickets;
