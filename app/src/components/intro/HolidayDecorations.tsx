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

interface HolidayDecorationsProps {
  overrideHoliday?: string | null;
  theme?: SeasonalTheme | null;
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
 * Luxury dark glass seasonal pill displayed 24px above the centered drum emblem.
 */
export const SeasonalBadge: React.FC<{ theme: SeasonalTheme | null }> = ({ theme }) => {
  if (!theme) return null;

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
 * GPU-accelerated HTML5 Canvas bokeh ambient particle layer (18–24 soft-focus motes, zero emojis).
 */
export const HolidayDecorations: React.FC<HolidayDecorationsProps> = ({
  overrideHoliday,
  theme: providedTheme,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = useMemo(
    () => (providedTheme !== undefined ? providedTheme : getActiveSeasonalTheme(new Date(), overrideHoliday)),
    [providedTheme, overrideHoliday]
  );

  const primaryColor = theme?.particleColor || DEFAULT_SPLASH_ACCENT;
  const secondaryColor = theme?.secondaryGlowColor || primaryColor;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const [r1, g1, b1] = hexToRgb(primaryColor);
    const [r2, g2, b2] = hexToRgb(secondaryColor);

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

    const particleCount = 22;
    const particles: BokehParticle[] = Array.from({ length: particleCount }).map((_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 1.0 + Math.random() * 1.5, // 2px to 5px diameter
      vx: 0.08 + Math.random() * 0.22,
      vy: -(0.14 + Math.random() * 0.28),
      alpha: 0.15 + Math.random() * 0.4, // 0.15 to 0.55 opacity
      pulseSpeed: 0.008 + Math.random() * 0.014,
      pulsePhase: idx * 0.7,
      useSecondary: Boolean(theme?.secondaryGlowColor && idx % 3 === 0),
    }));

    let rafId = 0;
    let frame = 0;

    const render = () => {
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

        // Soft outer bokeh halo + crisp luminous center mote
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

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [primaryColor, secondaryColor, theme?.secondaryGlowColor]);

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none z-10" aria-hidden="true">
      {theme?.secondaryGlowRgba && (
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
