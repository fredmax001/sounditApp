import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { CreditCard, Loader2, Lock, AlertCircle, Globe, ExternalLink, Copy, RefreshCw, Check } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/config/api';
import { WEB_ORIGIN } from '@/lib/appUrl';
import { useAuthStore } from '@/store/authStore';
import { InternationalCardLogosStrip } from '@/components/PaymentBrandLogos';

export interface PayPalPublicConfig {
  enabled: boolean;
  client_id: string;
  currency: string;
  cny_to_usd_rate: number;
  ticket_surcharge_rate?: number;
  mode: string;
}

export interface PayPalCaptureResult {
  status: string;
  already_processed?: boolean;
  entity_type: string;
  entity_id: number;
  capture_id?: string;
  payment_source?: string;
  usd_amount?: number;
  currency?: string;
  subscription_id?: number;
  subscription_status?: string;
  order_id?: number;
  ticket_code?: string;
  ticket_qr?: string;
  tickets_generated?: number;
  booking_id?: number;
  payment_status?: string;
  table_order_id?: number;
}

interface PayPalCardCheckoutProps {
  entityType: 'subscription' | 'ticket_order' | 'table_order' | 'booking_request';
  cnyAmount: number;
  orderPayload: Record<string, unknown>;
  disabled?: boolean;
  disabledReason?: string;
  hideSummaryHeader?: boolean;
  onSuccess: (result: PayPalCaptureResult) => void;
  onError?: (message: string) => void;
  onConfigLoaded?: (config: PayPalPublicConfig) => void;
  onSwitchToCny?: () => void;
}

declare global {
  interface Window {
    paypal?: {
      Buttons: (options: Record<string, unknown>) => {
        isEligible?: () => boolean;
        render: (container: HTMLElement) => Promise<void>;
        close?: () => Promise<void>;
      };
    };
    __sounditPayPalSdk?: {
      key: string;
      promise: Promise<void>;
    };
  }
}

let cachedConfig: { value: PayPalPublicConfig; fetchedAt: number } | null = null;
const CONFIG_TTL_MS = 60_000;

export async function fetchPayPalPublicConfig(force = false): Promise<PayPalPublicConfig> {
  if (!force && cachedConfig && Date.now() - cachedConfig.fetchedAt < CONFIG_TTL_MS) {
    return cachedConfig.value;
  }
  const res = await fetch(`${API_BASE_URL}/payments/paypal/config`);
  if (!res.ok) {
    throw new Error('Failed to load PayPal configuration');
  }
  const data = (await res.json()) as PayPalPublicConfig;
  cachedConfig = { value: data, fetchedAt: Date.now() };
  return data;
}

