import React, { useEffect, useMemo, useRef } from 'react';
import {
  DEFAULT_SPLASH_ACCENT,
  getActiveSeasonalTheme,
  type SeasonalTheme,
} from '@/lib/seasonalTheme';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [212, 230, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

interface BokehParticle {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  alpha: number;
  pulseSpeed: number;
  pulsePhase: number;
  useSecondary: boolean;
}

interface SnowParticle {
  kind: 'flake_sm' | 'flake_lg' | 'bokeh_sm' | 'bokeh_lg';
  x: number;
  y: number;
  size: number;
  vy: number;
  vxDrift: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  alpha: number;
  rotation: number;
  rotSpeed: number;
}

interface HolidayDecorationsProps {
  overrideHoliday?: string | null;
  theme?: SeasonalTheme | null;
  christmasMode?: boolean;
}

/**
 * Minimalist Four-Point Sparkle SVG (14x14) for Seasonal Splash Pill.
 */
export const FourPointSparkleIcon: React.FC<{ color: string }> = ({ color }) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className="shrink-0"
  >
    <path
      d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z"
      fill={color}
    />
  </svg>
);

/**
 * Luxury dark glass seasonal pill displayed 24px above the centered drum emblem
 * for non-Christmas holiday themes (hidden during the Christmas splash edition).
 */
export const SeasonalBadge: React.FC<{ theme: SeasonalTheme | null }> = ({ theme }) => {
  if (!theme || theme.id === 'christmas') return null;

  return (
    <div
      className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 mb-6 backdrop-blur-md"
      style={{
        backgroundColor: 'rgba(18, 20, 26, 0.85)',
        border: `1px solid ${theme.borderRgba}`,
        boxShadow: `0 0 20px ${theme.glowRgba}`,
      }}
    >
      <FourPointSparkleIcon color={theme.accentColor} />
      <span
        className="uppercase whitespace-nowrap"
        style={{
          color: theme.accentColor,
          fontSize: '11px',
          fontWeight: 600,
          letterSpacing: '1.6px',
          lineHeight: 1,
        }}
      >
        {theme.label}
      </span>
    </div>
  );
};

/**
 * Subtle organic white snow dusting clinging lightly along the top edges of
 * the S-O-U-N-D letters without thickening or altering the wordmark silhouette.
 */
export const WordmarkSnowCaps: React.FC<{ visible?: boolean }> = ({ visible = true }) => {
  if (!visible) return null;

  return (
    <svg
      viewBox="0 0 566 222"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      style={{ opacity: 0.92 }}
    >
      <defs>
        <linearGradient id="wordmarkSnowGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="75%" stopColor="#F1F5F9" />
          <stop offset="100%" stopColor="#CBD5E1" stopOpacity="0.82" />
        </linearGradient>
      </defs>

      {/* S light upper arch dusting */}
      <path
        d="M27 16 C36 9.5, 52 7.5, 68 8.5 C79 9.2, 87 12, 91 15.5 C83 16, 76 13, 64 12.5 C52 12, 41 14, 27 16 Z"
        fill="url(#wordmarkSnowGrad)"
      />

      {/* O subtle wispy crown speckling */}
      <path
        d="M137 12 C145 7.5, 158 6.5, 169 8.5 C174 9.5, 178 12, 179 13.5 C172 13, 164 11, 155 11 C146 11, 141 12.5, 137 12 Z"
        fill="url(#wordmarkSnowGrad)"
        opacity="0.8"
      />

      {/* U delicate upper rim wisps */}
      <path
        d="M210 12.5 C217 9, 229 9.5, 238 11.5 C232 13.2, 218 13.5, 210 12.5 Z"
        fill="url(#wordmarkSnowGrad)"
        opacity="0.85"
      />
      <path
        d="M265 12 C272 9, 282 9, 289 11.5 C283 13.2, 271 13.5, 265 12 Z"
        fill="url(#wordmarkSnowGrad)"
        opacity="0.75"
      />

      {/* N gentle powdery ridge along left-top */}
      <path
        d="M303 12.5 C315 8.5, 336 8.5, 350 11.5 C342 13.5, 328 13, 317 13.5 C310 13.8, 306 13.5, 303 12.5 Z"
        fill="url(#wordmarkSnowGrad)"
        opacity="0.88"
      />
      <path
        d="M390 12 C396 9, 405 9, 411 11.5 C405 13.2, 396 13.2, 390 12 Z"
        fill="url(#wordmarkSnowGrad)"
        opacity="0.78"
      />

      {/* D organic snow dusting along upper flat & shoulder */}
      <path
        d="M430 13 C445 7.5, 474 7.5, 495 10.5 C503 11.8, 509 15, 513 18.5 C504 18, 495 14.5, 483 13.5 C468 12.5, 453 14, 439 13.5 C434 13.5, 431 13.5, 430 13 Z"
        fill="url(#wordmarkSnowGrad)"
      />
    </svg>
  );
};

