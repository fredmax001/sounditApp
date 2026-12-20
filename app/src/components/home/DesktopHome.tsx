import { useRef, useEffect, useState, useCallback } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  MapPin,
  Music,
  Users,
  Zap,
  ChevronLeft,
  ChevronRight,
  Camera,
  ExternalLink,
  Globe,
  Palette,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ArtistCard from '@/components/ArtistCard';
import AdBanner from '@/components/AdBanner';
import type { DJ, EventWithDetails } from '@/store/eventStore';
import { queryCache } from '@/lib/queryCache';

const API_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';

interface DesktopHomeProps {
  user: unknown;
  userCity: string;
  selectedCity: string | null | undefined;
  featuredEvents: EventWithDetails[];
  featuredDJs: DJ[];
}

/* Floating music note particles for hero background */
const FloatingNotes = () => {
  const notes = [
    { icon: '♪', left: '10%', top: '20%', delay: 0, duration: 7 },
    { icon: '♫', left: '75%', top: '15%', delay: 1.5, duration: 9 },
    { icon: '♩', left: '25%', top: '60%', delay: 3, duration: 8 },
    { icon: '♬', left: '85%', top: '50%', delay: 0.5, duration: 10 },
    { icon: '♭', left: '50%', top: '35%', delay: 2, duration: 6 },
  ];
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-[1]">
      {notes.map((n, i) => (
        <motion.span
          key={i}
          className="absolute text-white/5 text-2xl font-serif"
          style={{ left: n.left, top: n.top }}
          animate={{
            y: [0, -30, 0],
            x: [0, 10, -10, 0],
            rotate: [0, 10, -5, 0],
            opacity: [0.03, 0.08, 0.03],
          }}
          transition={{
            duration: n.duration,
            repeat: Infinity,
            delay: n.delay,
            ease: 'easeInOut',
          }}
        >
          {n.icon}
        </motion.span>
      ))}
    </div>
  );
};

