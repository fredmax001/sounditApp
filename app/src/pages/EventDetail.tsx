import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { Calendar, MapPin, Clock, Users, ArrowLeft, ArrowRight, Share2, Heart, X, ShoppingCart, Check, Upload, Ticket, MessageCircle, Copy, Eye, EyeOff, Mail, Lock, UserPlus, LogIn, Store, AlertCircle, Smartphone, Camera, ExternalLink, Images, Download, Cloud, QrCode, Minus, Plus } from 'lucide-react';
import MobileQrPayment from '@/components/MobileQrPayment';
import PayPalCardCheckout, { fetchPayPalPublicConfig, type PayPalPublicConfig } from '@/components/PayPalCardCheckout';
import { AlipayTileIcon, InternationalCardLogosStrip, WeChatPayTileIcon } from '@/components/PaymentBrandLogos';
import EventShareQrCardModal from '@/components/EventShareQrCardModal';
import { toast } from 'sonner';
import { useEventStore } from '@/store/eventStore';
import { useAuthStore } from '@/store/authStore';
import { QRCodeSVG } from 'qrcode.react';
import VerificationBadge from '@/components/VerificationBadge';
import TableBooking from '@/components/TableBooking';
import UniversalShareModal from '@/components/ui/UniversalShareModal';
import { triggerNativeShare, type NativeShareItem } from '@/lib/nativeShare';
import { API_BASE_URL } from '@/config/api';
import { WEB_ORIGIN, getMediaUrl } from '@/lib/appUrl';
import { Analytics } from '@/lib/analytics';
import { trackActivity } from '@/lib/activityTracker';
import { slugify, getEntitySlug } from '@/lib/slug';
import { saveImageToDevice } from '@/lib/downloadImage';