/**
 * Full-width sculpted organic white snowdrift anchored cleanly at the bottom edge
 * underneath "Loading Sound It..." without overlapping it.
 */
export const BottomSnowdrift: React.FC<{ visible?: boolean }> = ({ visible = true }) => {
  if (!visible) return null;

  return (
    <div
      className="absolute bottom-0 left-0 right-0 pointer-events-none select-none z-20 overflow-hidden"
      style={{
        height: 'calc(env(safe-area-inset-bottom, 0px) + 62px)',
      }}
      aria-hidden="true"
    >
      <img
        src="/snowdrift_bottom.png"
        alt=""
        className="block w-full h-full object-cover object-top"
      />
    </div>
  );
};

function drawMinimalSnowflake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  diameter: number,
  rotation: number,
  alpha: number,
  detailed: boolean
) {
  const r = diameter * 0.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.lineCap = 'round';
  ctx.lineWidth = detailed ? Math.max(0.75, diameter * 0.075) : Math.max(0.65, diameter * 0.085);

  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    if (detailed) {
      const branchY = -r * 0.58;
      const tick = r * 0.26;
      ctx.moveTo(0, branchY);
      ctx.lineTo(-tick * 0.78, branchY - tick * 0.65);
      ctx.moveTo(0, branchY);
      ctx.lineTo(tick * 0.78, branchY - tick * 0.65);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * GPU-accelerated HTML5 Canvas particle layer:
 * - Christmas mode: pure #FFFFFF snowflakes (8–14px vectors) + white snow bokeh motes (2–6px)
 * - Other seasonal modes: soft tinted floating bokeh motes (zero emojis)
 */
export const HolidayDecorations: React.FC<HolidayDecorationsProps> = ({
  overrideHoliday,
  theme: providedTheme,
  christmasMode,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = useMemo(
    () => (providedTheme !== undefined ? providedTheme : getActiveSeasonalTheme(new Date(), overrideHoliday)),
    [providedTheme, overrideHoliday]
  );

  const isChristmas = Boolean(christmasMode ?? theme?.id === 'christmas');
  const primaryColor = isChristmas ? '#FFFFFF' : theme?.particleColor || DEFAULT_SPLASH_ACCENT;
  const secondaryColor = isChristmas ? '#FFFFFF' : theme?.secondaryGlowColor || primaryColor;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth || 390;
    let height = window.innerHeight || 844;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth || 390;
      height = window.innerHeight || 844;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;

    if (isChristmas) {
      // Natural winter snowfall mixture across the whole viewport:
      // 11 small crisp snowflakes (5–8px), 4 occasional larger crystalline flakes (10–13px),
      // 30 small blurred snow motes (2–4.5px), and 4 soft foreground bokeh snow orbs (7–11px)
      const snowCount = 49;
      const particles: SnowParticle[] = Array.from({ length: snowCount }).map((_, idx) => {
        let kind: SnowParticle['kind'] = 'bokeh_sm';
        let size = 2 + Math.random() * 2.5;
        let alpha = 0.22 + Math.random() * 0.42;
        let vy = 0.24 + Math.random() * 0.36;

        if (idx < 11) {
          kind = 'flake_sm';
          size = 5 + Math.random() * 3.2;
          alpha = 0.25 + Math.random() * 0.35;
          vy = 0.34 + Math.random() * 0.36;
        } else if (idx < 15) {
          kind = 'flake_lg';
          size = 10 + Math.random() * 3.5;
          alpha = 0.34 + Math.random() * 0.3;
          vy = 0.42 + Math.random() * 0.34;
        } else if (idx < 19) {
          kind = 'bokeh_lg';
          size = 7 + Math.random() * 4;
          alpha = 0.14 + Math.random() * 0.18;
          vy = 0.48 + Math.random() * 0.35;
        }

        return {
          kind,
          x: Math.random() * width,
          y: Math.random() * height,
          size,
          vy,
          vxDrift: (Math.random() - 0.5) * 0.16,
          swayAmp: 0.14 + Math.random() * 0.3,
          swayFreq: 0.009 + Math.random() * 0.014,
          swayPhase: idx * 1.13,
          alpha,
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.012,
        };
      });

      let frame = 0;
      const renderSnow = () => {
        frame += 1;
        ctx.clearRect(0, 0, width, height);

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.y += p.vy;
          p.x += p.vxDrift + Math.sin(frame * p.swayFreq + p.swayPhase) * p.swayAmp;
          p.rotation += p.rotSpeed;

          if (p.y > height + 16) {
            p.y = -14;
            p.x = Math.random() * width;
          }
          if (p.x > width + 16) p.x = -16;
          if (p.x < -16) p.x = width + 16;

          if (p.kind === 'flake_sm' || p.kind === 'flake_lg') {
            drawMinimalSnowflake(
              ctx,
              p.x,
              p.y,
              p.size,
              p.rotation,
              p.alpha,
              p.kind === 'flake_lg'
            );
          } else {
            const halo = p.kind === 'bokeh_lg' ? p.size * 1.45 : p.size * 1.15;
            const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, halo);
            grad.addColorStop(0, `rgba(255, 255, 255, ${p.alpha})`);
            grad.addColorStop(0.45, `rgba(255, 255, 255, ${p.alpha * 0.48})`);
            grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, halo, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        rafId = window.requestAnimationFrame(renderSnow);
      };

      rafId = window.requestAnimationFrame(renderSnow);
      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
      };
    }

    const [r1, g1, b1] = hexToRgb(primaryColor);
    const [r2, g2, b2] = hexToRgb(secondaryColor);

    const particleCount = 22;
    const particles: BokehParticle[] = Array.from({ length: particleCount }).map((_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 1.0 + Math.random() * 1.5,
      vx: 0.08 + Math.random() * 0.22,
      vy: -(0.14 + Math.random() * 0.28),
      alpha: 0.15 + Math.random() * 0.4,
      pulseSpeed: 0.008 + Math.random() * 0.014,
      pulsePhase: idx * 0.7,
      useSecondary: Boolean(theme?.secondaryGlowColor && idx % 3 === 0),
    }));

    let frame = 0;
    const renderBokeh = () => {
      frame += 1;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;

        if (p.y < -12) {
          p.y = height + 12;
          p.x = Math.random() * width;
        }
        if (p.x > width + 12) {
          p.x = -12;
        }

        const pulse = 0.8 + 0.2 * Math.sin(frame * p.pulseSpeed + p.pulsePhase);
        const alpha = Math.max(0.12, Math.min(0.55, p.alpha * pulse));
        const [r, g, b] = p.useSecondary ? [r2, g2, b2] : [r1, g1, b1];

        const haloRadius = p.radius * 3.2;
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloRadius);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha})`);
        grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${alpha * 0.32})`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, haloRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(renderBokeh);
    };

    rafId = window.requestAnimationFrame(renderBokeh);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isChristmas, primaryColor, secondaryColor, theme?.secondaryGlowColor]);

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none z-10" aria-hidden="true">
      {!isChristmas && theme?.secondaryGlowRgba && (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 28%, ${theme.secondaryGlowRgba} 0%, transparent 62%)`,
          }}
        />
      )}
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