const DesktopHome = ({
  user,
  userCity,
  selectedCity,
  featuredEvents,
  featuredDJs,
}: DesktopHomeProps) => {
  const { t } = useTranslation();
  const [platformStats, setPlatformStats] = useState({
    total_events: 0,
    total_artists: 0,
    total_users: 0,
    active_cities: 0,
  });

  const fetchPlatformStats = useCallback(async () => {
    try {
      const data = await queryCache.fetchJson<typeof platformStats>(
        'platform-stats:global',
        `${API_URL}/dashboard/platform-stats`,
        { ttlMs: 60_000 }
      );
      if (data) setPlatformStats(data);
    } catch (e) {
      console.error('Failed to fetch platform stats:', e);
    }
  }, []);

  useEffect(() => {
    fetchPlatformStats();
  }, [fetchPlatformStats]);

  const heroRef = useRef<HTMLDivElement>(null);
  const upcomingScrollRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const heroY = useTransform(scrollYProgress, [0, 1], ['0%', '25%']);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.65], [1, 0]);

  const HERO_SLIDES = [
    '/web-hero/C48A0758.jpg',
    '/web-hero/C48A0916.jpg',
    '/web-hero/C48A0775.jpg',
    '/web-hero/C48A0889.jpg',
    '/web-hero/C48A0779.jpg',
  ];
  const [heroSlide, setHeroSlide] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setHeroSlide((s) => (s + 1) % HERO_SLIDES.length), 6000);
    return () => clearInterval(timer);
  }, [HERO_SLIDES.length]);

  const whatWeDo = [
    {
      icon: Calendar,
      iconColor: '#00E5FF',
      title: t('home.whatWeDoItems.eventsTitle', 'Live Events & Festivals'),
      description: t('home.whatWeDoItems.eventsDesc', 'Curated parties, cultural showcases, nightlife experiences, and premium festival concepts.'),
      image: '/web-hero/C48A0775.jpg',
    },
    {
      icon: Music,
      iconColor: '#FF2D8F',
      title: t('home.whatWeDoItems.musicTitle', 'Music & Cultural Experiences'),
      description: t('home.whatWeDoItems.musicDesc', 'Signature event series like RNB & Slow Sessions that celebrate timeless music and culture.'),
      image: '/web-hero/C48A0758.jpg',
    },
    {
      icon: Users,
      iconColor: '#d3da0c',
      title: t('home.whatWeDoItems.artistTitle', 'Artist & DJ Collaborations'),
      description: t('home.whatWeDoItems.artistDesc', 'Bookings and collaborations with artists and DJs across Africa, China, and international markets.'),
      image: '/web-hero/C48A0916.jpg',
    },
    {
      icon: Palette,
      iconColor: '#a855f7',
      title: t('home.whatWeDoItems.creativeTitle', 'Creative Services'),
      description: t('home.whatWeDoItems.creativeDesc', 'Graphic design, branding, and creative production through Sound It Tech.'),
      image: '/web-hero/C48A0903.jpg',
    },
    {
      icon: Users,
      iconColor: '#00E5FF',
      title: t('home.whatWeDoItems.communityTitle', 'Community & Cultural Initiatives'),
      description: t('home.whatWeDoItems.communityDesc', 'Community-focused events and programs that connect and celebrate culture.'),
      image: '/web-hero/C48A0779.jpg',
    },
    {
      icon: Globe,
      iconColor: '#a855f7',
      title: t('home.whatWeDoItems.brandTitle', 'Brand Partnerships & International Collaborations'),
      description: t('home.whatWeDoItems.brandDesc', 'Partnerships with brands, venues, and international entertainment personalities.'),
      image: '/web-hero/C48A0811.jpg',
    },
  ];

  const liveEcosystemSites = [
    {
      name: 'Beatz of Afrika (BOA)',
      tagline: "Shanghai's Premier African Music & Culture Festival",
      description: 'Two days of Afrobeats, Amapiano, food, fashion, VIP hosting, and international headliners in Shanghai.',
      url: 'https://boa.sounditent.com/',
      domain: 'boa.sounditent.com',
      screenshot: '/web-hero/site-boa.png',
      fallbackPhoto: '/web-hero/C48A0775.jpg',
      accent: '#d3da0c',
      badge: 'Festival Platform',
    },
    {
      name: 'RNB & Slow Sessions',
      tagline: 'Signature R&B & Soul Experience Series',
      description: 'Curated musical storytelling celebrating timeless R&B, soul, slow jams, and intimate community vibes.',
      url: 'https://rnbnslowsessions.com/',
      domain: 'rnbnslowsessions.com',
      screenshot: '/web-hero/site-rnb.png',
      fallbackPhoto: '/web-hero/C48A0779.jpg',
      accent: '#FF2D8F',
      badge: 'Signature Series',
    },
    {
      name: 'Sound It DJ',
      tagline: 'Professional DJ Library & Mix Intelligence',
      description: 'Import, analyze, and export your music across all DJ platforms. Mix analysis, visualizer creation, and USB export for CDJs.',
      url: 'https://sounditdj.cloud/',
      domain: 'sounditdj.cloud',
      screenshot: '/web-hero/site-sounditdj.png',
      fallbackPhoto: '/web-hero/C48A0903.jpg',
      accent: '#EDC61E',
      badge: 'DJ Intelligence & Cloud',
    },
    {
      name: 'Sound It Tech',
      tagline: 'Building the Future of Technology & Innovation',
      description: 'Full-stack software engineering, mobile & web applications, WeChat mini programs, computer sales & repair, and enterprise IT solutions.',
      url: 'https://www.soundit.tech/#',
      domain: 'www.soundit.tech',
      screenshot: '/web-hero/site-soundittech.png',
      fallbackPhoto: '/web-hero/C48A0811.jpg',
      accent: '#00E5FF',
      badge: 'Tech & IT Solutions',
    },
    {
      name: 'Deck Salone',
      tagline: "Sierra Leone's Official DJ & Entertainment Ecosystem",
      description: 'Discover top DJs, stream exclusive Sierra Leonean mixes, book talent for events, and experience live DJ battles.',
      url: 'https://www.decksalone.com/',
      domain: 'www.decksalone.com',
      screenshot: '/web-hero/site-decksalone.png',
      fallbackPhoto: '/web-hero/C48A0916.jpg',
      accent: '#22c55e',
      badge: 'DJ Ecosystem',
    },
    {
      name: 'Fred Max Official',
      tagline: 'Founder & CEO · DJ · Producer · Software Developer',
      description: 'Bridging Africa, China, and the global stage through music, technology, creative production, and cultural innovation.',
      url: 'https://fredmax.sounditent.com/',
      domain: 'fredmax.sounditent.com',
      screenshot: '/web-hero/site-fredmax.png',
      fallbackPhoto: '/web-hero/C48A0758.jpg',
      accent: '#a855f7',
      badge: 'Founder & Artist Hub',
    },
  ];

  const stats = [
    { value: `${(platformStats.total_events || 0).toLocaleString()}+`, label: t('home.stats.events') || 'Events', icon: Calendar },
    { value: `${(platformStats.total_artists || 0).toLocaleString()}+`, label: t('home.stats.artists') || 'Artists', icon: Music },
    { value: `${(platformStats.total_users || 0).toLocaleString()}+`, label: t('home.stats.community') || 'Community', icon: Users },
    { value: `${platformStats.active_cities || 0}`, label: t('home.stats.cities') || 'Cities', icon: MapPin },
  ];

  const sectionVariants = {
    hidden: { opacity: 0, y: 40 },
    visible: (i: number) => ({
      opacity: 1,
      y: 0,
      transition: { delay: i * 0.1, duration: 0.6, ease: [0.16, 1, 0.3, 1] as const },
    }),
  };

  return (
    <div className="bg-white dark:bg-[#060D06] text-[#020b00] dark:text-white transition-colors duration-200">
      {/* ==================== 1. HERO SECTION ==================== */}
      <section ref={heroRef} className="relative min-h-[88dvh] flex items-center overflow-hidden bg-[#050507]">
        {/* Right-weighted DJ & Crowd Photography Slideshow */}
        {HERO_SLIDES.map((src, i) => (
          <motion.div
            key={src}
            className="absolute inset-0 bg-cover bg-[center_top] lg:bg-[right_center]"
            style={{
              y: heroY,
              backgroundImage: `url('${src}')`,
            }}
            initial={false}
            animate={{
              opacity: heroSlide === i ? 1 : 0,
              scale: heroSlide === i ? [1.04, 1.1, 1.04] : 1.04,
            }}
            transition={{
              opacity: { duration: 1.2, ease: 'easeInOut' },
              scale: { duration: 22, repeat: Infinity, ease: 'easeInOut' },
            }}
          />
        ))}

        {/* Multi-layer directional dark gradients matching reference image */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#050507] via-[#050507]/85 to-black/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#060608] via-transparent to-[#050507]/70" />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 75% 45%, rgba(211,218,12,0.12) 0%, rgba(0,0,0,0) 55%)',
          }}
        />

        <FloatingNotes />

        {/* Slide indicators */}
        <div className="absolute bottom-7 right-10 z-20 flex items-center gap-2">
          {HERO_SLIDES.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setHeroSlide(i)}
              aria-label={`Slide ${i + 1}`}
              className={`h-1.5 rounded-full transition-all duration-500 ${
                heroSlide === i ? 'w-8 bg-[#d3da0c]' : 'w-2.5 bg-white/30 hover:bg-white/50'
              }`}
            />
          ))}
        </div>

        {/* Hero Content */}
        <motion.div
          className="relative z-10 w-full max-w-7xl mx-auto px-6 lg:px-10 pt-24 pb-16"
          style={{ opacity: heroOpacity }}
        >
          <div className="max-w-2xl">
            {/* Welcome Pill */}
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: 0.15, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-center gap-2 px-4 py-2 glass-pill-premium text-[#d3da0c] text-sm font-medium mb-5 w-fit"
            >
              <Zap className="w-4 h-4" />
              <span>
                {user ? `Welcome back! Exploring ${userCity}` : t('home.brand.heroBadge')}
              </span>
            </motion.div>

            {/* Headline */}
            <div className="mb-5">
              <motion.h1
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25, duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                aria-label="Sound It Entertainment"
                className="text-5xl md:text-6xl lg:text-7xl font-display text-white leading-[0.98] tracking-tight hero-headline"
              >
                <span className="block font-bold drop-shadow-[0_4px_24px_rgba(0,0,0,0.8)]">
                  Sound It
                </span>
                <span
                  className="block font-bold hero-gradient-text mt-1 drop-shadow-[0_4px_28px_rgba(211,218,12,0.22)]"
                  aria-hidden="true"
                >
                  Entertainment
                </span>
              </motion.h1>
              <motion.p
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35, duration: 0.6 }}
                className="text-[#d3da0c] text-lg md:text-xl font-display mt-3"
              >
                {t('home.brand.heroTagline')}
              </motion.p>
            </div>

            {/* Subtext */}
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45, duration: 0.6 }}
              className="text-gray-200/90 text-lg leading-relaxed max-w-xl mb-9"
            >
              {t('home.brand.heroDescription')}
            </motion.p>

            {/* Horizontal Pill CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55, duration: 0.6 }}
              className="flex flex-wrap items-center gap-4"
            >
              <Link
                to="/events"
                className="inline-flex items-center gap-2.5 px-8 py-4 rounded-full bg-[#d3da0c] text-black font-bold text-base hover:bg-[#dfe619] transition-all shadow-[0_0_32px_rgba(211,218,12,0.35)] group"
              >
                <span>{t('home.brand.exploreEvents') || 'Explore Events'}</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link
                to="/about"
                className="inline-flex items-center justify-center px-8 py-4 rounded-full border border-[#d3da0c]/45 bg-black/55 backdrop-blur-md text-white font-semibold text-base hover:border-[#d3da0c] hover:text-[#d3da0c] transition-all"
              >
                {t('home.brand.learnAboutUs') || 'Learn More'}
              </Link>
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* ==================== AD BANNER (DESKTOP HERO) ==================== */}
      <section className="max-w-7xl mx-auto px-6 lg:px-10 pt-4">
        <AdBanner position="homepage_hero" />
      </section>

      {/* ==================== 2. WHAT WE DO ==================== */}
      <section className="py-16 lg:py-20 relative border-t border-black/5 dark:border-[#D4E600]/[0.14]">
        <div className="max-w-7xl mx-auto px-6 lg:px-10">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8 mb-12">
            <motion.div
              custom={0}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: '-50px' }}
              variants={sectionVariants}
              className="max-w-xl"
            >
              <div className="flex items-center gap-3 mb-3">
                <span className="text-[#0284c7] dark:text-[#38bdf8] text-xs font-bold tracking-[0.25em] uppercase">
                  {t('home.whatWeDoKicker', 'WHAT WE DO')}
                </span>
                <span className="h-[1.5px] w-10 bg-[#0284c7]/60 dark:bg-[#38bdf8]/60 rounded-full" />
              </div>
              <h2 className="text-3xl lg:text-4xl font-extrabold text-[#020b00] dark:text-white tracking-tight mb-2.5">
                {t('home.whatWeDoTitle', 'One company, many ways to create')}
              </h2>
              <p className="text-gray-600 dark:text-gray-400 text-base">
                {t('home.whatWeDoSubtitle', 'Connecting people through music, culture and unforgettable experiences.')}
              </p>
            </motion.div>

            <motion.div
              custom={1}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: '-50px' }}
              variants={sectionVariants}
              className="flex items-center gap-5 max-w-lg"
            >
              <svg
                viewBox="0 0 140 42"
                className="w-28 h-9 shrink-0 text-[#233818] dark:text-[#d3da0c]"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path d="M6 22C38 11 88 6 134 8" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
                <path d="M14 30C48 19 92 15 130 16" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" opacity="0.85" />
                <path d="M28 36C62 28 96 24 124 25" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
              </svg>
              <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed">
                Sound It is an entertainment platform and creative brand that brings the community
                together through events, culture and technology.
              </p>
            </motion.div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {whatWeDo.map((item, index) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  custom={index}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  variants={sectionVariants}
                  className="group relative rounded-2xl bg-neutral-50 dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] hover:border-black/20 dark:hover:border-white/20 overflow-hidden min-h-[245px] p-6 flex flex-col justify-between transition-all duration-300 shadow-sm dark:shadow-[0_10px_30px_rgba(0,0,0,0.45)]"
                >
                  <div className="absolute top-0 right-0 w-[78%] h-[78%] overflow-hidden pointer-events-none">
                    <img
                      src={item.image}
                      alt={item.title}
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700 opacity-85"
                      loading="lazy"
                      decoding="async"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-neutral-50 via-neutral-50/75 to-transparent dark:from-[#0D160D] dark:via-[#0D160D]/45 dark:to-transparent" />
                    <div className="absolute inset-0 bg-gradient-to-t from-neutral-50 via-neutral-50/75 to-transparent dark:from-[#0D160D] dark:via-[#0D160D]/35 dark:to-transparent" />
                  </div>

                  <div className="relative z-10 flex items-start justify-between gap-3">
                    <div
                      className="w-12 h-12 rounded-xl bg-white/90 dark:bg-[#142014]/90 border border-black/10 dark:border-[#D4E600]/[0.14] flex items-center justify-center shadow-lg"
                      style={{ boxShadow: `0 0 20px ${item.iconColor}20` }}
                    >
                      <Icon className="w-6 h-6" style={{ color: item.iconColor }} />
                    </div>
                  </div>

                  <div className="relative z-10 mt-14">
                    <h3 className="text-[#020b00] dark:text-white font-bold text-lg mb-1.5">
                      {item.title}
                    </h3>
                    <p className="text-gray-600 dark:text-gray-400 text-sm leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================== 3. THE APP ==================== */}
      <section className="py-16 lg:py-24 relative overflow-hidden border-y border-white/10 bg-gradient-to-r from-[#121308] via-[#0b0c10] to-[#07080c]">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 20% 50%, rgba(211,218,12,0.14) 0%, transparent 55%), radial-gradient(circle at 75% 50%, rgba(211,218,12,0.18) 0%, transparent 50%)',
          }}
        />

        <div className="max-w-7xl mx-auto px-6 lg:px-10 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <motion.div
              custom={0}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              variants={sectionVariants}
              className="lg:col-span-6"
            >
              <span className="inline-block text-[#d3da0c] text-xs font-bold tracking-[0.28em] uppercase mb-3">
                {t('home.theAppKicker', 'THE APP')}
              </span>
              <h2 className="text-4xl lg:text-6xl font-extrabold text-white tracking-tight mb-2">
                {t('home.theAppTitle', 'Sound It App')}
              </h2>
              <p className="text-xl lg:text-2xl font-bold text-white/95 mb-4">
                {t('home.theAppTagline', 'Events. DJs. Venues. Entertainment.')}
              </p>
              <p className="text-gray-300/85 text-base lg:text-lg leading-relaxed max-w-md mb-8">
                {t('home.theAppDesc', "Discover what's happening around you, connect with the community, and never miss a vibe.")}
              </p>

              <div className="mb-5">
                <Link
                  to="/download"
                  className="inline-flex items-center gap-5 px-6 py-3.5 rounded-2xl bg-black/85 border border-[#d3da0c]/65 hover:border-[#d3da0c] hover:bg-black transition-all shadow-[0_0_32px_rgba(211,218,12,0.15)] group"
                >
                  <svg viewBox="0 0 24 24" className="w-9 h-9 shrink-0" xmlns="http://www.w3.org/2000/svg">
                    <path fill="#00E5FF" d="M3.61 1.814L13.793 12 3.61 22.186a1.75 1.75 0 0 1-.61-1.33V3.144c0-.522.226-.996.61-1.33z" />
                    <path fill="#00E676" d="M17.218 8.575L5.255 1.66a1.72 1.72 0 0 0-1.645.154L13.793 12l3.425-3.425z" />
                    <path fill="#FFEA00" d="M20.665 10.566l-3.447-1.99L13.793 12l3.425 3.425 3.447-1.991c.98-.566.98-2.302 0-2.868z" />
                    <path fill="#FF3D00" d="M3.61 22.186a1.72 1.72 0 0 0 1.645.154l11.963-6.915L13.793 12 3.61 22.186z" />
                  </svg>

                  <div className="text-left pr-2">
                    <span className="block text-[0.625rem] font-bold tracking-[0.2em] uppercase text-gray-300">
                      GET IT ON
                    </span>
                    <span className="block text-xl lg:text-2xl font-bold text-white leading-tight">
                      Google Play
                    </span>
                  </div>

                  <span className="px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-gray-100 inline-flex items-center gap-1.5 group-hover:border-[#d3da0c]/60 group-hover:text-[#d3da0c] transition-colors">
                    Testing Version
                  </span>
                </Link>
              </div>

              <p className="text-gray-400 text-sm max-w-sm leading-relaxed mb-5">
                Android users: Join our testing community and be one of the first to try the app!
              </p>

              <Link
                to="/download"
                className="inline-flex items-center gap-2 text-[#d3da0c] text-sm font-bold hover:gap-3 transition-all"
              >
                <span>Learn More About the App</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </motion.div>

            <motion.div
              custom={1}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              variants={sectionVariants}
              className="lg:col-span-6 relative flex items-center justify-center min-h-[460px]"
            >
              <div className="absolute w-80 h-80 rounded-full bg-[#d3da0c]/20 blur-[90px] pointer-events-none" />

              <Link
                to="/download"
                className="relative z-20 w-[min(100%,16.25rem)] xl:w-[min(100%,18.4375rem)] -rotate-6 hover:rotate-0 hover:scale-105 transition-all duration-500 drop-shadow-[0_25px_50px_rgba(0,0,0,0.85)]"
              >
                <img
                  src="/web-hero/sds.png"
                  alt="Sound It App Home Screen"
                  className="w-full h-auto object-contain"
                  loading="lazy"
                  decoding="async"
                />
              </Link>

              <Link
                to="/download"
                className="relative z-10 w-[min(100%,15.3125rem)] xl:w-[min(100%,17.1875rem)] -ml-14 mt-10 rotate-6 hover:rotate-0 hover:scale-105 transition-all duration-500 drop-shadow-[0_25px_50px_rgba(0,0,0,0.85)]"
              >
                <img
                  src="/web-hero/wew.png"
                  alt="Sound It App Discovery Hub"
                  className="w-full h-auto object-contain"
                  loading="lazy"
                  decoding="async"
                />
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ==================== 4. UPCOMING EVENTS ==================== */}
      <section className="py-16 lg:py-20 relative">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 relative">
          <div className="flex items-end justify-between mb-10">
            <div>
              <div className="flex items-center gap-3 mb-2.5">
                <span className="text-[#233818] dark:text-[#d3da0c] text-xs font-bold tracking-[0.25em] uppercase">
                  {t('home.upcomingEventsUpper', 'UPCOMING EVENTS')}
                </span>
                <span className="h-[1.5px] w-10 bg-[#233818]/70 dark:bg-[#d3da0c]/70 rounded-full" />
              </div>
              <h2 className="text-3xl lg:text-4xl font-extrabold text-[#020b00] dark:text-white tracking-tight">
                {t('home.dontMissTitle', "Events You Don't Want to Miss")}
              </h2>
            </div>
            <div className="flex items-center gap-4">
              <Link
                to="/recaps"
                className="hidden md:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/5 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] text-xs font-semibold text-gray-700 dark:text-gray-300 hover:text-[#020b00] dark:hover:text-white hover:border-[#233818] dark:hover:border-[#d3da0c]/50 transition-all"
              >
                <Camera className="w-3.5 h-3.5 text-[#233818] dark:text-[#d3da0c]" />
                <span>{t('home.pastEventsRecaps', 'Past Events Recaps')}</span>
              </Link>
              <Link
                to="/events"
                className="inline-flex items-center gap-2 text-[#233818] dark:text-[#d3da0c] text-sm font-bold hover:gap-3 transition-all"
              >
                <span>{t('home.viewAllEvents', 'View All Events')}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {featuredEvents.length > 0 ? (
            <div className="relative group/carousel">
              {featuredEvents.length > 4 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous events"
                    onClick={() =>
                      upcomingScrollRef.current?.scrollBy({ left: -340, behavior: 'smooth' })
                    }
                    className="hidden lg:flex absolute -left-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 dark:bg-[#142014]/90 border border-black/10 dark:border-white/15 text-[#020b00] dark:text-white items-center justify-center hover:border-[#233818] dark:hover:border-[#d3da0c] hover:text-[#233818] dark:hover:text-[#d3da0c] transition-all shadow-xl"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    aria-label="Next events"
                    onClick={() =>
                      upcomingScrollRef.current?.scrollBy({ left: 340, behavior: 'smooth' })
                    }
                    className="hidden lg:flex absolute -right-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 dark:bg-[#142014]/90 border border-black/10 dark:border-white/15 text-[#020b00] dark:text-white items-center justify-center hover:border-[#233818] dark:hover:border-[#d3da0c] hover:text-[#233818] dark:hover:text-[#d3da0c] transition-all shadow-xl"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              <div
                ref={upcomingScrollRef}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 overflow-x-auto hide-scrollbar"
              >
                {featuredEvents.map((ev, idx) => {
                  const badgeColors = [
                    { bg: '#d3da0c', text: '#000000' },
                    { bg: '#FF2D8F', text: '#000000' },
                    { bg: '#00E5FF', text: '#000000' },
                    { bg: '#a855f7', text: '#ffffff' },
                  ];
                  const badge = badgeColors[idx % badgeColors.length];
                  const d = ev.start_date ? new Date(ev.start_date) : new Date();
                  const month = d.toLocaleString('en-US', { month: 'short' }).toUpperCase();
                  const day = String(d.getDate()).padStart(2, '0');
                  const city = ev.city || (selectedCity && selectedCity !== 'all' ? selectedCity : 'China');

                  return (
                    <Link key={ev.id} to={`/events/${ev.id}`}>
                      <div className="group relative h-[280px] rounded-2xl overflow-hidden bg-neutral-900 dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] hover:border-[#233818] dark:hover:border-[#d3da0c]/60 transition-all duration-300 shadow-lg dark:shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
                        <img
                          src={ev.flyer_image || '/web-hero/C48A0889.jpg'}
                          alt={ev.title}
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                          loading="lazy"
                          decoding="async"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/10" />

                        <div
                          className="absolute top-4 left-4 w-13 h-14 px-3 py-1.5 rounded-xl flex flex-col items-center justify-center shadow-lg"
                          style={{ backgroundColor: badge.bg, color: badge.text }}
                        >
                          <span className="text-[0.625rem] font-extrabold tracking-wider uppercase leading-none">
                            {month}
                          </span>
                          <span className="text-xl font-black leading-tight mt-0.5">{day}</span>
                        </div>

                        <div className="absolute bottom-0 left-0 right-0 p-5">
                          <h3 className="text-white font-extrabold text-lg uppercase tracking-wide line-clamp-1 group-hover:text-[#d3da0c] transition-colors">
                            {ev.title}
                          </h3>
                          <div className="flex items-center gap-1.5 text-gray-300 text-xs mt-1">
                            <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                            <span className="capitalize">{city}</span>
                          </div>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-neutral-50 dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] p-10 text-center text-gray-600 dark:text-gray-400">
              No upcoming live events at the moment. Check back soon!
            </div>
          )}
        </div>
      </section>

      {/* ==================== 5. FEATURED DJS ==================== */}
      <section className="py-12 relative border-t border-black/5 dark:border-[#D4E600]/[0.14]">
        <div className="max-w-7xl mx-auto px-6 lg:px-10">
          <motion.div
            custom={0}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: '-50px' }}
            variants={sectionVariants}
            className="flex items-end justify-between mb-6"
          >
            <div>
              <span className="inline-block text-[#0891b2] dark:text-[#00E5FF] text-xs font-bold tracking-[0.22em] uppercase mb-1">
                {t('home.topPerformers', 'Top Performers')}
              </span>
              <h2 className="text-2xl lg:text-3xl font-extrabold text-[#020b00] dark:text-white">{t('home.featuredDjsTitle', 'Featured DJs & Artists')}</h2>
            </div>
            <Link to="/artists" className="flex items-center gap-1 text-[#0891b2] dark:text-[#00E5FF] text-sm font-semibold">
              {t('home.allArtists', 'All Artists')} <ChevronRight className="w-4 h-4" />
            </Link>
          </motion.div>

          <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 hide-scrollbar pb-2">
            {featuredDJs.length > 0 ? (
              featuredDJs.map((artist, index) => (
                <motion.div
                  key={artist.id}
                  custom={index}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  variants={sectionVariants}
                  className="flex-shrink-0 snap-start"
                >
                  <ArtistCard artist={artist} variant="featured" />
                </motion.div>
              ))
            ) : (
              <div className="w-full py-8 text-center text-gray-500 text-sm">
                No featured DJs in {userCity}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ==================== 6. OUR PLATFORMS & WEBSITES ==================== */}
      <section className="py-16 relative border-t border-black/5 dark:border-[#D4E600]/[0.14]">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 relative">
          <motion.div
            custom={0}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: '-50px' }}
            variants={sectionVariants}
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8"
          >
            <div>
              <span className="inline-block text-[#233818] dark:text-[#d3da0c] text-xs font-bold tracking-[0.22em] uppercase mb-1.5">
                {t('home.brand.ecoKicker') || 'THE SOUND IT ECOSYSTEM'}
              </span>
              <h2 className="text-2xl lg:text-4xl font-extrabold text-[#020b00] dark:text-white">
                {t('home.brand.ecoTitle') || 'One brand, many platforms'}
              </h2>
            </div>
            <Link to="/about" className="hidden sm:flex items-center gap-1 text-[#233818] dark:text-[#d3da0c] text-sm font-semibold">
              {t('home.brand.ecoLink') || 'Explore the full ecosystem'} <ChevronRight className="w-4 h-4" />
            </Link>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {liveEcosystemSites.map((site, idx) => (
              <motion.a
                key={site.url}
                href={site.url}
                target="_blank"
                rel="noopener noreferrer"
                custom={idx}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                variants={sectionVariants}
                className="group rounded-2xl bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] hover:border-[#233818]/70 dark:hover:border-[#d3da0c]/70 overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-1.5 shadow-sm hover:shadow-md dark:shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
              >
                <div className="px-3.5 py-2.5 bg-neutral-100 dark:bg-[#142014] border-b border-black/10 dark:border-[#D4E600]/[0.14] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
                  </div>
                  <div className="flex-1 mx-2 px-2.5 py-0.5 rounded-md bg-white dark:bg-black/50 border border-black/10 dark:border-[#D4E600]/[0.14] text-[0.6875rem] text-gray-600 dark:text-gray-300 truncate font-mono text-center">
                    {site.domain}
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400 group-hover:text-[#233818] dark:group-hover:text-[#d3da0c] transition-colors shrink-0" />
                </div>

                <div className="relative h-44 w-full bg-neutral-900 dark:bg-black overflow-hidden">
                  <img
                    src={site.screenshot}
                    alt={`${site.name} Landing Page`}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = site.fallbackPhoto;
                    }}
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent dark:from-[#0D160D]" />
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[0.625rem] font-bold uppercase tracking-wider bg-black/80 backdrop-blur-md border border-white/15"
                      style={{ color: site.accent }}
                    >
                      {site.badge}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#d3da0c] text-black text-[0.6875rem] font-bold opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 shadow-lg">
                      {t('home.visitSite', 'Visit Site')} <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h4 className="text-[#020b00] dark:text-white font-bold text-base group-hover:text-[#233818] dark:group-hover:text-[#d3da0c] transition-colors mb-1">
                      {site.name}
                    </h4>
                    <p className="text-gray-600 dark:text-gray-400 text-xs leading-relaxed line-clamp-2">
                      {site.description}
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-black/5 dark:border-[#D4E600]/[0.14] flex items-center justify-between text-xs font-semibold text-[#233818] dark:text-[#d3da0c]">
                    <span>{site.domain}</span>
                    <span className="inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      {t('nav.explore', 'Explore')} <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </motion.a>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== 7. PLATFORM FEATURES & STATS ==================== */}
      <section className="py-12 relative border-t border-black/5 dark:border-[#D4E600]/[0.14]">
        <div className="max-w-7xl mx-auto px-6 lg:px-10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12">
            {stats.map((stat, index) => {
              const Icon = stat.icon;
              return (
                <motion.div
                  key={stat.label}
                  custom={index}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  variants={sectionVariants}
                  className="rounded-2xl bg-neutral-50 dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] p-5 text-center"
                >
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#d3da0c]/20 dark:bg-[#d3da0c]/10 mb-2">
                    <Icon className="w-5 h-5 text-[#233818] dark:text-[#d3da0c]" />
                  </div>
                  <div className="text-2xl lg:text-3xl font-display text-[#020b00] dark:text-white mb-0.5">{stat.value}</div>
                  <div className="text-gray-600 dark:text-gray-400 text-xs">{stat.label}</div>
                </motion.div>
              );
            })}
          </div>

          <AdBanner position="homepage_sidebar" />
        </div>
      </section>

      {/* ==================== 8. CTA ==================== */}
      <section className="py-16 relative overflow-hidden">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url('/web-hero/C48A0779.jpg')" }} />
        <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px]" />

        <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <h2 className="text-3xl md:text-5xl font-extrabold text-white mb-4">
              {t('home.cta.title')}
            </h2>
            <p className="text-gray-300 text-base mb-7 max-w-lg mx-auto">
              {t('home.cta.subtitle')}
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-8 py-4 rounded-full bg-[#d3da0c] text-black font-bold text-sm hover:bg-[#dfe619] transition-all"
              >
                {t('home.cta.button')}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/events"
                className="inline-flex items-center gap-2 px-8 py-4 rounded-full border border-white/25 bg-black/50 text-white font-semibold text-sm hover:border-[#d3da0c] hover:text-[#d3da0c] transition-all"
              >
                {t('home.browseEvents', 'Browse Events')}
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
};

export default DesktopHome;
