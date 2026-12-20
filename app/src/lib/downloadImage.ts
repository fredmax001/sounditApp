import { Capacitor, registerPlugin } from '@capacitor/core';

interface SoundItMediaPluginInterface {
  saveToPhotos(options: {
    base64Data?: string;
    imageUrl?: string;
    filename?: string;
  }): Promise<{ saved: boolean }>;
}

const SoundItMedia = registerPlugin<SoundItMediaPluginInterface>('SoundItMedia');

export type SaveQrOutcome = 'wechat' | 'native' | 'share' | 'download' | 'cancelled';

export interface SaveQrOptions {
  filename?: string;
  imgElement?: HTMLImageElement | null;
  quietZonePx?: number;
  title?: string;
}

function loadImageElement(src: string, crossOrigin?: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'));
    img.src = src;
  });
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('READER_FAILED'));
      }
    };
    reader.onerror = () => reject(new Error('READER_ERROR'));
    reader.readAsDataURL(blob);
  });
}

async function drawImageToPaddedPngBlob(
  source: HTMLImageElement,
  quietZonePx = 24
): Promise<Blob> {
  const width = source.naturalWidth || source.width || 400;
  const height = source.naturalHeight || source.height || 400;
  const pad = Math.max(0, quietZonePx);

  const canvas = document.createElement('canvas');
  canvas.width = width + pad * 2;
  canvas.height = height + pad * 2;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, pad, pad, width, height);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('CANVAS_TO_BLOB_FAILED'));
    }, 'image/png');
  });
}

/**
 * Converts a QR image URL (or rendered <img> element) into a clean PNG Blob
 * surrounded by a white quiet-zone border so payment scanners always decode it.
 */
async function renderQrToPaddedPngBlob(
  absUrl: string,
  imgElement?: HTMLImageElement | null,
  quietZonePx = 24
): Promise<Blob | null> {
  // 1. Try CORS-safe fetch -> object URL -> offscreen canvas -> PNG Blob
  try {
    const res = await fetch(absUrl, { mode: 'cors', credentials: 'omit' });
    if (res.ok) {
      const fetchedBlob = await res.blob();
      const objUrl = URL.createObjectURL(fetchedBlob);
      try {
        const img = await loadImageElement(objUrl);
        return await drawImageToPaddedPngBlob(img, quietZonePx);
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }
  } catch {
    // Fall through to crossOrigin Image / existing element attempts
  }

  // 2. Try loading directly with anonymous crossOrigin
  try {
    const img = await loadImageElement(absUrl, 'anonymous');
    return await drawImageToPaddedPngBlob(img, quietZonePx);
  } catch {
    // Fall through
  }

  // 3. Try existing same-origin <img> ref if already decoded cleanly
  if (imgElement && imgElement.complete && (imgElement.naturalWidth || imgElement.width) > 0) {
    try {
      return await drawImageToPaddedPngBlob(imgElement, quietZonePx);
    } catch {
      // Tainted canvas — caller handles native URL download or web fallback
    }
  }

  return null;
}

/**
 * Saves an already-generated PNG Blob to the user's device across:
 * - WeChat WebView: returns 'wechat' so UI prompts long-press on the rendered <img>
 * - Native iOS/Android (Capacitor): saves directly to Photos/Gallery via SoundItMedia plugin
 * - iOS Safari / Standalone PWA: triggers Web Share Sheet via File API
 * - Desktop / Android Chrome: triggers PNG Blob download with clean revocation
 */
export async function savePngBlobToDevice(
  pngBlob: Blob,
  options: { filename?: string; title?: string; fallbackUrl?: string } = {}
): Promise<SaveQrOutcome> {
  const filename = options.filename || 'soundit-qr-card.png';
  const shareTitle = options.title || 'Sound It QR Card';

  if (/micromessenger/i.test(navigator.userAgent)) {
    return 'wechat';
  }

  if (Capacitor.isNativePlatform()) {
    const base64Data = await blobToDataUrl(pngBlob);
    try {
      await SoundItMedia.saveToPhotos({
        base64Data,
        imageUrl: options.fallbackUrl,
        filename,
      });
      return 'native';
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      if (msg.includes('PERMISSION_DENIED')) {
        throw new Error('PERMISSION_DENIED');
      }
      throw new Error(msg || 'NATIVE_SAVE_FAILED');
    }
  }

  try {
    const file = new File([pngBlob], filename, { type: 'image/png' });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] }) &&
      typeof navigator.share === 'function'
    ) {
      try {
        await navigator.share({
          files: [file],
          title: shareTitle,
        });
        return 'share';
      } catch (err: any) {
        if (err?.name === 'AbortError' || String(err?.message || '').toLowerCase().includes('cancel')) {
          return 'cancelled';
        }
      }
    }
  } catch {
    // Continue to anchor download fallback
  }

  const objectUrl = URL.createObjectURL(pngBlob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return 'download';
}

