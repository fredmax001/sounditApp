import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import { savePngBlobToDevice, type SaveQrOutcome } from './downloadImage';
import { slugify } from './slug';

export interface EventQrTierLike {
  id?: number | string;
  name?: string | null;
  price?: number | string | null;
  quantity?: number | null;
  quantity_sold?: number | null;
  sale_start?: string | null;
  sale_end?: string | null;
  status?: string | null;
}

export interface EventQrCardData {
  id: number | string;
  title?: string | null;
  subtitle?: string | null;
  description?: string | null;
  start_date?: string | null;
  venue_name?: string | null;
  venue?: { name?: string | null; address?: string | null } | null;
  address?: string | null;
  location?: string | null;
  city?: string | null;
  organizer_name?: string | null;
  organizer?: { organization_name?: string | null; name?: string | null } | null;
  event_type?: string | null;
  tags?: string[] | null;
  ticket_price?: number | string | null;
  ticket_tiers?: EventQrTierLike[] | null;
  share_url?: string | null;
  slug?: string | null;
}

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1440;
const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

export function getCanonicalEventUrl(event: EventQrCardData): string {
  const idStr = String(event.id || '').trim();
  if (idStr) {
    return `https://sounditent.com/events/${idStr}`;
  }
  return event.share_url || 'https://sounditent.com/events';
}

export function resolveEventLowestAvailablePriceLabel(event: EventQrCardData): string {
  const tiers = Array.isArray(event.ticket_tiers) ? event.ticket_tiers : [];
  const nowMs = Date.now();
  const available = tiers
    .filter((t) => {
      const st = String(t.status || '').toLowerCase();
      if (st === 'sold_out' || st === 'closed' || st === 'ended') return false;
      if (t.sale_end && !Number.isNaN(Date.parse(t.sale_end)) && nowMs > Date.parse(t.sale_end)) {
        return false;
      }
      if (t.quantity != null && Number(t.quantity) > 0 && Number(t.quantity_sold || 0) >= Number(t.quantity)) {
        return false;
      }
      return t.price != null && !Number.isNaN(Number(t.price));
    })
    .map((t) => ({
      name: String(t.name || '').trim(),
      price: Number(t.price),
    }))
    .sort((a, b) => a.price - b.price);

  if (available.length > 0) {
    const lowest = available[0];
    if (lowest.price <= 0) return 'FREE ENTRY';
    if (lowest.name) {
      return `${lowest.name.toUpperCase()} • ¥${formatPriceNumber(lowest.price)}`;
    }
    return `FROM ¥${formatPriceNumber(lowest.price)}`;
  }

  if (event.ticket_price != null && !Number.isNaN(Number(event.ticket_price))) {
    const p = Number(event.ticket_price);
    if (p <= 0) return 'FREE ENTRY';
    return `FROM ¥${formatPriceNumber(p)}`;
  }

  return 'FREE ENTRY';
}

function formatPriceNumber(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.00$/, '');
}

function loadLocalAsset(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

interface SynchronousQrVector {
  numCells: number;
  fgPath: string;
}

const TRANSPARENT_1PX_GIF =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function buildQrVectorSync(url: string, size: number, emblemExcavationPx: number): SynchronousQrVector {
  const svgMarkup = renderToStaticMarkup(
    createElement(QRCodeSVG, {
      value: url,
      size,
      level: 'H',
      includeMargin: true,
      marginSize: 2,
      bgColor: '#FFFFFF',
      fgColor: '#000000',
      imageSettings: {
        src: TRANSPARENT_1PX_GIF,
        width: emblemExcavationPx,
        height: emblemExcavationPx,
        excavate: true,
      },
    })
  );

  const vbMatch = svgMarkup.match(/viewBox="0 0 (\d+) (\d+)"/i);
  const numCells = vbMatch ? Number(vbMatch[1]) : 33;
  // QRCodeSVG renders two <path> elements: background rect then foreground modules path
  const paths = Array.from(svgMarkup.matchAll(/<path[^>]*\sd="([^"]+)"/gi));
  const fgPath = paths.length > 0 ? paths[paths.length - 1][1] : '';
  if (!fgPath || !numCells) {
    throw new Error('QR_VECTOR_GENERATION_FAILED');
  }
  return { numCells, fgPath };
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  const pushWrappedToken = (token: string) => {
    for (const ch of token) {
      const candidate = current + ch;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = ch;
        if (lines.length >= maxLines) return;
      }
    }
  };

  for (const word of words) {
    if (lines.length >= maxLines) break;
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      pushWrappedToken(word);
    } else {
      lines.push(current);
      current = '';
      if (lines.length >= maxLines) break;
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        pushWrappedToken(word);
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines) {
    const joined = lines.join(' ');
    if (joined.length < clean.length) {
      let last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = `${last}…`;
    }
  }

  return lines.slice(0, maxLines);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

function drawNotchedTicketPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  notchR: number
) {
  ctx.beginPath();
  ctx.moveTo(x + notchR, y);
  ctx.lineTo(x + w - notchR, y);
  ctx.arc(x + w, y, notchR, Math.PI, Math.PI * 0.5, true);
  ctx.lineTo(x + w, y + h - notchR);
  ctx.arc(x + w, y + h, notchR, Math.PI * 1.5, Math.PI, true);
  ctx.lineTo(x + notchR, y + h);
  ctx.arc(x, y + h, notchR, 0, Math.PI * 1.5, true);
  ctx.lineTo(x, y + notchR);
  ctx.arc(x, y, notchR, Math.PI * 0.5, 0, true);
  ctx.closePath();
}