function loadPayPalSdk(clientId: string, currency: string): Promise<void> {
  const key = `${clientId}:${currency}`;
  if (window.paypal?.Buttons && window.__sounditPayPalSdk?.key === key) {
    return window.__sounditPayPalSdk.promise;
  }
  if (window.__sounditPayPalSdk?.key === key) {
    return window.__sounditPayPalSdk.promise;
  }

  // Remove stale script if clientId or currency changed
  document.querySelectorAll('script[data-soundit-paypal-sdk="true"]').forEach((el) => el.remove());

  const promise = new Promise<void>((resolve, reject) => {
    let settled = false;
    const script = document.createElement('script');
    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      window.__sounditPayPalSdk = undefined;
      script.remove();
      reject(new Error('PayPal SDK script timed out'));
    }, 10_000);

    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=${encodeURIComponent(currency)}&intent=capture&components=buttons&enable-funding=card`;
    script.async = true;
    script.setAttribute('data-soundit-paypal-sdk', 'true');
    script.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      if (window.paypal?.Buttons) {
        resolve();
      } else {
        window.__sounditPayPalSdk = undefined;
        reject(new Error('PayPal SDK loaded without Buttons component'));
      }
    };
    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      window.__sounditPayPalSdk = undefined;
      reject(new Error('Failed to load PayPal SDK script'));
    };
    document.head.appendChild(script);
  });

  window.__sounditPayPalSdk = { key, promise };
  return promise;
}

function buildReturnUrls(entityType: string): { returnUrl: string; cancelUrl: string } {
  const baseOrigin =
    typeof window !== 'undefined' &&
    window.location.protocol.startsWith('http') &&
    window.location.hostname !== 'localhost'
      ? window.location.origin
      : WEB_ORIGIN;
  const path = typeof window !== 'undefined' ? window.location.pathname || '/' : '/';
  const search = typeof window !== 'undefined' ? window.location.search || '' : '';

  const ret = new URL(path + search, baseOrigin);
  ret.searchParams.delete('token');
  ret.searchParams.delete('PayerID');
  ret.searchParams.delete('paypal_cancel');
  ret.searchParams.set('paypal_return', entityType);

  const can = new URL(path + search, baseOrigin);
  can.searchParams.delete('token');
  can.searchParams.delete('PayerID');
  can.searchParams.delete('paypal_return');
  can.searchParams.set('paypal_cancel', entityType);

  return { returnUrl: ret.toString(), cancelUrl: can.toString() };
}

export const PayPalReturnHandler: React.FC = () => {
  const { t } = useTranslation();
  const { session } = useAuthStore();
  const handledTokensRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const returnEntity = url.searchParams.get('paypal_return');
    const cancelEntity = url.searchParams.get('paypal_cancel');
    const tokenOrderId = url.searchParams.get('token');

    const cleanParams = () => {
      url.searchParams.delete('paypal_return');
      url.searchParams.delete('paypal_cancel');
      url.searchParams.delete('token');
      url.searchParams.delete('PayerID');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    };

    if (cancelEntity) {
      cleanParams();
      toast.info(t('paypal.cancelled', 'Card payment was cancelled.'));
      return;
    }

    if (!returnEntity || !tokenOrderId) return;
    if (handledTokensRef.current.has(tokenOrderId)) return;

    const authToken = session?.access_token || localStorage.getItem('auth-token') || localStorage.getItem('token');
    if (!authToken) return;

    handledTokensRef.current.add(tokenOrderId);
    const toastId = toast.loading(t('paypal.verifyingPayment', 'Confirming your payment...'));

    fetch(`${API_BASE_URL}/payments/paypal/capture-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ paypal_order_id: tokenOrderId }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.detail || t('paypal.captureFailed', 'Payment verification failed. Contact support if charged.'));
        }
        cleanParams();
        toast.success(t('paypal.paymentConfirmed', 'Payment confirmed! Your order is active.'), { id: toastId });
        window.dispatchEvent(new CustomEvent('soundit:paypal-captured', { detail: data }));
      })
      .catch((err) => {
        toast.error(
          err instanceof Error ? err.message : t('paypal.captureFailed', 'Payment verification failed. Contact support if charged.'),
          { id: toastId }
        );
      });
  }, [session?.access_token, t]);

  return null;
};

