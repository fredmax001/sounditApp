import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Smartphone, QrCode, Monitor, Check, Download, ExternalLink, AlertTriangle, Loader2 } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { toast } from 'sonner';
import { getMediaUrl } from '@/lib/appUrl';
import { saveQrCodeToDevice } from '@/lib/downloadImage';

interface MobileQrPaymentProps {
  amount?: number | null;
  reference?: string | null;
  wechatQrUrl?: string | null;
  alipayQrUrl?: string | null;
  wechatPayUrl?: string | null;
  alipayPayUrl?: string | null;
  yoopayLink?: string | null;
  yoopayQrUrl?: string | null;
  paymentInstructions?: string | null;
  hideYoopay?: boolean;
  /** Render redundant standalone amount/reference boxes below (hidden in compact modals whose header shows ¥amount) */
  showAmountSummary?: boolean;
  /** External tab control when rendered under an external Payment Methods selector */
  controlledMethod?: 'wechat' | 'alipay';
  hideMethodToggle?: boolean;
  /** Fired when the buyer taps a deep-link button to leave for Alipay/WeChat/Yoopay */
  onDeepLinkTap?: (method: 'alipay' | 'wechat' | 'yoopay') => void;
}

const YOOPAY_MOBILE_LINK = 'https://yoopay.cn/tc/603316601';
const YOOPAY_QR_PATH = '/yoopay_qr.jpg';

const WeChatBrandIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M9.5 4C5.36 4 2 6.82 2 10.3c0 1.98 1.09 3.74 2.8 4.9l-.7 2.1 2.45-1.23c.91.26 1.9.4 2.95.4.3 0 .6-.02.89-.05-.21-.58-.32-1.2-.32-1.85 0-3.22 3.01-5.83 6.72-5.83.28 0 .56.02.83.05C16.84 5.98 13.48 4 9.5 4zm-2.6 4.9a.95.95 0 1 1 0-1.9.95.95 0 0 1 0 1.9zm5.1 0a.95.95 0 1 1 0-1.9.95.95 0 0 1 0 1.9z" />
    <path d="M16.79 10.1c-3.15 0-5.71 2.19-5.71 4.9 0 2.71 2.56 4.9 5.71 4.9.69 0 1.35-.11 1.97-.3l1.86.94-.52-1.58c1.19-.89 1.94-2.22 1.94-3.71 0-2.71-2.35-5.15-5.25-5.15zm-1.84 3.92a.76.76 0 1 1 0-1.52.76.76 0 0 1 0 1.52zm3.74 0a.76.76 0 1 1 0-1.52.76.76 0 0 1 0 1.52z" />
  </svg>
);

const AlipayBrandIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M19.5 3h-15A1.5 1.5 0 0 0 3 4.5v15A1.5 1.5 0 0 0 4.5 21h15a1.5 1.5 0 0 0 1.5-1.5v-15A1.5 1.5 0 0 0 19.5 3zm-1.6 13.68c-1.88-.68-3.68-1.42-4.63-1.85a10.2 10.2 0 0 1-4.88 2.45c-2.25 0-3.44-1.26-3.44-2.64 0-1.53 1.4-2.67 3.74-2.67 1.15 0 2.34.33 3.49.8.41-.82.73-1.72.93-2.64H7.6V9.1h3.58V7.66H6.7V6.64h4.48V5.1h1.5v1.54h4.52v1.02h-4.52V9.1h3.62v1.03h-1.63a11.3 11.3 0 0 1-1.15 3.1c1.38.62 3.16 1.37 4.78 1.9l-.4 1.55z" />
  </svg>
);

