import { useEffect, useState, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import MobileQrPayment from '@/components/MobileQrPayment';
import PayPalCardCheckout from '@/components/PayPalCardCheckout';
import {
  Star, MapPin, Music, Calendar, Clock, DollarSign,
  CheckCircle, MessageSquare, Play, Pause, ChevronLeft,
  Award, Globe, Briefcase, Volume2, X,
  Send, Check, AlertCircle, Instagram, Youtube, ExternalLink,
  Heart, Loader2, Share2
} from 'lucide-react';
import UniversalShareModal from '@/components/ui/UniversalShareModal';
import { triggerNativeShare } from '@/lib/nativeShare';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { usePlayerStore } from '@/store/playerStore';
import { API_BASE_URL } from '@/config/api';
import { getMediaUrl } from '@/lib/appUrl';
import VerificationBadge from '@/components/VerificationBadge';
import MessageModal from '@/components/MessageModal';
import SafetyActionsMenu from '@/components/social/SafetyActionsMenu';
import { slugify } from '@/lib/slug';
import { trackActivity } from '@/lib/activityTracker';
import {
  SpotifyIcon,
  AppleMusicIcon,
  SoundCloudIcon,
  AudiomackIcon,
  HearThisIcon,
  YouTubeIcon,
  getPlatformIcon,
  getPlatformBrand,
} from '@/components/ui/MusicPlatformIcons';

// Types
interface ArtistProfile {
  id: number;
  slug?: string;
  user_id?: number;
  stage_name: string;
  artist_type: string;
  genre: string;
  genre_tags: string[];
  bio: string;
  years_experience: number;
  languages: string[];
  city: string;
  starting_price: number;
  performance_duration: string;
  event_types: string[];
  equipment_provided: string[];
  travel_availability: string;
  travel_fee: number;
  rating: number;
  reviews_count: number;
  followers_count: number;
  events_count: number;
  is_verified: boolean;
  verification_badge: boolean;
  avatar_url: string;
  background_url?: string;
  spotify_url?: string;
  apple_music_url?: string;
  soundcloud_url?: string;
  hearthis_url?: string;
  youtube_url?: string;
  audiomack_url?: string;
  instagram?: string;
  twitter?: string;
  tiktok?: string;
  wechat_id?: string;
  website?: string;
  wechat_qr_url?: string;
  alipay_qr_url?: string;
  wechat_pay_url?: string;
  alipay_pay_url?: string;
  payment_instructions?: string;
  deposit_eligible?: boolean;
  portfolio_media?: { id: number; media_type: 'audio' | 'video' | 'image'; title: string; url: string; duration_seconds?: number | null }[];
  // Role-specific media
  dj_mix_url?: string;
  dj_mix_title?: string;
  dj_mix_duration?: number;
  dance_video_url?: string;
  dance_video_title?: string;
  dance_video_duration?: number;
  music_links?: { platform: string; title: string; url: string }[];
}

interface Track {
  id: number;
  title: string;
  genre: string;
  duration: string;
  audio_url?: string;
  hearthis_id?: string;
  cover_image?: string;
  plays_count: number;
}

interface Review {
  id: number;
  rating: number;
  comment: string;
  event_type: string;
  is_verified: boolean;
  created_at: string;
  reviewer: {
    first_name: string;
    last_name: string;
    avatar_url?: string;
  };
}

interface Availability {
  date: string;
  status: 'available' | 'booked' | 'unavailable';
  note?: string;
}

// Booking Modal Component
const BookingModal = ({
  artist,
  isOpen,
  onClose
}: {
  artist: ArtistProfile;
  isOpen: boolean;
  onClose: () => void;
}) => {
  const { profile, session } = useAuthStore();
  const { t } = useTranslation();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPaymentStep, setShowPaymentStep] = useState(false);
  const [bookingId, setBookingId] = useState<number | null>(null);
  const [paymentChoice, setPaymentChoice] = useState<'deposit' | 'full'>('deposit');
  const [bookingPayMethod, setBookingPayMethod] = useState<'qr' | 'card'>('qr');
  const [paymentForm, setPaymentForm] = useState({
    payer_name: '',
    notes: '',
    screenshot: null as File | null
  });
  const [formData, setFormData] = useState({
    event_name: '',
    event_type: '',
    event_date: '',
    event_time: '',
    event_city: '',
    event_location: '',
    budget: '',
    duration_hours: '',
    message: '',
    contact_name: `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || '',
    contact_phone: profile?.phone || '',
    contact_email: profile?.email || '',
    equipment_needed: [] as string[],
    travel_required: false,
    special_requests: ''
  });

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setShowPaymentStep(false);
      setBookingPayMethod('qr');
      setBookingId(null);
      setPaymentForm({ payer_name: '', notes: '', screenshot: null });
      setFormData({
        event_name: '',
        event_type: '',
        event_date: '',
        event_time: '',
        event_city: '',
        event_location: '',
        budget: '',
        duration_hours: '',
        message: '',
        contact_name: `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || '',
        contact_phone: profile?.phone || '',
        contact_email: profile?.email || '',
        equipment_needed: [] as string[],
        travel_required: false,
        special_requests: ''
      });
    }
  }, [isOpen, profile]);

  const handleSubmit = async () => {
    if (!session?.access_token) {
      toast.error(t('artistDetail.loginToBook'));
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/bookings/requests`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          artist_id: artist.id,
          ...formData,
          budget: formData.budget ? parseFloat(formData.budget) : null,
          duration_hours: formData.duration_hours ? parseFloat(formData.duration_hours) : null,
          event_date: formData.event_date ? new Date(formData.event_date).toISOString() : null
        })
      });

      if (response.ok) {
        const data = await response.json();
        setBookingId(data.id);
        setShowPaymentStep(true);
      } else {
        const error = await response.json().catch(() => ({}));
        toast.error(error.detail || t('artistDetail.failedToSendBooking'));
      }
    } catch {
      toast.error(t('artistDetail.networkError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalBudget = parseFloat(formData.budget) || artist.starting_price || 0;
  const depositAmount = totalBudget > 0 ? Math.round(totalBudget * 0.5) : 0;
  const currentPayAmount = paymentChoice === 'deposit' ? (depositAmount > 0 ? depositAmount : null) : (totalBudget > 0 ? totalBudget : null);

  const handlePaymentSubmit = async () => {
    if (!session?.access_token || !bookingId || !paymentForm.screenshot) {
      toast.error(t('artistDetail.pleaseUploadScreenshot'));
      return;
    }

    setIsSubmitting(true);
    try {
      const formDataUpload = new FormData();
      formDataUpload.append('payment_screenshot', paymentForm.screenshot);
      formDataUpload.append('payer_name', paymentForm.payer_name || formData.contact_name || '');
      formDataUpload.append('payment_choice', paymentChoice);
      const prefix = paymentChoice === 'deposit'
        ? `[Deposit Payment: ¥${depositAmount}] `
        : `[Full Payment: ¥${totalBudget}] `;
      const fullNotes = `${prefix}${paymentForm.notes || ''}`.trim();
      if (fullNotes) formDataUpload.append('payer_notes', fullNotes);

      const res = await fetch(`${API_BASE_URL}/bookings/requests/${bookingId}/upload-payment`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        },
        body: formDataUpload
      });

      if (res.ok) {
        toast.success(t('artistDetail.paymentUploaded'));
        onClose();
      } else {
        const error = await res.json().catch(() => ({}));
        toast.error(error.detail || t('artistDetail.paymentUploadFailed'));
      }
    } catch {
      toast.error(t('artistDetail.paymentUploadFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-white/10 rounded-2xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto text-[#020b00] dark:text-white shadow-2xl"
        >
          {/* Header */}
          <div className="sticky top-0 bg-white dark:bg-[#0D160D] border-b border-black/10 dark:border-white/10 p-6 flex items-center justify-between z-10">
            <div>
              <h2 className="text-2xl font-bold text-[#020b00] dark:text-white">{t('artistDetail.book')} {artist.stage_name}</h2>
              <p className="text-gray-600 dark:text-gray-400 text-sm">{t('artistDetail.bookingSubtitle')}</p>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-lg text-gray-500 hover:text-[#020b00] dark:hover:text-white transition-colors">
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* Progress */}
          <div className="flex items-center gap-2 px-6 py-4 border-b border-black/10 dark:border-white/10">
            {[1, 2, 3].map((s) => (
              <div key={s} className={`flex-1 h-2 rounded-full ${s <= step && !showPaymentStep ? 'bg-[#020b00] dark:bg-[#d3da0c]' : 'bg-black/10 dark:bg-white/10'
                }`} />
            ))}
          </div>

          <div className="p-6 space-y-6">
            {showPaymentStep && (
              <>
                <div className="text-center mb-4">
                  <div className="w-14 h-14 bg-green-500/10 dark:bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-3">
                    <CheckCircle className="w-7 h-7 text-green-600 dark:text-green-500" />
                  </div>
                  <h3 className="text-lg font-bold text-[#020b00] dark:text-white">{t('artistDetail.bookingSubmitted')}</h3>
                  <p className="text-gray-600 dark:text-gray-400 text-sm mt-1">{t('artistDetail.completePayment')}</p>
                </div>

                {/* Deposit Prompt / Choice Selector */}
                <div className="bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-2xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[0.6875rem] uppercase tracking-wider font-bold text-gray-500 dark:text-gray-400">Payment Option</span>
                    <span className="text-[0.625rem] font-bold px-2 py-0.5 rounded-full bg-[#d3da0c]/20 text-[#020b00] dark:text-[#d3da0c]">50% Deposit Accepted</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentChoice('deposit')}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        paymentChoice === 'deposit'
                          ? 'border-[#020b00] dark:border-[#d3da0c] bg-white dark:bg-black/60 ring-2 ring-[#020b00] dark:ring-[#d3da0c] shadow-sm'
                          : 'border-black/10 dark:border-white/10 bg-white/40 dark:bg-white/5 hover:border-black/20'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-gray-700 dark:text-gray-300">Pay Deposit</span>
                        <span className="text-[0.625rem] bg-green-500/10 text-green-600 dark:text-green-400 font-bold px-1.5 py-0.5 rounded">50%</span>
                      </div>
                      <p className="text-lg font-black text-[#020b00] dark:text-[#d3da0c]">
                        {depositAmount > 0 ? `¥${depositAmount}` : '50% of fee'}
                      </p>
                      <p className="text-[0.625rem] text-gray-500 mt-0.5">Secures booking date</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentChoice('full')}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        paymentChoice === 'full'
                          ? 'border-[#020b00] dark:border-[#d3da0c] bg-white dark:bg-black/60 ring-2 ring-[#020b00] dark:ring-[#d3da0c] shadow-sm'
                          : 'border-black/10 dark:border-white/10 bg-white/40 dark:bg-white/5 hover:border-black/20'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-gray-700 dark:text-gray-300">Full Payment</span>
                        <span className="text-[0.625rem] bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold px-1.5 py-0.5 rounded">100%</span>
                      </div>
                      <p className="text-lg font-black text-[#020b00] dark:text-white">
                        {totalBudget > 0 ? `¥${totalBudget}` : 'Full Amount'}
                      </p>
                      <p className="text-[0.625rem] text-gray-500 mt-0.5">Pay complete budget</p>
                    </button>
                  </div>
                </div>

                {artist.deposit_eligible ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#060D06] dark:text-white">
                        {t('checkout.paymentMethods', 'Payment Methods')}
                      </span>
                      <div className="inline-flex items-center p-0.5 rounded-full bg-[#EBF0DC] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/25 shrink-0">
                        <button
                          type="button"
                          onClick={() => setBookingPayMethod('qr')}
                          className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                            bookingPayMethod === 'qr'
                              ? 'bg-[#060D06] text-[#D4E600] dark:bg-[#1E2E1E] dark:text-[#D4E600] shadow-xs'
                              : 'text-[#4A554A] dark:text-[#9AA89A] hover:text-[#060D06] dark:hover:text-white'
                          }`}
                        >
                          CNY
                        </button>
                        <button
                          type="button"
                          onClick={() => setBookingPayMethod('card')}
                          className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                            bookingPayMethod === 'card'
                              ? 'bg-[#060D06] text-[#D4E600] dark:bg-[#1E2E1E] dark:text-[#D4E600] shadow-xs'
                              : 'text-[#4A554A] dark:text-[#9AA89A] hover:text-[#060D06] dark:hover:text-white'
                          }`}
                        >
                          USD
                        </button>
                      </div>
                    </div>

                    {bookingPayMethod === 'card' ? (
                      <PayPalCardCheckout
                        entityType="booking_request"
                        cnyAmount={currentPayAmount || 0}
                        orderPayload={{
                          booking_id: bookingId,
                          payment_choice: paymentChoice,
                          payer_name: paymentForm.payer_name || formData.contact_name || '',
                        }}
                        disabled={!bookingId || !currentPayAmount || currentPayAmount <= 0}
                        disabledReason={t('paypal.bookingAmountRequired', 'Enter a valid booking budget in Step 2 to pay by card.')}
                        onSuccess={() => {
                          toast.success(t('paypal.bookingPaid', 'Booking payment confirmed!'));
                          onClose();
                        }}
                      />
                    ) : (
                      <>
                        <MobileQrPayment
                          amount={currentPayAmount}
                          reference={bookingId ? `BOOK-${bookingId}` : undefined}
                          wechatQrUrl={artist.wechat_qr_url}
                          alipayQrUrl={artist.alipay_qr_url}
                          wechatPayUrl={artist.wechat_pay_url}
                          alipayPayUrl={artist.alipay_pay_url}
                          paymentInstructions={artist.payment_instructions}
                        />

                        <div className="space-y-4">
                          <div>
                            <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.payerName')}</label>
                            <input
                              type="text"
                              value={paymentForm.payer_name}
                              onChange={(e) => setPaymentForm({ ...paymentForm, payer_name: e.target.value })}
                              className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                              placeholder={t('artistDetail.payerNamePlaceholder')}
                            />
                          </div>
                          <div>
                            <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.paymentNotes')}</label>
                            <textarea
                              value={paymentForm.notes}
                              onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                              rows={3}
                              className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none resize-none"
                              placeholder={t('artistDetail.paymentNotesPlaceholder')}
                            />
                          </div>
                          <div>
                            <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.uploadScreenshot')}</label>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => setPaymentForm({ ...paymentForm, screenshot: e.target.files?.[0] || null })}
                              className="w-full text-gray-600 dark:text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-[#020b00] file:text-[#d3da0c] dark:file:bg-[#d3da0c] dark:file:text-black file:font-semibold hover:opacity-90 cursor-pointer"
                            />
                            {paymentForm.screenshot && (
                              <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">{paymentForm.screenshot.name}</p>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </>
                ) : <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">This artist is not currently eligible to receive deposits through Sound It. You can still submit a booking request.</div>}
              </>
            )}
            {step === 1 && (
              <>
                <h3 className="text-lg font-semibold text-[#020b00] dark:text-white mb-4">{t('artistDetail.eventDetails')}</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.eventName')}</label>
                    <input
                      type="text"
                      value={formData.event_name}
                      onChange={(e) => setFormData({ ...formData, event_name: e.target.value })}
                      className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      placeholder={t('artistDetail.eventNamePlaceholder')}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.eventType')}</label>
                      <select
                        value={formData.event_type}
                        onChange={(e) => setFormData({ ...formData, event_type: e.target.value })}
                        className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      >
                        <option value="">{t('artistDetail.selectType')}</option>
                        <option value="club">{t('artistDetail.clubNight')}</option>
                        <option value="private_party">{t('artistDetail.privateParty')}</option>
                        <option value="wedding">{t('artistDetail.wedding')}</option>
                        <option value="corporate">{t('artistDetail.corporateEvent')}</option>
                        <option value="festival">{t('artistDetail.festival')}</option>
                        <option value="other">{t('artistDetail.other')}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.eventDate')}</label>
                      <input
                        type="date"
                        value={formData.event_date}
                        onChange={(e) => setFormData({ ...formData, event_date: e.target.value })}
                        className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.city')}</label>
                      <select
                        value={formData.event_city}
                        onChange={(e) => setFormData({ ...formData, event_city: e.target.value })}
                        className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      >
                        <option value="">{t('artistDetail.selectCity')}</option>
                        {['Shanghai', 'Beijing', 'Guangzhou', 'Shenzhen', 'Chengdu', 'Hangzhou', 'Yiwu'].map(city => (
                          <option key={city} value={city.toLowerCase()}>{city}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.venueLocation')}</label>
                      <input
                        type="text"
                        value={formData.event_location}
                        onChange={(e) => setFormData({ ...formData, event_location: e.target.value })}
                        className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                        placeholder={t('artistDetail.venuePlaceholder')}
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <h3 className="text-lg font-semibold text-[#020b00] dark:text-white mb-4">{t('artistDetail.bookingDetails')}</h3>
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.budget')}</label>
                      <input
                        type="number"
                        value={formData.budget}
                        onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                        className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                        placeholder={t('artistDetail.budgetPlaceholder')}
                      />
                      {artist.starting_price && (
                        <p className="text-xs text-gray-500 mt-1">{t('artistDetail.startsFrom')} ¥{artist.starting_price}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.duration')}</label>
                      <select
                        value={formData.duration_hours}
                        onChange={(e) => setFormData({ ...formData, duration_hours: e.target.value })}
                        className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      >
                        <option value="">{t('artistDetail.selectDuration')}</option>
                        <option value="0.5">30 mins (0.5 hr)</option>
                        <option value="1">1 hour</option>
                        <option value="1.5">1 hour 30 mins (1.5 hrs)</option>
                        <option value="2">2 hours</option>
                        <option value="2.5">2 hours 30 mins (2.5 hrs)</option>
                        <option value="3">3 hours</option>
                        <option value="3.5">3 hours 30 mins (3.5 hrs)</option>
                        <option value="4">4 hours</option>
                        <option value="4.5">4 hours 30 mins (4.5 hrs)</option>
                        <option value="5">5 hours</option>
                        <option value="6">6 hours</option>
                        <option value="7">7 hours</option>
                        <option value="8">8+ hours</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.messageToArtist')}</label>
                    <textarea
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      rows={4}
                      className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none resize-none"
                      placeholder={t('artistDetail.messagePlaceholder')}
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      id="travel"
                      checked={formData.travel_required}
                      onChange={(e) => setFormData({ ...formData, travel_required: e.target.checked })}
                      className="w-5 h-5 rounded border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-white/5 text-[#020b00] dark:text-[#d3da0c]"
                    />
                    <label htmlFor="travel" className="text-gray-700 dark:text-gray-300">{t('artistDetail.travelRequired')}</label>
                  </div>
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <h3 className="text-lg font-semibold text-[#020b00] dark:text-white mb-4">{t('artistDetail.contactInformation')}</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.contactName')}</label>
                    <input
                      type="text"
                      value={formData.contact_name}
                      onChange={(e) => setFormData({ ...formData, contact_name: e.target.value })}
                      className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.phone')}</label>
                      <input
                        type="tel"
                        value={formData.contact_phone}
                        onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                        className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.email')}</label>
                      <input
                        type="email"
                        value={formData.contact_email}
                        onChange={(e) => setFormData({ ...formData, contact_email: e.target.value })}
                        className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-gray-700 dark:text-gray-300 text-sm mb-2 font-medium">{t('artistDetail.specialRequests')}</label>
                    <textarea
                      value={formData.special_requests}
                      onChange={(e) => setFormData({ ...formData, special_requests: e.target.value })}
                      rows={3}
                      className="w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#020b00] dark:focus:border-[#d3da0c] outline-none resize-none"
                      placeholder={t('artistDetail.specialRequestsPlaceholder')}
                    />
                  </div>

                  {/* Summary */}
                  <div className="bg-neutral-50 dark:bg-white/5 border border-black/5 dark:border-white/5 rounded-xl p-4 mt-6">
                    <h4 className="text-[#020b00] dark:text-white font-medium mb-3">{t('artistDetail.bookingSummary')}</h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">{t('artistDetail.summaryArtist')}</span>
                        <span className="text-[#020b00] dark:text-white font-semibold">{artist.stage_name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">{t('artistDetail.summaryEvent')}</span>
                        <span className="text-[#020b00] dark:text-white font-semibold">{formData.event_name || t('artistDetail.notSpecified')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">{t('artistDetail.summaryDate')}</span>
                        <span className="text-[#020b00] dark:text-white font-semibold">{formData.event_date || t('artistDetail.notSpecified')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">{t('artistDetail.summaryBudget')}</span>
                        <span className="text-[#020b00] dark:text-white font-semibold">{formData.budget ? `¥${formData.budget}` : t('artistDetail.notSpecified')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="sticky bottom-0 bg-white dark:bg-[#0D160D] border-t border-black/10 dark:border-white/10 p-6 flex justify-between z-10">
            {showPaymentStep ? (
              <>
                <button
                  onClick={onClose}
                  className="px-6 py-3 bg-neutral-100 dark:bg-white/5 text-[#020b00] dark:text-white rounded-lg hover:bg-neutral-200 dark:hover:bg-white/10 transition-colors font-medium"
                >
                  {t('artistDetail.skipForNow')}
                </button>
                {bookingPayMethod === 'qr' && (
                  <button
                    onClick={handlePaymentSubmit}
                    disabled={isSubmitting || !paymentForm.screenshot}
                    className="px-6 py-3 bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black font-bold rounded-lg hover:opacity-90 transition-all disabled:opacity-50 flex items-center gap-2 shadow-sm"
                  >
                    {isSubmitting ? (
                      <>
                        <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        {t('artistDetail.submitting')}
                      </>
                    ) : (
                      <>
                        <Send className="w-5 h-5" />
                        {paymentChoice === 'deposit'
                          ? (depositAmount > 0 ? `Submit Deposit (¥${depositAmount})` : 'Submit Deposit Payment')
                          : (totalBudget > 0 ? `Submit Full Payment (¥${totalBudget})` : t('artistDetail.submitPayment'))}
                      </>
                    )}
                  </button>
                )}
              </>
            ) : (
              <>
                {step > 1 ? (
                  <button
                    onClick={() => setStep(step - 1)}
                    className="px-6 py-3 bg-neutral-100 dark:bg-white/5 text-[#020b00] dark:text-white rounded-lg hover:bg-neutral-200 dark:hover:bg-white/10 transition-colors font-medium"
                  >
                    {t('artistDetail.back')}
                  </button>
                ) : (
                  <div />
                )}
                {step < 3 ? (
                  <button
                    onClick={() => setStep(step + 1)}
                    className="px-6 py-3 bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black font-bold rounded-lg hover:opacity-90 transition-all shadow-sm"
                  >
                    {t('artistDetail.continue')}
                  </button>
                ) : (
                  <button
                    onClick={handleSubmit}
                    disabled={isSubmitting}
                    className="px-6 py-3 bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black font-bold rounded-lg hover:opacity-90 transition-all disabled:opacity-50 flex items-center gap-2 shadow-sm"
                  >
                    {isSubmitting ? (
                      <>
                        <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        {t('artistDetail.sending')}
                      </>
                    ) : (
                      <>
                        <Send className="w-5 h-5" />
                        {t('artistDetail.sendBookingRequest')}
                      </>
                    )}
                  </button>
                )}
              </>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

// Music Player Component
const MusicPlayer = ({ tracks }: { tracks: Track[] }) => {
  const { t } = useTranslation();
  const { currentTrack, isPlaying, playTrack, pause } = usePlayerStore();

  const handlePlay = (track: Track) => {
    const playerTrack = {
      ...track,
      artist: 'Artist',
    };
    if (currentTrack?.id === track.id) {
      if (isPlaying) pause();
      else playTrack(playerTrack, tracks.map(t => ({ ...t, artist: 'Artist' })));
    } else {
      playTrack(playerTrack, tracks.map(t => ({ ...t, artist: 'Artist' })));
    }
  };

  if (!tracks || tracks.length === 0) {
    return (
      <div className="bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/5 rounded-2xl p-8 text-center shadow-xs dark:shadow-none">
        <Music className="w-12 h-12 text-gray-400 dark:text-gray-600 mx-auto mb-4" />
        <p className="text-gray-600 dark:text-gray-400">{t('artistDetail.noTracks')} {t('artistDetail.available')}</p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/5 rounded-2xl p-6 shadow-xs dark:shadow-none">
      <h3 className="text-xl font-bold text-[#020b00] dark:text-white mb-6">{t('artistDetail.musicPreview')}</h3>
      <div className="space-y-3">
        {tracks.map((track) => (
          <div
            key={track.id}
            className={`flex items-center gap-4 p-4 rounded-xl transition-colors ${currentTrack?.id === track.id ? 'bg-[#d3da0c]/15 border border-[#d3da0c]/40' : 'bg-neutral-50 dark:bg-white/5 hover:bg-neutral-100 dark:hover:bg-white/10 border border-black/5 dark:border-transparent'
              }`}
          >
            <button
              onClick={() => handlePlay(track)}
              className="w-12 h-12 rounded-full bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black flex items-center justify-center flex-shrink-0 shadow-sm"
            >
              {currentTrack?.id === track.id && isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>
            <div className="flex-1 min-w-0">
              <p className="text-[#020b00] dark:text-white font-medium truncate">{track.title}</p>
              <p className="text-gray-600 dark:text-gray-400 text-sm">{track.genre} • {track.duration}</p>
            </div>
            <div className="text-gray-500 text-sm font-medium">
              {track.plays_count?.toLocaleString()} {t('artistDetail.plays')}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// Availability Calendar Component
const AvailabilityCalendar = ({ availability }: { availability: Availability[] }) => {
  const { t, i18n } = useTranslation();
  const [currentDate, setCurrentDate] = useState(new Date());

  const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).getDay();

  const getStatusForDate = (day: number) => {
    const dateStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const avail = availability.find(a => a.date === dateStr);
    return avail?.status || 'available';
  };

  const statusColors = {
    available: 'bg-green-500',
    booked: 'bg-red-500',
    unavailable: 'bg-gray-400'
  };

  return (
    <div className="bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/5 rounded-2xl p-6 shadow-xs dark:shadow-none">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-xl font-bold text-[#020b00] dark:text-white">{t('artistDetail.availability')}</h3>
        <div className="flex items-center gap-4 text-sm">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-green-500" />
            <span className="text-gray-600 dark:text-gray-400">{t('artistDetail.available')}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-red-500" />
            <span className="text-gray-600 dark:text-gray-400">{t('artistDetail.booked')}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between mb-4">
        <button
          onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1))}
          className="p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-lg text-gray-500 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white transition-colors"
        >
          ←
        </button>
        <span className="text-[#020b00] dark:text-white font-medium">
          {currentDate.toLocaleDateString(i18n.language === 'zh' ? 'zh-CN' : i18n.language || 'en-US', { month: 'long', year: 'numeric' })}
        </span>
        <button
          onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1))}
          className="p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-lg text-gray-500 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white transition-colors"
        >
          →
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {[t('artistDetail.sun'), t('artistDetail.mon'), t('artistDetail.tue'), t('artistDetail.wed'), t('artistDetail.thu'), t('artistDetail.fri'), t('artistDetail.sat')].map((day, i) => (
          <div key={i} className="text-center text-gray-500 dark:text-gray-400 text-xs py-2 font-medium">{day}</div>
        ))}
        {Array.from({ length: firstDayOfMonth }).map((_, i) => (
          <div key={`empty-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const status = getStatusForDate(day);
          return (
            <div
              key={day}
              className={`aspect-square flex items-center justify-center rounded-lg text-sm text-[#020b00] dark:text-white font-medium relative ${status === 'available' ? 'bg-green-500/10 dark:bg-green-500/20 text-green-800 dark:text-green-300' :
                status === 'booked' ? 'bg-red-500/10 dark:bg-red-500/20 text-red-800 dark:text-red-300' : 'bg-neutral-100 dark:bg-white/5'
                }`}
            >
              {day}
              <div className={`absolute bottom-1 w-1 h-1 rounded-full ${statusColors[status as keyof typeof statusColors]}`} />
            </div>
          );
        })}
      </div>
    </div>
  );
};