export default function EventDetail() {
  const { t, i18n } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { profile } = useAuthStore();
  const { currentEvent, fetchEventById, isLoading, events } = useEventStore();
  const [isLiked, setIsLiked] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isQrCardOpen, setIsQrCardOpen] = useState(false);

  // Ticket order flow
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [selectedTierId, setSelectedTierId] = useState<string | null>(null);
  const [payerName, setPayerName] = useState('');
  const [payerNotes, setPayerNotes] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [screenshotPreviewUrl, setScreenshotPreviewUrl] = useState<string | null>(null);
  const [screenshotError, setScreenshotError] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [paymentReference, setPaymentReference] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [referralDiscount, setReferralDiscount] = useState<number | null>(null);
  const [recentOrder, setRecentOrder] = useState<{ status: string; ticket_qr?: string; ticket_code?: string } | null>(null);
  const [descExpanded, setDescExpanded] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  // One-tap payment confirmation flow (buyer returns from Alipay/WeChat app)
  const [buyerConfirmed, setBuyerConfirmed] = useState(false);
  const [ticketPayMethod, setTicketPayMethod] = useState<'qr' | 'card'>('qr');
  const [cnyWallet, setCnyWallet] = useState<'wechat' | 'alipay'>('wechat');
  const [paypalCfg, setPaypalCfg] = useState<PayPalPublicConfig | null>(null);
  const [payReturnPrompt, setPayReturnPrompt] = useState(false);
  const [resumePrompt, setResumePrompt] = useState(false);
  const [showMapModal, setShowMapModal] = useState(false);
  const leftForPaymentAt = useRef<number | null>(null);
  const authOriginRef = useRef<'buy' | 'order'>('buy');

  // Persist a lightweight payment session so a buyer whose browser tab was
  // killed while paying in WeChat/Alipay can resume instead of starting over.
  // Mobile-only (including the native app and PWA) — desktop keeps the
  // plain scan-and-upload flow.
  const isMobilePaymentEnv = () =>
    window.innerWidth < 768 || (window as any).Capacitor?.isNativePlatform?.() === true;
  const PENDING_PAY_KEY = 'soundit_pending_payment';
  const clearPendingPayment = () => { try { localStorage.removeItem(PENDING_PAY_KEY); } catch { /* ignore */ } };
  const restorePendingPayment = () => {
    try {
      const s = JSON.parse(localStorage.getItem(PENDING_PAY_KEY) || 'null');
      if (s) {
        if (s.tier_id) setSelectedTierId(String(s.tier_id));
        if (s.quantity) setQuantity(s.quantity);
      }
    } catch { /* ignore */ }
  };

  // Build preview URL for selected payment screenshot and clean up object URL
  useEffect(() => {
    if (!screenshot) {
      setScreenshotPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(screenshot);
    setScreenshotPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [screenshot]);

  // Prefill payer name from the logged-in profile so the order form only
  // needs a screenshot and an optional note.
  useEffect(() => {
    if (!showOrderModal) return;
    if (payerName) return;
    const p = profile as any;
    const fullName = [p?.first_name, p?.last_name].filter(Boolean).join(' ').trim();
    setPayerName(fullName || p?.email || p?.username || '');
  }, [showOrderModal]);
  const [eventVendors, setEventVendors] = useState<Array<{
    id: number;
    vendor_id: number;
    business_name: string;
    description?: string;
    vendor_type?: string;
    logo_url?: string;
    booth_location?: string;
    rating?: number;
    reviews_count?: number;
    is_verified?: boolean;
    products?: Array<{
      id: number;
      name: string;
      price: number;
      image_url?: string;
      category?: string;
    }>;
  }>>([]);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [pendingAction, setPendingAction] = useState<'ticket' | 'save' | null>(null);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authFirstName, setAuthFirstName] = useState('');
  const [authLastName, setAuthLastName] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  // Vendors disabled on entertainment-only platform (keep state empty)

  // Read referral code from URL ?ref= and track click
  useEffect(() => {
    const refFromUrl = searchParams.get('ref');
    if (refFromUrl && id) {
      const code = refFromUrl.toUpperCase();
      setReferralCode(code);
      // Track referral click
      fetch(`${API_BASE_URL}/promoters/track-click/${code}?event_id=${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }).catch(() => {});
      // Validate referral code for discount
      fetch(`${API_BASE_URL}/promoters/validate/${code}`)
        .then(res => res.json())
        .then(data => {
          if (data.valid && data.discount_percent) {
            setReferralDiscount(data.discount_percent);
          }
        })
        .catch(() => {});
    }
  }, [searchParams, id]);

  useEffect(() => {
    if (id) {
      fetchEventById(id);
      setSelectedTierId(null);
      Analytics.trackEvent("event_view", "engagement", { event_id: id });
    }
  }, [id, fetchEventById]);

  useEffect(() => {
    if (currentEvent?.id) {
      const genres = [
        ...((Array.isArray((currentEvent as any).tags) ? (currentEvent as any).tags : []) as string[]),
        (currentEvent as any).event_type,
        (currentEvent as any).music_genre,
        (currentEvent as any).genre,
      ].filter(Boolean) as string[];
      trackActivity({
        action_type: 'view_event',
        entity_type: 'event',
        entity_id: currentEvent.id,
        category: (currentEvent as any).category || (currentEvent as any).music_genre || (currentEvent as any).genre,
        city: currentEvent.city,
        genres,
      });
    }
  }, [currentEvent?.id]);

  // Save the payment session whenever the QR screen is shown (mobile only)
  useEffect(() => {
    if (!showQrModal || !currentEvent || !isMobilePaymentEnv()) return;
    try {
      localStorage.setItem(PENDING_PAY_KEY, JSON.stringify({
        event_id: currentEvent.id,
        tier_id: selectedTierId,
        quantity,
        started_at: Date.now(),
      }));
    } catch { /* storage full/blocked — non-fatal */ }
  }, [showQrModal, currentEvent, selectedTierId, quantity]);

  // On load, offer to resume an unfinished payment (e.g. the browser tab was
  // discarded while the buyer was in the WeChat/Alipay app). Mobile only.
  useEffect(() => {
    if (!currentEvent?.id || !isMobilePaymentEnv()) return;
    try {
      const raw = localStorage.getItem(PENDING_PAY_KEY);
      if (!raw) return;
      const session = JSON.parse(raw);
      if (String(session.event_id) !== String(currentEvent.id)) return;
      if (Date.now() - (session.started_at || 0) > 24 * 3600 * 1000) {
        clearPendingPayment();
        return;
      }
      setResumePrompt(true);
    } catch { clearPendingPayment(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentEvent?.id]);

  // Detect the buyer returning from the Alipay/WeChat app after a deep-link
  // payment, and prompt a one-tap confirmation.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible' || !leftForPaymentAt.current) return;
      const awayMs = Date.now() - leftForPaymentAt.current;
      leftForPaymentAt.current = null;
      if (awayMs > 2500 && !buyerConfirmed && !showSuccessModal && isMobilePaymentEnv()) {
        setPayReturnPrompt(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [buyerConfirmed, showSuccessModal]);

  // Update meta tags for sharing (WeChat, social)
  useEffect(() => {
    if (!currentEvent) return;
    const title = currentEvent.title || 'Sound It';
    const description = currentEvent.description
      ? currentEvent.description.replace(/<[^>]+>/g, '').slice(0, 160)
      : 'Sound It — Discover live events, nightlife, and entertainment';
    const image = currentEvent.flyer_image
      ? (currentEvent.flyer_image.startsWith('http') ? currentEvent.flyer_image : `${WEB_ORIGIN}${currentEvent.flyer_image}`)
      : `${WEB_ORIGIN}/logo.png`;
    const url = `${WEB_ORIGIN}/events/${id}`;

    document.title = `${title} - Sound It`;

    const setMeta = (selector: string, content: string) => {
      let el = document.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        const attr = selector.startsWith('[property=') ? 'property' : 'name';
        const val = selector.match(/"([^"]+)"/)?.[1] || '';
        el.setAttribute(attr, val);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', description);
    setMeta('meta[property="og:image"]', image);
    setMeta('meta[property="og:url"]', url);
    setMeta('meta[property="og:type"]', 'event');
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', description);
    setMeta('meta[name="twitter:image"]', image);
  }, [currentEvent, id]);

  // Fetch most recent order for this event (informational only)
  useEffect(() => {
    if (!profile || !id) return;
    const token = localStorage.getItem('auth-token') || localStorage.getItem('token');
    fetch(`${API_BASE_URL}/tickets/my-orders`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(r => r.json())
      .then(data => {
        const found = data.orders?.find((o: { event?: { id: number }; status: string }) => String(o.event?.id) === id);
        if (found) {
          setRecentOrder({ status: found.status, ticket_qr: found.ticket_qr, ticket_code: found.ticket_code });
        }
      })
      .catch(() => {});
  }, [profile, id]);

  // Check if event is saved
  useEffect(() => {
    if (!profile || !id) return;
    const token = localStorage.getItem('auth-token') || localStorage.getItem('token');
    fetch(`${API_BASE_URL}/events/saved`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(r => r.json())
      .then((data: { id?: number; events?: { id: number }[] }) => {
        const saved = (data.events || data || []) as { id: number }[];
        setIsLiked(saved.some((e) => String(e.id) === id));
      })
      .catch(() => {});
  }, [profile, id]);

  useEffect(() => {
    if (!showQrModal) return;
    fetchPayPalPublicConfig()
      .then((cfg) => setPaypalCfg(cfg))
      .catch(() => {});
  }, [showQrModal]);

  useEffect(() => {
    const onPayPalCaptured = (e: Event) => {
      const detail = (e as CustomEvent<any>).detail;
      if (!detail || detail.entity_type !== 'ticket_order') return;
      if (id && String(detail.entity_id) !== String(id)) return;
      setRecentOrder({
        status: 'approved',
        ticket_qr: detail.ticket_qr,
        ticket_code: detail.ticket_code,
      });
      setShowQrModal(false);
      setShowSuccessModal(true);
      setBuyerConfirmed(false);
      if (id) fetchEventById(id);
    };
    window.addEventListener('soundit:paypal-captured', onPayPalCaptured);
    return () => window.removeEventListener('soundit:paypal-captured', onPayPalCaptured);
  }, [id, fetchEventById]);

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-[#F4F6F0] dark:bg-[#060D06] flex items-center justify-center transition-colors">
        <div className="w-12 h-12 border-4 border-[#d3da0c] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!currentEvent) {
    return (
      <div className="min-h-dvh bg-[#F4F6F0] dark:bg-[#060D06] pt-32 px-4 text-center transition-colors">
        <h1 className="text-2xl text-[#020b00] dark:text-white mb-4">{t('eventDetail.eventNotFound')}</h1>
        <button
          onClick={() => id && fetchEventById(id)}
          className="text-[#233818] dark:text-[#d3da0c] hover:underline mb-4 block mx-auto font-medium"
        >
          {t('eventDetail.retry')}
        </button>
        <Link to="/events" className="text-gray-500 dark:text-gray-400 hover:underline">
          {t('eventDetail.backToEvents')}
        </Link>
      </div>
    );
  }

  const hasQrPayment = currentEvent.wechat_qr_url || currentEvent.alipay_qr_url || currentEvent.ticket_price != null || currentEvent.ticket_tiers != null;
  const eventEndDate = currentEvent.end_date ? new Date(currentEvent.end_date) : (currentEvent.start_date ? new Date(currentEvent.start_date) : null);
  const isEventPast = eventEndDate ? new Date() > eventEndDate : false;
  const isSalesClosed = Boolean(currentEvent.ticket_sales_closed || isEventPast || currentEvent.status === 'completed' || currentEvent.status === 'cancelled');

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const tier = currentEvent.ticket_tiers?.find((t) => String(t.id) === selectedTierId);
    const rawTierPrice = tier?.price;
    const tierPrice = typeof rawTierPrice === 'number' && !isNaN(rawTierPrice) ? rawTierPrice : undefined;
    const unitPrice = tierPrice ?? currentEvent.ticket_price ?? 0;
    const totalOrderAmount = unitPrice * quantity;

    if (!payerName.trim()) {
      toast.error(t('eventDetail.pleaseUploadScreenshotAndName'));
      return;
    }
    if (totalOrderAmount > 0 && !screenshot) {
      setScreenshotError(true);
      toast.error(
        t(
          'eventDetail.uploadScreenshotRequired',
          'Please upload your payment screenshot! Without a screenshot, the organizer cannot verify and approve your ticket.'
        )
      );
      return;
    }
    setScreenshotError(false);
    const token = localStorage.getItem('auth-token') || localStorage.getItem('token');
    if (!token) {
      authOriginRef.current = 'order';
      setPendingAction('ticket');
      setShowAuthModal(true);
      return;
    }

    setSubmitting(true);
    const formData = new FormData();
    formData.append('event_id', String(currentEvent.id));
    if (screenshot) {
      formData.append('payment_screenshot', screenshot);
    }
    formData.append('payer_name', payerName);
    formData.append('quantity', String(quantity));
    if (selectedTierId) formData.append('ticket_tier_id', selectedTierId);
    formData.append('payment_amount', String(totalOrderAmount));
    formData.append('payment_reference', paymentReference.trim());
    if (payerNotes) formData.append('payer_notes', payerNotes);
    if (referralCode.trim()) formData.append('referral_code', referralCode.trim().toUpperCase());
    formData.append('buyer_confirmed', buyerConfirmed ? 'true' : 'false');

    try {
      const res = await fetch(`${API_BASE_URL}/tickets/order`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (res.ok) {
        if (data.status === 'rejected') {
          toast.error(data.message || t('eventDetail.orderFailed'));
        } else {
          toast.success(
            data.auto_approved
              ? t('eventDetail.orderAutoApproved')
              : t('eventDetail.orderSubmitted')
          );
        }
        setRecentOrder({ status: data.status || 'pending', ticket_qr: undefined, ticket_code: undefined });
        setShowOrderModal(false);
        setShowSuccessModal(true);
        setBuyerConfirmed(false);
        setScreenshot(null);
        setScreenshotError(false);
        clearPendingPayment();
        Analytics.trackEvent("ticket_purchased", "conversion", { event_id: id, amount: totalOrderAmount });
      } else {
        toast.error(data.detail || t('eventDetail.orderFailed'));
      }
    } catch {
      toast.error(t('eventDetail.orderFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const relatedEvents = (events || [])
    .filter((e) => e.city === currentEvent?.city && e.id !== currentEvent?.id)
    .slice(0, 3);

  // Mobile UI helpers (presentation only)
  const fmtPrice = (currency?: string, price?: number) => {
    const symbol = currency === 'USD' ? '$' : '¥';
    return `${symbol}${price ?? 0}`;
  };
  const tierPrices = (currentEvent.ticket_tiers || [])
    .map((t) => (typeof t.price === 'number' ? t.price : Number(t.price) || 0));
  const minTierPrice = tierPrices.length > 0 ? Math.min(...tierPrices) : (currentEvent.ticket_price ?? 0);
  const minTierCurrency = (currentEvent.ticket_tiers || []).find(
    (t) => (typeof t.price === 'number' ? t.price : Number(t.price) || 0) === minTierPrice
  )?.currency || 'CNY';

  // Description cleanup: hashtags -> chips, drop external purchase CTA lines and bullet emojis
  const rawDescription = currentEvent.description || '';
  const hashtags = [...rawDescription.matchAll(/#[^\s#]+/g)].map((m) => m[0]);
  const descriptionBody = rawDescription
    .replace(/#[^\s#]+/g, '')
    .split('\n')
    .map((l) => l.replace(/^[\s]*[📅🕘📍🎟🚪]+[\s]*/, ''))
    .filter((l) => l.trim() && !/sounditent\.com/i.test(l))
    .join('\n')
    .trim();

  const handleBuyTicket = () => {
    if (isSalesClosed) return;
    if (!selectedTierId) {
      // Bring the tier selector into view, then let the user pick
      document.getElementById('ticket-selector')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast.error(t('eventDetail.pleaseSelectTicketType'));
      return;
    }
    if (!profile) {
      authOriginRef.current = 'buy';
      setPendingAction('ticket');
      setShowAuthModal(true);
      return;
    }
    trackActivity({
      action_type: 'ticket_click',
      entity_type: 'event',
      entity_id: currentEvent.id,
      city: currentEvent.city,
      genres: [
        ...((Array.isArray((currentEvent as any).tags) ? (currentEvent as any).tags : []) as string[]),
        (currentEvent as any).event_type,
      ].filter(Boolean) as string[],
      metadata: { tier_id: selectedTierId },
    });
    const tier = currentEvent?.ticket_tiers?.find((t) => String(t.id) === selectedTierId);
    const unitPrice = tier?.price ?? currentEvent?.ticket_price ?? 0;
    if (unitPrice <= 0) {
      setShowOrderModal(true);
      return;
    }
    setTicketPayMethod('qr');
    setCnyWallet(currentEvent.wechat_qr_url ? 'wechat' : 'alipay');
    setShowQrModal(true);
  };

  const eventDateObj = new Date(currentEvent.start_date);
  const chipDate = eventDateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const chipTime = eventDateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const venuePrimary = currentEvent.venue?.name || currentEvent.address || null;
  const rawVenueSecondary = currentEvent.venue?.name
    ? (currentEvent.venue?.address || currentEvent.city || '')
    : (currentEvent.city || '');
  const venueSecondary = rawVenueSecondary.replace(/^\w/, (c) => c.toUpperCase());
  const mapQuery = encodeURIComponent([venuePrimary, venueSecondary].filter(Boolean).join(', '));

  return (
    <div className="min-h-dvh w-full max-w-full min-w-0 bg-[#F4F6F0] dark:bg-[#060D06] text-[#060D06] dark:text-white pt-0 md:pb-0 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] transition-colors duration-200">
      {/* Back Button (desktop) */}
      <div className="hidden md:block px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-7xl mx-auto">
          <button
            onClick={() => { if (window.history.length > 1) navigate(-1); else navigate('/'); }}
            className="flex items-center gap-2 text-gray-500 hover:text-[#020b00] dark:text-[#D4DDD4] dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />{t('eventDetail.back')}</button>
        </div>
      </div>

      {/* Hero Image */}
      <div className="relative h-[40dvh] lg:h-[50dvh] w-full overflow-hidden">
        {/* Mobile floating back button */}
        <button
          onClick={() => { if (window.history.length > 1) navigate(-1); else navigate('/'); }}
          aria-label={t('eventDetail.back')}
          className="md:hidden absolute left-3 z-20 w-10 h-10 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-white flex items-center justify-center active:scale-90 transition-transform"
          style={{ top: 'max(0.75rem, calc(env(safe-area-inset-top, 0px) + 0.5rem))' }}
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <img
          src={currentEvent.flyer_image || '/placeholder_event.jpg'}
          alt={currentEvent.title}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-white via-white/50 to-transparent dark:from-[#020b00] dark:via-[#020b00]/50 dark:to-transparent" />

        {/* Action Buttons */}
        <div
          className="absolute right-3 md:top-4 md:right-4 flex gap-2 z-20"
          style={{ top: 'max(0.75rem, calc(env(safe-area-inset-top, 0px) + 0.5rem))' }}
        >
          <button
            onClick={async () => {
              const token = localStorage.getItem('auth-token') || localStorage.getItem('token');
              if (!token) {
                toast.info(t('eventDetail.loginToSave', 'Please sign in to save events'));
                navigate('/login');
                return;
              }
              const targetEventId = currentEvent?.id || id;
              try {
                if (isLiked) {
                  const res = await fetch(`${API_BASE_URL}/events/${targetEventId}/save`, {
                    method: 'DELETE',
                    headers: { Authorization: `Bearer ${token}` }
                  });
                  if (res.ok) {
                    setIsLiked(false);
                    toast.success('Removed from saved events');
                    Analytics.trackEvent("event_saved", "engagement", { event_id: targetEventId, action: "unsave" });
                  } else {
                    toast.error(t('eventDetail.saveError', 'Could not update saved event'));
                  }
                } else {
                  const res = await fetch(`${API_BASE_URL}/events/${targetEventId}/save`, {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${token}` }
                  });
                  if (res.ok) {
                    setIsLiked(true);
                    toast.success('Saved to your favorites');
                    Analytics.trackEvent("event_saved", "engagement", { event_id: targetEventId, action: "save" });
                    trackActivity({
                      action_type: 'save_event',
                      entity_type: 'event',
                      entity_id: targetEventId,
                      city: currentEvent.city,
                      genres: [
                        ...((Array.isArray((currentEvent as any).tags) ? (currentEvent as any).tags : []) as string[]),
                        (currentEvent as any).event_type,
                      ].filter(Boolean) as string[],
                    });
                  } else {
                    toast.error(t('eventDetail.saveError', 'Could not save event'));
                  }
                }
              } catch {
                toast.error(t('eventDetail.saveError', 'Network error while saving event'));
              }
            }}
            aria-label="Save"
            className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center transition-all active:scale-90 ${isLiked
              ? 'bg-[#d3da0c] border-[#d3da0c] text-black'
              : 'bg-black/45 border-white/15 text-white'
              }`}
          >
            <Heart className={`w-5 h-5 ${isLiked ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setIsQrCardOpen(true)}
            aria-label={t('organizer.createEvent.downloadQrCard', 'Download QR Card')}
            title={t('organizer.createEvent.downloadQrCard', 'Download QR Card')}
            className="w-10 h-10 rounded-full bg-black/45 border border-white/15 text-white backdrop-blur-md flex items-center justify-center transition-all active:scale-90"
          >
            <QrCode className="w-5 h-5" />
          </button>
          <button
            onClick={async () => {
              Analytics.trackEvent("event_shared", "social", { event_id: id });
              const shareItem: NativeShareItem = {
                type: 'event',
                id: currentEvent.id,
                slug: currentEvent.slug || slugify(currentEvent.title),
                title: currentEvent.title,
                subtitle: (currentEvent as any).organizer_name || (currentEvent as any).organizer?.organization_name || 'Sound It Event',
                image: currentEvent.flyer_image,
                date: currentEvent.start_date ? new Date(currentEvent.start_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '',
                time: currentEvent.start_date ? new Date(currentEvent.start_date).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '',
                location: (currentEvent as any).venue_name || currentEvent.venue?.name || currentEvent.address || currentEvent.city || '',
                city: currentEvent.city,
                description: currentEvent.description,
                price: currentEvent.ticket_tiers?.[0]?.price ? `¥${currentEvent.ticket_tiers[0].price}` : 'Free',
                url: `${WEB_ORIGIN}/events/${currentEvent.id}`
              };
              const handled = await triggerNativeShare(shareItem);
              if (!handled) setIsShareModalOpen(true);
            }}
            aria-label="Share"
            className="w-10 h-10 rounded-full bg-black/45 border border-white/15 text-white backdrop-blur-md flex items-center justify-center transition-all active:scale-90"
          >
            <Share2 className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="px-4 sm:px-6 lg:px-8 -mt-20 relative z-10 w-full max-w-full min-w-0">
        <div className="max-w-7xl mx-auto w-full min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 min-w-0">
            {/* Main Content */}
            <div className="lg:col-span-2 min-w-0">
              {/* Category */}
              <span className="inline-block px-4 py-1.5 bg-[#d3da0c] text-black text-sm font-semibold rounded-full mb-4">
                {currentEvent.event_type || t('eventDetail.event')}
              </span>

              {currentEvent.tags && currentEvent.tags.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3 mb-2">
                  {currentEvent.tags.map((tag, idx) => (
                    <span key={idx} className="px-2 py-1 bg-black/5 dark:bg-[#142014] rounded-lg text-xs text-gray-600 dark:text-[#D4DDD4]">
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Title */}
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-bold text-[#020b00] dark:text-white mb-5 sm:mb-6 leading-tight break-words [overflow-wrap:anywhere]">
                {currentEvent.title}
              </h1>

              {/* Info cards (mobile): responsive 2-column Date + Going grid */}
              <div className="md:hidden grid grid-cols-2 gap-2.5 mb-2.5 min-w-0">
                <div className="flex flex-col gap-1 p-3.5 bg-neutral-50 dark:bg-[#0D160D] border border-black/8 dark:border-[#D4E600]/[0.14] rounded-xl min-w-0">
                  <Calendar className="w-4 h-4 text-[#020b00] dark:text-[#d3da0c] shrink-0" />
                  <p className="text-gray-500 dark:text-white/40 text-[0.625rem] uppercase tracking-wide">{t('eventDetail.date')}</p>
                  <p className="text-[#020b00] dark:text-white text-xs font-semibold leading-snug break-words">{chipDate}</p>
                  <p className="text-gray-600 dark:text-[#D4DDD4] text-[0.6875rem] leading-snug">{chipTime}</p>
                </div>
                <div className="flex flex-col gap-1 p-3.5 bg-neutral-50 dark:bg-[#0D160D] border border-black/8 dark:border-[#D4E600]/[0.14] rounded-xl min-w-0">
                  <Users className="w-4 h-4 text-[#020b00] dark:text-[#d3da0c] shrink-0" />
                  <p className="text-gray-500 dark:text-white/40 text-[0.625rem] uppercase tracking-wide">{t('eventDetail.going', 'Going')}</p>
                  <p className="text-[#020b00] dark:text-white text-xs font-semibold leading-snug">{currentEvent.tickets_sold || 0}</p>
                  <p className="text-gray-600 dark:text-[#D4DDD4] text-[0.6875rem] leading-snug">{t('eventDetail.attending', 'attending')}</p>
                </div>
              </div>

              {/* Venue & Location card (mobile): full-width with cross-platform Map sheet */}
              {mapQuery ? (
                <button
                  type="button"
                  onClick={() => setShowMapModal(true)}
                  className="md:hidden text-left flex items-start gap-3 p-3.5 mb-6 w-full min-w-0 bg-neutral-50 dark:bg-[#0D160D] rounded-xl border border-black/8 dark:border-[#D4E600]/[0.14] active:border-[#d3da0c]/40 transition-colors"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#d3da0c]/15 flex items-center justify-center shrink-0 mt-0.5">
                    <MapPin className="w-5 h-5 text-[#020b00] dark:text-[#d3da0c]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-gray-500 dark:text-white/40 text-[0.625rem] uppercase tracking-wide mb-0.5">{t('eventDetail.venue')}</p>
                    <p className="text-[#020b00] dark:text-white text-sm font-medium leading-snug break-words [overflow-wrap:anywhere]">
                      {venuePrimary || venueSecondary}
                    </p>
                    {venueSecondary && venueSecondary !== venuePrimary && (
                      <p className="text-gray-500 dark:text-[#9AA89A] text-xs mt-0.5 leading-snug break-words">
                        {venueSecondary}
                      </p>
                    )}
                  </div>
                  <span className="self-center px-2.5 py-1 rounded-lg bg-[#d3da0c]/15 text-[#020b00] dark:text-[#d3da0c] text-xs font-semibold shrink-0">
                    {t('eventDetail.openMap', 'Map')}
                  </span>
                </button>
              ) : (
                <div className="md:hidden flex items-start gap-3 p-3.5 mb-6 w-full min-w-0 bg-neutral-50 dark:bg-[#0D160D] rounded-xl border border-black/8 dark:border-[#D4E600]/[0.14]">
                  <div className="w-10 h-10 rounded-lg bg-[#d3da0c]/15 flex items-center justify-center shrink-0 mt-0.5">
                    <MapPin className="w-5 h-5 text-[#020b00] dark:text-[#d3da0c]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-gray-500 dark:text-white/40 text-[0.625rem] uppercase tracking-wide mb-0.5">{t('eventDetail.venue')}</p>
                    <p className="text-[#020b00] dark:text-white text-sm font-medium leading-snug break-words">
                      {t('eventDetail.venueTba', 'Venue to be announced')}
                    </p>
                  </div>
                </div>
              )}

              {/* Info Grid (desktop) */}
              <div className="hidden md:grid md:grid-cols-2 gap-4 mb-8 min-w-0">
                <div className="flex items-center gap-4 p-4 bg-white dark:bg-[#0D160D] rounded-xl border border-black/8 dark:border-[#D4E600]/[0.14] shadow-xs dark:shadow-none min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#d3da0c]/15 flex items-center justify-center shrink-0">
                    <Calendar className="w-6 h-6 text-[#020b00] dark:text-[#d3da0c]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-gray-500 dark:text-[#9AA89A] text-sm">{t('eventDetail.date')}</p>
                    <p className="text-[#020b00] dark:text-white font-medium break-words">
                      {new Date(currentEvent.start_date).toLocaleDateString('en-US', {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 p-4 bg-white dark:bg-[#0D160D] rounded-xl border border-black/8 dark:border-[#D4E600]/[0.14] shadow-xs dark:shadow-none min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#d3da0c]/15 flex items-center justify-center shrink-0">
                    <Clock className="w-6 h-6 text-[#020b00] dark:text-[#d3da0c]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-gray-500 dark:text-[#9AA89A] text-sm">{t('eventDetail.time')}</p>
                    <p className="text-[#020b00] dark:text-white font-medium">
                      {new Date(currentEvent.start_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4 p-4 bg-white dark:bg-[#0D160D] rounded-xl border border-black/8 dark:border-[#D4E600]/[0.14] shadow-xs dark:shadow-none min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#d3da0c]/15 flex items-center justify-center shrink-0">
                    <MapPin className="w-6 h-6 text-[#020b00] dark:text-[#d3da0c]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-gray-500 dark:text-[#9AA89A] text-sm">{t('eventDetail.venue')}</p>
                    <p className="text-[#020b00] dark:text-white font-medium break-words [overflow-wrap:anywhere]">{currentEvent.venue?.name || currentEvent.address || t('eventDetail.toBeAnnounced')}</p>
                    <p className="text-gray-500 dark:text-[#9AA89A] text-sm break-words [overflow-wrap:anywhere]">{currentEvent.venue?.address || currentEvent.city}</p>
                  </div>
                </div>

                <div className="flex items-center gap-4 p-4 bg-white dark:bg-[#0D160D] rounded-xl border border-black/8 dark:border-[#D4E600]/[0.14] shadow-xs dark:shadow-none min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#d3da0c]/15 flex items-center justify-center shrink-0">
                    <Users className="w-6 h-6 text-[#020b00] dark:text-[#d3da0c]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-gray-500 dark:text-[#9AA89A] text-sm">{t('eventDetail.availability')}</p>
                    <p className="text-[#020b00] dark:text-white font-medium break-words">
                      {currentEvent.show_remaining_tickets === false
                        ? ((currentEvent.ticket_tiers && currentEvent.ticket_tiers.length > 0
                            ? currentEvent.ticket_tiers.every(t => t.status === 'sold_out' || (t.quantity_sold || 0) >= (t.quantity || 0))
                            : false) || (currentEvent.capacity && currentEvent.tickets_sold >= currentEvent.capacity) ? t('eventDetail.soldOut') : t('eventDetail.ticketsAvailable'))
                        : currentEvent.capacity ? `${(currentEvent.capacity - (currentEvent.tickets_sold || 0))} / ${currentEvent.capacity} ${t('eventDetail.ticketsLabel')}` : t('eventDetail.limitedAvailability')
                      }
                    </p>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="mb-8 min-w-0">
                <h2 className="text-xl font-semibold text-[#020b00] dark:text-white mb-4">
                  {t('eventDetail.aboutThisEvent')}
                </h2>
                {descriptionBody ? (
                  <>
                    <div className={`text-gray-700 dark:text-[#D4DDD4] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm ${descExpanded ? '' : 'line-clamp-5'}`}>
                      {descriptionBody}
                    </div>
                    {descriptionBody.split('\n').length > 5 && (
                      <button
                        onClick={() => setDescExpanded((v) => !v)}
                        className="text-[#020b00] dark:text-[#d3da0c] font-medium text-sm mt-2 active:opacity-70 transition-opacity underline decoration-[#d3da0c]"
                      >
                        {descExpanded ? t('eventDetail.showLess', 'Show less') : t('eventDetail.showMore', 'Show more')}
                      </button>
                    )}
                  </>
                ) : (
                  <p className="text-gray-500 dark:text-white/40 text-sm">{t('eventDetail.noDescription', 'No description available.')}</p>
                )}
                {hashtags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {hashtags.slice(0, 12).map((tag) => (
                      <span key={tag} className="px-2 py-1 bg-black/5 dark:bg-[#142014] rounded-lg text-[0.625rem] text-gray-600 dark:text-white/40">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Table Packages */}
              <div className="mb-8">
                <TableBooking 
                  eventId={Number(currentEvent.id)} 
                  eventTitle={currentEvent.title}
                  wechatQrUrl={currentEvent.wechat_qr_url}
                  alipayQrUrl={currentEvent.alipay_qr_url}
                  wechatPayUrl={(currentEvent as any).wechat_pay_url}
                  alipayPayUrl={(currentEvent as any).alipay_pay_url}
                  paymentInstructions={currentEvent.payment_instructions}
                />
              </div>

              {/* Lineup */}
              {currentEvent.djs && currentEvent.djs.length > 0 && (
                <div className="mb-8">
                  <h2 className="text-xl font-semibold text-[#020b00] dark:text-white mb-4">
                    {t('eventDetail.lineup', 'Lineup')}
                  </h2>
                  <div className="grid gap-3">
                    {currentEvent.djs.map((dj) => {
                      const djAny = dj as any;
                      const genreLine = djAny.genres?.join(', ') || djAny.genre || djAny.genre_tags?.join(', ');
                      return (
                        <Link
                          key={dj.id}
                          to={`/artists/${dj.id}`}
                          className="flex items-center gap-3 p-3 bg-white dark:bg-[#0D160D] rounded-xl border border-black/8 dark:border-[#D4E600]/[0.14] hover:border-[#d3da0c]/40 transition-colors shadow-xs dark:shadow-none"
                        >
                          <img
                            src={dj.avatar_url || '/default-avatar.png'}
                            alt={dj.stage_name}
                            className="w-12 h-12 rounded-full object-cover shrink-0 border border-black/10 dark:border-[#D4E600]/[0.14]"
                            onError={(e) => { (e.target as HTMLImageElement).src = '/default-avatar.png'; }}
                          />
                          <div className="min-w-0">
                            <p className="text-[#020b00] dark:text-white font-semibold flex items-center gap-2 truncate">
                              {dj.stage_name}
                              {(dj.verification_badge || (dj as any).is_verified) && <VerificationBadge size="sm" />}
                            </p>
                            <p className="text-gray-500 dark:text-[#9AA89A] text-sm capitalize truncate">
                              {genreLine || djAny.artist_type || t('eventDetail.artist')}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Organizer */}
              {currentEvent.business && (
                <div className="mb-8 min-w-0">
                  <h2 className="text-xl font-semibold text-[#020b00] dark:text-white mb-4">
                    {t('eventDetail.organizer', 'Organizer')}
                  </h2>
                  <Link
                    to={`/profiles/${currentEvent.business.slug || slugify(currentEvent.business.business_name) || currentEvent.business.id}`}
                    className="flex items-center gap-4 p-4 bg-white dark:bg-[#0D160D] rounded-xl border border-black/8 dark:border-[#D4E600]/[0.14] hover:border-[#d3da0c]/40 transition-colors shadow-xs dark:shadow-none min-w-0"
                  >
                    <img
                      src={currentEvent.business.logo_url || '/placeholder.jpg'}
                      alt={currentEvent.business.business_name}
                      className="w-16 h-16 rounded-xl object-cover shrink-0"
                      onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder.jpg'; }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[#020b00] dark:text-white font-semibold flex items-center gap-2 min-w-0">
                        <span className="truncate">{currentEvent.business.business_name}</span>
                        {(currentEvent.business.verification_badge || (currentEvent.business as any).is_verified || currentEvent.business.verified) && <VerificationBadge size="sm" />}
                      </p>
                      <p className="text-gray-500 dark:text-[#9AA89A] text-sm truncate">
                        {currentEvent.business.verification_badge ? t('eventDetail.verifiedBusiness') : t('eventDetail.business')}
                      </p>
                    </div>
                  </Link>
                </div>
              )}

              {/* Event Photos & Cloud Album */}
              {(Boolean(currentEvent.photo_album_url) || (currentEvent.gallery_images && currentEvent.gallery_images.length > 0) || isEventPast) && (
                <div className="mb-8 p-6 bg-white dark:bg-[#0D160D] rounded-2xl border border-black/8 dark:border-[#D4E600]/[0.14] shadow-xs dark:shadow-none">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h2 className="text-xl font-semibold text-[#020b00] dark:text-white flex items-center gap-2">
                        <Images className="w-5 h-5 text-[#233818] dark:text-[#d3da0c]" />
                        <span>Event Photos & Album</span>
                      </h2>
                      <p className="text-gray-500 dark:text-[#9AA89A] text-xs mt-0.5">
                        High-resolution event photography and post-event recaps
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {currentEvent.photo_album_url && (
                        <a
                          href={currentEvent.photo_album_url.startsWith('http') ? currentEvent.photo_album_url : `https://${currentEvent.photo_album_url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#d3da0c] text-[#020b00] text-xs font-bold hover:opacity-90 active:scale-[0.98] transition-all shadow-sm"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          <span>Open Cloud Album</span>
                        </a>
                      )}
                      <Link
                        to={`/recaps?event_id=${currentEvent.id}`}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-black/5 dark:bg-[#142014] text-[#020b00] dark:text-white text-xs font-semibold hover:bg-black/10 dark:hover:bg-white/15 transition-colors"
                      >
                        <Camera className="w-3.5 h-3.5 shrink-0" />
                        <span>View Recaps</span>
                      </Link>
                    </div>
                  </div>

                  {/* Cloud Album Banner */}
                  {currentEvent.photo_album_url && (
                    <div className="mb-4 p-4 rounded-xl bg-[#d3da0c]/10 border border-[#d3da0c]/25 flex items-start gap-3">
                      <ExternalLink className="w-5 h-5 text-[#233818] dark:text-[#d3da0c] shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#020b00] dark:text-white">
                          Official Cloud Photo Drive
                        </p>
                        <p className="text-xs text-gray-600 dark:text-[#D4DDD4] mt-0.5 break-all">
                          The organizer linked an external cloud storage drive for this event. Attendees can view and download all official event photos in full resolution:
                        </p>
                        <a
                          href={currentEvent.photo_album_url.startsWith('http') ? currentEvent.photo_album_url : `https://${currentEvent.photo_album_url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#020b00] dark:text-[#d3da0c] hover:underline break-all"
                        >
                          <span>{currentEvent.photo_album_url}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      </div>
                    </div>
                  )}

                  {/* Gallery Thumbnails Grid */}
                  {currentEvent.gallery_images && currentEvent.gallery_images.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {currentEvent.gallery_images.map((imgUrl, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setPreviewImage(imgUrl)}
                          className="group relative aspect-square rounded-xl overflow-hidden bg-neutral-100 dark:bg-neutral-900 border border-black/5 dark:border-[#D4E600]/[0.14] focus:outline-none focus:ring-2 focus:ring-[#d3da0c]"
                        >
                          <img
                            src={imgUrl}
                            alt={`Event Photo ${idx + 1}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                            <span className="opacity-0 group-hover:opacity-100 text-white text-xs font-semibold px-2 py-1 bg-black/60 rounded-md transition-opacity">
                              View
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    !currentEvent.photo_album_url && isEventPast && (
                      <p className="text-xs text-gray-500 dark:text-white/40">
                        Event ended. Attendees can post and discover recaps in the Sound It Recaps feed.
                      </p>
                    )
                  )}
                </div>
              )}

              {/* Related Events */}
              {relatedEvents.length > 0 && (
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold text-[#020b00] dark:text-white mb-4">
                    {t('eventDetail.similarEvents')}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                    {relatedEvents.map((related) => (
                      <Link
                        key={related.id}
                        to={`/events/${related.id}`}
                        className="flex gap-4 p-4 bg-white dark:bg-[#0D160D] rounded-xl border border-black/8 dark:border-[#D4E600]/[0.14] hover:border-[#d3da0c]/40 transition-colors shadow-xs dark:shadow-none min-w-0"
                      >
                        <img
                          src={related.flyer_image || '/placeholder_event.jpg'}
                          alt={related.title}
                          className="w-20 h-20 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[#020b00] dark:text-white font-medium line-clamp-1">
                            {related.title}
                          </p>
                          <p className="text-gray-500 dark:text-[#9AA89A] text-sm">
                            {new Date(related.start_date).toLocaleDateString()}
                          </p>
                          <p className="text-[#020b00] dark:text-[#d3da0c] font-bold mt-1">
                            {fmtPrice(related.ticket_tiers?.[0]?.currency, related.ticket_tiers?.[0]?.price || 0)}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Sidebar / Ticket Card */}
            <div className="lg:col-span-1 min-w-0">
              <div id="ticket-selector" className="sticky top-24 w-full min-w-0 bg-white dark:bg-[#0D160D] rounded-2xl p-4 sm:p-6 border border-black/8 dark:border-[#D4E600]/[0.14] shadow-sm dark:shadow-none scroll-mt-24">
                {isSalesClosed && (
                  <div className="mb-4 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 dark:text-red-400">
                    <p className="font-semibold text-sm flex items-center gap-2">
                      <AlertCircle className="w-4 h-4" />
                      {isEventPast 
                        ? t('eventDetail.eventEnded', 'Event Ended') 
                        : t('eventDetail.salesClosed', 'Ticket Sales Closed')}
                    </p>
                    <p className="text-xs text-red-600/80 dark:text-red-400/80 mt-1">
                      {isEventPast 
                        ? t('eventDetail.eventEndedDesc', 'This event has already ended. Ticket sales are closed.') 
                        : t('eventDetail.salesClosedDesc', 'Ticket sales for this event have been closed by the organizer.')}
                    </p>
                    {isEventPast && (
                      <div className="mt-3 flex flex-col gap-2">
                        {currentEvent.photo_album_url && (
                          <a
                            href={currentEvent.photo_album_url.startsWith('http') ? currentEvent.photo_album_url : `https://${currentEvent.photo_album_url}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#d3da0c] text-[#020b00] text-xs font-bold hover:opacity-90 transition-opacity"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open Cloud Photo Album</span>
                          </a>
                        )}
                        <Link
                          to={`/recaps?event_id=${currentEvent.id}`}
                          className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-[#020b00] text-[#d3da0c] dark:bg-[#142014] dark:text-white text-xs font-bold hover:opacity-90 transition-opacity"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>View Event Photos & Recaps</span>
                        </Link>
                      </div>
                    )}
                  </div>
                )}
                {currentEvent.ticket_tiers && currentEvent.ticket_tiers.length > 0 ? (
                  <>
                    <div className="mb-4">
                      <label className="text-gray-500 dark:text-[#9AA89A] text-sm mb-3 block">
                        {t('eventDetail.selectTicketType')}
                      </label>
                      <div className="space-y-3">
                        {currentEvent.ticket_tiers.map((tier) => {
                          const isTierClosed = tier.status === 'sold_out' || tier.status === 'closed' || tier.status === 'ended' || (tier.sale_end ? new Date() > new Date(tier.sale_end) : false);
                          return (
                            <button
                              key={tier.id}
                              disabled={isSalesClosed || isTierClosed}
                              onClick={() => setSelectedTierId(String(tier.id))}
                              className={`w-full min-w-0 p-3.5 sm:p-4 rounded-xl border text-left transition-all disabled:opacity-50 ${
                                selectedTierId === String(tier.id)
                                  ? 'border-[#060D06] dark:border-[#D4E600] border-[1.5px] bg-[#EBF0DC] dark:bg-[#D4E600]/[0.08] text-[#060D06] dark:text-white font-medium'
                                  : 'border-[rgba(6,13,6,0.10)] bg-white dark:border-[#D4E600]/[0.14] dark:bg-[#0D160D] hover:border-[#233818] dark:hover:border-[#D4E600]/35'
                              }`}
                            >
                              <div className="flex justify-between items-start gap-3 mb-1 min-w-0">
                                <span className="font-semibold text-[#060D06] dark:text-white break-words min-w-0">{tier.name}</span>
                                <span className="text-[#233818] dark:text-[#D4E600] font-bold shrink-0 whitespace-nowrap">
                                  {fmtPrice(tier.currency, typeof tier.price === 'number' ? tier.price : Number(tier.price) || 0)}
                                </span>
                              </div>
                              <p className="text-gray-500 dark:text-[#9AA89A] text-xs">
                                {isTierClosed
                                  ? (tier.status === 'closed' || tier.status === 'ended' ? t('eventDetail.salesClosed', 'Sales Closed') : t('eventDetail.soldOut'))
                                  : currentEvent.show_remaining_tickets === false
                                    ? t('eventDetail.ticketsAvailable')
                                    : `${(tier.quantity || 0) - (tier.quantity_sold || 0)} ${t('eventDetail.ticketsRemaining')}`
                                }
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <button
                      disabled={isSalesClosed}
                      onClick={handleBuyTicket}
                      className={`w-full py-4 rounded-xl font-semibold transition-all ${
                        isSalesClosed
                          ? 'bg-gray-200 dark:bg-gray-800 text-gray-500 dark:text-gray-400 cursor-not-allowed border border-black/5 dark:border-[#D4E600]/[0.14]'
                          : 'bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06] hover:opacity-90 cursor-pointer shadow-md'
                      }`}
                    >
                      {isEventPast 
                        ? t('eventDetail.eventEnded', 'Event Ended') 
                        : isSalesClosed 
                          ? t('eventDetail.salesClosed', 'Sales Closed') 
                          : t('eventDetail.buyTicket')}
                    </button>
                  </>
                ) : (
                  <>
                    <div className="mb-6">
                      <p className="text-gray-500 dark:text-[#9AA89A] text-sm mb-2">{t('eventDetail.ticketPrice')}</p>
                      <p className="text-3xl font-bold text-[#020b00] dark:text-white">
                        {fmtPrice('CNY', currentEvent.ticket_price || 0)}
                      </p>
                    </div>

                    <button
                      disabled={isSalesClosed}
                      onClick={handleBuyTicket}
                      className={`w-full py-4 rounded-xl font-semibold transition-all mb-4 ${
                        isSalesClosed
                          ? 'bg-gray-200 dark:bg-gray-800 text-gray-500 dark:text-gray-400 cursor-not-allowed border border-black/5 dark:border-[#D4E600]/[0.14]'
                          : 'bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06] hover:opacity-90 cursor-pointer shadow-md'
                      }`}
                    >
                      {isEventPast 
                        ? t('eventDetail.eventEnded', 'Event Ended') 
                        : isSalesClosed 
                          ? t('eventDetail.salesClosed', 'Sales Closed') 
                          : t('eventDetail.buyTicket')}
                    </button>
                  </>
                )}

                {!(currentEvent.ticket_tiers && currentEvent.ticket_tiers.length > 0) && !hasQrPayment && (
                  <div className="text-center py-8">
                    <div className="w-16 h-16 rounded-full bg-black/5 dark:bg-[#142014] flex items-center justify-center mx-auto mb-4">
                      <ShoppingCart className="w-8 h-8 text-[#020b00] dark:text-[#d3da0c]" />
                    </div>
                    <h3 className="text-[#020b00] dark:text-white font-semibold mb-2">{t('eventDetail.ticketsComingSoon')}</h3>
                    <p className="text-gray-500 dark:text-[#9AA89A] text-sm mb-6">{t('eventDetail.ticketInfoSoon')}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile sticky purchase bar (MobileBottomNav hides on /events/:id) */}
      <div
        className="md:hidden fixed left-0 right-0 w-full max-w-full z-[35] bg-white/95 dark:bg-[#0D160D]/95 backdrop-blur-md border-t border-black/8 dark:border-[#D4E600]/[0.14] px-4 pt-3 transition-all"
        style={{
          bottom: 'var(--keyboard-offset, 0px)',
          paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="min-w-0 shrink-0">
            <p className="text-gray-500 dark:text-[#9AA89A] text-[0.625rem] uppercase tracking-wide leading-none mb-1">
              {t('eventDetail.startingFrom', 'Starting from')}
            </p>
            <p className="text-[#020b00] dark:text-white font-bold text-lg leading-none">
              {fmtPrice(minTierCurrency, minTierPrice)}
            </p>
          </div>
          {isEventPast ? (
            <div className="flex-1 flex items-center gap-2">
              {currentEvent.photo_album_url && (
                <a
                  href={currentEvent.photo_album_url.startsWith('http') ? currentEvent.photo_album_url : `https://${currentEvent.photo_album_url}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 h-12 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 bg-[#d3da0c] text-[#020b00] active:opacity-90 shadow-md"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span className="truncate">Cloud Album</span>
                </a>
              )}
              <Link
                to={`/recaps?event_id=${currentEvent.id}`}
                className={`h-12 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 bg-[#020b00] text-[#d3da0c] dark:bg-[#142014] dark:text-white active:opacity-90 shadow-md ${currentEvent.photo_album_url ? 'flex-1' : 'w-full'}`}
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span className="truncate">Photos & Recaps</span>
              </Link>
            </div>
          ) : (
            <button
              disabled={isSalesClosed}
              onClick={handleBuyTicket}
              className={`flex-1 h-12 rounded-xl font-bold text-sm transition-all shadow-md ${
                isSalesClosed
                  ? 'bg-gray-200 dark:bg-gray-800 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                  : 'bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06] active:opacity-90'
              }`}
            >
              {isSalesClosed
                ? t('eventDetail.salesClosed', 'Sales Closed')
                : t('eventDetail.buyTicket')}
            </button>
          )}
        </div>
      </div>

      {/* Unified Checkout Screen (CNY: WeChat / Alipay • USD: Visa / Mastercard / Amex / PayPal) */}
      {showQrModal && (() => {
        const selectedTier = currentEvent?.ticket_tiers?.find((tier) => String(tier.id) === selectedTierId);
        const unitPrice = selectedTier?.price ?? currentEvent?.ticket_price ?? 0;
        const totalAmount = Number((unitPrice * quantity).toFixed(2));
        const rawTierName = (selectedTier?.name || '').trim();
        const lowerTierName = rawTierName.toLowerCase();
        const tierLabel = !rawTierName
          ? t('eventDetail.standardTicket', 'Standard Ticket')
          : lowerTierName === 'pre sale' || lowerTierName === 'presale' || lowerTierName === 'pre-sale'
          ? t('eventDetail.tierPreSale', 'Pre Sale')
          : lowerTierName === 'early bird' || lowerTierName === 'early-bird' || lowerTierName === 'earlybird'
          ? t('eventDetail.tierEarlyBird', 'Early Bird')
          : lowerTierName === 'standard' || lowerTierName === 'standard ticket' || lowerTierName === 'regular'
          ? t('eventDetail.standardTicket', 'Standard Ticket')
          : lowerTierName === 'vip' || lowerTierName === 'vip ticket'
          ? t('eventDetail.tierVip', 'VIP')
          : lowerTierName === 'at door' || lowerTierName === 'door' || lowerTierName === 'on site'
          ? t('eventDetail.tierDoor', 'At Door')
          : lowerTierName === 'general admission' || lowerTierName === 'ga'
          ? t('eventDetail.tierGeneral', 'General Admission')
          : rawTierName;

        const maxQty = Math.min(20, Math.max(1, selectedTier?.max_per_order || 20));
        const surchargeRate = paypalCfg?.ticket_surcharge_rate ?? 0.03;
        const usdRate = paypalCfg?.cny_to_usd_rate || 0.14;
        const intlFeeCny = ticketPayMethod === 'card' ? Number((totalAmount * surchargeRate).toFixed(2)) : 0;
        const chargedCny = Number((totalAmount + intlFeeCny).toFixed(2));
        const usdSubtotal = Math.max(0, totalAmount * usdRate).toFixed(2);
        const usdFee = Math.max(0, intlFeeCny * usdRate).toFixed(2);
        const usdTotal = Math.max(1.0, chargedCny * usdRate).toFixed(2);

        const summaryPill = quantity > 1
          ? `${quantity} × ${tierLabel} • ¥${totalAmount}`
          : `${tierLabel} • ¥${totalAmount}`;
        const hasOrganizerWallets = !!(currentEvent.wechat_qr_url || currentEvent.alipay_qr_url);
        const eventFlyer = currentEvent.flyer_image ? getMediaUrl(currentEvent.flyer_image) : '/hero-event.jpg';
        const venueLine = [venuePrimary, venueSecondary].filter(Boolean).join(', ');

        return createPortal(
          <div className="fixed inset-0 z-[130] bg-[#F4F6F0] dark:bg-[#060D06] sm:bg-black/65 sm:dark:bg-[#060D06]/85 sm:backdrop-blur-md text-[#060D06] dark:text-white overflow-y-auto sm:flex sm:items-center sm:justify-center sm:p-5">
            <div className="w-full min-h-full sm:min-h-0 sm:max-w-[440px] sm:max-h-[90dvh] sm:overflow-y-auto bg-[#F4F6F0] dark:bg-[#060D06] sm:rounded-3xl sm:border sm:border-black/10 sm:dark:border-[#D4E600]/20 sm:shadow-2xl">
              {/* Sticky Safe-Area Checkout Top Bar */}
              <header className="sticky top-0 z-20 bg-[#F4F6F0]/95 dark:bg-[#060D06]/95 backdrop-blur-md border-b border-black/8 dark:border-[#D4E600]/[0.12] pt-[calc(env(safe-area-inset-top,0px)+6px)] sm:pt-3.5 pb-2 sm:pb-2.5 px-3.5 sm:px-4">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => setShowQrModal(false)}
                      aria-label={t('eventDetail.back', 'Back')}
                      className="w-8 h-8 -ml-1 rounded-full flex items-center justify-center text-[#233818] dark:text-[#D4E600] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                    <div className="min-w-0">
                      <h2 className="text-[16px] sm:text-[17px] font-bold leading-tight text-[#060D06] dark:text-white">
                        {t('checkout.title', 'Checkout')}
                      </h2>
                      <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#4A554A] dark:text-[#9AA89A] truncate">
                        {currentEvent.title}
                      </p>
                    </div>
                  </div>

                  {/* Currency Switch Pill: CNY (WeChat / Alipay) | USD (International Cards) */}
                  {totalAmount > 0 && (
                    <div className="inline-flex items-center p-0.5 rounded-full bg-[#EBF0DC] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/25 shrink-0">
                      <button
                        type="button"
                        onClick={() => setTicketPayMethod('qr')}
                        className={`px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full text-[11px] sm:text-xs font-bold transition-all ${
                          ticketPayMethod === 'qr'
                            ? 'bg-[#060D06] text-[#D4E600] dark:bg-[#1E2E1E] dark:text-[#D4E600] shadow-xs'
                            : 'text-[#4A554A] dark:text-[#9AA89A] hover:text-[#060D06] dark:hover:text-white'
                        }`}
                      >
                        CNY
                      </button>
                      <button
                        type="button"
                        onClick={() => setTicketPayMethod('card')}
                        className={`px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full text-[11px] sm:text-xs font-bold transition-all ${
                          ticketPayMethod === 'card'
                            ? 'bg-[#060D06] text-[#D4E600] dark:bg-[#1E2E1E] dark:text-[#D4E600] shadow-xs'
                            : 'text-[#4A554A] dark:text-[#9AA89A] hover:text-[#060D06] dark:hover:text-white'
                        }`}
                      >
                        USD
                      </button>
                    </div>
                  )}
                </div>
              </header>

              <div className="px-3.5 sm:px-4 py-2.5 sm:py-3.5 space-y-2.5 sm:space-y-3.5 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] sm:pb-5">
                {/* 1. Event Summary Card */}
                <div className="rounded-xl sm:rounded-2xl bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] p-2.5 sm:p-3 flex items-center gap-2.5 sm:gap-3 shadow-xs">
                  <img
                    src={eventFlyer}
                    alt={currentEvent.title}
                    className="w-11 h-11 sm:w-13 sm:h-13 rounded-lg sm:rounded-xl object-cover shrink-0 border border-black/10 dark:border-white/10"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[13px] sm:text-sm font-bold uppercase text-[#060D06] dark:text-white truncate">
                      {currentEvent.title}
                    </p>
                    <p className="text-[11px] sm:text-xs text-[#4A554A] dark:text-[#9AA89A] truncate">
                      {chipDate} • {chipTime}
                    </p>
                    {venueLine && (
                      <p className="text-[11px] sm:text-xs text-[#4A554A] dark:text-[#9AA89A] truncate">
                        {venueLine}
                      </p>
                    )}
                  </div>
                </div>

                {/* 2. Tier, Quantity Stepper & Subtotal / Service Fee / Total Card */}
                <div className="rounded-xl sm:rounded-2xl bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] p-3 sm:p-3.5 space-y-2 sm:space-y-2.5 shadow-xs">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="text-[14px] sm:text-[15px] font-bold text-[#060D06] dark:text-white">{tierLabel}</p>
                      {selectedTier?.description && (
                        <p className="text-[11px] sm:text-xs text-[#4A554A] dark:text-[#9AA89A] mt-0.5 line-clamp-2">
                          {selectedTier.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        disabled={quantity <= 1}
                        aria-label={t('eventDetail.decreaseQuantity', 'Decrease quantity')}
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-[#060D06]/25 dark:border-[#D4E600]/65 text-[#060D06] dark:text-[#D4E600] flex items-center justify-center disabled:opacity-40 hover:bg-black/5 dark:hover:bg-[#142014] transition-colors"
                      >
                        <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      </button>
                      <span className="text-[13px] sm:text-sm font-bold w-4 sm:w-5 text-center text-[#060D06] dark:text-white">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                        disabled={quantity >= maxQty}
                        aria-label={t('eventDetail.increaseQuantity', 'Increase quantity')}
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-[#060D06]/25 dark:border-[#D4E600]/65 text-[#060D06] dark:text-[#D4E600] flex items-center justify-center disabled:opacity-40 hover:bg-black/5 dark:hover:bg-[#142014] transition-colors"
                      >
                        <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-black/8 dark:border-white/[0.08] space-y-1 text-[12px] sm:text-[13px]">
                    <div className="flex items-center justify-between text-[#4A554A] dark:text-[#9AA89A]">
                      <span>{t('checkout.subtotal', 'Subtotal')}</span>
                      <span className="font-semibold text-[#060D06] dark:text-white">
                        {ticketPayMethod === 'card'
                          ? `$${usdSubtotal} USD (¥${totalAmount.toFixed(2)})`
                          : `¥${totalAmount.toFixed(2)}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#4A554A] dark:text-[#9AA89A]">
                      <span>
                        {ticketPayMethod === 'card'
                          ? t('paypal.intlCardFeeLabel', 'International Card Fee (+3%)')
                          : `${t('checkout.serviceFee', 'Service Fee')}:`}
                      </span>
                      <span className="font-semibold text-[#060D06] dark:text-white">
                        {ticketPayMethod === 'card'
                          ? `+$${usdFee} USD (+¥${intlFeeCny.toFixed(2)})`
                          : '¥0.00'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1 text-[14px] sm:text-[15px] font-extrabold">
                      <span className="text-[#060D06] dark:text-white">{t('checkout.totalAmount', 'Total Amount')}</span>
                      <span className="text-[#233818] dark:text-[#D4E600]">
                        {ticketPayMethod === 'card'
                          ? `~$${usdTotal} USD (¥${chargedCny.toFixed(2)})`
                          : `¥${totalAmount.toFixed(2)}`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 3. Payment Methods Section (CNY: WeChat & Alipay | USD: International Brands & PayPal) */}
                <div className="space-y-2">
                  <h3 className="text-[13.5px] sm:text-[14.5px] font-bold text-[#060D06] dark:text-white px-0.5">
                    {t('checkout.paymentMethods', 'Payment Methods')}
                  </h3>

                  {ticketPayMethod === 'qr' ? (
                    <>
                      {hasOrganizerWallets && (
                        <div className="flex items-center gap-2.5">
                          {currentEvent.alipay_qr_url && (
                            <button
                              type="button"
                              onClick={() => setCnyWallet('alipay')}
                              aria-label={t('payment.alipay', 'Alipay')}
                              className={`relative w-[60px] h-[40px] sm:w-[68px] sm:h-[44px] rounded-xl flex items-center justify-center transition-all ${
                                cnyWallet === 'alipay'
                                  ? 'bg-[#EBF0DC]/60 dark:bg-[#142014] border-2 border-[#233818] dark:border-[#D4E600]'
                                  : 'bg-white dark:bg-[#0D160D] border border-black/10 dark:border-white/15 opacity-75 hover:opacity-100'
                              }`}
                            >
                              <AlipayTileIcon />
                              {cnyWallet === 'alipay' && (
                                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#060D06] dark:bg-[#D4E600] text-[#D4E600] dark:text-[#060D06] flex items-center justify-center shadow-xs">
                                  <Check className="w-2.5 h-2.5" strokeWidth={3} />
                                </span>
                              )}
                            </button>
                          )}
                          {currentEvent.wechat_qr_url && (
                            <button
                              type="button"
                              onClick={() => setCnyWallet('wechat')}
                              aria-label={t('payment.wechatPay', 'WeChat Pay')}
                              className={`relative w-[60px] h-[40px] sm:w-[68px] sm:h-[44px] rounded-xl flex items-center justify-center transition-all ${
                                cnyWallet === 'wechat'
                                  ? 'bg-[#EBF0DC]/60 dark:bg-[#142014] border-2 border-[#233818] dark:border-[#D4E600]'
                                  : 'bg-white dark:bg-[#0D160D] border border-black/10 dark:border-white/15 opacity-75 hover:opacity-100'
                              }`}
                            >
                              <WeChatPayTileIcon />
                              {cnyWallet === 'wechat' && (
                                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#060D06] dark:bg-[#D4E600] text-[#D4E600] dark:text-[#060D06] flex items-center justify-center shadow-xs">
                                  <Check className="w-2.5 h-2.5" strokeWidth={3} />
                                </span>
                              )}
                            </button>
                          )}
                        </div>
                      )}

                      {/* Scan to Pay Card */}
                      <div className="rounded-xl sm:rounded-2xl bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.16] p-3 sm:p-3.5 shadow-xs">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-[14px] sm:text-[15px] font-bold text-[#060D06] dark:text-white">
                            {t('eventDetail.scanToPay', 'Scan to Pay')}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10.5px] sm:text-[11px] font-semibold bg-[#EBF0DC] dark:bg-[#142014] border border-[#060D06]/15 dark:border-[#D4E600]/[0.35] text-[#233818] dark:text-[#D4E600] truncate">
                            {summaryPill}
                          </span>
                        </div>
                        <MobileQrPayment
                          amount={totalAmount}
                          wechatQrUrl={currentEvent.wechat_qr_url}
                          alipayQrUrl={currentEvent.alipay_qr_url}
                          wechatPayUrl={(currentEvent as any).wechat_pay_url}
                          alipayPayUrl={(currentEvent as any).alipay_pay_url}
                          paymentInstructions={currentEvent.payment_instructions}
                          hideYoopay={!!currentEvent.wechat_qr_url || !!currentEvent.alipay_qr_url}
                          showAmountSummary={false}
                          controlledMethod={hasOrganizerWallets ? cnyWallet : undefined}
                          hideMethodToggle={hasOrganizerWallets}
                          onDeepLinkTap={() => { leftForPaymentAt.current = Date.now(); }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => { setShowQrModal(false); setShowOrderModal(true); }}
                        className="w-full h-[44px] sm:h-[48px] bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] rounded-full font-bold text-[13.5px] sm:text-[14.5px] hover:opacity-92 active:scale-[0.99] transition-all shadow-md flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        <span>{t('eventDetail.iHavePaidUploadNow', 'I Have Paid — Upload Screenshot')}</span>
                        {!i18n.language?.startsWith('zh') && <ArrowRight className="w-4 h-4 shrink-0" />}
                      </button>
                    </>
                  ) : (
                    <div className="rounded-xl sm:rounded-2xl bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.16] p-3 sm:p-3.5 shadow-xs space-y-2.5">
                      <PayPalCardCheckout
                        entityType="ticket_order"
                        cnyAmount={totalAmount}
                        hideSummaryHeader={true}
                        onSwitchToCny={() => setTicketPayMethod('qr')}
                        orderPayload={{
                          event_id: currentEvent.id,
                          ticket_tier_id: selectedTierId ? Number(selectedTierId) : null,
                          quantity,
                          payer_name: payerName,
                          payer_notes: payerNotes,
                          referral_code: referralCode.trim() ? referralCode.trim().toUpperCase() : null,
                        }}
                        onSuccess={(res) => {
                          toast.success(t('eventDetail.orderAutoApproved'));
                          setRecentOrder({
                            status: 'approved',
                            ticket_qr: res.ticket_qr,
                            ticket_code: res.ticket_code,
                          });
                          setShowQrModal(false);
                          setShowSuccessModal(true);
                          setBuyerConfirmed(false);
                          clearPendingPayment();
                          Analytics.trackEvent("ticket_purchased", "conversion", { event_id: id, amount: chargedCny, method: 'paypal' });
                          if (id) fetchEventById(id);
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* Pay-return prompt - buyer came back from Alipay/WeChat */}
      {payReturnPrompt && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[140] p-4">
          <div className="bg-white dark:bg-[#0D160D] rounded-2xl p-6 max-w-sm w-full border border-black/10 dark:border-[#D4E600]/[0.14] text-center shadow-2xl text-[#020b00] dark:text-white">
            <div className="w-16 h-16 bg-[#d3da0c]/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <Smartphone className="w-8 h-8 text-[#020b00] dark:text-[#d3da0c]" />
            </div>
            <h3 className="text-xl font-semibold text-[#020b00] dark:text-white mb-2">{t('eventDetail.payReturnTitle') || 'Did you complete the payment?'}</h3>
            <p className="text-gray-600 dark:text-gray-400 text-sm mb-2">
              {t('eventDetail.payReturnUploadBody', 'If you finished paying, please upload your payment screenshot next so the organizer can verify it and issue your ticket.')}
            </p>
            {!i18n.language?.startsWith('zh') && (
              <p className="text-amber-700 dark:text-amber-300 text-xs font-medium mb-4">
                若已完成付款，请立即上传付款成功截图，主办方核对后将为您审核出票。
              </p>
            )}
            <div className="p-3 bg-neutral-50 dark:bg-[#142014] rounded-xl mb-4 border border-black/5 dark:border-transparent">
              <span className="text-gray-500 dark:text-[#D4DDD4] text-sm">{t('eventDetail.amountToPay') || 'Amount'}</span>
              <p className="text-xl font-bold text-[#020b00] dark:text-[#d3da0c]">
                ¥{((currentEvent?.ticket_tiers?.find((t) => String(t.id) === selectedTierId)?.price ?? currentEvent?.ticket_price ?? 0) * quantity).toLocaleString()}
              </p>
            </div>
            <div className="flex flex-col gap-3">
              <button
                onClick={() => {
                  setBuyerConfirmed(true);
                  setPayReturnPrompt(false);
                  setShowQrModal(false);
                  setShowOrderModal(true);
                }}
                className="w-full bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06] py-3 rounded-xl font-semibold hover:opacity-90 transition-all shadow-md"
              >
                {t('eventDetail.payReturnUploadNow', 'Yes, Upload Payment Screenshot')}
              </button>
              <button
                onClick={() => setPayReturnPrompt(false)}
                className="w-full bg-neutral-100 dark:bg-[#142014] text-[#020b00] dark:text-white py-3 rounded-xl font-medium hover:bg-neutral-200 dark:hover:bg-white/15 transition-colors"
              >
                {t('eventDetail.payReturnNo') || 'Not Yet'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Resume unfinished payment — browser tab was discarded while paying */}
      {resumePrompt && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[140] p-4">
          <div className="bg-white dark:bg-[#0D160D] rounded-2xl p-6 max-w-sm w-full border border-black/10 dark:border-[#D4E600]/[0.14] text-center shadow-2xl text-[#020b00] dark:text-white">
            <div className="w-16 h-16 bg-amber-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <Clock className="w-8 h-8 text-amber-500" />
            </div>
            <h3 className="text-xl font-semibold text-[#020b00] dark:text-white mb-2">{t('eventDetail.resumeTitle') || 'Unfinished Payment'}</h3>
            <p className="text-gray-600 dark:text-gray-400 text-sm mb-2">
              {t('eventDetail.resumeUploadBody', 'You were paying for this event. If you already paid in WeChat or Alipay, tap below to upload your payment screenshot so the organizer can approve your ticket.')}
            </p>
            {!i18n.language?.startsWith('zh') && (
              <p className="text-amber-700 dark:text-amber-300 text-xs font-medium mb-4">
                如已在微信或支付宝完成付款，请点击下方上传付款截图以完成出票审核。
              </p>
            )}
            <div className="flex flex-col gap-3">
              <button
                onClick={() => {
                  restorePendingPayment();
                  setBuyerConfirmed(true);
                  setResumePrompt(false);
                  clearPendingPayment();
                  setShowOrderModal(true);
                }}
                className="w-full bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06] py-3 rounded-xl font-semibold hover:opacity-90 transition-all shadow-md"
              >
                {t('eventDetail.payReturnUploadNow', 'Yes, Upload Payment Screenshot')}
              </button>
              <button
                onClick={() => {
                  restorePendingPayment();
                  setResumePrompt(false);
                  setShowQrModal(true);
                }}
                className="w-full bg-neutral-100 dark:bg-[#142014] text-[#020b00] dark:text-white py-3 rounded-xl font-medium hover:bg-neutral-200 dark:hover:bg-white/15 transition-colors"
              >
                {t('eventDetail.resumeShowQr') || 'Show Payment QR Again'}
              </button>
              <button
                onClick={() => { setResumePrompt(false); clearPendingPayment(); }}
                className="w-full text-gray-500 py-2 text-sm hover:text-[#020b00] dark:hover:text-gray-300 transition-colors"
              >
                {t('eventDetail.resumeCancel') || 'Cancel'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Order Modal */}
      {showOrderModal && typeof document !== 'undefined' && createPortal((() => {
        const orderUnitPrice = currentEvent?.ticket_tiers?.find((t) => String(t.id) === selectedTierId)?.price ?? currentEvent?.ticket_price ?? 0;
        const orderTotalAmount = orderUnitPrice * quantity;
        const requiresProof = orderTotalAmount > 0;
        return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[135] p-4">
          <div className="bg-white dark:bg-[#0D160D] rounded-2xl p-6 max-w-md w-full border border-black/10 dark:border-[#D4E600]/[0.14] max-h-[90dvh] overflow-y-auto shadow-2xl text-[#020b00] dark:text-white">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold text-[#020b00] dark:text-white">{t('eventDetail.confirmPayment')}</h3>
              <button onClick={() => setShowOrderModal(false)} className="p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-lg"><X className="w-5 h-5 text-gray-500 dark:text-white" /></button>
            </div>
            <form onSubmit={handleOrderSubmit} className="space-y-4">
              {/* Compact summary line: quantity + total */}
              <div className="flex items-center justify-between p-3 bg-neutral-50 dark:bg-[#142014] rounded-xl border border-black/5 dark:border-transparent">
                <span className="text-gray-600 dark:text-[#D4DDD4] text-sm">
                  {quantity} {quantity === 1 ? t('eventDetail.ticket') : t('eventDetail.tickets')}
                </span>
                <span className="text-[#020b00] dark:text-[#d3da0c] font-bold">
                  ¥{orderTotalAmount.toLocaleString()}
                </span>
              </div>

              {requiresProof && (
                <div className="p-3.5 rounded-xl bg-amber-500/12 border border-amber-500/35 space-y-1">
                  <p className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {t(
                        'eventDetail.manualApprovalNotice',
                        'Manual Verification Required: Payments are not verified automatically yet. Upload your WeChat Pay / Alipay payment screenshot below so the organizer can verify and approve your ticket.'
                      )}
                    </span>
                  </p>
                  {!i18n.language?.startsWith('zh') && (
                    <p className="text-[0.6875rem] font-medium text-amber-800/90 dark:text-amber-200/90 pl-6">
                      重要提示：平台暂不支持自动核验，请务必上传微信或支付宝付款成功截图，主办方核对后才能为您出票。
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="text-gray-700 dark:text-white/80 text-sm block mb-2 font-semibold">
                  {t('eventDetail.paymentScreenshot')}{requiresProof ? ' *' : ''}
                </label>
                <label
                  className={`flex flex-col items-center justify-center w-full min-h-[9rem] p-3 border-2 border-dashed rounded-xl cursor-pointer transition-colors bg-neutral-50 dark:bg-[#142014] ${
                    screenshotError && !screenshot
                      ? 'border-red-500 bg-red-500/5'
                      : screenshot
                      ? 'border-emerald-500/60 bg-emerald-500/5'
                      : 'border-black/20 dark:border-white/25 hover:border-[#020b00] dark:hover:border-[#d3da0c]/60'
                  }`}
                >
                  {screenshot && screenshotPreviewUrl ? (
                    <div className="flex flex-col items-center gap-2 text-center">
                      <img
                        src={screenshotPreviewUrl}
                        alt={t('eventDetail.paymentScreenshot')}
                        className="h-24 w-auto max-w-full rounded-lg object-contain border border-black/10 dark:border-[#D4E600]/[0.14]"
                      />
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <Check className="w-3.5 h-3.5" />
                        {screenshot.name} ({t('eventDetail.tapToChangeScreenshot', 'Tap to change')})
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-3 text-center">
                      <Upload className={`w-8 h-8 mb-2 ${screenshotError ? 'text-red-500' : 'text-[#233818] dark:text-[#d3da0c]'}`} />
                      <p className="text-sm font-semibold text-[#020b00] dark:text-white">
                        {t('eventDetail.uploadScreenshotGuide', 'Tap to upload WeChat / Alipay payment screenshot')}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        {t('eventDetail.screenshotRequiredHelper', 'Required for organizer verification (PNG / JPG)')}
                      </p>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setScreenshot(file);
                      if (file) setScreenshotError(false);
                    }}
                    className="hidden"
                  />
                </label>
                {screenshotError && !screenshot && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1.5 font-medium">
                    {t('eventDetail.uploadScreenshotRequired', 'Please upload your payment screenshot! Without a screenshot, the organizer cannot verify and approve your ticket.')}
                  </p>
                )}
              </div>

              <div>
                <label className="text-gray-700 dark:text-[#D4DDD4] text-sm block mb-2 font-medium">{t('eventDetail.yourName')} *</label>
                <input
                  type="text"
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  className="w-full bg-neutral-50 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl px-4 py-3 text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                  placeholder={t('eventDetail.enterYourName') || 'Name on WeChat / Alipay account'}
                  required
                />
              </div>

              <div>
                <label className="text-gray-700 dark:text-[#D4DDD4] text-sm block mb-2 font-medium">
                  {t('eventDetail.paymentReferenceOptional', 'Transaction / Reference ID (optional)')}
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  className="w-full bg-neutral-50 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl px-4 py-3 text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                  placeholder={t('eventDetail.paymentReferencePlaceholder', 'Last 4 digits or transfer ID')}
                />
              </div>

              <div>
                <label className="text-gray-700 dark:text-[#D4DDD4] text-sm block mb-2 font-medium">{t('eventDetail.notesOptional')}</label>
                <textarea
                  value={payerNotes}
                  onChange={(e) => setPayerNotes(e.target.value)}
                  className="w-full bg-neutral-50 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl px-4 py-3 text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                  placeholder={t('eventDetail.anyNotes')}
                  rows={2}
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06] py-4 rounded-xl font-semibold hover:opacity-90 transition-all disabled:opacity-50 shadow-md"
              >
                {submitting ? t('eventDetail.submitting') : t('eventDetail.submitOrder')}
              </button>
            </form>
          </div>
        </div>
        );
      })(), document.body)}

      {/* Event Shareable QR Card Modal */}
      {currentEvent && (
        <EventShareQrCardModal
          isOpen={isQrCardOpen}
          onClose={() => setIsQrCardOpen(false)}
          event={currentEvent}
        />
      )}

      {/* Universal Share Modal */}
      {isShareModalOpen && currentEvent && (
        <UniversalShareModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          item={{
            type: 'event',
            id: currentEvent.id,
            slug: currentEvent.slug || slugify(currentEvent.title),
            title: currentEvent.title,
            subtitle: (currentEvent as any).organizer_name || (currentEvent as any).organizer?.organization_name || 'Sound It Event',
            image: currentEvent.flyer_image,
            date: currentEvent.start_date ? new Date(currentEvent.start_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '',
            time: currentEvent.start_date ? new Date(currentEvent.start_date).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '',
            location: (currentEvent as any).venue_name || currentEvent.venue?.name || currentEvent.address || currentEvent.city || '',
            city: currentEvent.city,
            description: currentEvent.description,
            price: currentEvent.ticket_tiers?.[0]?.price ? `¥${currentEvent.ticket_tiers[0].price}` : 'Free',
            url: `${WEB_ORIGIN}/events/${currentEvent.id}`
          }}
        />
      )}

      {/* Order Success Modal */}
      {showSuccessModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[140] p-4">
          <div className="bg-white dark:bg-[#0D160D] rounded-2xl p-6 max-w-sm w-full border border-black/10 dark:border-[#D4E600]/[0.14] text-center shadow-2xl text-[#020b00] dark:text-white">
            <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="w-8 h-8 text-green-500" />
            </div>
            <h3 className="text-xl font-semibold text-[#020b00] dark:text-white mb-2">{t('eventDetail.orderSuccessTitle')}</h3>
            <p className="text-gray-600 dark:text-gray-400 text-sm mb-6">
              {recentOrder?.status === 'approved' || recentOrder?.status === 'used'
                ? t('eventDetail.orderAutoApproved')
                : recentOrder?.status === 'pending'
                  ? (t('eventDetail.orderPendingApproval') || 'Your payment was reported to the organizer. The ticket will be approved when they see it, follow the status anytime in My Tickets.')
                  : t('eventDetail.orderSubmitted')}
            </p>
            {recentOrder?.ticket_qr && (
              <div className="mb-6">
                <div className="bg-neutral-50 dark:bg-white rounded-xl p-3 inline-block border border-black/10">
                  <img src={recentOrder.ticket_qr} alt="Ticket QR" className="w-48 h-48 object-contain" />
                </div>
                {recentOrder.ticket_code && (
                  <p className="text-gray-600 dark:text-white/70 text-xs mt-2 font-mono">{recentOrder.ticket_code}</p>
                )}
              </div>
            )}
            <div className="flex flex-col gap-3">
              <button
                onClick={() => { setShowSuccessModal(false); navigate('/tickets'); }}
                className="w-full bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06] py-3 rounded-xl font-semibold hover:opacity-90 transition-all shadow-md"
              >
                {t('eventDetail.viewMyTickets')}
              </button>
              <button
                onClick={() => setShowSuccessModal(false)}
                className="w-full bg-neutral-100 dark:bg-[#142014] text-[#020b00] dark:text-white py-3 rounded-xl font-medium hover:bg-neutral-200 dark:hover:bg-white/15 transition-colors"
              >
                {t('eventDetail.continueBrowsing')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Map App Picker Modal */}
      {showMapModal && mapQuery && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 bg-black/75 dark:bg-[rgba(6,13,6,0.82)] backdrop-blur-sm flex items-end sm:items-center justify-center z-[140] p-3 sm:p-4">
          <div className="bg-white dark:bg-[#0D160D] rounded-2xl p-5 max-w-sm w-full border border-black/10 dark:border-[#D4E600]/[0.16] shadow-2xl text-[#060D06] dark:text-white space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">{t('eventDetail.openInMaps', 'Open Venue Location')}</h3>
              <button
                type="button"
                onClick={() => setShowMapModal(false)}
                className="w-8 h-8 rounded-full bg-black/5 dark:bg-[#142014] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#4A554A] dark:text-[#9AA89A] break-words">
              {[venuePrimary, venueSecondary].filter(Boolean).join(' • ')}
            </p>
            <div className="space-y-2">
              <a
                href={`https://uri.amap.com/search?keyword=${mapQuery}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowMapModal(false)}
                className="w-full h-11 rounded-xl bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] font-bold text-sm flex items-center justify-center gap-2"
              >
                <MapPin className="w-4 h-4" />
                {t('eventDetail.amapOption', 'Amap / 高德地图')}
              </a>
              <a
                href={`https://api.map.baidu.com/geocoder?address=${mapQuery}&output=html&src=webapp.soundit`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowMapModal(false)}
                className="w-full h-11 rounded-xl bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 text-[#060D06] dark:text-white font-semibold text-sm flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                {t('eventDetail.baiduMapsOption', 'Baidu Maps / 百度地图')}
              </a>
              <a
                href={`https://maps.apple.com/?q=${mapQuery}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowMapModal(false)}
                className="w-full h-11 rounded-xl bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 text-[#060D06] dark:text-white font-semibold text-sm flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                {t('eventDetail.appleMapsOption', 'Apple Maps')}
              </a>
              <button
                type="button"
                onClick={() => {
                  const fullAddress = [venuePrimary, venueSecondary].filter(Boolean).join(', ');
                  navigator.clipboard?.writeText(fullAddress);
                  toast.success(t('eventDetail.addressCopied', 'Venue address copied'));
                  setShowMapModal(false);
                }}
                className="w-full h-11 rounded-xl bg-[#EBF0DC] dark:bg-[#142014] text-[#233818] dark:text-[#D4E600] font-semibold text-sm flex items-center justify-center gap-2"
              >
                <Copy className="w-4 h-4" />
                {t('eventDetail.copyAddress', 'Copy Address')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Auth Modal - Login / Register inline */}
      {showAuthModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[80] p-4">
          <div className="bg-white dark:bg-[#0D160D] rounded-2xl p-6 max-w-md w-full border border-black/10 dark:border-[#D4E600]/[0.14] max-h-[90dvh] overflow-y-auto shadow-2xl text-[#020b00] dark:text-white">
            <div className="flex items-center justify-between mb-6">
              <div className="flex gap-4">
                <button
                  onClick={() => setAuthTab('login')}
                  className={`text-lg font-semibold pb-1 border-b-2 transition-colors ${authTab === 'login' ? 'text-[#020b00] dark:text-[#d3da0c] border-[#020b00] dark:border-[#d3da0c]' : 'text-gray-400 dark:text-white/40 border-transparent'}`}
                >
                  {t('nav.login')}
                </button>
                <button
                  onClick={() => setAuthTab('register')}
                  className={`text-lg font-semibold pb-1 border-b-2 transition-colors ${authTab === 'register' ? 'text-[#020b00] dark:text-[#d3da0c] border-[#020b00] dark:border-[#d3da0c]' : 'text-gray-400 dark:text-white/40 border-transparent'}`}
                >
                  {t('nav.register')}
                </button>
              </div>
              <button onClick={() => setShowAuthModal(false)} className="p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-lg">
                <X className="w-5 h-5 text-gray-500 dark:text-white" />
              </button>
            </div>

            {authTab === 'login' ? (
              <form onSubmit={async (e) => {
                e.preventDefault();
                if (!authEmail.trim() || !authPassword) {
                  toast.error(t('auth.login.enterIdentifierError', { method: t('auth.login.email') }));
                  return;
                }
                setAuthLoading(true);
                try {
                  const { loginWithEmail } = useAuthStore.getState();
                  await loginWithEmail(authEmail.trim(), authPassword);
                  toast.success(t('auth.login.welcomeBack'));
                  setShowAuthModal(false);
                  setAuthEmail('');
                  setAuthPassword('');
                  if (pendingAction === 'ticket') {
                    if (authOriginRef.current === 'order') {
                      setShowOrderModal(true);
                    } else {
                      setTicketPayMethod('qr');
                      setCnyWallet(currentEvent?.wechat_qr_url ? 'wechat' : 'alipay');
                      setShowQrModal(true);
                    }
                  }
                  setPendingAction(null);
                } catch (err) {
                  toast.error((err as Error).message || t('auth.login.loginFailed'));
                } finally {
                  setAuthLoading(false);
                }
              }} className="space-y-4">
                <div>
                  <label className="text-gray-700 dark:text-[#D4DDD4] text-sm block mb-2 font-medium">{t('auth.login.emailLabel')}</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-white/30" />
                    <input
                      type="email"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl pl-10 pr-4 py-3 text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      placeholder={t('auth.login.emailPlaceholder')}
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="text-gray-700 dark:text-[#D4DDD4] text-sm block mb-2 font-medium">{t('auth.login.passwordLabel')}</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-white/30" />
                    <input
                      type={showAuthPassword ? 'text' : 'password'}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl pl-10 pr-10 py-3 text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      placeholder={t('auth.login.passwordPlaceholder')}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowAuthPassword(!showAuthPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-white/30 hover:text-gray-600 dark:hover:text-white/60"
                    >
                      {showAuthPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06] py-3 rounded-xl font-semibold hover:opacity-90 transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-md"
                >
                  {authLoading ? <LogIn className="w-5 h-5 animate-spin" /> : <LogIn className="w-5 h-5" />}
                  {t('nav.login')}
                </button>
              </form>
            ) : (
              <form onSubmit={async (e) => {
                e.preventDefault();
                if (!authEmail.trim() || !authPassword || !authFirstName.trim()) {
                  toast.error(t('auth.register.fillAllFieldsError'));
                  return;
                }
                if (authPassword.length < 8) {
                  toast.error(t('auth.register.passwordMinLength'));
                  return;
                }
                setAuthLoading(true);
                try {
                  const { registerWithEmail } = useAuthStore.getState();
                  await registerWithEmail({
                    email: authEmail.trim(),
                    password: authPassword,
                    first_name: authFirstName.trim(),
                    last_name: authLastName.trim(),
                    role_type: 'user',
                  });
                  toast.success(t('auth.register.accountCreated'));
                  // Auto-login after register
                  const { loginWithEmail } = useAuthStore.getState();
                  await loginWithEmail(authEmail.trim(), authPassword);
                  setShowAuthModal(false);
                  setAuthEmail('');
                  setAuthPassword('');
                  setAuthFirstName('');
                  setAuthLastName('');
                  if (pendingAction === 'ticket') {
                    if (authOriginRef.current === 'order') {
                      setShowOrderModal(true);
                    } else {
                      setTicketPayMethod('qr');
                      setCnyWallet(currentEvent?.wechat_qr_url ? 'wechat' : 'alipay');
                      setShowQrModal(true);
                    }
                  }
                  setPendingAction(null);
                } catch (err) {
                  toast.error((err as Error).message || t('auth.register.registrationFailed'));
                } finally {
                  setAuthLoading(false);
                }
              }} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-gray-700 dark:text-[#D4DDD4] text-sm block mb-2 font-medium">{t('common.firstName') || 'First Name'} *</label>
                    <input
                      type="text"
                      value={authFirstName}
                      onChange={(e) => setAuthFirstName(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl px-4 py-3 text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      placeholder="John"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-gray-700 dark:text-[#D4DDD4] text-sm block mb-2 font-medium">{t('common.lastName') || 'Last Name'}</label>
                    <input
                      type="text"
                      value={authLastName}
                      onChange={(e) => setAuthLastName(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl px-4 py-3 text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      placeholder="Doe"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-gray-700 dark:text-[#D4DDD4] text-sm block mb-2 font-medium">{t('auth.login.emailLabel')}</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-white/30" />
                    <input
                      type="email"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl pl-10 pr-4 py-3 text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      placeholder={t('auth.login.emailPlaceholder')}
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="text-gray-700 dark:text-[#D4DDD4] text-sm block mb-2 font-medium">{t('auth.login.passwordLabel')}</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-white/30" />
                    <input
                      type={showAuthPassword ? 'text' : 'password'}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl pl-10 pr-10 py-3 text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      placeholder={t('auth.login.passwordPlaceholder')}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowAuthPassword(!showAuthPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-white/30 hover:text-gray-600 dark:hover:text-white/60"
                    >
                      {showAuthPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-[#060D06] py-3 rounded-xl font-semibold hover:opacity-90 transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-md"
                >
                  {authLoading ? <UserPlus className="w-5 h-5 animate-spin" /> : <UserPlus className="w-5 h-5" />}
                  {t('nav.register')}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
      {/* Gallery Image Preview Modal with Save to Device */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 bg-black/95 backdrop-blur-md flex flex-col justify-between z-[80] p-4 select-none"
        >
          <div
            className="flex items-center justify-between gap-3 text-white max-w-5xl w-full mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="text-sm font-bold truncate text-white">{currentEvent?.title || 'Event Photo'}</p>
              <p className="text-xs text-gray-400">Photo Preview</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {currentEvent?.photo_album_url && (
                <a
                  href={currentEvent.photo_album_url.startsWith('http') ? currentEvent.photo_album_url : `https://${currentEvent.photo_album_url}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold backdrop-blur-sm transition-colors"
                  title="Open external cloud photo album"
                >
                  <Cloud className="w-3.5 h-3.5 text-[#d3da0c]" />
                  <span className="hidden sm:inline">Cloud Album</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <button
                type="button"
                onClick={async () => {
                  toast.info('Saving photo to device...');
                  const ok = await saveImageToDevice(previewImage, `${slugify(currentEvent?.title || 'event-photo')}-${Date.now()}.jpg`);
                  if (ok) toast.success('Photo saved to device');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#d3da0c] text-black text-xs font-bold shadow-xs hover:opacity-90 active:scale-95 transition-transform"
                title="Download / save image to your device"
              >
                <Download className="w-4 h-4" />
                <span>Save to Device</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors ml-1"
                title="Close preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="relative flex-1 flex items-center justify-center my-2 max-w-5xl w-full mx-auto overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={previewImage}
              alt="Event Photo Preview"
              className="max-w-full max-h-[80dvh] rounded-2xl object-contain shadow-2xl"
            />
          </div>

          <div className="text-center text-xs text-gray-400 py-1">
            <span>Sound It Event Gallery</span>
          </div>
        </div>
      )}
    </div>
  );
}