export const PayPalCardCheckout: React.FC<PayPalCardCheckoutProps> = ({
  entityType,
  cnyAmount,
  orderPayload,
  disabled = false,
  disabledReason,
  hideSummaryHeader = false,
  onSuccess,
  onError,
  onConfigLoaded,
  onSwitchToCny,
}) => {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [config, setConfig] = useState<PayPalPublicConfig | null>(cachedConfig?.value ?? null);
  const [loadingConfig, setLoadingConfig] = useState<boolean>(!cachedConfig);
  const [loadingSdk, setLoadingSdk] = useState<boolean>(false);
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState<boolean>(false);
  const [creatingHosted, setCreatingHosted] = useState<boolean>(false);
  const [hostedApproveUrl, setHostedApproveUrl] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);

  const isWechatWebview = useMemo(
    () => typeof navigator !== 'undefined' && /MicroMessenger/i.test(navigator.userAgent),
    []
  );

  // Keep latest callbacks/payload in refs so PayPal Buttons closures never go stale
  const payloadRef = useRef(orderPayload);
  payloadRef.current = orderPayload;
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const serializedPayload = useMemo(() => JSON.stringify(orderPayload), [orderPayload]);

  useEffect(() => {
    let active = true;
    setLoadingConfig(true);
    fetchPayPalPublicConfig()
      .then((cfg) => {
        if (!active) return;
        setConfig(cfg);
        onConfigLoaded?.(cfg);
      })
      .catch(() => {
        if (!active) return;
        setSdkError(t('paypal.configError', 'Unable to connect to international card checkout right now.'));
      })
      .finally(() => {
        if (active) setLoadingConfig(false);
      });
    return () => {
      active = false;
    };
  }, [onConfigLoaded, t]);

  useEffect(() => {
    if (!config?.enabled || !config.client_id || disabled || cnyAmount <= 0) {
      return;
    }

    let cancelled = false;
    let buttonsInstance: { render: (el: HTMLElement) => Promise<void>; close?: () => Promise<void> } | null = null;

    setLoadingSdk(true);
    setSdkError(null);

    loadPayPalSdk(config.client_id, config.currency || 'USD')
      .then(async () => {
        if (cancelled || !containerRef.current || !window.paypal?.Buttons) return;
        containerRef.current.innerHTML = '';

        buttonsInstance = window.paypal.Buttons({
          style: {
            layout: 'vertical',
            shape: 'pill',
            color: 'gold',
            label: 'pay',
            height: 44,
          },
          createOrder: async () => {
            const token = useAuthStore.getState().session?.access_token;
            if (!token) {
              const msg = t('common.loginRequired', 'Please log in to continue.');
              toast.error(msg);
              throw new Error(msg);
            }
            const res = await fetch(`${API_BASE_URL}/payments/paypal/create-order`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                entity_type: entityType,
                ...payloadRef.current,
              }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data?.paypal_order_id) {
              const errMsg = data?.detail || t('paypal.createOrderFailed', 'Could not start card checkout.');
              toast.error(errMsg);
              onErrorRef.current?.(errMsg);
              throw new Error(errMsg);
            }
            return data.paypal_order_id;
          },
          onApprove: async (data: { orderID?: string }) => {
            if (!data?.orderID) {
              throw new Error('Missing PayPal orderID');
            }
            setCapturing(true);
            try {
              const token = useAuthStore.getState().session?.access_token;
              if (!token) {
                throw new Error(t('common.loginRequired', 'Please log in to continue.'));
              }
              const res = await fetch(`${API_BASE_URL}/payments/paypal/capture-order`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ paypal_order_id: data.orderID }),
              });
              const captureData = await res.json().catch(() => ({}));
              if (!res.ok) {
                const errMsg = captureData?.detail || t('paypal.captureFailed', 'Payment verification failed. Contact support if charged.');
                toast.error(errMsg);
                onErrorRef.current?.(errMsg);
                return;
              }
              onSuccessRef.current(captureData as PayPalCaptureResult);
            } finally {
              if (!cancelled) setCapturing(false);
            }
          },
          onCancel: () => {
            toast.info(t('paypal.cancelled', 'Card payment was cancelled.'));
          },
          onError: () => {
            const msg = t('paypal.checkoutError', 'Card payment encountered an error. Please try again or use WeChat/Alipay.');
            toast.error(msg);
            onErrorRef.current?.(msg);
          },
        });

        await buttonsInstance.render(containerRef.current);
      })
      .catch((err) => {
        if (!cancelled) {
          setSdkError(
            err instanceof Error
              ? err.message
              : t('paypal.sdkLoadFailed', 'Could not load PayPal / Visa / Mastercard checkout.')
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSdk(false);
      });

    return () => {
      cancelled = true;
      buttonsInstance?.close?.().catch(() => {});
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
    };
  }, [config?.enabled, config?.client_id, config?.currency, disabled, cnyAmount, entityType, serializedPayload, retryCount, t]);

  const createHostedCheckoutUrl = async (): Promise<string | null> => {
    if (hostedApproveUrl) return hostedApproveUrl;
    const token = useAuthStore.getState().session?.access_token || localStorage.getItem('auth-token') || localStorage.getItem('token');
    if (!token) {
      toast.error(t('common.loginRequired', 'Please log in to continue.'));
      return null;
    }
    setCreatingHosted(true);
    try {
      const { returnUrl, cancelUrl } = buildReturnUrls(entityType);
      const res = await fetch(`${API_BASE_URL}/payments/paypal/create-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          entity_type: entityType,
          ...payloadRef.current,
          return_url: returnUrl,
          cancel_url: cancelUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.approve_url) {
        const errMsg = data?.detail || t('paypal.createOrderFailed', 'Could not start card checkout.');
        toast.error(errMsg);
        onErrorRef.current?.(errMsg);
        return null;
      }
      setHostedApproveUrl(data.approve_url);
      return data.approve_url as string;
    } catch {
      toast.error(t('paypal.createOrderFailed', 'Could not start card checkout.'));
      return null;
    } finally {
      setCreatingHosted(false);
    }
  };

  const handleOpenHostedCheckout = async () => {
    const url = await createHostedCheckoutUrl();
    if (!url) return;
    if (Capacitor.isNativePlatform()) {
      await Browser.open({ url });
    } else {
      window.location.assign(url);
    }
  };

  const handleCopyHostedLink = async () => {
    const url = await createHostedCheckoutUrl();
    const linkToCopy = url || window.location.href;
    try {
      await navigator.clipboard.writeText(linkToCopy);
      setCopiedLink(true);
      toast.success(
        url
          ? t('paypal.paymentLinkCopied', 'Checkout link copied! Open Safari or Chrome and paste to pay.')
          : t('common.copied', 'Copied')
      );
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      toast.error(t('common.copyFailed', 'Copy failed'));
    }
  };

  const { ticketFeeCny, totalChargedCny } = useMemo(() => {
    const base = Number(cnyAmount || 0);
    if (entityType !== 'ticket_order' || base <= 0) {
      return { ticketFeeCny: 0, totalChargedCny: base };
    }
    const rate = config?.ticket_surcharge_rate ?? 0.03;
    const fee = Number((base * rate).toFixed(2));
    return {
      ticketFeeCny: fee,
      totalChargedCny: Number((base + fee).toFixed(2)),
    };
  }, [cnyAmount, entityType, config?.ticket_surcharge_rate]);

  const usdEstimate = useMemo(() => {
    const rate = config?.cny_to_usd_rate || 0.14;
    const raw = Math.max(1.0, totalChargedCny * rate);
    return raw.toFixed(2);
  }, [totalChargedCny, config?.cny_to_usd_rate]);

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {!hideSummaryHeader && (
        <div className="rounded-xl sm:rounded-2xl bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 p-3 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 pt-0.5">
              <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#233818] dark:text-[#D4E600] shrink-0" />
              <span className="text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider text-[#233818] dark:text-[#D4E600] leading-snug">
                {t('paypal.internationalCards', 'International Cards & PayPal')}
              </span>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[13px] sm:text-sm font-extrabold text-[#060D06] dark:text-white leading-tight">
                ~${usdEstimate} {config?.currency || 'USD'}
              </p>
              <p className="text-[10.5px] sm:text-[11px] text-[#4A554A] dark:text-[#9AA89A]">
                {ticketFeeCny > 0
                  ? `${t('paypal.totalLabel', 'Total')} ¥${totalChargedCny.toFixed(2)}`
                  : `¥${Number(cnyAmount || 0).toLocaleString()}`}
              </p>
            </div>
          </div>

          {ticketFeeCny > 0 && (
            <div className="pt-2 border-t border-black/8 dark:border-white/[0.08] space-y-1 text-[11px] sm:text-[11.5px]">
              <div className="flex items-center justify-between text-[#4A554A] dark:text-[#D4DDD4]">
                <span>{t('paypal.ticketPriceLabel', 'Ticket Sale Price')}</span>
                <span className="font-semibold text-[#060D06] dark:text-white">¥{Number(cnyAmount || 0).toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-[#4A554A] dark:text-[#9AA89A]">
                <span>{t('paypal.intlCardFeeLabel', 'International Card Fee (+3%)')}</span>
                <span className="font-semibold text-[#233818] dark:text-[#D4E600]">+¥{ticketFeeCny.toFixed(2)}</span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <InternationalCardLogosStrip />
            <span className="ml-auto flex items-center gap-1 text-[10.5px] sm:text-[11px] font-medium text-[#4A554A] dark:text-[#9AA89A]">
              <Lock className="w-3 h-3 text-[#233818] dark:text-[#D4E600]" />
              {t('paypal.instantVerification', 'Instant approval')}
            </span>
          </div>
        </div>
      )}

      {hideSummaryHeader && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <InternationalCardLogosStrip />
          <span className="flex items-center gap-1 text-[10.5px] sm:text-[11px] font-medium text-[#4A554A] dark:text-[#9AA89A]">
            <Lock className="w-3 h-3 text-[#233818] dark:text-[#D4E600]" />
            {t('paypal.instantVerification', 'Instant approval')}
          </span>
        </div>
      )}

      {disabled && disabledReason && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 sm:p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{disabledReason}</span>
        </div>
      )}

      {loadingConfig && (
        <div className="flex items-center justify-center py-5 text-xs text-[#4A554A] dark:text-[#9AA89A] gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#233818] dark:text-[#D4E600]" />
          <span>{t('paypal.loadingOptions', 'Loading Visa / Mastercard / PayPal...')}</span>
        </div>
      )}

      {!loadingConfig && config && !config.enabled && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2 leading-relaxed">
          <CreditCard className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {t(
              'paypal.notYetConfigured',
              'International card & PayPal checkout is awaiting merchant activation. You can pay immediately using WeChat Pay / Alipay.'
            )}
          </span>
        </div>
      )}

      {!loadingConfig && config?.enabled && !disabled && cnyAmount > 0 && (
        <div className={`relative rounded-xl sm:rounded-2xl ${sdkError ? 'bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 p-3' : 'bg-white p-2.5 sm:p-3 border border-black/10 min-h-[86px] sm:min-h-[104px]'}`}>
          {(loadingSdk || capturing) && (
            <div className="absolute inset-0 z-10 rounded-xl sm:rounded-2xl bg-white/92 flex flex-col items-center justify-center gap-1.5 text-[#060D06]">
              <Loader2 className="w-5 h-5 animate-spin text-[#060D06]" />
              <span className="text-xs font-semibold">
                {capturing
                  ? t('paypal.verifyingPayment', 'Confirming your payment...')
                  : t('paypal.loadingButtons', 'Loading secure card form...')}
              </span>
            </div>
          )}
          {sdkError ? (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2 text-[11.5px] text-[#4A554A] dark:text-[#D4DDD4]">
                <div className="flex items-start gap-2 min-w-0">
                  <Globe className="w-4 h-4 text-[#233818] dark:text-[#D4E600] shrink-0 mt-0.5" />
                  <p className="leading-snug">
                    {isWechatWebview
                      ? t(
                          'paypal.wechatFallbackNotice',
                          'WeChat browser restricts embedded international card popups. Continue to PayPal Checkout below or open this page in Safari / Chrome.'
                        )
                      : t(
                          'paypal.hostedFallbackNotice',
                          'Embedded card buttons could not connect here. Continue via secure hosted PayPal & Card checkout below.'
                        )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRetryCount((c) => c + 1)}
                  title={t('common.retry', 'Retry')}
                  className="p-1.5 rounded-lg text-[#4A554A] dark:text-[#9AA89A] hover:text-[#060D06] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={creatingHosted}
                onClick={handleOpenHostedCheckout}
                className="w-full h-[40px] sm:h-[44px] rounded-full bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] font-bold text-[13px] sm:text-sm flex items-center justify-center gap-2 shadow-sm hover:opacity-92 disabled:opacity-60 transition-all"
              >
                {creatingHosted ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ExternalLink className="w-4 h-4 shrink-0" />
                )}
                <span>{t('paypal.continueHostedCheckout', 'Pay with PayPal / Visa / Card')}</span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={creatingHosted}
                  onClick={handleCopyHostedLink}
                  className="h-[34px] px-3 rounded-full bg-white dark:bg-[#0D160D] border border-black/12 dark:border-[#D4E600]/20 text-[#060D06] dark:text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 hover:bg-black/5 dark:hover:bg-[#1a291a] transition-colors"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-[#07C160]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>
                    {copiedLink
                      ? t('paypal.linkCopiedShort', 'Checkout Link Copied')
                      : t('paypal.copyCheckoutLink', 'Copy Checkout Link for Browser')}
                  </span>
                </button>

                {onSwitchToCny && (
                  <button
                    type="button"
                    onClick={onSwitchToCny}
                    className="h-[34px] px-3 rounded-full bg-white dark:bg-[#0D160D] border border-black/12 dark:border-[#D4E600]/20 text-[#233818] dark:text-[#D4E600] text-[11.5px] font-semibold flex items-center justify-center hover:bg-black/5 dark:hover:bg-[#1a291a] transition-colors"
                  >
                    {t('paypal.switchToWechatAlipay', 'Pay with WeChat / Alipay (CNY)')}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div ref={containerRef} className="w-full" />
          )}
        </div>
      )}

      <p className="text-[10.5px] sm:text-[11px] text-center text-[#4A554A] dark:text-[#9AA89A] leading-snug">
        {t(
          'paypal.securityNote',
          'Processed securely via PayPal in USD. Supports international Visa, Mastercard, American Express, and PayPal balance with instant ticket/plan activation.'
        )}
      </p>
    </div>
  );
};

export default PayPalCardCheckout;