// Main Artist Detail Page
const ArtistDetail = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { session, profile } = useAuthStore();
  const [artist, setArtist] = useState<ArtistProfile | null>(null);
  const [tracks] = useState<Track[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [availability, setAvailability] = useState<Availability[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'about' | 'reviews' | 'gallery'>('about');
  const [isFollowing, setIsFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [userBookings, setUserBookings] = useState<Array<{ id: number; status: string; artist_id: number; event_type?: string }>>([]);
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '' });
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const fetchArtistData = useCallback(async () => {
    if (!id) return;

    setIsLoading(true);
    try {
      // Fetch artist profile (required)
      let resolvedArtistId: string | number = id;
      const profileRes = await fetch(`${API_BASE_URL}/bookings/artists/${id}/profile`);
      if (profileRes.ok) {
        const profileData = await profileRes.json();
        setArtist(profileData);
        if (profileData?.id) {
          resolvedArtistId = profileData.id;
        }
        // Normalize URL if accessed via numeric ID or unslugged name
        const canonicalSlug = profileData.slug || slugify(profileData.stage_name);
        if (canonicalSlug && id !== canonicalSlug) {
          window.history.replaceState(null, '', `/artists/${canonicalSlug}`);
        }
      } else {
        // Artist not found
        setArtist(null);
        setIsLoading(false);
        return;
      }

      // Fetch reviews (optional)
      try {
        const reviewsRes = await fetch(`${API_BASE_URL}/bookings/artists/${resolvedArtistId}/reviews`);
        if (reviewsRes.ok) {
          const reviewsData = await reviewsRes.json();
          setReviews(reviewsData);
        }
      } catch {
        console.log('Reviews not available');
      }

      // Fetch availability (optional)
      try {
        const now = new Date();
        const availRes = await fetch(
          `${API_BASE_URL}/bookings/artists/${resolvedArtistId}/availability?month=${now.getMonth() + 1}&year=${now.getFullYear()}`
        );
        if (availRes.ok) {
          const availData = await availRes.json();
          setAvailability(availData);
        }
      } catch {
        console.log('Availability not available');
      }
    } catch (error) {
      console.error('Error fetching artist data:', error);
      toast.error(t('artistDetail.failedToLoadProfile'));
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  // Fetch current user's bookings to check for completed bookings with this artist
  const fetchUserBookings = useCallback(async () => {
    if (!session?.access_token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/bookings/requests/my`, {
        headers: { Authorization: `Bearer ${session.access_token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setUserBookings(data || []);
      }
    } catch {
      console.log('Could not fetch user bookings');
    }
  }, [session]);

  useEffect(() => {
    fetchUserBookings();
  }, [fetchUserBookings]);

  useEffect(() => {
    fetchArtistData();
    if (id) {
      import('@/lib/analytics').then(({ Analytics }) => {
        Analytics.trackEvent('profile_view', 'engagement', { profile_type: 'artist', profile_id: id });
      });
    }
  }, [fetchArtistData, id]);

  useEffect(() => {
    if (artist?.id) {
      trackActivity({
        action_type: 'view_artist',
        entity_type: 'artist',
        entity_id: artist.id,
        city: (artist as any).city || (artist as any).city_id,
        genres: [artist.genre, ...((artist as any).genre_tags || [])].filter(Boolean) as string[],
      });
    }
  }, [artist?.id]);

  // Check if current user is following this artist
  useEffect(() => {
    if (!artist?.id || !session?.access_token) return;
    const checkFollow = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/social/following`, {
          headers: { Authorization: `Bearer ${session.access_token}` }
        });
        if (res.ok) {
          const data = await res.json();
          const followedArtists = data.artists || [];
          setIsFollowing(followedArtists.some((a: { id: number }) => String(a.id) === String(artist.id)));
        }
      } catch {
        // ignore
      }
    };
    checkFollow();
  }, [artist?.id, session?.access_token]);

  // Check if user has a completed booking with this artist (for review eligibility)
  const completedBookingWithArtist = userBookings.find(
    (b) => b.status === 'completed' && String(b.artist_id) === String(artist?.id || id)
  );
  const hasAlreadyReviewed = completedBookingWithArtist
    ? reviews.some((r) => r.reviewer?.first_name && r.reviewer?.last_name && r.reviewer.first_name === profile?.first_name && r.reviewer.last_name === profile?.last_name)
    : false;

  const handleSubmitReview = async () => {
    if (!session?.access_token || !completedBookingWithArtist) return;
    setIsSubmittingReview(true);
    try {
      const res = await fetch(`${API_BASE_URL}/bookings/requests/${completedBookingWithArtist.id}/reviews`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          rating: reviewForm.rating,
          comment: reviewForm.comment,
          event_type: completedBookingWithArtist.event_type || 'Event'
        })
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(t('artistDetail.reviewSubmitted') || 'Review submitted successfully');
        setShowReviewForm(false);
        setReviewForm({ rating: 5, comment: '' });
        fetchArtistData();
      } else {
        toast.error(data.detail || t('artistDetail.reviewSubmitFailed') || 'Failed to submit review');
      }
    } catch {
      toast.error(t('artistDetail.reviewSubmitFailed') || 'Failed to submit review');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-dvh pt-20 flex items-center justify-center bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white">
        <div className="animate-spin w-12 h-12 border-4 border-[#020b00] dark:border-[#d3da0c] border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!artist) {
    return (
      <div className="min-h-dvh pt-20 flex items-center justify-center bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white">
        <div className="text-center">
          <AlertCircle className="w-16 h-16 text-gray-400 dark:text-gray-600 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-[#020b00] dark:text-white mb-2">{t('artistDetail.artistNotFound')}</h2>
          <p className="text-gray-600 dark:text-gray-400 mb-4">{t('artistDetail.artistNotFoundDescription')}</p>
          <Link to="/artists" className="text-[#020b00] dark:text-[#d3da0c] font-semibold hover:underline">
            {t('artistDetail.browseAllArtists')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh pt-20 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:pb-24 bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white transition-colors duration-200">
      {/* Hero Section */}
      <div className="relative h-[400px] md:h-[500px] overflow-hidden bg-neutral-900 dark:bg-[#0D160D]">
        <img
          src={artist.background_url || artist.avatar_url || '/default-avatar.png'}
          alt={artist.stage_name}
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-white via-white/80 to-transparent dark:from-[#020b00] dark:via-[#020b00]/55 dark:to-black/25" />

        {/* Back Button */}
        <div className="absolute top-6 left-4 md:left-8">
          <Link
            to="/artists"
            className="flex items-center gap-2 px-4 py-2 bg-white/80 dark:bg-black/50 backdrop-blur-md rounded-full text-[#020b00] dark:text-white border border-black/10 dark:border-white/10 hover:bg-white dark:hover:bg-black/70 transition-colors shadow-xs"
          >
            <ChevronLeft className="w-5 h-5" />{t('artistDetail.back')}</Link>
        </div>

        {/* Content */}
        <div className="absolute bottom-0 left-0 right-0 p-4 md:p-8">
          <div className="max-w-7xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
            >
              {/* Name with Verification Badge */}
              <div className="flex items-center gap-3 mb-4">
                <h1 className="text-4xl md:text-6xl font-display text-[#020b00] dark:text-white">
                  {artist.stage_name}
                </h1>
                {(artist.verification_badge || artist.is_verified) && (
                  <VerificationBadge size="lg" className="flex-shrink-0" />
                )}
              </div>

              {/* Meta Info */}
              <div className="flex flex-wrap items-center gap-4 mb-6">
                {artist.genre_tags?.map((genre) => (
                  <span
                    key={genre}
                    className="px-3 py-1 bg-black/5 dark:bg-white/10 border border-black/8 dark:border-transparent rounded-full text-[#020b00] dark:text-white text-sm font-medium"
                  >
                    {genre}
                  </span>
                ))}
                {artist.city && (
                  <div className="flex items-center gap-1 text-gray-700 dark:text-gray-300 font-medium">
                    <MapPin className="w-4 h-4" />
                    {artist.city}
                  </div>
                )}
                {artist.reviews_count > 0 && (
                  <div className="flex items-center gap-1 text-yellow-500 dark:text-yellow-400 font-semibold">
                    <Star className="w-4 h-4 fill-current" />
                    <span>{artist.rating?.toFixed(1) || '0.0'}</span>
                    <span className="text-gray-600 dark:text-gray-400">({artist.reviews_count} {t('artistDetail.reviews')})</span>
                  </div>
                )}
              </div>

              {/* CTAs */}
              <div className="flex flex-row items-center gap-2 overflow-x-auto hide-scrollbar w-full sm:w-auto pt-2">
                <button
                  onClick={() => setShowBookingModal(true)}
                  className="flex-1 sm:flex-initial px-3.5 sm:px-6 py-2.5 sm:py-3.5 bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black text-xs sm:text-sm font-bold rounded-xl hover:opacity-90 transition-all flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-md"
                >
                  <Calendar className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span>{t('artistDetail.bookNow')}</span>
                </button>
                <button
                  onClick={() => setShowMessageModal(true)}
                  className="flex-1 sm:flex-initial px-3.5 sm:px-6 py-2.5 sm:py-3.5 bg-neutral-100 dark:bg-white/10 text-[#020b00] dark:text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-neutral-200 dark:hover:bg-white/20 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 border border-black/5 dark:border-white/5"
                >
                  <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span>{t('artistDetail.message')}</span>
                </button>
                <button
                  onClick={async () => {
                    if (!session?.access_token) {
                      toast.info(t('artistDetail.loginToFollow', 'Please sign in to follow artists'));
                      navigate('/login');
                      return;
                    }
                    if (!artist?.id) return;
                    setFollowLoading(true);
                    try {
                      const res = await fetch(`${API_BASE_URL}/social/artists/${artist.id}/follow`, {
                      method: isFollowing ? 'DELETE' : 'POST',
                      headers: { Authorization: `Bearer ${session.access_token}` }
                    });
                    if (res.ok) {
                      if (isFollowing) {
                        setIsFollowing(false);
                        setArtist(prev => prev ? { ...prev, followers_count: Math.max(0, (prev.followers_count || 0) - 1) } : prev);
                        toast.success(t('artistDetail.unfollowed'));
                        import('@/lib/analytics').then(({ Analytics }) => {
                          Analytics.trackEvent('profile_follow', 'social', { profile_type: 'artist', profile_id: artist.id, action: 'unfollow' });
                        });
                      } else {
                        setIsFollowing(true);
                        setArtist(prev => prev ? { ...prev, followers_count: (prev.followers_count || 0) + 1 } : prev);
                        toast.success(t('artistDetail.followed'));
                        trackActivity({
                          action_type: 'follow_artist',
                          entity_type: 'artist',
                          entity_id: artist.id,
                          city: (artist as any).city || (artist as any).city_id,
                          genres: [artist.genre, ...((artist as any).genre_tags || [])].filter(Boolean) as string[],
                        });
                        import('@/lib/analytics').then(({ Analytics }) => {
                          Analytics.trackEvent('profile_follow', 'social', { profile_type: 'artist', profile_id: artist.id, action: 'follow' });
                        });
                      }
                    } else {
                      const err = await res.json().catch(() => ({}));
                      toast.error(err.detail || t('artistDetail.followFailed'));
                    }
                    } catch {
                      toast.error(t('artistDetail.followFailed'));
                    } finally {
                      setFollowLoading(false);
                    }
                  }}
                  disabled={followLoading}
                  className={`flex-1 sm:flex-initial px-3.5 sm:px-6 py-2.5 sm:py-3.5 text-xs sm:text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                    isFollowing
                      ? 'bg-neutral-100 text-[#020b00] dark:bg-white/10 dark:text-white hover:bg-neutral-200 dark:hover:bg-white/20 border border-black/5 dark:border-white/5'
                      : 'bg-pink-500/10 text-pink-600 dark:bg-pink-500/20 dark:text-pink-400 hover:bg-pink-500/20'
                  } disabled:opacity-50`}
                >
                  <Heart className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${isFollowing ? 'fill-current' : ''}`} />
                  <span>{isFollowing ? t('artistDetail.following') : t('artistDetail.follow')}</span>
                </button>
                <button
                  onClick={async () => {
                    const handled = await triggerNativeShare({
                      type: 'artist',
                      id: artist.id,
                      slug: artist.slug || slugify(artist.stage_name),
                      title: artist.stage_name,
                      subtitle: (artist.artist_type || 'Artist').toUpperCase(),
                      image: artist.avatar_url || (artist as any).user?.avatar_url || (artist as any).press_kit_photo || (artist as any).cover_image,
                      location: artist.city,
                      description: artist.bio,
                      price: (artist as any).performance_fee ? `¥${(artist as any).performance_fee}` : ((artist as any).hourly_rate ? `¥${(artist as any).hourly_rate}` : undefined),
                      rating: artist.rating
                    });
                    if (!handled) setIsShareModalOpen(true);
                  }}
                  className="flex-1 sm:flex-initial px-3.5 sm:px-5 py-2.5 sm:py-3.5 bg-neutral-100 dark:bg-white/10 text-[#020b00] dark:text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-neutral-200 dark:hover:bg-white/20 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 border border-black/5 dark:border-white/5"
                >
                  <Share2 className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-[#020b00] dark:text-[#d3da0c]" />
                  <span>{t('common.share') || 'Share'}</span>
                </button>
                <SafetyActionsMenu
                  entityType="user"
                  entityId={artist.user_id || artist.id}
                  targetUserId={artist.user_id || artist.id}
                  targetName={artist.stage_name}
                  onBlocked={() => navigate('/artists')}
                  className="shrink-0"
                />
              </div>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-12 w-full min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8 min-w-0">
          {/* Left Column - Main Info */}
          <div className="lg:col-span-2 space-y-6 sm:space-y-8 min-w-0">
            {/* Tabs */}
            <div className="flex gap-1.5 sm:gap-2 border-b border-black/10 dark:border-white/10 pb-3 overflow-x-auto hide-scrollbar">
              {[
                { id: 'about', label: t('artistDetail.tabAbout', 'About') },
                { id: 'reviews', label: t('artistDetail.tabReviews', 'Reviews') },
                { id: 'gallery', label: t('artistDetail.tabGallery', 'Gallery') }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as 'about' | 'reviews' | 'gallery')}
                  className={`px-4 sm:px-6 py-2 text-xs sm:text-sm rounded-lg font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${activeTab === tab.id
                    ? 'bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black font-bold'
                    : 'text-gray-600 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* About Tab */}
            {activeTab === 'about' && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-8"
              >
                {/* Bio Section */}
                <div className="bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/5 rounded-2xl p-6 shadow-xs dark:shadow-none">
                  <h3 className="text-xl font-bold text-[#020b00] dark:text-white mb-4">{t('artistDetail.about')}</h3>
                  <p className="text-gray-700 dark:text-gray-300 leading-relaxed mb-6">
                    {artist.bio || t('artistDetail.noBio')}
                  </p>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {artist.years_experience > 0 && (
                      <div className="bg-neutral-50 dark:bg-white/5 border border-black/5 dark:border-white/5 rounded-xl p-4">
                        <Briefcase className="w-6 h-6 text-[#020b00] dark:text-[#d3da0c] mb-2" />
                        <p className="text-2xl font-bold text-[#020b00] dark:text-white">{artist.years_experience}+</p>
                        <p className="text-gray-600 dark:text-gray-400 text-sm">{t('artistDetail.yearsExperience')}</p>
                      </div>
                    )}
                    {artist.languages && (
                      <div className="bg-neutral-50 dark:bg-white/5 border border-black/5 dark:border-white/5 rounded-xl p-4">
                        <Globe className="w-6 h-6 text-[#020b00] dark:text-[#d3da0c] mb-2" />
                        <p className="text-2xl font-bold text-[#020b00] dark:text-white">{artist.languages.length}</p>
                        <p className="text-gray-600 dark:text-gray-400 text-sm">{t('artistDetail.languages')}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Booking Details */}
                <div className="bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/5 rounded-2xl p-6 shadow-xs dark:shadow-none">
                  <h3 className="text-xl font-bold text-[#020b00] dark:text-white mb-4">{t('artistDetail.bookingDetails')}</h3>
                  <div className="grid md:grid-cols-2 gap-4">
                    {artist.starting_price && (
                      <div className="flex items-center gap-3 p-4 bg-neutral-50 dark:bg-white/5 border border-black/5 dark:border-white/5 rounded-xl">
                        <DollarSign className="w-6 h-6 text-[#020b00] dark:text-[#d3da0c]" />
                        <div>
                          <p className="text-gray-600 dark:text-gray-400 text-sm">{t('artistDetail.startingPrice')}</p>
                          <p className="text-[#020b00] dark:text-white font-bold">¥{artist.starting_price.toLocaleString()}</p>
                        </div>
                      </div>
                    )}
                    {artist.performance_duration && (
                      <div className="flex items-center gap-3 p-4 bg-neutral-50 dark:bg-white/5 border border-black/5 dark:border-white/5 rounded-xl">
                        <Clock className="w-6 h-6 text-[#020b00] dark:text-[#d3da0c]" />
                        <div>
                          <p className="text-gray-600 dark:text-gray-400 text-sm">{t('artistDetail.performanceDuration')}</p>
                          <p className="text-[#020b00] dark:text-white font-bold">{artist.performance_duration}</p>
                        </div>
                      </div>
                    )}
                    {artist.event_types && (
                      <div className="flex items-center gap-3 p-4 bg-neutral-50 dark:bg-white/5 border border-black/5 dark:border-white/5 rounded-xl">
                        <Award className="w-6 h-6 text-[#020b00] dark:text-[#d3da0c]" />
                        <div>
                          <p className="text-gray-600 dark:text-gray-400 text-sm">{t('artistDetail.eventTypes')}</p>
                          <p className="text-[#020b00] dark:text-white font-bold">{artist.event_types.join(', ')}</p>
                        </div>
                      </div>
                    )}
                    <div className="flex items-center gap-3 p-4 bg-neutral-50 dark:bg-white/5 border border-black/5 dark:border-white/5 rounded-xl">
                      <MapPin className="w-6 h-6 text-[#020b00] dark:text-[#d3da0c]" />
                      <div>
                        <p className="text-gray-600 dark:text-gray-400 text-sm">{t('artistDetail.travel')}</p>
                        <p className="text-[#020b00] dark:text-white font-bold">
                          {artist.travel_availability || t('artistDetail.localOnly')}
                          {artist.travel_fee > 0 && ` (+¥${artist.travel_fee})`}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Social Media Icons */}
                {(artist.instagram || artist.twitter || artist.tiktok || artist.wechat_id || artist.website) && (
                  <div className="bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/5 rounded-2xl p-6 shadow-xs dark:shadow-none">
                    <h3 className="text-xl font-bold text-[#020b00] dark:text-white mb-4">{t('artistDetail.socialMedia') || 'Social Media'}</h3>
                    <div className="flex flex-wrap gap-3">
                      {artist.instagram && (
                        <a
                          href={artist.instagram.startsWith('http') ? artist.instagram : `https://instagram.com/${artist.instagram}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-12 h-12 flex items-center justify-center rounded-xl bg-gradient-to-r from-purple-500 via-pink-500 to-orange-500 text-white hover:opacity-90 transition-opacity"
                          title="Instagram"
                        >
                          <Instagram className="w-5 h-5" />
                        </a>
                      )}
                      {artist.twitter && (
                        <a
                          href={artist.twitter.startsWith('http') ? artist.twitter : `https://twitter.com/${artist.twitter}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-12 h-12 flex items-center justify-center rounded-xl bg-black border border-white/20 text-white hover:bg-neutral-800 transition-colors"
                          title="X / Twitter"
                        >
                          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                          </svg>
                        </a>
                      )}
                      {artist.tiktok && (
                        <a
                          href={artist.tiktok.startsWith('http') ? artist.tiktok : `https://tiktok.com/@${artist.tiktok}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-12 h-12 flex items-center justify-center rounded-xl bg-black border border-[#ff0050] text-[#ff0050] hover:bg-[#ff0050]/10 transition-colors"
                          title="TikTok"
                        >
                          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
                          </svg>
                        </a>
                      )}
                      {artist.wechat_id && (
                        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#07C160]/10 border border-[#07C160]/30 text-[#07C160]">
                          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 01.213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 00.167-.054l1.903-1.114a.864.864 0 01.717-.098 10.16 10.16 0 002.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM5.785 5.991c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 01-1.162 1.178A1.17 1.17 0 014.623 7.17c0-.651.52-1.18 1.162-1.18zm5.813 0c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 01-1.162 1.178 1.17 1.17 0 01-1.162-1.178c0-.651.52-1.18 1.162-1.18zm5.34 2.867c-1.797-.052-3.746.512-5.28 1.786-1.72 1.428-2.687 3.72-1.78 6.22.942 2.453 3.666 4.229 6.884 4.229.826 0 1.622-.12 2.361-.336a.722.722 0 01.598.082l1.584.926a.272.272 0 00.14.045c.134 0 .24-.111.24-.247 0-.06-.023-.12-.038-.177l-.327-1.233a.582.582 0 01-.023-.156.49.49 0 01.201-.398C23.024 18.48 24 16.82 24 14.98c0-3.21-2.931-5.837-7.062-6.122zM14.51 13.88a.94.94 0 01.939-.944c.519 0 .94.423.94.944a.94.94 0 01-.94.943.94.94 0 01-.94-.943zm4.963 0a.94.94 0 01.94-.944c.519 0 .939.423.939.944a.94.94 0 01-.94.943.94.94 0 01-.939-.943z" />
                          </svg>
                          <span className="text-sm font-medium">{artist.wechat_id}</span>
                        </div>
                      )}
                      {artist.website && (
                        <a
                          href={artist.website.startsWith('http') ? artist.website : `https://${artist.website}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-12 h-12 flex items-center justify-center rounded-xl bg-neutral-100 dark:bg-white/10 text-[#020b00] dark:text-white hover:bg-neutral-200 dark:hover:bg-white/20 transition-colors border border-black/5 dark:border-white/5"
                          title="Website"
                        >
                          <Globe className="w-5 h-5" />
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {artist.portfolio_media?.length ? (
                  <section className="bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/10 rounded-2xl p-5 lg:p-6">
                    <h3 className="text-xl font-bold text-[#020b00] dark:text-white mb-4">{artist.artist_type === 'Photographer' ? 'Photography Portfolio' : 'Featured Work'}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {artist.portfolio_media.map(item => <article key={item.id} className="rounded-xl overflow-hidden border border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-black/30">
                        {item.media_type === 'audio' ? <div className="p-4"><p className="font-semibold mb-3">{item.title}</p><audio controls preload="metadata" className="w-full" src={getMediaUrl(item.url)} /></div> : item.media_type === 'video' ? <div><video controls preload="metadata" className="w-full max-h-80 bg-black" src={getMediaUrl(item.url)} /><p className="p-3 font-semibold">{item.title}</p></div> : <a href={getMediaUrl(item.url)} target="_blank" rel="noopener noreferrer"><img loading="lazy" className="w-full h-64 object-cover" src={getMediaUrl(item.url)} alt={item.title} /><p className="p-3 font-semibold">{item.title}</p></a>}
                      </article>)}
                    </div>
                  </section>
                ) : null}

                {/* Streaming & Music Links */}
                {(artist.spotify_url || artist.apple_music_url || artist.soundcloud_url || artist.youtube_url || artist.audiomack_url || artist.hearthis_url || (artist.music_links && artist.music_links.length > 0)) && (
                  <div className="bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/5 rounded-2xl p-6 shadow-xs dark:shadow-none">
                    <h3 className="text-xl font-bold text-[#020b00] dark:text-white mb-4">{t('artistDetail.musicLinks') || 'Music & Streaming'}</h3>
                    <div className="flex flex-wrap gap-3">
                      {artist.spotify_url && (
                        <a
                          href={artist.spotify_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-12 h-12 flex items-center justify-center rounded-xl bg-[#1DB954] text-white hover:opacity-90 hover:scale-105 transition-all shadow-sm"
                          title="Spotify"
                        >
                          <SpotifyIcon className="w-6 h-6" />
                        </a>
                      )}
                      {artist.apple_music_url && (
                        <a
                          href={artist.apple_music_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-12 h-12 flex items-center justify-center rounded-xl bg-[#FA243C] text-white hover:opacity-90 hover:scale-105 transition-all shadow-sm"
                          title="Apple Music"
                        >
                          <AppleMusicIcon className="w-6 h-6" />
                        </a>
                      )}
                      {artist.soundcloud_url && (
                        <a
                          href={artist.soundcloud_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-12 h-12 flex items-center justify-center rounded-xl bg-[#FF5500] text-white hover:opacity-90 hover:scale-105 transition-all shadow-sm"
                          title="SoundCloud"
                        >
                          <SoundCloudIcon className="w-6 h-6" />
                        </a>
                      )}
                      {artist.youtube_url && (
                        <a
                          href={artist.youtube_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-12 h-12 flex items-center justify-center rounded-xl bg-[#FF0000] text-white hover:opacity-90 hover:scale-105 transition-all shadow-sm"
                          title="YouTube"
                        >
                          <YouTubeIcon className="w-6 h-6" />
                        </a>
                      )}
                      {artist.audiomack_url && (
                        <a
                          href={artist.audiomack_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-12 h-12 flex items-center justify-center rounded-xl bg-[#FFA200] text-white hover:opacity-90 hover:scale-105 transition-all shadow-sm"
                          title="Audiomack"
                        >
                          <AudiomackIcon className="w-6 h-6" />
                        </a>
                      )}
                      {artist.hearthis_url && (
                        <a
                          href={artist.hearthis_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-12 h-12 flex items-center justify-center rounded-xl bg-[#A11F24] text-white hover:opacity-90 hover:scale-105 transition-all shadow-sm"
                          title="HearThis.at"
                        >
                          <HearThisIcon className="w-6 h-6" />
                        </a>
                      )}
                      {artist.music_links?.map((link, idx) => {
                        const brand = getPlatformBrand(link.platform || link.url);
                        const icon = getPlatformIcon(link.platform || link.url, 'w-6 h-6');
                        return (
                          <a
                            key={idx}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`w-12 h-12 flex items-center justify-center rounded-xl ${brand.bg} text-white hover:opacity-90 hover:scale-105 transition-all shadow-sm`}
                            title={link.title || link.platform || brand.name}
                          >
                            {icon || <Music className="w-6 h-6" />}
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Music Preview */}
                <MusicPlayer tracks={tracks} />
              </motion.div>
            )}

            {/* Reviews Tab */}
            {activeTab === 'reviews' && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-6"
              >
                {/* Rating Summary */}
                <div className="bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/5 rounded-2xl p-6 shadow-xs dark:shadow-none">
                  <div className="flex items-center gap-8">
                    <div className="text-center">
                      <p className="text-5xl font-bold text-[#020b00] dark:text-white">{artist.rating?.toFixed(1) || '0.0'}</p>
                      <div className="flex items-center justify-center gap-1 text-yellow-500 dark:text-yellow-400 my-2">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-5 h-5 ${star <= Math.round(artist.rating || 0) ? 'fill-current' : ''}`}
                          />
                        ))}
                      </div>
                      <p className="text-gray-600 dark:text-gray-400 font-medium">{artist.reviews_count} {t('artistDetail.reviews')}</p>
                    </div>
                    <div className="flex-1 space-y-2">
                      {[5, 4, 3, 2, 1].map((rating) => {
                        const count = reviews.filter(r => r.rating === rating).length;
                        const percentage = artist.reviews_count > 0
                          ? (count / artist.reviews_count) * 100
                          : 0;
                        return (
                          <div key={rating} className="flex items-center gap-3">
                            <span className="text-gray-600 dark:text-gray-400 w-8 text-sm">{rating} {t('artistDetail.stars')}</span>
                            <div className="flex-1 h-2 bg-black/5 dark:bg-white/10 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#020b00] dark:bg-[#d3da0c] rounded-full"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                            <span className="text-gray-500 w-8 text-right text-sm">{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Write a Review */}
                {completedBookingWithArtist && !hasAlreadyReviewed && !showReviewForm && (
                  <div className="bg-neutral-50 dark:bg-[#0D160D] rounded-2xl p-6 border border-[#233818]/25 dark:border-[#D4E600]/30 shadow-xs dark:shadow-none">
                    <p className="text-[#020b00] dark:text-white font-medium mb-2">{t('artistDetail.leaveReview') || 'You booked this artist'}</p>
                    <p className="text-gray-600 dark:text-gray-400 text-sm mb-4">{t('artistDetail.shareExperience') || 'Share your experience by leaving a review.'}</p>
                    <button
                      onClick={() => setShowReviewForm(true)}
                      className="px-6 py-2.5 bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black text-sm font-bold rounded-lg hover:opacity-90 transition-all shadow-sm"
                    >
                      {t('artistDetail.writeReview') || 'Write a Review'}
                    </button>
                  </div>
                )}

                {showReviewForm && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white dark:bg-[#0D160D] rounded-2xl p-6 border border-black/10 dark:border-white/10 shadow-xs dark:shadow-none"
                  >
                    <h3 className="text-lg font-bold text-[#020b00] dark:text-white mb-4">{t('artistDetail.writeReview') || 'Write a Review'}</h3>
                    <div className="flex items-center gap-2 mb-4">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewForm({ ...reviewForm, rating: star })}
                          className="transition-transform hover:scale-110"
                        >
                          <Star
                            className={`w-8 h-8 ${
                              star <= reviewForm.rating
                                ? 'text-yellow-500 fill-yellow-500 dark:text-[#d3da0c] dark:fill-[#d3da0c]'
                                : 'text-gray-300 dark:text-gray-600'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    <textarea
                      value={reviewForm.comment}
                      onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                      placeholder={t('artistDetail.reviewPlaceholder') || 'Tell others about your experience...'}
                      className="w-full bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 rounded-xl px-4 py-3 mb-4 focus:outline-none focus:border-[#020b00] dark:focus:border-[#d3da0c] min-h-[100px] resize-none"
                    />
                    <div className="flex gap-3">
                      <button
                        onClick={handleSubmitReview}
                        disabled={isSubmittingReview}
                        className="px-6 py-2.5 bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black text-sm font-bold rounded-lg hover:opacity-90 transition-all disabled:opacity-50 flex items-center gap-2 shadow-sm"
                      >
                        {isSubmittingReview ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        {t('common.submit') || 'Submit'}
                      </button>
                      <button
                        onClick={() => { setShowReviewForm(false); setReviewForm({ rating: 5, comment: '' }); }}
                        className="px-6 py-2.5 bg-neutral-100 dark:bg-white/5 text-[#020b00] dark:text-white text-sm font-bold rounded-lg hover:bg-neutral-200 dark:hover:bg-white/10 transition-colors"
                      >
                        {t('common.cancel') || 'Cancel'}
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* Reviews List */}
                <div className="space-y-4">
                  {reviews.map((review) => (
                    <div key={review.id} className="bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/5 rounded-2xl p-6 shadow-xs dark:shadow-none">
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-full bg-[#d3da0c] flex items-center justify-center text-black font-bold">
                            {review.reviewer.first_name?.[0] || 'U'}
                          </div>
                          <div>
                            <p className="text-[#020b00] dark:text-white font-medium">
                              {review.reviewer.first_name} {review.reviewer.last_name}
                            </p>
                            <p className="text-gray-500 text-sm">{review.event_type}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-yellow-500 dark:text-yellow-400">
                          {[...Array(5)].map((_, i) => (
                            <Star
                              key={i}
                              className={`w-4 h-4 ${i < review.rating ? 'fill-current' : ''}`}
                            />
                          ))}
                        </div>
                      </div>
                      <p className="text-gray-700 dark:text-gray-300 mb-3">{review.comment}</p>
                      <div className="flex items-center gap-4">
                        {review.is_verified && (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-[#d3da0c] text-sm font-semibold">
                            <Check className="w-4 h-4" />
                            {t('artistDetail.verifiedBooking')}
                          </span>
                        )}
                        <span className="text-gray-500 text-sm">
                          {new Date(review.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Gallery Tab */}
            {activeTab === 'gallery' && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/5 rounded-2xl p-6 shadow-xs dark:shadow-none"
              >
                <h3 className="text-xl font-bold text-[#020b00] dark:text-white mb-4">{t('artistDetail.photoVideoGallery')}</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {tracks.filter(t => t.cover_image).map((track) => (
                    <div key={track.id} className="aspect-square rounded-xl overflow-hidden bg-neutral-100 dark:bg-white/5 border border-black/5 dark:border-white/5">
                      <img
                        src={track.cover_image}
                        alt={track.title}
                        className="w-full h-full object-cover hover:scale-110 transition-transform"
                      />
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </div>

          {/* Right Column - Sidebar */}
          <div className="space-y-6">
            {/* Availability Calendar */}
            <AvailabilityCalendar availability={availability} />

            {/* Quick Info Card */}
            <div className="bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/5 rounded-2xl p-6 shadow-xs dark:shadow-none">
              <h3 className="text-lg font-bold text-[#020b00] dark:text-white mb-4">{t('artistDetail.quickInfo')}</h3>
              <div className="space-y-4">
                {artist.languages && (
                  <div className="flex items-center gap-3">
                    <Globe className="w-5 h-5 text-[#020b00] dark:text-[#d3da0c]" />
                    <div>
                      <p className="text-gray-600 dark:text-gray-400 text-sm">{t('artistDetail.languages')}</p>
                      <p className="text-[#020b00] dark:text-white font-medium">{artist.languages.join(', ')}</p>
                    </div>
                  </div>
                )}
                {artist.equipment_provided && (
                  <div className="flex items-center gap-3">
                    <Volume2 className="w-5 h-5 text-[#020b00] dark:text-[#d3da0c]" />
                    <div>
                      <p className="text-gray-600 dark:text-gray-400 text-sm">{t('artistDetail.equipment')}</p>
                      <p className="text-[#020b00] dark:text-white font-medium">{artist.equipment_provided.join(', ')}</p>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-[#020b00] dark:text-[#d3da0c]" />
                  <div>
                    <p className="text-gray-600 dark:text-gray-400 text-sm">{t('artistDetail.responseTime')}</p>
                    <p className="text-[#020b00] dark:text-white font-medium">{t('artistDetail.responseTimeValue', 'Usually within 2 hours')}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Book Now Card */}
            <div className="bg-gradient-to-br from-[#d3da0c]/10 to-[#d3da0c]/5 dark:from-[#d3da0c]/20 dark:to-[#d3da0c]/5 rounded-2xl p-6 border border-[#233818]/25 dark:border-[#D4E600]/30 shadow-xs dark:shadow-none">
              <p className="text-gray-700 dark:text-gray-300 mb-4 font-medium">{t('artistDetail.readyToBook')}</p>
              <button
                onClick={() => setShowBookingModal(true)}
                className="w-full py-3 bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black font-bold rounded-xl hover:opacity-90 transition-all shadow-sm"
              >{t('artistDetail.bookNow')}</button>
            </div>
          </div>
        </div>
      </div>

      {/* Booking Modal */}
      {showBookingModal && (
        <BookingModal
          artist={artist}
          isOpen={showBookingModal}
          onClose={() => setShowBookingModal(false)}
        />
      )}

      {/* Message Modal */}
      {showMessageModal && (
        <MessageModal
          recipientId={artist.user_id || artist.id}
          recipientName={artist.stage_name}
          isOpen={showMessageModal}
          onClose={() => setShowMessageModal(false)}
        />
      )}

      {/* Universal Share Modal */}
      {isShareModalOpen && artist && (
        <UniversalShareModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          item={{
            type: 'artist',
            id: artist.id,
            slug: artist.slug || slugify(artist.stage_name),
            title: artist.stage_name,
            subtitle: (artist.artist_type || 'Artist').toUpperCase(),
            image: artist.avatar_url || (artist as any).user?.avatar_url || (artist as any).press_kit_photo || (artist as any).cover_image,
            location: artist.city,
            description: artist.bio,
            price: (artist as any).performance_fee ? `¥${(artist as any).performance_fee}` : ((artist as any).hourly_rate ? `¥${(artist as any).hourly_rate}` : undefined),
            rating: artist.rating
          }}
        />
      )}

      {/* Mobile Sticky Booking & Deposit Bar (MobileBottomNav hides on /artists/:id) */}
      <div
        className="md:hidden fixed left-0 right-0 z-[35] bg-white/95 dark:bg-[#0b130b]/95 backdrop-blur-md border-t border-black/10 dark:border-white/10 px-4 pt-3 flex items-center justify-between gap-3 shadow-lg transition-[bottom] duration-200"
        style={{
          bottom: 'var(--keyboard-offset, 0px)',
          paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <div>
          <p className="text-[0.625rem] uppercase tracking-wider text-gray-500 font-bold">{t('artistDetail.startsFrom') || 'Starts from'}</p>
          <p className="text-base font-black text-[#020b00] dark:text-[#d3da0c]">
            {artist.starting_price ? `¥${artist.starting_price}` : 'Inquire'}
            {artist.starting_price && <span className="text-[0.6875rem] text-gray-500 font-normal"> / event</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowMessageModal(true)}
            className="p-2.5 rounded-xl border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white bg-neutral-100 dark:bg-white/5 active:scale-95 transition-transform"
            title="Message"
          >
            <MessageSquare className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowBookingModal(true)}
            className="px-4 py-2.5 bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black font-black text-xs rounded-xl shadow-md flex items-center gap-1.5 active:scale-95 transition-transform"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Book / Pay Deposit</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ArtistDetail;