function drawHalftoneDots(ctx: CanvasRenderingContext2D) {
  ctx.save();
  // Top-right fading lime halftone cluster
  const step = 22;
  for (let gx = CARD_WIDTH - 460; gx <= CARD_WIDTH + 20; gx += step) {
    for (let gy = -10; gy <= 420; gy += step) {
      const dx = (gx - (CARD_WIDTH - 90)) / 380;
      const dy = (gy - 80) / 360;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1.05) continue;
      const falloff = Math.max(0, 1 - dist);
      const radius = 1.6 + falloff * 3.6;
      const alpha = 0.04 + falloff * 0.24;
      ctx.fillStyle = `rgba(212, 230, 0, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(gx, gy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Bottom-left fading lime halftone cluster
  for (let gx = -10; gx <= 440; gx += step) {
    for (let gy = CARD_HEIGHT - 440; gy <= CARD_HEIGHT + 10; gy += step) {
      const dx = (gx - 90) / 360;
      const dy = (gy - (CARD_HEIGHT - 120)) / 340;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1.05) continue;
      const falloff = Math.max(0, 1 - dist);
      const radius = 1.6 + falloff * 3.4;
      const alpha = 0.04 + falloff * 0.22;
      ctx.fillStyle = `rgba(212, 230, 0, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(gx, gy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawHarmonicWaves(ctx: CanvasRenderingContext2D, centerY: number) {
  ctx.save();
  const waves = 9;
  for (let i = 0; i < waves; i++) {
    const phase = i * 0.42;
    const amp = 26 + i * 7;
    const alpha = 0.05 + (i % 3 === 0 ? 0.06 : 0.02);
    ctx.strokeStyle = `rgba(212, 230, 0, ${alpha.toFixed(3)})`;
    ctx.lineWidth = i % 2 === 0 ? 1.5 : 1.0;
    ctx.beginPath();
    for (let x = 0; x <= CARD_WIDTH; x += 12) {
      const normX = x / CARD_WIDTH;
      const envelope = Math.sin(normX * Math.PI);
      const y = centerY + Math.sin(normX * Math.PI * 3.2 + phase) * amp * (0.45 + envelope * 0.65);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawCalendarVectorIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.strokeStyle = '#D4E600';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeRect(x, y + 3, size, size - 3);
  ctx.beginPath();
  ctx.moveTo(x + size * 0.28, y);
  ctx.lineTo(x + size * 0.28, y + 6);
  ctx.moveTo(x + size * 0.72, y);
  ctx.lineTo(x + size * 0.72, y + 6);
  ctx.moveTo(x, y + size * 0.36);
  ctx.lineTo(x + size, y + size * 0.36);
  ctx.stroke();
  ctx.restore();
}

function drawPinVectorIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.strokeStyle = '#D4E600';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const cx = x + size / 2;
  ctx.beginPath();
  ctx.arc(cx, y + size * 0.38, size * 0.3, Math.PI, 0, false);
  ctx.quadraticCurveTo(cx + size * 0.32, y + size * 0.62, cx, y + size);
  ctx.quadraticCurveTo(cx - size * 0.32, y + size * 0.62, cx - size * 0.3, y + size * 0.38);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, y + size * 0.38, size * 0.1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawHostVectorIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.strokeStyle = '#D4E600';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size * 0.34, size * 0.22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size * 0.96, size * 0.38, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.restore();
}

function drawLinkVectorIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.strokeStyle = '#233818';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(x + size * 0.34, y + size * 0.66, size * 0.22, Math.PI * 0.25, Math.PI * 1.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + size * 0.66, y + size * 0.34, size * 0.22, Math.PI * 1.25, Math.PI * 0.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + size * 0.38, y + size * 0.62);
  ctx.lineTo(x + size * 0.62, y + size * 0.38);
  ctx.stroke();
  ctx.restore();
}

function drawWeChatVectorBadge(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.fillStyle = '#07C160';
  drawRoundedRectPath(ctx, x, y, size, size, size * 0.24);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(x + size * 0.42, y + size * 0.45, size * 0.27, size * 0.21, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + size * 0.63, y + size * 0.6, size * 0.21, size * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#07C160';
  ctx.beginPath();
  ctx.arc(x + size * 0.34, y + size * 0.43, 1.8, 0, Math.PI * 2);
  ctx.arc(x + size * 0.49, y + size * 0.43, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAlipayVectorBadge(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.fillStyle = '#1677FF';
  drawRoundedRectPath(ctx, x, y, size, size, size * 0.24);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.round(size * 0.56)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('支', x + size / 2, y + size / 2 + 1);
  ctx.restore();
}

function drawTriangleOrnament(
  ctx: CanvasRenderingContext2D,
  startX: number,
  centerY: number,
  width: number
) {
  ctx.save();
  ctx.strokeStyle = '#B8C400';
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  const step = 14;
  ctx.beginPath();
  let up = true;
  for (let x = startX; x <= startX + width; x += step) {
    const y = up ? centerY - 6 : centerY + 6;
    if (x === startX) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    up = !up;
  }
  ctx.stroke();
  ctx.restore();
}

export async function renderEventShareQrCardPng(event: EventQrCardData): Promise<Blob> {
  const canonicalUrl = getCanonicalEventUrl(event);
  const qrSize = 376;
  const emblemDiam = Math.round(qrSize * 0.145);
  const emblemExcavationPx = emblemDiam + 8;
  const qrVector = buildQrVectorSync(canonicalUrl, qrSize, emblemExcavationPx);

  const [logoImg, drumImg] = await Promise.all([
    loadLocalAsset('/logo-dark.png'),
    loadLocalAsset('/intro_drum.png'),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

  // 1. Full-bleed Deep Forest Black canvas (#060D06) + Electric Lime glows
  ctx.fillStyle = '#060D06';
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const topLeftGlow = ctx.createRadialGradient(180, 120, 20, 180, 120, 420);
  topLeftGlow.addColorStop(0, 'rgba(212, 230, 0, 0.18)');
  topLeftGlow.addColorStop(1, 'rgba(212, 230, 0, 0)');
  ctx.fillStyle = topLeftGlow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const centerCardGlow = ctx.createRadialGradient(CARD_WIDTH / 2, 855, 60, CARD_WIDTH / 2, 855, 560);
  centerCardGlow.addColorStop(0, 'rgba(212, 230, 0, 0.22)');
  centerCardGlow.addColorStop(0.55, 'rgba(212, 230, 0, 0.08)');
  centerCardGlow.addColorStop(1, 'rgba(212, 230, 0, 0)');
  ctx.fillStyle = centerCardGlow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  drawHalftoneDots(ctx);
  drawHarmonicWaves(ctx, 845);

  const padX = 68;

  // 2. Top Header Row
  if (logoImg) {
    const logoH = 92;
    const logoW = Math.round((logoImg.width / logoImg.height) * logoH);
    ctx.drawImage(logoImg, padX, 58, logoW, logoH);
  } else {
    ctx.fillStyle = '#D4E600';
    ctx.font = `900 58px ${FONT_STACK}`;
    ctx.textBaseline = 'top';
    ctx.fillText('SOUND It', padX, 64);
  }

  ctx.fillStyle = '#9AA89A';
  ctx.font = `600 16px ${FONT_STACK}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('······ EVENT SHAREABLE CARD ······', padX, 162);

  // Right Date Badge (#0D160D with lime glow)
  const startDate = event.start_date ? new Date(event.start_date) : new Date();
  const safeDate = Number.isNaN(startDate.getTime()) ? new Date() : startDate;
  const dayShort = safeDate.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  const monthShort = safeDate.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  const dayNum = String(safeDate.getDate());
  const yearNum = String(safeDate.getFullYear());

  const badgeW = 148;
  const badgeH = 148;
  const badgeX = CARD_WIDTH - padX - badgeW;
  const badgeY = 56;

  ctx.save();
  ctx.shadowColor = 'rgba(212, 230, 0, 0.25)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#0D160D';
  drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 24);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(212, 230, 0, 0.45)';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 24);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#D4E600';
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.fillText(`${dayShort} • ${monthShort}`, badgeX + badgeW / 2, badgeY + 30);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 56px ${FONT_STACK}`;
  ctx.fillText(dayNum, badgeX + badgeW / 2, badgeY + 80);

  ctx.fillStyle = '#D4E600';
  ctx.font = `700 19px ${FONT_STACK}`;
  ctx.fillText(yearNum, badgeX + badgeW / 2, badgeY + 122);

  // 3. Dynamic Event Details Section
  let cursorY = 236;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const rawCategoryParts = [
    event.event_type,
    ...(Array.isArray(event.tags) ? event.tags.slice(0, 2) : []),
  ]
    .filter((v): v is string => Boolean(v && String(v).trim()))
    .map((v) => String(v).trim().toUpperCase());
  const catText = rawCategoryParts.length > 0 ? `★  ${Array.from(new Set(rawCategoryParts)).join(' • ')}` : '★  SOUND IT EVENT';

  ctx.font = `700 19px ${FONT_STACK}`;
  const catWidth = Math.min(CARD_WIDTH - padX * 2, ctx.measureText(catText).width + 44);
  ctx.fillStyle = '#0D160D';
  drawRoundedRectPath(ctx, padX, cursorY, catWidth, 42, 999);
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 230, 0, 0.4)';
  ctx.lineWidth = 1.5;
  drawRoundedRectPath(ctx, padX, cursorY, catWidth, 42, 999);
  ctx.stroke();
  ctx.fillStyle = '#D4E600';
  ctx.fillText(catText, padX + 22, cursorY + 22, catWidth - 44);

  cursorY += 68;

  // Event Headline (max 2 lines)
  const rawTitle = (event.title || 'SOUND IT LIVE EVENT').trim().toUpperCase();
  const titleFontSize = rawTitle.length > 34 ? 44 : 54;
  ctx.font = `800 ${titleFontSize}px ${FONT_STACK}`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  const titleLines = wrapLines(ctx, rawTitle, CARD_WIDTH - padX * 2, 2);
  for (const line of titleLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += titleFontSize + 8;
  }

  // Optional Event Subtitle
  const cleanSubtitle = (event.subtitle || '').trim();
  if (cleanSubtitle) {
    ctx.font = `600 28px ${FONT_STACK}`;
    ctx.fillStyle = '#D4E600';
    const subLines = wrapLines(ctx, cleanSubtitle, CARD_WIDTH - padX * 2, 1);
    for (const sline of subLines) {
      ctx.fillText(sline, padX, cursorY + 2);
      cursorY += 36;
    }
  }

  cursorY += 16;

  // Metadata stack (Date/Time, Venue/Address, Organizer)
  const fullWeekday = safeDate.toLocaleDateString('en-US', { weekday: 'long' });
  const dayPadded = String(safeDate.getDate()).padStart(2, '0');
  const monTitle = safeDate.toLocaleDateString('en-US', { month: 'short' });
  const timeFormatted = safeDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  const dateTimeLine = `${fullWeekday}, ${dayPadded} ${monTitle} ${yearNum} • ${timeFormatted}`;

  ctx.font = `500 23px ${FONT_STACK}`;
  ctx.fillStyle = '#FFFFFF';
  drawCalendarVectorIcon(ctx, padX, cursorY + 2, 24);
  ctx.fillText(dateTimeLine, padX + 38, cursorY + 1);
  cursorY += 40;

  const venueName = (event.venue?.name || event.venue_name || '').trim();
  const venueAddr = (event.venue?.address || event.address || event.location || event.city || '').trim();
  const venueCombined = [venueName, venueAddr].filter(Boolean).join(' • ') || 'Venue To Be Announced';
  ctx.font = `500 23px ${FONT_STACK}`;
  ctx.fillStyle = '#D4DDD4';
  drawPinVectorIcon(ctx, padX, cursorY + 2, 24);
  const venueLines = wrapLines(ctx, venueCombined, CARD_WIDTH - padX * 2 - 40, 2);
  for (const vline of venueLines) {
    ctx.fillText(vline, padX + 38, cursorY + 1);
    cursorY += 32;
  }
  cursorY += 8;

  const orgName = (event.organizer?.organization_name || event.organizer_name || 'Sound It Organizer').trim();
  ctx.font = `500 23px ${FONT_STACK}`;
  ctx.fillStyle = '#D4DDD4';
  drawHostVectorIcon(ctx, padX, cursorY + 2, 24);
  ctx.fillText(`Hosted by ${orgName}`, padX + 38, cursorY + 1, CARD_WIDTH - padX * 2 - 40);

  // 4. Center Ticket-Notched QR Card
  const cardX = 112;
  const cardW = CARD_WIDTH - cardX * 2;
  const cardY = Math.max(572, cursorY + 52);
  const cardH = 668;
  const notchR = 24;

  ctx.save();
  ctx.shadowColor = 'rgba(212, 230, 0, 0.28)';
  ctx.shadowBlur = 42;
  ctx.fillStyle = '#FAFAF5';
  drawNotchedTicketPath(ctx, cardX, cardY, cardW, cardH, notchR);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(212, 230, 0, 0.55)';
  ctx.lineWidth = 2.5;
  drawNotchedTicketPath(ctx, cardX + 6, cardY + 6, cardW - 12, cardH - 12, Math.max(12, notchR - 6));
  ctx.stroke();
  ctx.restore();

  // Card Header: SCAN TO BUY TICKETS with triangle ornaments
  const headerCenterY = cardY + 54;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#060D06';
  ctx.font = `800 29px ${FONT_STACK}`;
  const scanLabel = 'SCAN TO BUY TICKETS';
  ctx.fillText(scanLabel, CARD_WIDTH / 2, headerCenterY);
  const scanLabelHalfW = ctx.measureText(scanLabel).width / 2;
  drawTriangleOrnament(ctx, CARD_WIDTH / 2 - scanLabelHalfW - 108, headerCenterY, 84);
  drawTriangleOrnament(ctx, CARD_WIDTH / 2 + scanLabelHalfW + 24, headerCenterY, 84);

  // QR Frame & Viewfinder Corner Brackets
  const qrX = (CARD_WIDTH - qrSize) / 2;
  const qrY = cardY + 94;
  const bracketPad = 24;
  const bracketX = qrX - bracketPad;
  const bracketY = qrY - bracketPad;
  const bracketSize = qrSize + bracketPad * 2;
  const arm = 58;
  const br = 22;

  ctx.save();
  ctx.strokeStyle = '#D4E600';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Top-left
  ctx.beginPath();
  ctx.moveTo(bracketX, bracketY + arm);
  ctx.lineTo(bracketX, bracketY + br);
  ctx.arcTo(bracketX, bracketY, bracketX + br, bracketY, br);
  ctx.lineTo(bracketX + arm, bracketY);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(bracketX + bracketSize - arm, bracketY);
  ctx.lineTo(bracketX + bracketSize - br, bracketY);
  ctx.arcTo(bracketX + bracketSize, bracketY, bracketX + bracketSize, bracketY + br, br);
  ctx.lineTo(bracketX + bracketSize, bracketY + arm);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(bracketX, bracketY + bracketSize - arm);
  ctx.lineTo(bracketX, bracketY + bracketSize - br);
  ctx.arcTo(bracketX, bracketY + bracketSize, bracketX + br, bracketY + bracketSize, br);
  ctx.lineTo(bracketX + arm, bracketY + bracketSize);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(bracketX + bracketSize - arm, bracketY + bracketSize);
  ctx.lineTo(bracketX + bracketSize - br, bracketY + bracketSize);
  ctx.arcTo(bracketX + bracketSize, bracketY + bracketSize, bracketX + bracketSize, bracketY + bracketSize - br, br);
  ctx.lineTo(bracketX + bracketSize, bracketY + bracketSize - arm);
  ctx.stroke();
  ctx.restore();

  // Pure white quiet-zone plate + vector-sharp black QR modules + compact center emblem
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRectPath(ctx, qrX - 6, qrY - 6, qrSize + 12, qrSize + 12, 16);
  ctx.fill();

  const modScale = qrSize / qrVector.numCells;
  ctx.translate(qrX, qrY);
  ctx.scale(modScale, modScale);
  ctx.fillStyle = '#000000';
  ctx.fill(new Path2D(qrVector.fgPath));
  ctx.restore();

  const emblemCx = CARD_WIDTH / 2;
  const emblemCy = qrY + qrSize / 2;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(emblemCx, emblemCy, emblemDiam / 2 + 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#060D06';
  ctx.beginPath();
  ctx.arc(emblemCx, emblemCy, emblemDiam / 2, 0, Math.PI * 2);
  ctx.fill();

  if (drumImg) {
    const drumH = emblemDiam * 0.72;
    const drumW = drumH * (drumImg.width / drumImg.height);
    ctx.drawImage(drumImg, emblemCx - drumW / 2, emblemCy - drumH / 2, drumW, drumH);
  }
  ctx.restore();

  // Dynamic Ticket Price Pill
  const priceLabel = resolveEventLowestAvailablePriceLabel(event);
  ctx.font = `800 25px ${FONT_STACK}`;
  const pillW = Math.min(cardW - 80, Math.max(240, ctx.measureText(priceLabel).width + 64));
  const pillH = 52;
  const pillX = (CARD_WIDTH - pillW) / 2;
  const pillY = qrY + qrSize + 40;

  ctx.fillStyle = '#D4E600';
  drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 999);
  ctx.fill();

  ctx.fillStyle = '#060D06';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(priceLabel, CARD_WIDTH / 2, pillY + pillH / 2 + 1, pillW - 32);

  // Direct Event URL ONLY (no extra helper copy below!)
  ctx.font = `600 22px ${FONT_STACK}`;
  const urlW = ctx.measureText(canonicalUrl).width;
  const linkIconSize = 20;
  const linkGroupW = linkIconSize + 10 + urlW;
  const linkStartX = (CARD_WIDTH - linkGroupW) / 2;
  const linkCenterY = pillY + pillH + 38;
  drawLinkVectorIcon(ctx, linkStartX, linkCenterY - linkIconSize / 2, linkIconSize);
  ctx.fillStyle = '#233818';
  ctx.textAlign = 'left';
  ctx.fillText(canonicalUrl, linkStartX + linkIconSize + 10, linkCenterY + 1);

  // 5. Card Footer & Trust Bar
  const trustY = Math.max(cardY + cardH + 44, 1288);
  const seg1 = 'Pay securely with WeChat or ';
  const seg2 = ' Alipay • ';
  const seg3 = ' Tickets sent via email';

  ctx.font = `500 21px ${FONT_STACK}`;
  const iconSz = 26;
  const totalTrustW =
    ctx.measureText(seg1).width +
    iconSz +
    ctx.measureText(seg2).width +
    iconSz +
    ctx.measureText(seg3).width;
  let tx = (CARD_WIDTH - totalTrustW) / 2;

  ctx.fillStyle = '#D4DDD4';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(seg1, tx, trustY);
  tx += ctx.measureText(seg1).width;

  drawWeChatVectorBadge(ctx, tx, trustY - iconSz / 2, iconSz);
  tx += iconSz;

  ctx.fillStyle = '#D4DDD4';
  ctx.fillText(seg2, tx, trustY);
  tx += ctx.measureText(seg2).width;

  drawAlipayVectorBadge(ctx, tx, trustY - iconSz / 2, iconSz);
  tx += iconSz;

  ctx.fillStyle = '#D4DDD4';
  ctx.fillText(seg3, tx, trustY);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#D4E600';
  ctx.font = `800 30px ${FONT_STACK}`;
  ctx.fillText('app.sounditent.com', CARD_WIDTH / 2, trustY + 52);

  ctx.fillStyle = '#9AA89A';
  ctx.font = `600 15px ${FONT_STACK}`;
  ctx.fillText('VERIFIED EVENT • SOUND IT PLATFORM • ALL RIGHTS RESERVED', CARD_WIDTH / 2, trustY + 98);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('CANVAS_TO_BLOB_FAILED'));
    }, 'image/png');
  });
}

export async function downloadEventShareQrCard(
  event: EventQrCardData
): Promise<{ outcome: SaveQrOutcome; blob: Blob }> {
  const blob = await renderEventShareQrCardPng(event);
  const safeSlug = slugify(event.slug || event.title || String(event.id)) || String(event.id);
  const outcome = await savePngBlobToDevice(blob, {
    filename: `soundit-event-${safeSlug}-qr.png`,
    title: event.title || 'Sound It Event',
    fallbackUrl: getCanonicalEventUrl(event),
  });
  return { outcome, blob };
}
