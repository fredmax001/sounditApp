import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share2, Copy, Check, X, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  renderEventShareQrCardPng,
  getCanonicalEventUrl,
  type EventQrCardData,
} from '@/lib/eventQrCardCanvas';
import { savePngBlobToDevice } from '@/lib/downloadImage';
import { slugify } from '@/lib/slug';

interface EventShareQrCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  event: EventQrCardData | null;
}

export default function EventShareQrCardModal({
  isOpen,
  onClose,
  event,
}: EventShareQrCardModalProps) {
  const { t } = useTranslation();
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || !event) {
      setCardBlob(null);
      setPreviewUrl(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    setGenerating(true);

    renderEventShareQrCardPng(event)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setCardBlob(blob);
        setPreviewUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) {
          toast.error(t('organizer.createEvent.qrCardError', 'Could not generate QR card preview'));
        }
      })
      .finally(() => {
        if (!cancelled) setGenerating(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    isOpen,
    event?.id,
    event?.title,
    event?.start_date,
    event?.ticket_price,
    event?.address,
    event?.venue?.name,
    event?.venue_name,
    event?.organizer_name,
    JSON.stringify(event?.ticket_tiers || []),
  ]);

  if (!isOpen || !event || typeof document === 'undefined') return null;

  const canonicalUrl = getCanonicalEventUrl(event);
  const safeSlug = slugify(event.slug || event.title || String(event.id)) || String(event.id);
  const filename = `soundit-event-${safeSlug}-qr.png`;

  const ensureBlob = async (): Promise<Blob> => {
    if (cardBlob) return cardBlob;
    return renderEventShareQrCardPng(event);
  };

  const handleDownload = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const blob = await ensureBlob();
      const outcome = await savePngBlobToDevice(blob, {
        filename,
        title: event.title || 'Sound It Event',
        fallbackUrl: canonicalUrl,
      });
      if (outcome === 'wechat') {
        toast.info(t('organizer.createEvent.wechatLongPressCard', 'Long-press the card to save or forward'));
      } else if (outcome === 'native') {
        toast.success(t('organizer.createEvent.qrCardSavedPhotos', 'Event QR card saved to Photos'));
      } else if (outcome === 'download' || outcome === 'share') {
        toast.success(t('organizer.createEvent.qrCardDownloaded', 'Event QR card ready'));
      }
    } catch (err: any) {
      if (String(err?.message || '').includes('PERMISSION_DENIED')) {
        toast.error(t('payment.saveQrPermissionDenied', 'Please allow Photos permission in Settings to save the QR code'));
      } else {
        toast.error(t('organizer.createEvent.qrCardError', 'Failed to download QR card'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async () => {
    try {
      const blob = await ensureBlob();
      const file = new File([blob], filename, { type: 'image/png' });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] }) &&
        typeof navigator.share === 'function'
      ) {
        await navigator.share({
          files: [file],
          title: event.title || 'Sound It Event',
          text: `${event.title || 'Sound It Event'} — ${canonicalUrl}`,
        });
        return;
      }
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: event.title || 'Sound It Event',
          url: canonicalUrl,
        });
        return;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
    }

    try {
      await navigator.clipboard?.writeText(canonicalUrl);
      toast.success(t('organizer.createEvent.linkCopied', 'Event link copied to clipboard'));
    } catch {
      await handleDownload();
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard?.writeText(canonicalUrl);
      setCopied(true);
      toast.success(t('organizer.createEvent.linkCopied', 'Link copied'));
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] bg-black/75 dark:bg-[rgba(6,13,6,0.86)] backdrop-blur-sm flex items-center justify-center p-3 pt-[max(12px,env(safe-area-inset-top))] pb-[max(12px,env(safe-area-inset-bottom))]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] max-h-[92dvh] overflow-y-auto rounded-[24px] bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/20 p-4 shadow-2xl text-[#060D06] dark:text-white space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-bold truncate">
              {t('organizer.createEvent.qrCardTitle', 'Event Shareable QR Card')}
            </h3>
            <p className="text-xs text-[#4A554A] dark:text-[#9AA89A] truncate">
              {event.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close', 'Close')}
            className="w-8 h-8 rounded-full bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* High-res 3:4 Card Preview (standard <img> supports WeChat long-press too) */}
        <div className="w-full aspect-[3/4] rounded-2xl overflow-hidden bg-[#060D06] border border-black/10 dark:border-[#D4E600]/20 flex items-center justify-center">
          {generating ? (
            <div className="flex flex-col items-center gap-2 text-[#9AA89A] text-xs">
              <Loader2 className="w-7 h-7 animate-spin text-[#D4E600]" />
              <span>{t('organizer.createEvent.generatingCard', 'Generating 1080×1440 card...')}</span>
            </div>
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt={event.title || 'Event QR Card'}
              className="w-full h-full object-contain select-none"
            />
          ) : null}
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={generating || saving}
            className="flex-1 h-11 rounded-full bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>{t('organizer.createEvent.downloadQrCard', 'Download QR Card')}</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            disabled={generating}
            className="h-11 px-4 rounded-full bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/25 text-[#060D06] dark:text-white font-semibold text-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Share2 className="w-4 h-4" />
            <span>{t('organizer.createEvent.shareCard', 'Share Card')}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleCopyLink}
          className="w-full h-10 rounded-xl bg-[#EBF0DC] dark:bg-[#142014] text-[#233818] dark:text-[#D4E600] text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span className="truncate">{canonicalUrl}</span>
        </button>
      </div>
    </div>,
    document.body
  );
}
