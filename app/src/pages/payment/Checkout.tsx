import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import MobileQrPayment from '@/components/MobileQrPayment';
import {
  ArrowLeft, Check, Upload, X, Loader2, QrCode, Calendar, MapPin, Coins, AlertCircle
} from 'lucide-react';
import { useEventStore } from '@/store/eventStore';
import { useAuthStore } from '@/store/authStore';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/config/api';

const Checkout = () => {
  const { t, i18n } = useTranslation();
  const { eventId } = useParams<{ eventId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { events, currentEvent, fetchEventById, isLoading: isEventLoading } = useEventStore();
  const { profile, isAuthenticated } = useAuthStore();

  const [step, setStep] = useState<'qr' | 'form' | 'success'>('qr');
  const [payerName, setPayerName] = useState('');
  const [payerNotes, setPayerNotes] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [screenshotPreviewUrl, setScreenshotPreviewUrl] = useState<string | null>(null);
  const [screenshotError, setScreenshotError] = useState(false);
  const [paymentReference, setPaymentReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [orderResult, setOrderResult] = useState<{ order_id: number; status: string; message?: string } | null>(null);
  const [usePointsDiscount, setUsePointsDiscount] = useState(false);
  const userPointsBalance = Number((profile as { points_balance?: number } | null)?.points_balance || 0);

  useEffect(() => {
    if (eventId && !events.find(e => String(e.id) === eventId) && String(currentEvent?.id) !== eventId) {
      fetchEventById(eventId);
    }
  }, [eventId, events, currentEvent, fetchEventById]);

  useEffect(() => {
    if (!screenshot) {
      setScreenshotPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(screenshot);
    setScreenshotPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [screenshot]);

  const event = events.find(e => String(e.id) === eventId) || (String(currentEvent?.id) === eventId ? currentEvent : undefined);
  const ticketCount = (location.state as { ticketCount?: number })?.ticketCount || 1;

  if (!eventId) {
    return (
      <div className="min-h-dvh w-full max-w-full min-w-0 overflow-x-clip bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white pt-20 flex items-center justify-center">
        <p className="text-red-600 dark:text-red-400">{t('payment.checkout.missingEventId')}</p>
      </div>
    );
  }

  if (isEventLoading) {
    return (
      <div className="min-h-dvh w-full max-w-full min-w-0 overflow-x-clip bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white pt-20 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#233818] dark:border-[#d3da0c] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-dvh w-full max-w-full min-w-0 overflow-x-clip bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white pt-20 flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-gray-600 dark:text-gray-400 mb-4">{t('payment.eventNotFound')}</p>
          <button
            onClick={() => navigate('/events')}
            className="px-4 py-2 bg-[#d3da0c] text-black rounded-lg font-medium"
          >{t('payment.browseEvents')}</button>
        </div>
      </div>
    );
  }

  const hasQrPayment = event.wechat_qr_url || event.alipay_qr_url || event.ticket_price !== undefined && event.ticket_price !== null;
  const ticketTier = event.ticket_tiers?.find(t => String(t.id) === String((location.state as { tierId?: string | number })?.tierId)) || event.ticket_tiers?.[0];
  const ticketPrice = hasQrPayment ? (event.ticket_price || 0) : (ticketTier?.price || 0);
  const subtotalAmount = ticketPrice * ticketCount;
  const redeemablePoints = userPointsBalance >= 500 && subtotalAmount >= 100 ? 500 : userPointsBalance >= 200 && subtotalAmount >= 40 ? 200 : 0;
  const pointsDiscountAmount = usePointsDiscount && redeemablePoints > 0 ? Math.floor(redeemablePoints / 10) : 0;
  const totalAmount = Math.max(0, subtotalAmount - pointsDiscountAmount);

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!screenshot || !payerName.trim() || !paymentReference.trim()) {
      if (!screenshot) {
        setScreenshotError(true);
      }
      if (!screenshot || !payerName.trim()) {
        toast.error(t('payment.checkout.uploadScreenshotAndName'));
      }
      if (!paymentReference.trim()) {
        toast.error(t('eventDetail.paymentReferenceRequired'));
      }
      return;
    }
    setScreenshotError(false);
    if (!isAuthenticated || !profile) {
      toast.error(t('payment.checkout.pleaseSignIn'));
      navigate('/login', { state: { from: `/checkout/${eventId}` } });
      return;
    }

    const token = localStorage.getItem('auth-token') || localStorage.getItem('token');
    if (!token) {
      navigate('/login', { state: { from: `/checkout/${eventId}` } });
      return;
    }

    setSubmitting(true);
    const formData = new FormData();
    formData.append('event_id', String(event.id));
    formData.append('payment_screenshot', screenshot);
    formData.append('payer_name', payerName);
    formData.append('quantity', String(ticketCount));
    formData.append('payment_amount', String(totalAmount));
    if ((location.state as { tierId?: string | number })?.tierId) {
      formData.append('ticket_tier_id', String((location.state as { tierId?: string | number }).tierId));
    }
    if (payerNotes) formData.append('payer_notes', payerNotes);
    formData.append('payment_reference', paymentReference.trim());

    try {
      const res = await fetch(`${API_BASE_URL}/tickets/order`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (res.ok) {
        if (usePointsDiscount && redeemablePoints > 0) {
          try {
            await fetch(`${API_BASE_URL}/points/redeem`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                points_cost: redeemablePoints,
                reward_title: `Ticket Discount (¥${pointsDiscountAmount} off ${event.title})`,
              }),
            });
          } catch {
            // Non-blocking points deduction
          }
        }
        toast.success(
          data.auto_approved
            ? t('eventDetail.orderAutoApproved')
            : t('payment.checkout.orderSubmittedToast', 'Order submitted. Awaiting approval.')
        );
        setOrderResult(data);
        setStep('success');
      } else {
        toast.error(data.detail || t('payment.checkout.submitFailed', 'Failed to submit order'));
      }
    } catch {
      toast.error(t('payment.checkout.submitFailed', 'Failed to submit order'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full max-w-full min-w-0 overflow-x-clip pt-20 pb-24 bg-neutral-50 dark:bg-[#020b00] text-[#020b00] dark:text-white">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="py-6">
          <button
            onClick={() => { if (window.history.length > 1) navigate(-1); else navigate('/'); }}
            className="inline-flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            {t('payment.backLabel')}
          </button>
        </div>

        {/* Event Summary */}
        <div className="glass rounded-2xl p-6 mb-6">
          <div className="flex gap-4">
            <img
              src={event.flyer_image || '/event_placeholder.jpg'}
              alt={event.title}
              className="w-24 h-24 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-[#020b00] dark:text-white break-words">{event.title}</h1>
              <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm mt-1">
                <Calendar className="w-4 h-4 text-[#233818] dark:text-[#d3da0c] shrink-0" />
                {new Date(event.start_date).toLocaleDateString()}
              </div>
              <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm mt-1">
                <MapPin className="w-4 h-4 text-[#233818] dark:text-[#d3da0c] shrink-0" />
                {event.city}
              </div>
            </div>
          </div>
        </div>

        {step === 'qr' && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass rounded-2xl p-6 sm:p-8"
          >
            <div className="text-center mb-8">
              <h2 className="text-2xl font-display text-[#020b00] dark:text-white mb-2">
                {t('payment.completeLabel')} <span className="text-[#233818] dark:text-[#d3da0c]">{t('payment.paymentLabel')}</span>
              </h2>
              <p className="text-gray-600 dark:text-gray-400">
                {t('payment.checkout.scanQrSubtitle', 'Scan the QR code and complete your payment')}
              </p>
            </div>

            <div className="bg-black/[0.03] dark:bg-white/5 border border-black/8 dark:border-white/5 rounded-xl p-6 mb-8">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 rounded-full bg-[#d3da0c]/20 flex items-center justify-center shrink-0">
                  <QrCode className="w-6 h-6 text-[#233818] dark:text-[#d3da0c]" />
                </div>
                <div>
                  <h3 className="text-[#020b00] dark:text-white font-bold">
                    {t('payment.checkout.manualPaymentTitle', 'Manual Payment')}
                  </h3>
                  <p className="text-gray-600 dark:text-gray-400 text-sm">
                    {t('payment.checkout.manualPaymentMethods', 'WeChat Pay or Alipay')}
                  </p>
                </div>
              </div>
              <ul className="text-gray-600 dark:text-gray-400 text-sm space-y-2">
                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" /> {t('payment.checkout.stepScan', 'Scan QR code with your phone')}</li>
                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" /> {t('payment.checkout.stepTransfer', 'Complete the transfer & save a screenshot')}</li>
                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" /> {t('payment.checkout.stepUpload', 'Upload screenshot for verification')}</li>
              </ul>
              {!i18n.language?.startsWith('zh') && (
                <p className="text-xs font-medium text-amber-700 dark:text-amber-300 mt-3 pt-2.5 border-t border-black/10 dark:border-white/10">
                  重要提示：付款后请务必截图保存，平台暂不支持自动核验，需在下一步上传付款截图以便主办方出票。
                </p>
              )}
            </div>

            {/* Sound It Points Redemption Toggle */}
            {isAuthenticated && (
              <div className="mb-5 p-4 rounded-2xl bg-[#d3da0c]/10 dark:bg-[#0d140a] border border-[#233818]/25 dark:border-[#d3da0c]/25 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#d3da0c]/20 dark:bg-[#d3da0c]/15 flex items-center justify-center text-[#233818] dark:text-[#d3da0c] shrink-0">
                    <Coins className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#020b00] dark:text-white flex items-center gap-2 flex-wrap">
                      <span>{t('payment.checkout.usePointsTitle', 'Use Sound It Points')}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#d3da0c]/20 dark:bg-[#d3da0c]/15 text-[#233818] dark:text-[#d3da0c] text-[0.6875rem] font-extrabold">
                        {userPointsBalance.toLocaleString()} {t('payment.checkout.ptsUnit', 'pts')}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                      {redeemablePoints > 0
                        ? t('payment.checkout.redeemDesc', 'Redeem {{points}} pts for ¥{{discount}} off this ticket', {
                            points: redeemablePoints,
                            discount: Math.floor(redeemablePoints / 10),
                          })
                        : t('payment.checkout.earnPointsHint', 'Earn 200+ pts to unlock instant ticket discounts')}
                    </p>
                  </div>
                </div>
                {redeemablePoints > 0 ? (
                  <button
                    type="button"
                    onClick={() => setUsePointsDiscount(!usePointsDiscount)}
                    className={`px-3.5 py-2 rounded-full text-xs font-extrabold transition-all shrink-0 ${
                      usePointsDiscount
                        ? 'bg-[#d3da0c] text-black shadow-md'
                        : 'bg-black/10 dark:bg-white/10 text-[#020b00] dark:text-white hover:bg-black/15 dark:hover:bg-white/15'
                    }`}
                  >
                    {usePointsDiscount ? t('payment.checkout.applied', 'Applied') : t('payment.checkout.apply', 'Apply')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate('/points')}
                    className="px-3 py-1.5 rounded-full bg-black/5 dark:bg-white/5 text-[#233818] dark:text-[#d3da0c] text-xs font-bold border border-[#233818]/25 dark:border-[#d3da0c]/25 shrink-0"
                  >
                    {t('payment.checkout.earnPoints', 'Earn Points')}
                  </button>
                )}
              </div>
            )}

            {pointsDiscountAmount > 0 && (
              <div className="flex justify-between items-center mb-2 text-sm">
                <span className="text-gray-600 dark:text-gray-400">
                  {t('payment.checkout.pointsDiscount', 'Points Discount ({{points}} pts)', { points: redeemablePoints })}
                </span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">-¥{pointsDiscountAmount}</span>
              </div>
            )}

            <div className="flex justify-between items-center mb-6">
              <span className="text-gray-600 dark:text-gray-400">{t('payment.checkout.amountToPay', 'Amount to Pay')}</span>
              <span className="text-2xl font-bold text-[#233818] dark:text-[#d3da0c]">¥{totalAmount}</span>
            </div>
            {ticketTier && !hasQrPayment && (
              <div className="flex justify-between items-center mb-6">
                <span className="text-gray-600 dark:text-gray-400">{t('payment.checkout.ticketsLabel', 'Tickets')}</span>
                <span className="text-[#020b00] dark:text-white">{ticketCount}x {ticketTier.name}</span>
              </div>
            )}

            {/* QR Codes */}
            <div className="mb-6">
              <MobileQrPayment amount={totalAmount} />
            </div>

            <button
              onClick={() => setStep('form')}
              className="w-full py-4 bg-[#d3da0c] text-black font-bold rounded-xl hover:bg-[#bbc10b] transition-colors"
            >
              {t('payment.checkout.iHavePaid', 'I Have Paid')}
            </button>
          </motion.div>
        )}

        {step === 'form' && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass rounded-2xl p-6 sm:p-8"
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-semibold text-[#020b00] dark:text-white">
                {t('payment.checkout.confirmPayment', 'Confirm Payment')}
              </h3>
              <button onClick={() => setStep('qr')} className="p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-lg">
                <X className="w-5 h-5 text-[#020b00] dark:text-white" />
              </button>
            </div>
            <form onSubmit={handleOrderSubmit} className="space-y-4">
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
              <div>
                <label className="text-gray-700 dark:text-white/80 text-sm block mb-2 font-semibold">
                  {t('payment.checkout.screenshotLabel', 'Payment Screenshot *')}
                </label>
                <label
                  className={`flex flex-col items-center justify-center w-full min-h-[8.5rem] p-3 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${
                    screenshotError && !screenshot
                      ? 'border-red-500 bg-red-500/5'
                      : screenshot
                      ? 'border-emerald-500/60 bg-emerald-500/5'
                      : 'border-black/20 dark:border-white/20 hover:border-[#233818]/50 dark:hover:border-[#d3da0c]/50'
                  }`}
                >
                  {screenshot && screenshotPreviewUrl ? (
                    <div className="flex flex-col items-center gap-2 text-center">
                      <img
                        src={screenshotPreviewUrl}
                        alt={t('payment.checkout.screenshotLabel', 'Payment Screenshot')}
                        className="h-24 w-auto max-w-full rounded-lg object-contain border border-black/10 dark:border-white/10"
                      />
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <Check className="w-3.5 h-3.5" />
                        {screenshot.name} ({t('eventDetail.tapToChangeScreenshot', 'Tap to change')})
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-3 text-center">
                      <Upload className={`w-8 h-8 mb-2 ${screenshotError ? 'text-red-500' : 'text-gray-500 dark:text-white/50'}`} />
                      <p className="text-sm font-medium text-gray-700 dark:text-white/80">
                        {t('payment.checkout.uploadScreenshotPrompt', 'Click to upload screenshot')}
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
              </div>
              <div>
                <label className="text-gray-700 dark:text-white/60 text-sm block mb-2">
                  {t('payment.checkout.yourNameLabel', 'Your Name *')}
                </label>
                <input
                  type="text"
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  className="w-full bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 text-[#020b00] dark:text-white placeholder-gray-500 focus:border-[#d3da0c] outline-none"
                  placeholder={t('payment.checkout.yourNamePlaceholder', 'Enter your name')}
                  required
                />
              </div>
              <div>
                <label className="text-gray-700 dark:text-white/60 text-sm block mb-2">{t('eventDetail.paymentReference')} *</label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  className="w-full bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 text-[#020b00] dark:text-white placeholder-gray-500 focus:border-[#d3da0c] outline-none"
                  placeholder={t('eventDetail.enterPaymentReference')}
                  required
                />
              </div>
              <div>
                <label className="text-gray-700 dark:text-white/60 text-sm block mb-2">
                  {t('payment.checkout.notesLabel', 'Notes (optional)')}
                </label>
                <textarea
                  value={payerNotes}
                  onChange={(e) => setPayerNotes(e.target.value)}
                  className="w-full bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 text-[#020b00] dark:text-white placeholder-gray-500 focus:border-[#d3da0c] outline-none"
                  placeholder={t('payment.checkout.notesPlaceholder', 'Any notes for the organizer')}
                  rows={3}
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#d3da0c] text-black py-4 rounded-xl font-semibold hover:bg-[#bbc10b] transition-colors disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : t('payment.checkout.submitOrder', 'Submit Order')}
              </button>
            </form>
          </motion.div>
        )}

        {step === 'success' && orderResult && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="glass rounded-2xl p-8 text-center"
          >
            <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-green-500/20 flex items-center justify-center">
              <Check className="w-10 h-10 text-green-600 dark:text-green-500" />
            </div>
            <h2 className="text-2xl font-display text-[#020b00] dark:text-white mb-2">
              {orderResult?.status === 'approved'
                ? t('payment.checkout.orderApproved', 'Order Approved!')
                : orderResult?.status === 'rejected'
                  ? t('payment.checkout.orderRejected', 'Order Rejected')
                  : t('payment.checkout.orderSubmitted', 'Order Submitted')}
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              {orderResult?.status === 'approved'
                ? t('payment.checkout.orderApprovedDesc', 'Your ticket has been approved. Check your tickets page for your QR code.')
                : orderResult?.status === 'rejected'
                  ? (orderResult?.message || t('payment.checkout.orderRejectedDesc', 'Your ticket order was rejected. Please contact the organizer for more information.'))
                  : t('payment.checkout.orderPendingDesc', 'Your ticket request is pending organizer approval. You will receive a notification once approved.')}
            </p>
            <div className="flex flex-wrap gap-4 justify-center">
              <button
                onClick={() => navigate('/tickets')}
                className="px-6 py-3 bg-[#d3da0c] text-black font-bold rounded-xl hover:bg-[#bbc10b] transition-colors"
              >
                {t('payment.viewMyTickets')}
              </button>
              <button
                onClick={() => navigate('/events')}
                className="px-6 py-3 bg-black/5 dark:bg-white/10 text-[#020b00] dark:text-white font-bold rounded-xl hover:bg-black/10 dark:hover:bg-white/20 transition-colors"
              >
                {t('payment.browseEvents')}
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default Checkout;
