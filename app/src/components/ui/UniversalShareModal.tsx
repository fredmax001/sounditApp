import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import { Share as CapShare } from '@capacitor/share';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { toast } from 'sonner';
import { useThemeStore } from '@/store/themeStore';
import {
  X,
  Copy,
  Share2,
  Download,
  QrCode,
  Calendar,
  MapPin,
  Check,
  Image as ImageIcon,
  Play,
  ChevronRight,
  Link2
} from 'lucide-react';
import {
  WeChatIcon,
  WhatsAppIcon,
  IMessageIcon,
  XIcon,
  InstagramIcon,
  TikTokIcon,
  RedNoteIcon
} from './SocialMediaIcons';
import { slugify } from '@/lib/slug';
import VerificationBadge from '@/components/VerificationBadge';

export interface ShareableItem {
  type: 'event' | 'artist' | 'vendor' | 'business' | 'user' | 'reel' | 'post';
  id: string | number;
  slug?: string;
  title: string;
  subtitle?: string;
  image?: string;
  date?: string;
  time?: string;
  location?: string;
  city?: string;
  description?: string;
  price?: string;
  rating?: number;
  verified?: boolean;
  role?: string;
  tags?: string[];
  url?: string;
}

interface UniversalShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: ShareableItem;
}

export default function UniversalShareModal({
  isOpen,
  onClose,
  item
}: UniversalShareModalProps) {
  const { t } = useTranslation();
  const { isDark } = useThemeStore();
  const [copied, setCopied] = useState(false);
  const [isGeneratingPoster, setIsGeneratingPoster] = useState(false);
  const [activeTab, setActiveTab] = useState<'quick' | 'poster'>('quick');

  useEffect(() => {
    if (isOpen) {
      document.body.classList.add('modal-open');
      window.dispatchEvent(new CustomEvent('modal-state-change'));
      return () => {
        document.body.classList.remove('modal-open');
        window.dispatchEvent(new CustomEvent('modal-state-change'));
      };
    }
  }, [isOpen]);

  const isNative = Capacitor.isNativePlatform();
  const rawOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://sounditent.com';
  const origin =
    isNative ||
    rawOrigin.startsWith('capacitor://') ||
    rawOrigin.startsWith('file://') ||
    rawOrigin.includes('localhost')
      ? 'https://sounditent.com'
      : rawOrigin;
  
  // Resolve image URL cleanly
  const resolveImageUrl = (imgUrl?: string) => {
    if (!imgUrl) return `${origin}/android-chrome-512x512.png`;
    if (imgUrl.startsWith('http://') || imgUrl.startsWith('https://') || imgUrl.startsWith('data:')) {
      return imgUrl;
    }
    const clean = imgUrl.startsWith('/') ? imgUrl.substring(1) : imgUrl;
    return `${origin}/${clean}`;
  };

  // Construct canonical route URL based on item type
  const getItemPath = () => {
    const slug = item.slug || slugify(item.title) || item.id;
    switch (item.type) {
      case 'event':
        return `/events/${item.id || slug}`;
      case 'artist':
        return `/artists/${slug}`;
      case 'vendor':
        return `/vendors/${slug}`;
      case 'business':
      case 'user':
        return `/profiles/${slug}`;
      case 'reel':
        return `/recaps?id=${item.id}`;
      case 'post':
        return `/recaps?post=${item.id}`;
      default:
        return `/events/${slug}`;
    }
  };

  const shareUrl = item.url || `${origin}${getItemPath()}`;
  const displayImage = resolveImageUrl(item.image);

  // Formatted share message text
  const getShareText = () => {
    const typeLabel =
      item.type === 'event'
        ? '🎉 Event'
        : item.type === 'reel'
        ? '🎬 Reel'
        : item.type === 'post'
        ? '📝 Post'
        : item.type === 'artist'
        ? '🎧 Artist'
        : item.type === 'vendor'
        ? '🛍️ Vendor'
        : '👤 Profile';
    let text = `${typeLabel}: ${item.title}`;
    if (item.subtitle) text += ` (${item.subtitle})`;
    if (item.date) text += `\n📅 Date: ${item.date}`;
    if (item.location) text += `\n📍 Location: ${item.location}`;
    if (item.price) text += `\n🎟️ Price: ${item.price}`;
    text += `\n\nCheck it out on Sound It: ${shareUrl}`;
    return text;
  };

  // Copy Link to Clipboard (with fallback for WKWebView / iOS PWA where clipboard API may fail)
  const copyTextSilently = async (text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall through to textarea fallback
    }
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.focus();
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopyLink = async () => {
    await copyTextSilently(shareUrl);
    setCopied(true);
    toast.success(t('common.linkCopied', 'Link copied to clipboard!'));
    setTimeout(() => setCopied(false), 2500);
  };

  // Detect mobile / iOS / Android for deep-link handoff
  const isIOSDevice = () => {
    if (Capacitor.getPlatform() === 'ios') return true;
    if (typeof navigator === 'undefined') return false;
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  };

  const isMobileDevice = () => {
    if (isNative) return true;
    if (typeof navigator === 'undefined') return false;
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  };

  /**
   * Reliably launch a native social app on Capacitor iOS/Android & Standalone PWAs.
   * Avoids `window.open(..., '_blank')` which WKWebView and iOS/Android PWAs block.
   */
  const openSocialApp = async (deepLinkUrl: string, webFallbackUrl?: string) => {
    if (isMobileDevice()) {
      // Direct location navigation hands off custom URL schemes (whatsapp://, sms:, weixin://,
      // instagram://, twitter://, tiktok://, xhsdiscover://) directly to the OS app handler
      // in Capacitor WKWebView, Android WebView, iOS Safari, and Standalone PWAs.
      let appOpened = false;
      const onVisibilityChange = () => {
        if (document.hidden) appOpened = true;
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      window.location.href = deepLinkUrl;

      if (webFallbackUrl) {
        setTimeout(async () => {
          document.removeEventListener('visibilitychange', onVisibilityChange);
          if (!appOpened && !document.hidden) {
            if (isNative) {
              try {
                await Browser.open({ url: webFallbackUrl });
                return;
              } catch {
                // fallback below
              }
            }
            window.open(webFallbackUrl, '_blank', 'noopener,noreferrer');
          }
        }, 1200);
      } else {
        setTimeout(() => {
          document.removeEventListener('visibilitychange', onVisibilityChange);
        }, 1500);
      }
      return;
    }

    // Desktop browser fallback
    if (webFallbackUrl) {
      window.open(webFallbackUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = deepLinkUrl;
    }
  };

  // Native System Share Sheet (iOS UIActivityViewController / Android Intent / Web Share API)
  const handleNativeShare = async () => {
    const nativeText = item.subtitle ? `${item.title} • ${item.subtitle}` : item.title;
    if (isNative) {
      try {
        await CapShare.share({
          title: item.title,
          text: nativeText,
          url: shareUrl,
          dialogTitle: `Share ${item.title}`
        });
        return;
      } catch (err: any) {
        const msg = String(err?.message || '').toLowerCase();
        if (msg.includes('cancel')) return;
      }
    }

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: item.title,
          text: nativeText,
          url: shareUrl
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    await handleCopyLink();
  };

  // Social Intent Helpers (Native App Deep Links + Web Fallback)
  const shareToWhatsApp = () => {
    const text = encodeURIComponent(getShareText());
    openSocialApp(
      `whatsapp://send?text=${text}`,
      `https://api.whatsapp.com/send?text=${text}`
    );
  };

  const shareToSMS = () => {
    const text = encodeURIComponent(getShareText());
    // iOS uses `sms:&body=...`, Android uses `sms:?body=...`
    const smsUrl = isIOSDevice() ? `sms:&body=${text}` : `sms:?body=${text}`;
    window.location.href = smsUrl;
  };

  const shareToX = () => {
    const text = encodeURIComponent(`Check out ${item.title} on Sound It!`);
    const url = encodeURIComponent(shareUrl);
    const fullTweet = encodeURIComponent(`Check out ${item.title} on Sound It! ${shareUrl}`);
    openSocialApp(
      `twitter://post?message=${fullTweet}`,
      `https://x.com/intent/tweet?text=${text}&url=${url}`
    );
  };

  const shareToWeChat = async () => {
    await copyTextSilently(getShareText());
    if (isMobileDevice()) {
      toast.success('Copied! Opening WeChat — paste to share.', { duration: 3500 });
      openSocialApp('weixin://');
    } else {
      toast.success('Link copied! Scan QR code or paste in WeChat.');
      setActiveTab('poster');
    }
  };

  const handleSocialAppShare = async (
    platformName: string,
    appScheme: string,
    webFallback: string
  ) => {
    await copyTextSilently(getShareText());
    toast.success(`Link copied! Opening ${platformName}...`, { duration: 3500 });
    openSocialApp(appScheme, webFallback);
  };

  // Generate HD PNG Share Poster using HTML5 Canvas
  const handleDownloadPoster = async () => {
    setIsGeneratingPoster(true);
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported');

      // 1080 x 1440 Poster Resolution (Standard HD 4:5 Poster)
      canvas.width = 1080;
      canvas.height = 1440;

      // Background Gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 1080, 1440);
      bgGrad.addColorStop(0, '#020b00');
      bgGrad.addColorStop(0.5, '#121212');
      bgGrad.addColorStop(1, '#050505');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 1080, 1440);

      // Lime Ambient Glow
      const glowGrad = ctx.createRadialGradient(200, 200, 50, 200, 200, 600);
      glowGrad.addColorStop(0, 'rgba(211, 218, 12, 0.15)');
      glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, 1080, 1440);

      // Pink Ambient Glow Bottom
      const pinkGlow = ctx.createRadialGradient(880, 1200, 50, 880, 1200, 600);
      pinkGlow.addColorStop(0, 'rgba(255, 45, 143, 0.15)');
      pinkGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = pinkGlow;
      ctx.fillRect(0, 0, 1080, 1440);

      // Sanitized description for the poster
      const cleanDescription = item.description
        ? item.description.replace(/<[^>]*>/g, '').trim()
        : '';

      // Robust Image Loader (Tries CORS anonymous first, then fallback without crossOrigin)
      const loadImage = (src: string): Promise<HTMLImageElement> => {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => {
            const fallbackImg = new Image();
            fallbackImg.onload = () => resolve(fallbackImg);
            fallbackImg.onerror = () => reject(new Error('Failed to load image'));
            fallbackImg.src = src;
          };
          img.src = src;
        });
      };

      // Top Sound It Header Brand Bar with official logo image
      try {
        const logoImg = await loadImage('/brand-logo-dark.png');
        ctx.drawImage(logoImg, 80, 50, 205, 90);
      } catch {
        ctx.fillStyle = '#d3da0c';
        ctx.font = 'bold 36px sans-serif';
        ctx.fillText('SOUND IT', 80, 100);
      }

      // Top-Right Official VIP Pass Badge
      ctx.fillStyle = 'rgba(211, 218, 12, 0.12)';
      ctx.beginPath();
      ctx.roundRect(740, 68, 260, 48, 24);
      ctx.fill();
      ctx.strokeStyle = 'rgba(211, 218, 12, 0.45)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = '#d3da0c';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('OFFICIAL SOUND IT PASS', 762, 98);

      // Draw Main Avatar / Image Section on Poster
      const isProfileType = item.type === 'artist' || item.type === 'user' || item.type === 'vendor' || item.type === 'business';
      let imgLoaded = false;
      const targetImageSrc = resolveImageUrl(item.image);

      if (isProfileType) {
        // --- PROFILE / ARTIST / VENDOR / BUSINESS POSTER LAYOUT ---
        const avatarX = 340, avatarY = 130, avatarW = 400, avatarH = 400, r = 32;

        if (targetImageSrc) {
          try {
            const img = await loadImage(targetImageSrc);
            ctx.save();
            ctx.shadowColor = 'rgba(211, 218, 12, 0.4)';
            ctx.shadowBlur = 30;

            ctx.beginPath();
            ctx.moveTo(avatarX + r, avatarY);
            ctx.arcTo(avatarX + avatarW, avatarY, avatarX + avatarW, avatarY + avatarH, r);
            ctx.arcTo(avatarX + avatarW, avatarY + avatarH, avatarX, avatarY + avatarH, r);
            ctx.arcTo(avatarX, avatarY + avatarH, avatarX, avatarY, r);
            ctx.arcTo(avatarX, avatarY, avatarX + avatarW, avatarY, r);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(img, avatarX, avatarY, avatarW, avatarH);
            ctx.restore();
            imgLoaded = true;
          } catch {}
        }

        if (!imgLoaded) {
          ctx.fillStyle = '#1A1A1A';
          ctx.beginPath();
          ctx.roundRect(avatarX, avatarY, avatarW, avatarH, 32);
          ctx.fill();
          ctx.fillStyle = '#d3da0c';
          ctx.font = 'bold 72px sans-serif';
          ctx.fillText(item.title.substring(0, 2).toUpperCase(), avatarX + 150, avatarY + 230);
        }

        // 1. Category Pill Badge
        const badgeY = 560;
        ctx.fillStyle = 'rgba(211, 218, 12, 0.2)';
        ctx.beginPath();
        ctx.roundRect(80, badgeY, 200, 44, 22);
        ctx.fill();
        ctx.strokeStyle = 'rgba(211, 218, 12, 0.5)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#d3da0c';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(item.type.toUpperCase(), 110, badgeY + 29);

        // 2. Main Title
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 52px sans-serif';
        ctx.fillText(item.title, 80, 660);

        let currentY = 710;

        // 3. Subtitle / Role / Genre
        if (item.subtitle) {
          ctx.fillStyle = '#d3da0c';
          ctx.font = 'bold 26px sans-serif';
          ctx.fillText(item.subtitle, 80, currentY);
          currentY += 45;
        }

        // 4. Location / City
        let locationStr = item.location || item.city || '';
        if (locationStr) {
          if (!locationStr.toLowerCase().includes('china') && !locationStr.includes('中国')) {
            locationStr += ', China';
          }
          ctx.fillStyle = '#CCCCCC';
          ctx.font = '26px sans-serif';
          ctx.fillText(`📍  ${locationStr}`, 80, currentY);
          currentY += 45;
        }

        // 5. Price / Booking Fee (if available)
        if (item.price) {
          ctx.fillStyle = '#FF2D8F';
          ctx.font = 'bold 26px sans-serif';
          ctx.fillText(`🎟️  Fee: ${item.price}`, 80, currentY);
          currentY += 45;
        }

        // 6. Bio / Description Quote Card Box
        if (cleanDescription) {
          currentY += 15;
          const cardX = 80, cardY = currentY, cardW = 920, cardH = 190, cardR = 20;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
          ctx.beginPath();
          ctx.roundRect(cardX, cardY, cardW, cardH, cardR);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = '#DDDDDD';
          ctx.font = 'italic 24px sans-serif';

          let bioWords = cleanDescription.split(' ');
          let bioLine = '"';
          let bioY = cardY + 48;
          let linesCount = 0;

          for (let n = 0; n < bioWords.length; n++) {
            let testLine = bioLine + bioWords[n] + ' ';
            let metrics = ctx.measureText(testLine);
            if (metrics.width > 860 && n > 0) {
              ctx.fillText(bioLine, cardX + 30, bioY);
              bioLine = bioWords[n] + ' ';
              bioY += 38;
              linesCount++;
              if (linesCount >= 3) {
                bioLine += '..."';
                break;
              }
            } else {
              bioLine = testLine;
            }
          }
          if (linesCount < 3) {
            ctx.fillText(bioLine.trim() + '"', cardX + 30, bioY);
          }
        }

      } else {
        // --- EVENT POSTER LAYOUT ---
        const x = 80, y = 140, w = 920, h = 580, r = 32;
        if (targetImageSrc) {
          try {
            const img = await loadImage(targetImageSrc);
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.arcTo(x + w, y, x + w, y + h, r);
            ctx.arcTo(x + w, y + h, x, y + h, r);
            ctx.arcTo(x, y + h, x, y, r);
            ctx.arcTo(x, y, x + w, y, r);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(img, x, y, w, h);
            ctx.restore();
            imgLoaded = true;
          } catch {}
        }

        if (!imgLoaded) {
          ctx.fillStyle = '#1A1A1A';
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 32);
          ctx.fill();
          ctx.fillStyle = '#d3da0c';
          ctx.font = 'bold 72px sans-serif';
          ctx.fillText(item.title.substring(0, 2).toUpperCase(), 480, 450);
        }

        // Category Pill Badge
        const badgeY = 760;
        ctx.fillStyle = 'rgba(211, 218, 12, 0.2)';
        ctx.beginPath();
        ctx.roundRect(80, badgeY, 220, 48, 24);
        ctx.fill();
        ctx.strokeStyle = 'rgba(211, 218, 12, 0.5)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#d3da0c';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText(item.type.toUpperCase(), 110, badgeY + 32);

        // Event Title
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 56px sans-serif';
        const maxTitleWidth = 920;
        let words = item.title.split(' ');
        let line = '';
        let yPos = badgeY + 110;
        for (let n = 0; n < words.length; n++) {
          let testLine = line + words[n] + ' ';
          let metrics = ctx.measureText(testLine);
          if (metrics.width > maxTitleWidth && n > 0) {
            ctx.fillText(line, 80, yPos);
            line = words[n] + ' ';
            yPos += 70;
          } else {
            line = testLine;
          }
        }
        ctx.fillText(line, 80, yPos);
        yPos += 50;

        // Date / Location Details
        if (item.date) {
          ctx.fillStyle = '#CCCCCC';
          ctx.font = '28px sans-serif';
          ctx.fillText(`📅  ${item.date}`, 80, yPos);
          yPos += 45;
        }
        if (item.location) {
          ctx.fillStyle = '#CCCCCC';
          ctx.font = '28px sans-serif';
          ctx.fillText(`📍  ${item.location}`, 80, yPos);
          yPos += 45;
        }
      }

      // Bottom Card Divider
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(80, 1180);
      ctx.lineTo(1000, 1180);
      ctx.stroke();

      // Bottom Footer with QR Code Container
      const qrSvg = document.getElementById('poster-qr-code-svg');
      if (qrSvg) {
        const svgData = new XMLSerializer().serializeToString(qrSvg);
        const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
        const blobURL = window.URL.createObjectURL(svgBlob);

        const qrImg = await loadImage(blobURL);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(80, 1210, 180, 180, 20);
        ctx.fill();
        ctx.drawImage(qrImg, 95, 1225, 150, 150);
      }

      // Scan Call To Action
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('Scan QR Code to View', 290, 1280);

      ctx.fillStyle = '#888888';
      ctx.font = '24px sans-serif';
      ctx.fillText('Available live on sounditent.com', 290, 1330);

      // Export Canvas to PNG Image
      const imageUri = canvas.toDataURL('image/png');
      const mime = 'image/png';
      const bstr = atob(imageUri.split(',')[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
      }
      const blob = new Blob([u8arr], { type: mime });
      const fileName = `soundit-${item.type}-${item.id}-poster.png`;
      const file = new File([blob], fileName, { type: mime });

      // 1. Try Web Share API with File (iOS Safari 15+ & Chrome Mobile)
      // Opens native OS sheet with "Save Image" button to write straight to Photos / Gallery
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `Sound It - ${item.title}`,
            text: `Save poster to Photo Gallery`
          });
          toast.success(t('common.posterSavedToGallery', 'Choose "Save Image" to add to your Photo Gallery!'));
          return;
        } catch {
          // User canceled or fallback needed
        }
      }

      // 2. Try Capacitor Native App Share Sheet if available
      try {
        if (CapShare) {
          await CapShare.share({
            title: `Sound It - ${item.title}`,
            text: `Save poster to Photo Gallery`,
            url: imageUri,
            dialogTitle: 'Save Image to Photos / Gallery'
          });
          toast.success(t('common.posterSavedToGallery', 'Choose "Save Image" to add to your Photo Gallery!'));
          return;
        }
      } catch {
        // Fallback
      }

      // 3. Fallback: Blob URL download for desktop / browsers
      const blobUrl = URL.createObjectURL(blob);
      const downloadLink = document.createElement('a');
      downloadLink.download = fileName;
      downloadLink.href = blobUrl;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);

      toast.success(t('common.posterSavedToGallery', 'Poster downloaded to your device!'));
    } catch (err) {
      console.error('Poster generation error:', err);
      toast.error('Failed to download poster image.');
    } finally {
      setIsGeneratingPoster(false);
    }
  };

  if (!isOpen) return null;

  const cleanDisplayUrl = shareUrl.replace(/^https?:\/\//, '');

  const modalElement = (
    <AnimatePresence>
      <div
        data-modal-open="true"
        className="fixed inset-0 bg-black/65 dark:bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center z-[100000] p-0 sm:p-4 overflow-y-auto"
      >
        {/* Backdrop dismiss */}
        <div className="fixed inset-0" onClick={onClose} />

        <motion.div
          initial={{ opacity: 0, y: 60, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 60, scale: 0.98 }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          className="relative z-10 bg-white dark:bg-[#0e110d] border-t sm:border border-black/10 dark:border-white/10 rounded-t-[32px] sm:rounded-3xl max-w-md w-full overflow-hidden shadow-2xl flex flex-col max-h-[92dvh] pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))] sm:pb-6 my-0 sm:my-auto"
        >
          {/* Top Drag Handle */}
          <div className="pt-3 pb-1">
            <div className="w-12 h-1 bg-black/15 dark:bg-white/20 rounded-full mx-auto" />
          </div>

          {/* Header Row */}
          <div className="flex items-center justify-between px-5 pt-2 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#d3da0c]/15 dark:bg-[#d3da0c]/10 border border-[#d3da0c]/40 dark:border-[#233818]/25 dark:border-[#D4E600]/30 flex items-center justify-center shrink-0">
                <Share2 className="w-5 h-5 text-[#233818] dark:text-[#d3da0c]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-lg sm:text-xl font-black text-[#020b00] dark:text-white leading-tight">
                  {t('share.shareThis', 'Share this {{type}}', { type: item.type })}
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 truncate">
                  {t('share.subtitle', 'Let your friends experience what happened.')}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:text-[#020b00] dark:hover:text-white transition-colors shrink-0 ml-2"
              aria-label={t('common.close', 'Close')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Two Balanced Tabs */}
          <div className="px-5 mb-4">
            <div className="grid grid-cols-2 gap-2 p-1 bg-neutral-100 dark:bg-[#141812] border border-black/10 dark:border-white/10 rounded-2xl">
              <button
                onClick={() => setActiveTab('quick')}
                className={`py-3 px-3 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 ${
                  activeTab === 'quick'
                    ? 'bg-[#d3da0c] text-black shadow-md'
                    : 'text-gray-700 dark:text-gray-300 hover:text-[#020b00] dark:hover:text-white'
                }`}
              >
                <Share2 className="w-4 h-4 stroke-[2.5]" />
                <span>{t('share.quickShare', 'Quick Share')}</span>
              </button>
              <button
                onClick={() => setActiveTab('poster')}
                className={`py-3 px-3 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 ${
                  activeTab === 'poster'
                    ? 'bg-[#d3da0c] text-black shadow-md'
                    : 'text-gray-700 dark:text-gray-300 hover:text-[#020b00] dark:hover:text-white'
                }`}
              >
                <QrCode className="w-4 h-4 stroke-[2.5]" />
                <span>{t('share.shareCard', 'Share Card')}</span>
              </button>
            </div>
          </div>

          {/* Tab Content */}
          <div className="px-5 max-h-[70dvh] overflow-y-auto space-y-4 no-scrollbar pb-8">
            {activeTab === 'quick' && (
              <>
                {/* 1. Recap Preview Card */}
                <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-neutral-50 dark:bg-[#131711] border border-black/10 dark:border-white/10 shadow-sm dark:shadow-lg">
                  <div className="w-20 h-20 rounded-xl overflow-hidden bg-neutral-200 dark:bg-black shrink-0 relative border border-black/10 dark:border-white/10">
                    <img
                      src={displayImage}
                      alt={item.title}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = isDark
                          ? '/brand-logo-dark.png'
                          : '/brand-logo-light.png';
                      }}
                    />
                    <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                      <div className="w-7 h-7 rounded-full bg-black/60 border border-white/20 flex items-center justify-center">
                        <Play className="w-3.5 h-3.5 text-white fill-white ml-0.5" />
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <span className="inline-block px-2 py-0.5 text-[0.625rem] font-black bg-[#d3da0c]/20 dark:bg-[#d3da0c]/15 text-[#233818] dark:text-[#d3da0c] border border-[#d3da0c]/40 rounded-full uppercase tracking-wider">
                      {item.type === 'reel' ? 'REEL' : (item.type === 'post' ? 'POST' : item.type.toUpperCase())}
                    </span>
                    <h4 className="text-sm font-black text-[#020b00] dark:text-white truncate">{item.title}</h4>
                    <p className="text-xs text-gray-600 dark:text-gray-400 truncate">
                      {item.subtitle ? (item.subtitle.startsWith('By') ? item.subtitle : `By ${item.subtitle}`) : 'By creator'}
                    </p>
                    <div className="flex items-center gap-1.5 text-[#233818] dark:text-[#d3da0c] text-[0.6875rem] font-extrabold">
                      <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                        <path d="M4 10h2v4H4zm4-4h2v12H8zm4-2h2v16h-2zm4 4h2v12h-2zm4 4h2v4h-2z" />
                      </svg>
                      <span>Sound It</span>
                    </div>
                  </div>

                  <ChevronRight className="w-5 h-5 text-gray-400 dark:text-gray-500 shrink-0" />
                </div>

                {/* 2. Section Title */}
                <div>
                  <h4 className="text-sm font-extrabold text-[#020b00] dark:text-white mb-2.5">
                    {t('share.shareWithFriends', 'Share with friends')}
                  </h4>

                  {/* 3. Social Sharing Grid */}
                  <div className="grid grid-cols-4 gap-2.5">
                    {/* WeChat */}
                    <button
                      onClick={shareToWeChat}
                      className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-neutral-100 dark:bg-[#141712] border border-black/10 dark:border-white/10 hover:border-[#233818]/50 dark:hover:border-[#d3da0c]/50 active:scale-95 transition-all aspect-square group"
                    >
                      <WeChatIcon className="w-7 h-7 text-[#233818] dark:text-[#d3da0c] group-hover:scale-110 transition-transform" />
                      <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">WeChat</span>
                    </button>

                    {/* WhatsApp */}
                    <button
                      onClick={shareToWhatsApp}
                      className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-neutral-100 dark:bg-[#141712] border border-black/10 dark:border-white/10 hover:border-[#233818]/50 dark:hover:border-[#d3da0c]/50 active:scale-95 transition-all aspect-square group"
                    >
                      <WhatsAppIcon className="w-7 h-7 text-[#233818] dark:text-[#d3da0c] group-hover:scale-110 transition-transform" />
                      <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">WhatsApp</span>
                    </button>

                    {/* iMessage / SMS */}
                    <button
                      onClick={shareToSMS}
                      className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-neutral-100 dark:bg-[#141712] border border-black/10 dark:border-white/10 hover:border-[#233818]/50 dark:hover:border-[#d3da0c]/50 active:scale-95 transition-all aspect-square group"
                    >
                      <IMessageIcon className="w-7 h-7 text-[#233818] dark:text-[#d3da0c] group-hover:scale-110 transition-transform" />
                      <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">{isIOSDevice() ? 'iMessage' : 'Messages'}</span>
                    </button>

                    {/* X */}
                    <button
                      onClick={shareToX}
                      className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-neutral-100 dark:bg-[#141712] border border-black/10 dark:border-white/10 hover:border-[#233818]/50 dark:hover:border-[#d3da0c]/50 active:scale-95 transition-all aspect-square group"
                    >
                      <XIcon className="w-6 h-6 text-[#233818] dark:text-[#d3da0c] group-hover:scale-110 transition-transform" />
                      <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">X</span>
                    </button>

                    {/* Instagram */}
                    <button
                      onClick={() => handleSocialAppShare('Instagram', 'instagram://app', 'https://www.instagram.com/')}
                      className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-neutral-100 dark:bg-[#141712] border border-black/10 dark:border-white/10 hover:border-[#233818]/50 dark:hover:border-[#d3da0c]/50 active:scale-95 transition-all aspect-square group"
                    >
                      <InstagramIcon className="w-7 h-7 text-[#233818] dark:text-[#d3da0c] group-hover:scale-110 transition-transform" />
                      <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">Instagram</span>
                    </button>

                    {/* TikTok */}
                    <button
                      onClick={() => handleSocialAppShare('TikTok', 'tiktok://', 'https://www.tiktok.com/')}
                      className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-neutral-100 dark:bg-[#141712] border border-black/10 dark:border-white/10 hover:border-[#233818]/50 dark:hover:border-[#d3da0c]/50 active:scale-95 transition-all aspect-square group"
                    >
                      <TikTokIcon className="w-7 h-7 text-[#233818] dark:text-[#d3da0c] group-hover:scale-110 transition-transform" />
                      <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">TikTok</span>
                    </button>

                    {/* 小红书 */}
                    <button
                      onClick={() => handleSocialAppShare('小红书', 'xhsdiscover://home', 'https://www.xiaohongshu.com/')}
                      className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-neutral-100 dark:bg-[#141712] border border-black/10 dark:border-white/10 hover:border-[#233818]/50 dark:hover:border-[#d3da0c]/50 active:scale-95 transition-all aspect-square group"
                    >
                      <RedNoteIcon className="w-7 h-7 text-[#233818] dark:text-[#d3da0c] group-hover:scale-110 transition-transform" />
                      <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">小红书</span>
                    </button>

                    {/* More / Native */}
                    <button
                      onClick={handleNativeShare}
                      className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-neutral-100 dark:bg-[#141712] border border-black/10 dark:border-white/10 hover:border-[#233818]/50 dark:hover:border-[#d3da0c]/50 active:scale-95 transition-all aspect-square group"
                    >
                      <Share2 className="w-6 h-6 text-[#233818] dark:text-[#d3da0c] group-hover:scale-110 transition-transform" />
                      <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">{t('nav.more', 'More')}</span>
                    </button>
                  </div>
                </div>

                {/* 4. Recap Link Section */}
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-neutral-100 dark:bg-[#141712] border border-black/10 dark:border-white/10">
                  <Link2 className="w-5 h-5 text-[#233818] dark:text-[#d3da0c] shrink-0 stroke-[2.5]" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-extrabold text-[#020b00] dark:text-white">{t('share.shareLink', 'Share link')}</p>
                    <p className="text-xs text-gray-600 dark:text-gray-400 truncate font-mono mt-0.5">
                      {cleanDisplayUrl}
                    </p>
                  </div>
                  <button
                    onClick={handleCopyLink}
                    className="px-4 py-2.5 rounded-xl bg-[#d3da0c] text-black font-black text-xs flex items-center gap-1.5 active:scale-95 transition-all shadow-md shrink-0 hover:bg-[#bbc10b]"
                  >
                    {copied ? <Check className="w-4 h-4 stroke-[2.5]" /> : <Copy className="w-4 h-4 stroke-[2.5]" />}
                    <span>{copied ? t('common.copied', 'Copied') : t('common.copy', 'Copy')}</span>
                  </button>
                </div>
              </>
            )}

            {/* Share Card & Poster Tab */}
            {activeTab === 'poster' && (
              <div className="space-y-4">
                {/* Visual Poster Preview Card */}
                <div className="relative bg-gradient-to-br from-[#181818] via-[#101010] to-[#080808] border border-[#233818]/25 dark:border-[#D4E600]/30 rounded-2xl overflow-hidden p-4 shadow-[0_0_35px_rgba(0,0,0,0.8)]">
                  {/* Neon top accent line */}
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#d3da0c] to-transparent opacity-80" />

                  {/* Poster Header */}
                  <div className="flex items-center justify-between mb-3.5 border-b border-white/8 pb-2.5">
                    <div className="flex items-center gap-2">
                      <img
                        src={isDark ? "/brand-logo-dark.png" : "/brand-logo-light.png"}
                        alt="Sound It"
                        className="h-6 w-auto object-contain drop-shadow-[0_0_10px_rgba(211,218,12,0.3)]"
                      />
                    </div>
                    <span className="px-2.5 py-0.5 bg-[#d3da0c]/15 text-[#d3da0c] border border-[#233818]/25 dark:border-[#D4E600]/30 text-[0.625rem] font-bold rounded-full uppercase tracking-wider">
                      OFFICIAL {item.type}
                    </span>
                  </div>

                  {/* Poster Image / Avatar Container */}
                  <div className="relative rounded-xl overflow-hidden mb-3 border border-white/10 bg-black/80 flex items-center justify-center min-h-[190px]">
                    <img
                      src={displayImage}
                      alt={item.title}
                      className={`object-cover ${item.type === 'event' ? 'w-full h-48' : 'w-36 h-36 rounded-2xl my-3 shadow-[0_0_25px_rgba(211,218,12,0.35)] border-2 border-[#d3da0c]'}`}
                      onError={(e) => { (e.target as HTMLImageElement).src = '/android-chrome-512x512.png'; }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent pointer-events-none" />
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-base font-bold text-white line-clamp-1">{item.title}</h3>
                          <VerificationBadge size="xs" />
                        </div>
                        {item.subtitle && <p className="text-xs text-gray-300 line-clamp-1">{item.subtitle}</p>}
                      </div>
                    </div>
                  </div>

                  {/* Item Details */}
                  <div className="space-y-1.5 mb-4 text-xs text-gray-300">
                    {item.date && (
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-[#d3da0c]" />
                        <span>{item.date}</span>
                      </div>
                    )}
                    {item.location && (
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[#d3da0c]" />
                        <span className="truncate">{item.location}</span>
                      </div>
                    )}
                  </div>

                  {/* QR Code Section */}
                  <div className="flex items-center justify-between pt-3 border-t border-white/10 bg-black/40 p-3 rounded-xl">
                    <div>
                      <p className="text-xs font-bold text-white">{t('common.scanQrCode', 'Scan QR Code')}</p>
                      <p className="text-[0.6875rem] text-gray-400">{t('common.scanQrToView', 'View live details on Sound It')}</p>
                    </div>

                    <div className="w-16 h-16 bg-white p-1 rounded-lg shrink-0 flex items-center justify-center">
                      <QRCodeSVG
                        id="poster-qr-code-svg"
                        value={shareUrl}
                        size={56}
                        level="H"
                        includeMargin={false}
                      />
                    </div>
                  </div>
                </div>

                {/* Poster Download Button */}
                <button
                  onClick={handleDownloadPoster}
                  disabled={isGeneratingPoster}
                  className="w-full py-3.5 bg-[#d3da0c] text-black font-extrabold text-sm rounded-xl hover:bg-[#bbc10b] transition-colors flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 active:scale-98"
                >
                  <Download className="w-4 h-4" />
                  <span>{isGeneratingPoster ? (t('common.generatingPoster', 'Generating Poster...')) : (t('common.downloadPoster', 'Save Poster to Gallery'))}</span>
                </button>

                {/* WeChat / Social Media Sharing Tip */}
                <div className="bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl p-3 flex items-start gap-2.5">
                  <ImageIcon className="w-4 h-4 text-[#233818] dark:text-[#d3da0c] shrink-0 mt-0.5" />
                  <div className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed">
                    <p className="font-semibold text-[#020b00] dark:text-white mb-0.5">{t('share.galleryTipTitle', 'Photo Gallery Access & Sharing:')}</p>
                    <p className="text-gray-600 dark:text-gray-400">
                      {t('common.wechatShareTip', 'Saving the poster stores the image in your Photo Gallery / Downloads. Allow gallery access if prompted by your phone.')}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalElement, document.body)
    : modalElement;
}