/**
 * Cross-platform QR code saver:
 * - WeChat WebView: instructs native long-press on the rendered <img>
 * - Native iOS/Android (Capacitor): saves padded PNG directly to Photos/Gallery via native plugin
 * - iOS Safari / Standalone PWA: triggers Web Share Sheet (Save Image) via File API
 * - Desktop / Android Chrome: triggers PNG Blob download with clean revocation
 */
export async function saveQrCodeToDevice(
  qrUrl: string,
  options: SaveQrOptions = {}
): Promise<SaveQrOutcome> {
  if (!qrUrl) {
    throw new Error('MISSING_QR_URL');
  }

  const filename = options.filename || 'soundit-payment-qr.png';
  const quietZonePx = options.quietZonePx ?? 24;
  const shareTitle = options.title || 'Sound It Payment QR';

  // 1. WeChat In-App Browser: long-press on the rendered <img> works reliably
  if (/micromessenger/i.test(navigator.userAgent)) {
    return 'wechat';
  }

  // 2. Generate padded PNG Blob (24px white quiet zone)
  const pngBlob = await renderQrToPaddedPngBlob(qrUrl, options.imgElement, quietZonePx);

  if (pngBlob) {
    return savePngBlobToDevice(pngBlob, {
      filename,
      title: shareTitle,
      fallbackUrl: qrUrl,
    });
  }

  // 3. Native iOS & Android fallback when Blob decode is CORS-blocked
  if (Capacitor.isNativePlatform()) {
    try {
      await SoundItMedia.saveToPhotos({
        imageUrl: qrUrl,
        filename,
      });
      return 'native';
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      if (msg.includes('PERMISSION_DENIED')) {
        throw new Error('PERMISSION_DENIED');
      }
      throw new Error(msg || 'NATIVE_SAVE_FAILED');
    }
  }

  // 4. Web fallback when Blob (CORS-blocked remote host) could not be rasterized
  const anchor = document.createElement('a');
  anchor.href = qrUrl;
  anchor.download = filename;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return 'download';
}

/**
 * General utility to save / download any image directly to the user's device.
 * Works across desktop browsers, iOS Safari, Android Chrome, and PWA/Capacitor.
 */
export async function saveImageToDevice(imageUrl: string, suggestedFilename?: string): Promise<boolean> {
  if (!imageUrl) return false;

  const defaultExt = imageUrl.split('.').pop()?.split('?')[0] || 'jpg';
  const cleanName = suggestedFilename
    ? (suggestedFilename.includes('.') ? suggestedFilename : `${suggestedFilename}.${defaultExt}`)
    : `soundit-photo-${Date.now()}.${defaultExt}`;

  try {
    const res = await fetch(imageUrl, { mode: 'cors' });
    if (res.ok) {
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = cleanName;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 3000);
      return true;
    }
  } catch (err) {
    console.warn('Blob fetch failed, falling back to direct anchor download', err);
  }

  try {
    const anchor = document.createElement('a');
    anchor.href = imageUrl;
    anchor.download = cleanName;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  } catch (err) {
    console.error('Failed to trigger download', err);
    window.open(imageUrl, '_blank');
    return false;
  }
}