const MobileQrPayment = ({
  amount,
  reference,
  wechatQrUrl,
  alipayQrUrl,
  wechatPayUrl,
  alipayPayUrl,
  yoopayLink,
  yoopayQrUrl: customYoopayQrUrl,
  paymentInstructions,
  hideYoopay = false,
  showAmountSummary = true,
  controlledMethod,
  hideMethodToggle = false,
  onDeepLinkTap,
}: MobileQrPaymentProps) => {
  const { t } = useTranslation();
  const [isMobile, setIsMobile] = useState<boolean>(true);
  const [internalTab, setInternalTab] = useState<'wechat' | 'alipay'>(() => (wechatQrUrl ? 'wechat' : 'alipay'));
  const activeTab = controlledMethod ?? internalTab;
  const setActiveTab = setInternalTab;
  const [showHelpTips, setShowHelpTips] = useState(false);
  const [savingQr, setSavingQr] = useState(false);
  const qrImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768 || Capacitor.isNativePlatform());
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    setShowHelpTips(false);
  }, [activeTab]);

  // Keep selected tab synced with available QR codes
  useEffect(() => {
    if (activeTab === 'wechat' && !wechatQrUrl && alipayQrUrl) {
      setActiveTab('alipay');
    } else if (activeTab === 'alipay' && !alipayQrUrl && wechatQrUrl) {
      setActiveTab('wechat');
    }
  }, [activeTab, wechatQrUrl, alipayQrUrl]);

  const isWechatWebview = /micromessenger/i.test(navigator.userAgent);

  // Use provided Yoopay link/QR or canonical Sound It Yoopay defaults
  const resolvedYoopayLink = yoopayLink || YOOPAY_MOBILE_LINK;
  const yoopayQrUrl = getMediaUrl(customYoopayQrUrl || YOOPAY_QR_PATH);
  const hasOrganizerQr = !!wechatQrUrl || !!alipayQrUrl;

  const handleOpenYoopay = async (e?: React.MouseEvent) => {
    onDeepLinkTap?.('yoopay');
    if (Capacitor.isNativePlatform()) {
      e?.preventDefault();
      try {
        await Browser.open({ url: resolvedYoopayLink });
      } catch {
        window.open(resolvedYoopayLink, '_blank', 'noopener,noreferrer');
      }
    }
  };

  const previewInWechat = (absUrl: string) => {
    try {
      const bridge = (window as any).WeixinJSBridge;
      if (bridge && typeof bridge.invoke === 'function') {
        bridge.invoke('imagePreview', { current: absUrl, urls: [absUrl] });
        return true;
      }
    } catch {
      /* ignore */
    }
    return false;
  };

  const handleSaveQR = async (rawUrl: string) => {
    if (!rawUrl || savingQr) return;
    setSavingQr(true);
    onDeepLinkTap?.(activeTab);

    try {
      const outcome = await saveQrCodeToDevice(getMediaUrl(rawUrl), {
        filename: 'soundit-payment-qr.png',
        imgElement: qrImgRef.current,
        quietZonePx: 24,
        title: 'Sound It Payment QR',
      });
      if (outcome === 'wechat') {
        toast.info(t('payment.wechatLongPressSaveHint', 'Long-press the QR code to scan or save'));
      } else if (outcome === 'native') {
        toast.success(t('payment.qrSavedToPhotos', 'QR code saved to Photos'));
      } else if (outcome === 'share' || outcome === 'download') {
        toast.success(t('payment.qrCodeSaved', 'QR code saved'));
      }
    } catch (err: any) {
      if (String(err?.message || '') === 'PERMISSION_DENIED') {
        toast.error(
          t('payment.photosPermissionDenied', 'Please enable Photos permission in Settings to save the QR code.')
        );
      } else {
        toast.error(
          t('payment.qrSaveFailed', 'Could not save automatically — long-press the QR code or take a screenshot.')
        );
      }
    } finally {
      setSavingQr(false);
    }
  };

  // Organizer WeChat / Alipay QR Flow
  if (hasOrganizerQr) {
    const currentQrUrl = activeTab === 'wechat' ? wechatQrUrl : alipayQrUrl;
    const hasCurrent = !!currentQrUrl;
    const hasOther = activeTab === 'wechat' ? !!alipayQrUrl : !!wechatQrUrl;
    const otherTab = activeTab === 'wechat' ? 'alipay' : 'wechat';
    const providerShort =
      activeTab === 'wechat'
        ? t('payment.wechatAppShort', 'WeChat')
        : t('payment.alipayAppShort', 'Alipay');

    const wechatDeepLink = wechatPayUrl && wechatPayUrl.startsWith('weixin://') ? wechatPayUrl : 'weixin://';
    const alipayScheme = alipayPayUrl
      ? `alipayqr://platformapi/startapp?saId=10000007&qrcode=${encodeURIComponent(alipayPayUrl)}`
      : 'alipays://platformapi/startapp?saId=10000007';
    const alipayRenderUrl = alipayPayUrl
      ? `https://render.alipay.com/p/s/i?scheme=${encodeURIComponent(alipayScheme)}`
      : null;

    return (
      <div className="space-y-2 sm:space-y-2.5">
        {/* Optional organizer note */}
        {paymentInstructions && (
          <div className="bg-[#EBF0DC] dark:bg-[#142014] border border-[#060D06]/10 dark:border-[#D4E600]/[0.18] rounded-[10px] sm:rounded-[12px] px-2.5 py-1.5 text-center">
            <p className="text-[#233818] dark:text-[#D4DDD4] text-[11px] sm:text-[12px] leading-snug">{paymentInstructions}</p>
          </div>
        )}

        {/* Segmented Payment Toggle */}
        {!hideMethodToggle && wechatQrUrl && alipayQrUrl && (
          <div className="w-full p-1 rounded-[10px] sm:rounded-[12px] bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('wechat')}
              className={`py-1.5 sm:py-2 px-2.5 sm:px-3 rounded-[8px] sm:rounded-[9px] text-[12px] sm:text-[13px] flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                activeTab === 'wechat'
                  ? 'bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] font-bold shadow-sm'
                  : 'bg-transparent text-[#4A554A] dark:text-[#9AA89A] hover:text-[#060D06] dark:hover:text-white font-medium'
              }`}
            >
              <WeChatBrandIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>{t('payment.wechatPay', 'WeChat Pay')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('alipay')}
              className={`py-1.5 sm:py-2 px-2.5 sm:px-3 rounded-[8px] sm:rounded-[9px] text-[12px] sm:text-[13px] flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                activeTab === 'alipay'
                  ? 'bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] font-bold shadow-sm'
                  : 'bg-transparent text-[#4A554A] dark:text-[#9AA89A] hover:text-[#060D06] dark:hover:text-white font-medium'
              }`}
            >
              <AlipayBrandIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>{t('payment.alipay', 'Alipay')}</span>
            </button>
          </div>
        )}

        {/* Compact Crisp White QR Card */}
        {hasCurrent ? (
          <>
            <div className="w-[170px] sm:w-[196px] mx-auto p-2.5 sm:p-3 rounded-[14px] sm:rounded-[18px] bg-white shadow-sm border border-black/10 dark:border-transparent flex flex-col items-center">
              <img
                ref={qrImgRef}
                src={getMediaUrl(currentQrUrl)}
                alt={activeTab === 'wechat' ? t('payment.wechatPay', 'WeChat Pay') : t('payment.alipay', 'Alipay')}
                className="w-[120px] h-[120px] sm:w-[140px] sm:h-[140px] object-contain rounded-lg select-none"
                decoding="async"
                onClick={() => {
                  if (isWechatWebview) {
                    previewInWechat(getMediaUrl(currentQrUrl));
                  }
                }}
              />
              <div
                className={`mt-1.5 sm:mt-2 px-2.5 py-0.5 sm:py-1 rounded-full inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-semibold whitespace-nowrap ${
                  activeTab === 'wechat'
                    ? 'bg-[#07C160]/12 text-[#059648]'
                    : 'bg-[#1677FF]/12 text-[#1677FF]'
                }`}
              >
                {activeTab === 'wechat' ? (
                  <WeChatBrandIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                ) : (
                  <AlipayBrandIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                )}
                <span>
                  {activeTab === 'wechat'
                    ? t('payment.wechatQrLabel', 'WeChat Pay')
                    : t('payment.alipayQrLabel', 'Alipay Payment Code')}
                </span>
              </div>
            </div>

            {/* Equal-Width Side-by-Side Actions: Save QR + Open App */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={savingQr}
                onClick={() => handleSaveQR(currentQrUrl!)}
                className="h-[38px] sm:h-[40px] px-2.5 rounded-[10px] sm:rounded-[12px] bg-[#F4F6F0] dark:bg-[#142014] border border-black/15 dark:border-[#D4E600]/[0.18] text-[#060D06] dark:text-white hover:bg-[#EBF0DC] dark:hover:bg-[#1a291a] disabled:opacity-60 transition-colors text-[12px] sm:text-[13px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                {savingQr ? (
                  <>
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                    <span>{t('payment.savingQr', 'Saving...')}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 shrink-0" />
                    <span>{t('payment.saveQr', 'Save QR')}</span>
                  </>
                )}
              </button>

              {activeTab === 'wechat' ? (
                <a
                  href={wechatDeepLink}
                  onClick={(e) => {
                    onDeepLinkTap?.('wechat');
                    if (isWechatWebview) {
                      e.preventDefault();
                      setShowHelpTips(true);
                    }
                  }}
                  className="h-[38px] sm:h-[40px] px-2.5 rounded-[10px] sm:rounded-[12px] bg-[#07C160] hover:bg-[#06a854] text-white transition-colors text-[12px] sm:text-[13px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm"
                >
                  <ExternalLink className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>{t('payment.openWechat', 'Open WeChat')}</span>
                </a>
              ) : (
                <a
                  href={alipayScheme}
                  onClick={(e) => {
                    onDeepLinkTap?.('alipay');
                    if (isWechatWebview) {
                      e.preventDefault();
                      setShowHelpTips(true);
                    }
                  }}
                  className="h-[38px] sm:h-[40px] px-2.5 rounded-[10px] sm:rounded-[12px] bg-[#1677FF] hover:bg-[#0e63d8] text-white transition-colors text-[12px] sm:text-[13px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm"
                >
                  <ExternalLink className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>{t('payment.openAlipay', 'Open Alipay')}</span>
                </a>
              )}
            </div>

            {/* Centered Underlined Help Link */}
            <div className="text-center">
              <button
                type="button"
                onClick={() => setShowHelpTips((prev) => !prev)}
                className="text-[11.5px] sm:text-[12px] text-[#4A554A] dark:text-[#9AA89A] underline underline-offset-4 hover:text-[#060D06] dark:hover:text-white transition-colors"
              >
                {activeTab === 'wechat'
                  ? t('payment.wechatNotOpening', 'App not opening? View tips')
                  : t('payment.alipayNotOpening', 'Alipay not opening? Tap here')}
              </button>

              {showHelpTips && (
                <div className="mt-1.5 rounded-[10px] sm:rounded-[12px] p-2 sm:p-2.5 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] text-left text-[11px] sm:text-[11.5px] leading-relaxed text-[#4A554A] dark:text-[#D4DDD4] space-y-1">
                  <p>{t('payment.helpTipLine1', '1. Tap "Save QR" (or long-press the QR) to save it to Photos.')}</p>
                  <p>{t('payment.helpTipLine2', '2. Open WeChat / Alipay -> Scan -> pick the QR from your album.')}</p>
                  {activeTab === 'alipay' && alipayRenderUrl && !isWechatWebview && (
                    <a
                      href={alipayRenderUrl}
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#1677FF] dark:text-[#60A5FA] font-semibold underline underline-offset-2 pt-0.5"
                    >
                      <span>{t('payment.helpTryWebLink', 'Try Alipay web redirect')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Unified Single-Language 2-Step Notice */}
            <div className="rounded-[12px] sm:rounded-[14px] p-2.5 bg-[#EBF0DC] dark:bg-[#D4E600]/[0.08] border border-[#233818]/20 dark:border-[#D4E600]/[0.28] flex items-start gap-2 text-left">
              <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#233818] dark:text-[#D4E600] shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-[11px] sm:text-[11.5px] leading-[1.38] text-[#060D06] dark:text-[#D4DDD4]">
                <p>
                  {amount !== undefined && amount !== null
                    ? t('payment.step1Notice', '1. Pay ¥{{amount}} in {{provider}} & save a screenshot of your receipt.', {
                        amount,
                        provider: providerShort,
                      })
                    : t('payment.step1NoticeNoAmount', '1. Pay in {{provider}} & save a screenshot of your receipt.', {
                        provider: providerShort,
                      })}
                </p>
                <p>
                  {t(
                    'payment.step2Notice',
                    '2. Tap below to upload it — organizers verify screenshots manually before issuing tickets.'
                  )}
                </p>
              </div>
            </div>
          </>
        ) : (
          <div className="text-center py-6 space-y-2">
            <p className="text-[#4A554A] dark:text-[#9AA89A] text-sm">
              {activeTab === 'wechat'
                ? t('payment.wechatQrMissing', 'WeChat QR not uploaded')
                : t('payment.alipayQrMissing', 'Alipay QR not uploaded')}
            </p>
            {hasOther && (
              <button
                type="button"
                onClick={() => setActiveTab(otherTab)}
                className="text-[#233818] dark:text-[#D4E600] text-sm font-semibold hover:underline"
              >
                {otherTab === 'wechat'
                  ? t('payment.switchToWechat', 'Switch to WeChat Pay')
                  : t('payment.switchToAlipay', 'Switch to Alipay')}
              </button>
            )}
          </div>
        )}

        {showAmountSummary && amount !== undefined && amount !== null && (
          <div className="p-3 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl flex items-center justify-between">
            <span className="text-[#4A554A] dark:text-[#D4DDD4] text-sm">{t('payment.amountToPay', 'Amount to Pay')}</span>
            <span className="text-lg font-bold text-[#233818] dark:text-[#D4E600]">¥{amount}</span>
          </div>
        )}

        {reference && (
          <div className="p-3 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl flex items-center justify-between gap-2">
            <span className="text-[#4A554A] dark:text-[#9AA89A] text-xs">{t('payment.paymentReference', 'Payment Reference')}</span>
            <span className="text-[#060D06] dark:text-white font-mono text-xs">{reference}</span>
          </div>
        )}
      </div>
    );
  }

  // When hideYoopay is true and no organizer QR, show a message
  if (hideYoopay) {
    return (
      <div className="space-y-3">
        {paymentInstructions && (
          <div className="bg-[#EBF0DC] dark:bg-[#142014] border border-[#060D06]/10 dark:border-[#D4E600]/[0.18] rounded-xl p-3">
            <p className="text-[#233818] dark:text-[#D4DDD4] text-xs leading-relaxed">{paymentInstructions}</p>
          </div>
        )}
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-center">
          <p className="text-red-600 dark:text-red-400 text-sm">
            {t('payment.organizerQrMissing', 'The organizer has not uploaded payment QR codes yet. Please contact the organizer directly for payment instructions.')}
          </p>
        </div>
        {showAmountSummary && amount !== undefined && amount !== null && (
          <div className="p-3 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl flex items-center justify-between">
            <span className="text-[#4A554A] dark:text-[#D4DDD4] text-sm">{t('payment.amountToPay', 'Amount to Pay')}</span>
            <span className="text-lg font-bold text-[#233818] dark:text-[#D4E600]">¥{amount}</span>
          </div>
        )}
      </div>
    );
  }

  // Fallback: YOOPAY (when no organizer QR and hideYoopay is false)
  const qrUrl = yoopayQrUrl;

  if (!isMobile) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <a
            href={resolvedYoopayLink}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onDeepLinkTap?.('yoopay')}
            className="flex flex-col items-center justify-center gap-2 p-3.5 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl hover:bg-[#EBF0DC] dark:hover:bg-[#1a291a] transition-colors"
          >
            <Smartphone className="w-5 h-5 text-[#233818] dark:text-[#D4E600]" />
            <span className="text-[#060D06] dark:text-white text-sm font-medium">{t('payment.mobilePay', 'Mobile Pay')}</span>
          </a>
          <div className="flex flex-col items-center justify-center gap-2 p-3.5 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl">
            <QrCode className="w-5 h-5 text-[#233818] dark:text-[#D4E600]" />
            <span className="text-[#060D06] dark:text-white text-sm font-medium">{t('payment.scanQr', 'Scan QR')}</span>
          </div>
        </div>

        <div className="w-[210px] mx-auto p-[14px] rounded-[18px] bg-white shadow-sm border border-black/10 dark:border-transparent flex justify-center">
          <img
            src={getMediaUrl(qrUrl)}
            alt="YOOPAY QR"
            className="w-[152px] h-[152px] object-contain rounded-lg"
            loading="lazy"
            decoding="async"
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
        </div>

        <div className="bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl p-3 flex items-start gap-2.5">
          <Monitor className="w-4 h-4 text-[#233818] dark:text-[#D4E600] shrink-0 mt-0.5" />
          <p className="text-[#4A554A] dark:text-[#D4DDD4] text-xs leading-relaxed">
            {t('payment.desktopQrInstruction', 'On desktop, scan the QR code above with your phone\'s WeChat or Alipay app to complete payment. After paying, click "I Have Paid" to upload your screenshot.')}
          </p>
        </div>

        <div className="rounded-[14px] p-3 bg-[#EBF0DC] dark:bg-[#D4E600]/[0.08] border border-[#233818]/20 dark:border-[#D4E600]/[0.28] space-y-1">
          <p className="text-[#233818] dark:text-[#D4DDD4] text-xs flex items-start gap-2">
            <Check className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600] shrink-0 mt-0.5" />
            {t('payment.desktopStep1', '1. Scan the QR code or click Mobile Pay')}
          </p>
          <p className="text-[#233818] dark:text-[#D4DDD4] text-xs flex items-start gap-2">
            <Check className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600] shrink-0 mt-0.5" />
            {t('payment.desktopStep2', '2. Complete the YOOPAY payment')}
          </p>
          <p className="text-[#233818] dark:text-[#D4DDD4] text-xs flex items-start gap-2">
            <Check className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600] shrink-0 mt-0.5" />
            {t('payment.desktopStep3', '3. Click "I Have Paid" and upload your payment screenshot')}
          </p>
        </div>

        {showAmountSummary && amount !== undefined && amount !== null && (
          <div className="p-3 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl flex items-center justify-between">
            <span className="text-[#4A554A] dark:text-[#D4DDD4] text-sm">{t('payment.amountToPay', 'Amount to Pay')}</span>
            <span className="text-lg font-bold text-[#233818] dark:text-[#D4E600]">¥{amount}</span>
          </div>
        )}

        {reference && (
          <div className="p-3 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl flex items-center justify-between gap-2">
            <span className="text-[#4A554A] dark:text-[#9AA89A] text-xs">{t('payment.paymentReference', 'Payment Reference')}</span>
            <span className="text-[#060D06] dark:text-white font-mono text-xs">{reference}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <a
        href={resolvedYoopayLink}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleOpenYoopay}
        className="flex items-center justify-center gap-2.5 h-[46px] bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] rounded-full hover:opacity-90 transition-all font-bold text-sm shadow-sm"
      >
        <ExternalLink className="w-4 h-4" />
        <span>{t('payment.openYoopayToPay', 'Open YOOPAY to Pay')}</span>
      </a>

      <div className="rounded-[14px] p-3 bg-[#EBF0DC] dark:bg-[#D4E600]/[0.08] border border-[#233818]/20 dark:border-[#D4E600]/[0.28] space-y-1">
        <p className="text-[#233818] dark:text-[#D4DDD4] text-xs flex items-start gap-2">
          <Check className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600] shrink-0 mt-0.5" />
          {t('payment.mobileStep1', '1. Tap Open YOOPAY to Pay')}
        </p>
        <p className="text-[#233818] dark:text-[#D4DDD4] text-xs flex items-start gap-2">
          <Check className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600] shrink-0 mt-0.5" />
          {t('payment.mobileStep2', '2. Complete the YOOPAY payment')}
        </p>
        <p className="text-[#233818] dark:text-[#D4DDD4] text-xs flex items-start gap-2">
          <Check className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600] shrink-0 mt-0.5" />
          {t('payment.mobileStep3', '3. Come back, click "I Have Paid", and upload screenshot')}
        </p>
      </div>

      {showAmountSummary && amount !== undefined && amount !== null && (
        <div className="p-3 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl flex items-center justify-between">
          <span className="text-[#4A554A] dark:text-[#D4DDD4] text-sm">{t('payment.amountToPay', 'Amount to Pay')}</span>
          <span className="text-lg font-bold text-[#233818] dark:text-[#D4E600]">¥{amount}</span>
        </div>
      )}

      {reference && (
        <div className="p-3 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl flex items-center justify-between gap-2">
          <span className="text-[#4A554A] dark:text-[#9AA89A] text-xs">{t('payment.paymentReference', 'Payment Reference')}</span>
          <span className="text-[#060D06] dark:text-white font-mono text-xs">{reference}</span>
        </div>
      )}
    </div>
  );
};

export default MobileQrPayment;
