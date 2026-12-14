import { useRef, useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  MapPin,
  Music,
  Ticket,
  Users,
  Zap,
  Utensils,
  Heart,
  Star,
  Clock,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Camera,
  Handshake,
  Mic2,
  ExternalLink,
  Rocket,
  Globe,
  Code,
  Palette,
  PartyPopper,
  Video,
  FileText,
  Headphones,
  Disc3,
  Play,
  Plus,
  MoreHorizontal,
  Search,
  X,
} from 'lucide-react';
import { useEventStore } from '@/store/eventStore';
import { useAuthStore } from '@/store/authStore';
import { useTranslation } from 'react-i18next';
import NativeGettingStartedChecklist from '@/components/onboarding/NativeGettingStartedChecklist';
import { getEntitySlug } from '@/lib/slug';
import { chinaCities } from '@/data/constants';
import EventCard from '@/components/EventCard';
import ArtistCard from '@/components/ArtistCard';
import AdBanner from '@/components/AdBanner';
import MobileEventCard from '@/components/ui/MobileEventCard';
import MobileListRow from '@/components/ui/MobileListRow';
import MobileSectionHeader from '@/components/ui/MobileSectionHeader';
import MobileFilterPills from '@/components/ui/MobileFilterPills';
import type { DateFilter } from '@/components/ui/MobileFilterPills';

import axios from 'axios';
import type { DJ, EventWithDetails } from '@/store/eventStore';
import { queryCache, isAbortError } from '@/lib/queryCache';

const API_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';

const resolveServerMedia = (url?: string | null, fallback = '/web-hero/C48A0758.jpg'): string => {
  if (!url || !url.trim()) return fallback;
  const clean = url.trim();
  if (clean.startsWith('/uploads/') || clean.startsWith('/static/')) {
    return `${API_URL.replace(/\/api\/v1\/?$/, '')}${clean}`;
  }
  if (clean.startsWith('http://sounditent.com')) {
    return clean.replace('http://', 'https://');
  }
  return clean;
};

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

const Home = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { featuredEvents, fetchFeaturedEvents, isLoading } = useEventStore();
  const { user, profile, selectedCity } = useAuthStore();
  const hour = new Date().getHours();
  const greetingKey = hour < 12 ? 'home.greetingMorning' : hour < 18 ? 'home.greetingAfternoon' : 'home.greetingEvening';
  const [featuredDJs, setFeaturedDJs] = useState<DJ[]>([]);
  const [pastEvents, setPastEvents] = useState<EventWithDetails[]>([]);
  const [pastEventsLoading, setPastEventsLoading] = useState(false);
  const [pastSlideIndex, setPastSlideIndex] = useState(0);

  useEffect(() => {
    if (pastEvents.length <= 1) return;
    const interval = setInterval(() => {
      setPastSlideIndex((prev) => (prev + 1) % pastEvents.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [pastEvents.length]);
  const [mobileDateFilter, setMobileDateFilter] = useState<DateFilter>('all');
  const [mobileCategoryFilter, setMobileCategoryFilter] = useState('');
  const [platformStats, setPlatformStats] = useState({
    total_events: 0,
    total_artists: 0,
    total_users: 0,
    active_cities: 0,
  });

  const [cityGuideCounts, setCityGuideCounts] = useState({
    venues: 0,
    businesses: 0,
    vendors: 0,
    events: 0,
    artists: 0,
  });

  const [trendingReels, setTrendingReels] = useState<Array<{
    id: number;
    title?: string;
    caption?: string;
    thumbnail_url?: string;
    poster_url?: string;
    video_url?: string;
    likes_count?: number;
    event_id?: number;
    event?: {
      id?: number;
      title?: string;
      flyer_image?: string;
      flyer_url?: string;
      cover_image?: string;
      banner_url?: string;
    };
    author?: { name?: string; username?: string; avatar_url?: string };
  }>>([]);
  const [showCreateSheet, setShowCreateSheet] = useState(false);
  const [homeSearchQuery, setHomeSearchQuery] = useState('');

  const fetchTrendingReels = useCallback(async () => {
    const cityKey = queryCache.normalizeCity(selectedCity);
    try {
      const params: Record<string, unknown> = { limit: 8 };
      if (cityKey !== 'all') params.city = cityKey;
      const data = await queryCache.fetchJson<unknown>(
        `home:reels:${cityKey}`,
        `${API_URL}/reels`,
        { params, ttlMs: 35_000, scope: 'city:home-reels' }
      );
      const list = Array.isArray(data)
        ? data
        : Array.isArray((data as { reels?: unknown[] })?.reels)
        ? (data as { reels: typeof trendingReels }).reels
        : [];
      setTrendingReels(list);
    } catch (e) {
      if (isAbortError(e)) return;
    }
  }, [selectedCity]);

  const fetchDJs = useCallback(async () => {
    const cityKey = queryCache.normalizeCity(selectedCity);
    try {
      const params: Record<string, unknown> = {};
      if (cityKey !== 'all') params.city = cityKey;
      const data = await queryCache.fetchJson<Array<{ id: number; stage_name?: string; avatar_url?: string; genres?: string[] }>>(
        `home:djs:${cityKey}`,
        `${API_URL}/artists/featured`,
        { params, ttlMs: 45_000, scope: 'city:home-djs' }
      );
      if (Array.isArray(data)) {
        const formattedDJs = data.map((artist) => ({
          id: String(artist.id),
          stage_name: artist.stage_name || 'Artist',
          avatar_url: artist.avatar_url,
          genres: artist.genres || [],
        }));
        setFeaturedDJs(formattedDJs);
      }
    } catch (e) {
      if (isAbortError(e)) return;
      console.error('Failed to fetch DJs:', e);
    }
  }, [selectedCity]);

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

  const fetchCityGuideCounts = useCallback(async () => {
    const cityKey = queryCache.normalizeCity(selectedCity);
    try {
      const data = await queryCache.fetchJson<Record<string, number>>(
        `city-counts:${cityKey}`,
        `${API_URL}/cities/${encodeURIComponent(cityKey)}/counts`,
        { ttlMs: 60_000, scope: 'city:home-counts' }
      );
      if (data && typeof data.events === 'number') {
        setCityGuideCounts({
          venues: data.venues || 0,
          businesses: data.businesses || 0,
          vendors: data.vendors || 0,
          events: data.events || 0,
          artists: data.artists || 0,
        });
      }
    } catch (e) {
      if (isAbortError(e)) return;
      console.error('Failed to fetch city guide counts:', e);
    }
  }, [selectedCity]);

  useEffect(() => {
    fetchFeaturedEvents(selectedCity && selectedCity !== 'all' ? selectedCity : undefined);
    fetchDJs();
    fetchPlatformStats();
    fetchCityGuideCounts();
    fetchTrendingReels();
  }, [fetchFeaturedEvents, selectedCity, fetchDJs, fetchPlatformStats, fetchCityGuideCounts, fetchTrendingReels]);

  useEffect(() => {
    let cancelled = false;
    const cityKey = queryCache.normalizeCity(selectedCity);
    const cacheKey = `home:past-events:${cityKey}`;
    const cached = queryCache.get<EventWithDetails[]>(cacheKey);
    if (cached !== null) {
      setPastEvents(cached);
      setPastEventsLoading(false);
      return;
    }

    const loadPastEvents = async () => {
      setPastEventsLoading(true);
      try {
        const params: Record<string, unknown> = { limit: 12 };
        if (cityKey !== 'all') params.city = cityKey;
        const data = await queryCache.fetchJson<EventWithDetails[]>(
          cacheKey,
          `${API_URL}/events/past`,
          { params, ttlMs: 45_000, scope: 'city:home-past-events' }
        );
        if (!cancelled) setPastEvents(Array.isArray(data) ? data : []);
      } catch (error) {
        if (isAbortError(error)) return;
        console.error('Failed to fetch past events:', error);
        if (!cancelled) setPastEvents([]);
      } finally {
        if (!cancelled) setPastEventsLoading(false);
      }
    };
    loadPastEvents();
    return () => { cancelled = true; };
  }, [selectedCity]);

  const userCity = selectedCity && selectedCity !== 'all' ? (chinaCities.find(c => c.id === selectedCity)?.name || selectedCity) : 'China';

  const heroRef = useRef<HTMLDivElement>(null);
  const upcomingScrollRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const heroY = useTransform(scrollYProgress, [0, 1], ['0%', '25%']);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.65], [1, 0]);

  // Hero background slideshow using the curated WEB HERO photography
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

  const platformFeatures = [
    { icon: Calendar, title: 'Discover Events', path: '/events', color: '#d3da0c' },
    { icon: Ticket, title: 'Buy Tickets', path: '/events', color: '#FF2D8F' },
    { icon: Music, title: 'Book DJs', path: '/artists', color: '#00E5FF' },
    { icon: Mic2, title: 'Find Artists', path: '/artists', color: '#C8A000' },
    { icon: Handshake, title: 'Connect with Businesses', path: '/city-guide', color: '#FF2D8F' },
    { icon: Camera, title: 'Hire Photographers', path: '/artists', color: '#00E5FF' },
    { icon: Star, title: 'Discover Dancers', path: '/artists', color: '#C8A000' },
  ];

  // 6 photo-backed cards matching the reference design (informational only — no external links)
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

  // Single section for our 6 live ecosystem websites with their actual landing page previews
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

  const joinItems = [
    { icon: Heart, title: t('home.join.memberTitle', 'Join Sound it'), description: t('home.join.memberDesc', 'Create a free account and become part of the community.'), action: t('home.join.joinNow', 'Join Now'), path: '/register' },
    { icon: Mic2, title: t('home.join.artistTitle', 'Become an Artist'), description: t('home.join.artistDesc', 'Showcase your talent, get booked, and grow your audience.'), action: t('home.join.getStarted', 'Get Started'), path: '/register' },
    { icon: Calendar, title: t('home.join.organizerTitle', 'Become an Organizer'), description: t('home.join.organizerDesc', 'Host events, sell tickets, and manage your events with our tools.'), action: t('home.join.getStarted', 'Get Started'), path: '/register' },
    { icon: Handshake, title: t('home.join.partnerTitle', 'Partner With Us'), description: t('home.join.partnerDesc', 'Collaborate with Sound It Events and our brands.'), action: t('home.join.contactUs', 'Contact Us'), path: '/contact' },
    { icon: Code, title: t('home.join.techTitle', 'Work With Sound It Tech'), description: t('home.join.techDesc', 'Software, apps, design, and IT solutions for your business.'), action: t('home.join.contactUs', 'Contact Us'), path: '/contact' },
    { icon: Ticket, title: t('home.join.attendTitle', 'Attend an Event'), description: t('home.join.attendDesc', 'Discover upcoming events and get your tickets.'), action: t('home.join.exploreEvents', 'Explore Events'), path: '/events' },
  ];

  const statusLabels: Record<string, string> = {
    active: t('home.brand.statusActive') || 'Active',
    development: t('home.brand.statusDevelopment') || 'In Development',
    planned: t('home.brand.statusPlanned') || 'Planned',
    prelaunch: t('home.brand.statusPrelaunch') || 'Pre-launch',
    partner: t('home.brand.statusPartner') || 'Partner Project',
  };

  const statusStyles: Record<string, string> = {
    active: 'bg-[#d3da0c]/10 text-[#d3da0c]',
    development: 'bg-purple-500/10 text-purple-400',
    prelaunch: 'bg-blue-500/10 text-blue-400',
    planned: 'bg-white/5 text-gray-400',
    partner: 'bg-blue-500/10 text-blue-400',
  };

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

  // Use the archive endpoint for past events; featured events are upcoming-only.
  const timelineSource = mobileDateFilter === 'past' ? pastEvents : featuredEvents;
  const filteredMobileEvents = timelineSource.filter((event) => {
    const now = new Date();
    const eventDate = new Date(event.start_date);
    const eventEnd = event.end_date ? new Date(event.end_date) : new Date(eventDate.getTime() + 4 * 60 * 60 * 1000);
    const isCompleted = event.status === 'completed' || (eventEnd < now && event.status !== 'live');

    let passDate = true;
    if (mobileDateFilter === 'current') {
      const isToday = eventDate.toDateString() === now.toDateString();
      const isLiveNow = eventDate <= now && eventEnd >= now;
      const daysUntil = (eventDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
      const dayOfWeek = eventDate.getDay();
      const isThisWeekend = daysUntil >= 0 && daysUntil <= 6 && (dayOfWeek === 5 || dayOfWeek === 6 || dayOfWeek === 0);
      passDate = (isToday || isLiveNow || isThisWeekend || event.status === 'live') && !isCompleted;
    } else if (mobileDateFilter === 'upcoming') {
      const isToday = eventDate.toDateString() === now.toDateString();
      passDate = eventDate > now && !isToday && !isCompleted;
    } else if (mobileDateFilter === 'past') {
      passDate = isCompleted;
    } else {
      // 'all' shows active events
      passDate = !isCompleted;
    }

    let passCat = true;
    if (mobileCategoryFilter && event.category) {
      passCat = event.category.toLowerCase().includes(mobileCategoryFilter.toLowerCase());
    }
    return passDate && passCat;
  });

  const now = new Date();
  const activeUpcomingEvents = (featuredEvents || []).filter((event) => {
    const eventDate = new Date(event.start_date);
    const eventEnd = event.end_date ? new Date(event.end_date) : new Date(eventDate.getTime() + 4 * 60 * 60 * 1000);
    const isCompleted = event.status === 'completed' || (eventEnd < now && event.status !== 'live');
    return !isCompleted;
  });
  const hasActiveUpcoming = activeUpcomingEvents.length > 0;

  const displayListEvents = mobileDateFilter === 'past'
    ? pastEvents
    : (filteredMobileEvents.length > 0 ? filteredMobileEvents : pastEvents);

  const REEL_POSTER_FALLBACKS = [
    '/web-hero/C48A0758.jpg',
    '/web-hero/C48A0775.jpg',
    '/web-hero/C48A0916.jpg',
    '/web-hero/C48A0889.jpg',
  ];

  const getReelPoster = (
    reel: (typeof trendingReels)[number],
    idx: number
  ): string => {
    const candidate =
      reel.thumbnail_url ||
      reel.poster_url ||
      reel.event?.flyer_image ||
      reel.event?.flyer_url ||
      reel.event?.cover_image ||
      reel.event?.banner_url ||
      featuredEvents[idx % Math.max(featuredEvents.length, 1)]?.flyer_image ||
      featuredEvents[0]?.banner_url;
    return resolveServerMedia(candidate, REEL_POSTER_FALLBACKS[idx % REEL_POSTER_FALLBACKS.length]);
  };

  return (
    <div className="relative bg-[#F4F6F0] dark:bg-[#060D06]">

      {/* ==================== MOBILE HOME (hidden on desktop) ==================== */}
      <section className="md:hidden pt-1 pb-[calc(env(safe-area-inset-bottom,0px)+96px)]">
        {/* Headline */}
        <div className="px-4 mb-3">
          {profile?.first_name && (
            <p className="text-[#4A554A] dark:text-[#9AA89A] text-xs font-medium mb-0.5">
              {t(greetingKey)}, {profile.first_name}
            </p>
          )}
          <h1 className="text-[#060D06] dark:text-white font-display font-extrabold text-[1.375rem] tracking-tight leading-tight uppercase">
            {t('home.headlineFind', 'FIND YOUR NEXT')}{' '}
            <span className="inline-block text-[#060D06] dark:text-[#D4E600] border-b-[4px] border-[#D4E600] dark:border-transparent pb-0.5 dark:pb-0">
              {t('home.headlineExperience', 'EXPERIENCE')}
            </span>
          </h1>
        </div>

        {/* Native-Only First-Time User Getting Started Checklist (renders null on Web/PWA & existing users) */}
        <div className="px-4 mb-3 empty:hidden">
          <NativeGettingStartedChecklist />
        </div>

        {/* Unified Search Bar with Integrated City Dropdown Pill */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = homeSearchQuery.trim();
            navigate(q ? `/events?search=${encodeURIComponent(q)}` : '/events');
          }}
          className="px-4 mb-4"
        >
          <div className="flex items-center gap-2 h-12 pl-3.5 pr-1.5 bg-white dark:bg-[#142014] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] rounded-2xl focus-within:border-[#233818] dark:focus-within:border-[#D4E600] transition-colors shadow-xs dark:shadow-none">
            <Search className="w-4 h-4 text-[#233818] dark:text-[#9AA89A] flex-shrink-0" />
            <input
              type="search"
              value={homeSearchQuery}
              onChange={(e) => setHomeSearchQuery(e.target.value)}
              placeholder={t('home.searchPlaceholder', 'Search events, artists, venues...')}
              className="flex-1 min-w-0 bg-transparent text-base text-[#060D06] dark:text-white placeholder:text-[#4A554A] dark:placeholder:text-[#9AA89A] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('open-city-picker'))}
              aria-label={t('home.filterByLocation', 'Filter by location')}
              className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#EBF0DC] dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] text-xs font-bold text-[#233818] dark:text-white shrink-0 active:scale-95 transition-transform cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600] shrink-0" />
              <span className="whitespace-nowrap truncate">
                {(chinaCities.find((c) => c.id === selectedCity) || chinaCities[0]).id === 'all'
                  ? t('events.allCities', 'All Cities')
                  : (chinaCities.find((c) => c.id === selectedCity) || chinaCities[0]).name.split(' ')[0]}
              </span>
              <ChevronDown className="w-3 h-3 text-[#233818] dark:text-[#9AA89A] shrink-0" />
            </button>
          </div>
        </form>

        {/* Create & Quick Categories Circles Row */}
        <div className="px-4 mb-5">
          <div className="flex items-center justify-between gap-2 overflow-x-auto hide-scrollbar pb-1">
            {/* Create Action Circle */}
            <button
              type="button"
              onClick={() => setShowCreateSheet(true)}
              className="flex flex-col items-center gap-1.5 flex-shrink-0 group"
              aria-label={t('home.create', 'Create')}
            >
              <div className="w-14 h-14 rounded-full bg-white dark:bg-[#142014] border-2 border-[#060D06] dark:border-[#D4E600] flex items-center justify-center text-[#060D06] dark:text-[#D4E600] group-active:scale-95 transition-transform shadow-sm">
                <Plus className="w-6 h-6 stroke-[2.25]" />
              </div>
              <span className="text-[0.6875rem] font-semibold text-[#060D06] dark:text-[#D4DDD4]">
                {t('home.create', 'Create')}
              </span>
            </button>

            {/* Events Category Circle */}
            <button
              type="button"
              onClick={() => navigate('/events')}
              className="flex flex-col items-center gap-1.5 flex-shrink-0"
            >
              <div className="w-14 h-14 rounded-full p-[2px] bg-[#233818] dark:bg-[#D4E600]">
                <div className="w-full h-full rounded-full overflow-hidden bg-[#EBF0DC] dark:bg-[#0D160D] border-2 border-[#F4F6F0] dark:border-[#060D06]">
                  <img
                    src={resolveServerMedia(featuredEvents[0]?.banner_url || featuredEvents[0]?.cover_image, '/web-hero/C48A0775.jpg')}
                    alt="Events"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      const img = e.currentTarget as HTMLImageElement;
                      if (!img.dataset.fallback) {
                        img.dataset.fallback = '1';
                        img.src = '/hero-event.jpg';
                      }
                    }}
                  />
                </div>
              </div>
              <span className="text-[0.6875rem] font-medium text-gray-700 dark:text-[#D4DDD4]">{t('nav.events', 'Events')}</span>
            </button>

            {/* Artists Category Circle */}
            <button
              type="button"
              onClick={() => navigate('/discovery?tab=artists')}
              className="flex flex-col items-center gap-1.5 flex-shrink-0"
            >
              <div className="w-14 h-14 rounded-full p-[2px] bg-[#233818] dark:bg-[#D4E600]">
                <div className="w-full h-full rounded-full overflow-hidden bg-[#EBF0DC] dark:bg-[#0D160D] border-2 border-[#F4F6F0] dark:border-[#060D06]">
                  <img
                    src={resolveServerMedia(featuredDJs[0]?.avatar_url, '/web-hero/C48A0916.jpg')}
                    alt="Artists"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      const img = e.currentTarget as HTMLImageElement;
                      if (!img.dataset.fallback) {
                        img.dataset.fallback = '1';
                        img.src = '/default-artist.png';
                      }
                    }}
                  />
                </div>
              </div>
              <span className="text-[0.6875rem] font-medium text-gray-700 dark:text-[#D4DDD4]">{t('nav.artists', 'Artists')}</span>
            </button>

            {/* Venues Category Circle */}
            <button
              type="button"
              onClick={() => navigate('/discovery?tab=venues')}
              className="flex flex-col items-center gap-1.5 flex-shrink-0"
            >
              <div className="w-14 h-14 rounded-full p-[2px] bg-[#233818] dark:bg-[#D4E600]">
                <div className="w-full h-full rounded-full overflow-hidden bg-[#EBF0DC] dark:bg-[#0D160D] border-2 border-[#F4F6F0] dark:border-[#060D06]">
                  <img
                    src="/web-hero/C48A0889.jpg"
                    alt="Venues"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      const img = e.currentTarget as HTMLImageElement;
                      if (!img.dataset.fallback) {
                        img.dataset.fallback = '1';
                        img.src = '/placeholder-club.jpg';
                      }
                    }}
                  />
                </div>
              </div>
              <span className="text-[0.6875rem] font-medium text-gray-700 dark:text-[#D4DDD4]">{t('cityGuide.venues', 'Venues')}</span>
            </button>

            {/* More Circle */}
            <button
              type="button"
              onClick={() => navigate('/discovery')}
              className="flex flex-col items-center gap-1.5 flex-shrink-0"
            >
              <div className="w-14 h-14 rounded-full bg-neutral-100 dark:bg-[#142014] border border-black/15 dark:border-white/[0.12] flex items-center justify-center text-[#020b00] dark:text-[#D4DDD4]">
                <MoreHorizontal className="w-5 h-5" />
              </div>
              <span className="text-[0.6875rem] font-medium text-gray-700 dark:text-[#D4DDD4]">{t('nav.more', 'More')}</span>
            </button>
          </div>
        </div>

        {/* Primary Featured Event Hero Card */}
        {!isLoading && (
          <div className="px-4 mb-5">
            {(() => {
              // 1. If active upcoming or ongoing events exist, show them first
              if (hasActiveUpcoming) {
                const heroEvent = activeUpcomingEvents[0];
                const heroSlug = getEntitySlug(heroEvent);
                const heroDateObj = heroEvent.start_date ? new Date(heroEvent.start_date) : null;
                const eventDateStr = heroDateObj && !isNaN(heroDateObj.getTime())
                  ? `${heroDateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} • ${heroDateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`
                  : 'Upcoming';
                const heroCity = (heroEvent.city || heroEvent.venue_name || userCity || '').replace(/^\w/, (c) => c.toUpperCase());
                const heroTierPrices = (heroEvent.ticket_tiers || [])
                  .map((tier) => Number(tier?.price))
                  .filter((p) => Number.isFinite(p) && p > 0);
                const heroStartPrice = heroTierPrices.length > 0
                  ? Math.min(...heroTierPrices)
                  : Number((heroEvent as any).ticket_price || 0);
                const heroCurrency = heroEvent.ticket_tiers?.[0]?.currency === 'USD' ? '$' : '¥';
                const heroImage =
                  heroEvent.flyer_image ||
                  heroEvent.cover_image ||
                  heroEvent.banner_url ||
                  '/web-hero/C48A0775.jpg';

                return (
                  <div
                    onClick={() => navigate(`/events/${heroSlug}`)}
                    className="relative min-h-[220px] rounded-2xl overflow-hidden bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] shadow-xl cursor-pointer group active:scale-[0.99] transition-transform"
                  >
                    <img
                      src={heroImage}
                      alt={heroEvent.title}
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = '/web-hero/C48A0775.jpg';
                      }}
                    />
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(to top, #060D06 0%, rgba(6, 13, 6, 0.78) 52%, rgba(6, 13, 6, 0.12) 100%)',
                      }}
                    />
                    <div className="relative z-10 min-h-[220px] p-4 flex flex-col justify-between gap-6">
                      <div>
                        <span className="inline-block px-2.5 py-1 rounded-full bg-[#060D06]/75 backdrop-blur-md border border-white/15 text-[#D4E600] text-[0.625rem] font-extrabold uppercase tracking-wider">
                          {t('home.upcomingEventBadge', 'Upcoming Event')}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        <h2 className="text-white font-display font-extrabold text-xl leading-snug line-clamp-2 break-words drop-shadow-sm">
                          {heroEvent.title}
                        </h2>
                        <div className="flex items-center gap-1.5 text-[#D4DDD4] text-xs">
                          <Calendar className="w-3.5 h-3.5 text-[#D4E600] flex-shrink-0" />
                          <span className="truncate">
                            {eventDateStr}{heroCity ? ` • ${heroCity}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 pt-0.5">
                          <span className="text-white font-bold text-sm">
                            {heroStartPrice > 0
                              ? `${t('events.fromPrefix', 'From')} ${heroCurrency}${heroStartPrice}`
                              : t('events.free', 'Free')}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/events/${heroSlug}`);
                            }}
                            className="flex-shrink-0 px-4 py-2 rounded-full bg-[#060D06] text-[#D4E600] border border-[#D4E600]/45 dark:border-transparent dark:bg-[#D4E600] dark:text-[#060D06] font-bold text-xs shadow-lg active:scale-95 transition-transform"
                          >
                            {t('eventCard.getTickets', 'Get Tickets')}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              // 2. When there are no upcoming or ongoing events, render a slideshow of past events with real data
              if (pastEvents.length > 0) {
                const currentSlide = pastEvents[pastSlideIndex % pastEvents.length];
                const recapSlug = getEntitySlug(currentSlide);
                const eventCover =
                  currentSlide.flyer_image ||
                  currentSlide.cover_image ||
                  currentSlide.banner_url ||
                  '/web-hero/C48A0775.jpg';

                return (
                  <div
                    onClick={() => navigate(`/events/${recapSlug}`)}
                    className="relative h-[215px] sm:h-[230px] rounded-2xl overflow-hidden border border-white/10 shadow-2xl cursor-pointer group active:scale-[0.99] transition-transform select-none"
                  >
                    <AnimatePresence mode="wait">
                      <motion.img
                        key={currentSlide.id}
                        src={eventCover}
                        alt={currentSlide.title}
                        initial={{ opacity: 0.35, scale: 1.03 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0.25 }}
                        transition={{ duration: 0.5 }}
                        className="absolute inset-0 w-full h-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = '/web-hero/C48A0775.jpg';
                        }}
                      />
                    </AnimatePresence>

                    <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-transparent" />

                    {/* Top slide controls & indicators */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none z-10">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md border border-[#d3da0c]/40 text-[#d3da0c] text-[0.625rem] font-extrabold uppercase">
                        <Star className="w-3 h-3 text-[#d3da0c] fill-[#d3da0c]" />
                        {t('home.featuredEventBadge', 'Featured Event')}
                      </span>

                      {/* Dots pagination */}
                      <div className="flex items-center gap-1.5 pointer-events-auto bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10">
                        {pastEvents.slice(0, 6).map((_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPastSlideIndex(idx);
                            }}
                            className={`h-1.5 rounded-full transition-all ${
                              idx === (pastSlideIndex % Math.min(pastEvents.length, 6))
                                ? 'w-4 bg-[#d3da0c]'
                                : 'w-1.5 bg-white/35 hover:bg-white/60'
                            }`}
                            aria-label={`Slide ${idx + 1}`}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Navigation Chevrons */}
                    <div className="absolute inset-y-0 left-2 right-2 flex items-center justify-between pointer-events-none z-10">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPastSlideIndex((prev) => (prev - 1 + pastEvents.length) % pastEvents.length);
                        }}
                        className="pointer-events-auto w-7 h-7 rounded-full bg-black/50 hover:bg-black/80 backdrop-blur-sm border border-white/10 flex items-center justify-center text-white/80 hover:text-white transition-colors"
                        aria-label="Previous slide"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPastSlideIndex((prev) => (prev + 1) % pastEvents.length);
                        }}
                        className="pointer-events-auto w-7 h-7 rounded-full bg-black/50 hover:bg-black/80 backdrop-blur-sm border border-white/10 flex items-center justify-center text-white/80 hover:text-white transition-colors"
                        aria-label="Next slide"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Bottom Title & View Event CTA */}
                    <div className="absolute bottom-0 left-0 right-0 p-4 flex items-end justify-between gap-3 z-10">
                      <div className="min-w-0 flex-1">
                        <h2 className="text-white font-display font-extrabold text-xl sm:text-2xl leading-tight truncate mb-1 drop-shadow-md">
                          {currentSlide.title}
                        </h2>
                        <div className="flex items-center gap-1.5 text-gray-300 text-xs">
                          <Camera className="w-3.5 h-3.5 text-[#d3da0c] flex-shrink-0" />
                          <span className="truncate">{t('home.viewPhotosHighlights', 'View Photos & Highlights')}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/events/${recapSlug}`);
                        }}
                        className="flex-shrink-0 px-4 py-2 rounded-full bg-[#d3da0c] text-black font-extrabold text-xs shadow-lg active:scale-95 transition-transform"
                      >
                        {t('home.viewEvent', 'View Event')}
                      </button>
                    </div>
                  </div>
                );
              }

              // 3. Complete Empty Fallback
              return (
                <div
                  onClick={() => navigate('/events')}
                  className="relative h-[160px] rounded-2xl overflow-hidden border border-white/10 shadow-xl cursor-pointer flex flex-col justify-end p-5 bg-gradient-to-tr from-[#0a1207] via-[#111c0c] to-[#0a1207]"
                >
                  <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-white font-display font-extrabold text-lg leading-tight truncate mb-1">
                        {t('home.discoverNightlifeTitle', 'Discover Events & Nightlife')}
                      </h2>
                      <p className="text-gray-400 text-xs">
                        {t('home.discoverNightlifeDesc', 'Stay tuned for upcoming parties, club nights and live performances.')}
                      </p>
                    </div>
                    <span className="flex-shrink-0 px-3.5 py-1.5 rounded-full bg-[#d3da0c] text-black font-extrabold text-xs shadow-lg">
                      {t('nav.explore', 'Explore')}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Loading skeleton for hero */}
        {isLoading && (
          <div className="mb-5 px-4">
            <div className="h-[205px] rounded-2xl shimmer-glass" />
          </div>
        )}

        {/* Trending Reels Section (Only shown when reels exist) */}
        {trendingReels.length > 0 && (
          <div className="mb-6">
            <div className="px-4 mb-2.5 flex items-center justify-between">
              <h2 className="text-[#020b00] dark:text-white font-bold text-base tracking-tight">{t('home.trendingReels', 'Trending Reels')}</h2>
              <button
                type="button"
                onClick={() => navigate('/reels')}
                className="text-gray-500 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-[#d3da0c] p-1 transition-colors"
                aria-label="View all reels"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>
            </div>
            <div className="flex gap-3 overflow-x-auto hide-scrollbar px-4 pb-1">
              {trendingReels.slice(0, 6).map((reel, idx) => {
                const posterSrc = getReelPoster(reel, idx);
                return (
                  <button
                    key={reel.id}
                    type="button"
                    onClick={() => navigate(`/reels?id=${reel.id}`)}
                    className="relative w-32 h-24 rounded-2xl overflow-hidden flex-shrink-0 bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] group active:scale-95 transition-transform text-left"
                  >
                    <img
                      src={posterSrc}
                      alt={reel.title || 'Reel'}
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      loading="lazy"
                      onError={(e) => {
                        const img = e.currentTarget as HTMLImageElement;
                        if (!img.dataset.fallback) {
                          img.dataset.fallback = '1';
                          img.src = REEL_POSTER_FALLBACKS[idx % REEL_POSTER_FALLBACKS.length];
                        }
                      }}
                    />
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(to top, rgba(6, 13, 6, 0.92) 0%, rgba(6, 13, 6, 0.35) 55%, rgba(6, 13, 6, 0.1) 100%)',
                      }}
                    />
                    <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#060D06]/70 backdrop-blur-md flex items-center justify-center border border-white/15">
                      <Play className="w-3 h-3 text-[#D4E600] fill-[#D4E600] ml-0.5" />
                    </div>
                    <div className="absolute bottom-2 left-2.5 right-2.5">
                      <p className="text-[0.625rem] font-bold text-[#D4E600] truncate">
                        @{reel.author?.username || 'soundit'}
                      </p>
                      <p className="text-[0.6875rem] font-semibold text-white leading-tight line-clamp-2">
                        {reel.title || reel.caption || 'Watch Reel'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Date Filter Pills */}
        <div className="mb-4">
          <MobileFilterPills
            activeDate={mobileDateFilter}
            onDateChange={setMobileDateFilter}
            activeCategory={mobileCategoryFilter}
            onCategoryChange={setMobileCategoryFilter}
            showCategoryRow={false}
          />
        </div>

        {/* Popular Events - horizontal scroll cards */}
        {!isLoading && mobileDateFilter === 'all' && featuredEvents.length > 0 && (
          <div className="mb-6">
            <MobileSectionHeader
              label={t('home.hotThisWeek', 'Hot this week')}
              title={t('home.popularEvents', 'Popular Events')}
              seeAllPath="/events"
              accentColor="#d3da0c"
            />
            <div className="flex gap-3 overflow-x-auto hide-scrollbar pl-4 pr-4 pb-1">
              {featuredEvents.slice(0, 8).map((event) => (
                <MobileEventCard key={event.id} event={event} variant="standard" />
              ))}
            </div>
          </div>
        )}

        {/* Events list rows (Real Data, no mockups) */}
        {!(mobileDateFilter === 'past' ? pastEventsLoading : isLoading) && (
          <div className="mb-6">
            <MobileSectionHeader
              title={
                mobileDateFilter === 'past' || (!hasActiveUpcoming && filteredMobileEvents.length === 0)
                  ? t('events.pastEvents', 'Past Events')
                  : t('home.upcomingEvents', 'Upcoming Events')
              }
              seeAllPath="/events"
              seeAllLabel={t('home.viewAll', 'View all')}
              accentColor="#d3da0c"
            />
            {displayListEvents.length > 0 ? (
              <div className="flex flex-col gap-2 px-4">
                {displayListEvents.slice(0, 6).map((event, index) => (
                  <MobileListRow key={event.id} event={event} index={index} />
                ))}
              </div>
            ) : (
              <p className="px-4 text-sm text-gray-400">
                {mobileDateFilter === 'past' ? t('home.noPastEventsInCity', 'No past events found in this city.') : t('home.noEventsMatchFilter', 'No events match this filter.')}
              </p>
            )}
          </div>
        )}

        {/* Featured DJs strip */}
        {featuredDJs.length > 0 && (
          <div className="mb-6">
            <MobileSectionHeader
              label={t('home.topPerformers', 'Top performers')}
              title={t('home.featuredArtists', 'Featured Artists')}
              seeAllPath="/discovery?tab=artists"
              accentColor="#d3da0c"
            />
            <div className="flex gap-3 overflow-x-auto hide-scrollbar pl-4 pr-4 pb-1">
              {featuredDJs.slice(0, 8).map((artist) => (
                <ArtistCard key={artist.id} artist={artist} variant="featured" />
              ))}
            </div>
          </div>
        )}

        {/* Mobile Ad banner */}
        <div className="px-4 mb-6">
          <AdBanner position="mobile_banner" />
        </div>

        {/* Discover Categories mini grid */}
        <div className="mb-6">
          <MobileSectionHeader
            label={t('nav.explore', 'Explore')}
            title={t('home.discoverEcosystem', 'Discover Ecosystem')}
            seeAllPath="/discovery"
            accentColor="#d3da0c"
          />
          <div className="grid grid-cols-2 gap-3 px-4">
            {[
              { title: t('nav.artists', 'Artists'), image: '/web-hero/C48A0916.jpg', count: `${cityGuideCounts.artists || 0}`, path: '/discovery?tab=artists' },
              { title: t('discovery.businesses', 'Businesses'), image: '/party_crowd_bg.jpg', count: `${cityGuideCounts.businesses || 0}`, path: '/discovery?tab=businesses' },
              { title: t('cityGuide.venues', 'Venues'), image: '/web-hero/C48A0889.jpg', count: `${cityGuideCounts.venues || 0}`, path: '/discovery?tab=venues' },
              { title: t('nav.events', 'Events'), image: '/about-bg.jpg', count: `${cityGuideCounts.events || 0}`, path: '/events' },
            ].map((item) => (
              <Link
                key={item.title}
                to={item.path}
                className="group relative h-28 rounded-2xl overflow-hidden border border-white/10 active:scale-[0.97] transition-transform"
              >
                <img src={item.image} alt={item.title} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-3 flex items-end justify-between">
                  <div>
                    <div className="text-white font-bold text-sm">{item.title}</div>
                    <div className="flex items-center gap-1">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#d3da0c]" />
                      <span className="text-gray-300 text-[0.6875rem]">{item.count} {t('home.listed', 'listed')}</span>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#d3da0c]" />
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Create Bottom Action Sheet (Post a Recap / Upload a Reel / Create a Post) */}
        {typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {showCreateSheet && (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setShowCreateSheet(false)}
                    className="fixed inset-0 bg-black/65 backdrop-blur-sm z-[100]"
                  />
                  <motion.div
                    data-modal-open="true"
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                    className="fixed inset-x-0 bottom-0 z-[100] rounded-t-3xl bg-white dark:bg-[#0D160D] border-t border-black/10 dark:border-[#D4E600]/[0.14] p-5 text-[#020b00] dark:text-white pb-[calc(2rem+env(safe-area-inset-bottom,0px))]"
                  >
                    <div className="w-12 h-1 bg-black/15 dark:bg-white/20 rounded-full mx-auto mb-4" />
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-lg font-extrabold text-[#020b00] dark:text-white">
                          {t('home.createSheetTitle', 'Create & Share')}
                        </h3>
                        <p className="text-xs text-gray-600 dark:text-[#9AA89A]">
                          {t('home.createSheetSubtitle', 'Share event moments, video highlights, or community posts')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowCreateSheet(false)}
                        aria-label={t('common.close', 'Close')}
                        className="w-8 h-8 rounded-full bg-black/5 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] flex items-center justify-center text-gray-600 dark:text-gray-300"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {[
                        {
                          title: t('home.postRecap', 'Post a Recap'),
                          desc: t('home.postRecapDesc', 'Share photo highlights & memories from an event'),
                          icon: Camera,
                          path: '/recaps?create=post&kind=recap',
                        },
                        {
                          title: t('home.uploadReel', 'Upload a Reel'),
                          desc: t('home.uploadReelDesc', 'Share a vertical nightlife or DJ video clip'),
                          icon: Video,
                          path: '/recaps?create=reel',
                        },
                        {
                          title: t('home.createPost', 'Create a Post'),
                          desc: t('home.createPostDesc', 'Start a discussion or share a community update'),
                          icon: FileText,
                          path: '/recaps?create=post',
                        },
                      ].map((action) => {
                        const Icon = action.icon;
                        return (
                          <button
                            key={action.title}
                            type="button"
                            onClick={() => {
                              setShowCreateSheet(false);
                              navigate(action.path);
                            }}
                            className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl bg-neutral-50 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] hover:border-[#233818] dark:hover:border-[#D4E600] active:scale-[0.99] transition-all text-left"
                          >
                            <div className="w-11 h-11 rounded-xl bg-[#d3da0c]/20 dark:bg-[#D4E600]/15 border border-[#233818]/30 dark:border-[#D4E600]/30 flex items-center justify-center text-[#233818] dark:text-[#D4E600] shrink-0">
                              <Icon className="w-5 h-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-bold text-[#020b00] dark:text-white">{action.title}</div>
                              <div className="text-xs text-gray-600 dark:text-[#9AA89A] truncate">{action.desc}</div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-gray-400 dark:text-[#9AA89A] shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>,
            document.body
          )}
      </section>

      {/* ==================== DESKTOP HOME (hidden on mobile) ==================== */}
      <div className="hidden md:block bg-white dark:bg-[#060608] text-[#020b00] dark:text-white transition-colors duration-200">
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

              {/* Headline — Previous Hero Text */}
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

              {/* Horizontal Pill CTAs: Explore Events -> + Learn More */}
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

        {/* ==================== 2. WHAT WE DO (Reference 6-Card Photo Grid — Informational Only) ==================== */}
        <section className="py-16 lg:py-20 relative border-t border-black/5 dark:border-[#D4E600]/[0.14]">
          <div className="max-w-7xl mx-auto px-6 lg:px-10">
            {/* Section Header Row matching Reference Image */}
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

              {/* Right Accent Brush + Brand Statement */}
              <motion.div
                custom={1}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, margin: '-50px' }}
                variants={sectionVariants}
                className="flex items-center gap-5 max-w-lg"
              >
                {/* Decorative Neon Yellow Brush Stroke SVG */}
                <svg
                  viewBox="0 0 140 42"
                  className="w-28 h-9 shrink-0 text-[#233818] dark:text-[#d3da0c]"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <path
                    d="M6 22C38 11 88 6 134 8"
                    stroke="currentColor"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M14 30C48 19 92 15 130 16"
                    stroke="currentColor"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    opacity="0.85"
                  />
                  <path
                    d="M28 36C62 28 96 24 124 25"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    opacity="0.6"
                  />
                </svg>
                <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed">
                  Sound It is an entertainment platform and creative brand that brings the community
                  together through events, culture and technology.
                </p>
              </motion.div>
            </div>

            {/* 6 Photo-Backed Cards Grid — Clean informational cards without external links */}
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
                    className="group relative rounded-2xl bg-neutral-50 dark:bg-[#0d0f14] border border-black/10 dark:border-[#D4E600]/[0.14] hover:border-black/20 dark:hover:border-white/20 overflow-hidden min-h-[245px] p-6 flex flex-col justify-between transition-all duration-300 shadow-sm dark:shadow-[0_10px_30px_rgba(0,0,0,0.45)]"
                  >
                    {/* Right/Top Background Photo from /web-hero/ */}
                    <div className="absolute top-0 right-0 w-[78%] h-[78%] overflow-hidden pointer-events-none">
                      <img
                        src={item.image}
                        alt={item.title}
                        className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700 opacity-85"
                        loading="lazy"
                      />
                      {/* Smooth blend into card background */}
                      <div className="absolute inset-0 bg-gradient-to-r from-neutral-50 via-neutral-50/75 to-transparent dark:from-[#0d0f14] dark:via-[#0d0f14]/45 dark:to-transparent" />
                      <div className="absolute inset-0 bg-gradient-to-t from-neutral-50 via-neutral-50/75 to-transparent dark:from-[#0d0f14] dark:via-[#0d0f14]/35 dark:to-transparent" />
                    </div>

                    {/* Top Row: Icon Badge Only */}
                    <div className="relative z-10 flex items-start justify-between gap-3">
                      <div
                        className="w-12 h-12 rounded-xl bg-white/90 dark:bg-[#131722]/90 border border-black/10 dark:border-[#D4E600]/[0.14] flex items-center justify-center shadow-lg"
                        style={{ boxShadow: `0 0 20px ${item.iconColor}20` }}
                      >
                        <Icon className="w-6 h-6" style={{ color: item.iconColor }} />
                      </div>
                    </div>

                    {/* Bottom Row: Title + Description */}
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

        {/* ==================== 3. THE APP — Sound It App Showcase (Reference Match) ==================== */}
        <section className="py-16 lg:py-24 relative overflow-hidden border-y border-white/10 bg-gradient-to-r from-[#121308] via-[#0b0c10] to-[#07080c]">
          {/* Subtle stage/gold radial glow */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 20% 50%, rgba(211,218,12,0.14) 0%, transparent 55%), radial-gradient(circle at 75% 50%, rgba(211,218,12,0.18) 0%, transparent 50%)',
            }}
          />

          <div className="max-w-7xl mx-auto px-6 lg:px-10 relative z-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              {/* Left Column: App Info & Google Play Testing Badge */}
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

                {/* Google Play Testing Button matching reference image */}
                <div className="mb-5">
                  <Link
                    to="/download"
                    className="inline-flex items-center gap-5 px-6 py-3.5 rounded-2xl bg-black/85 border border-[#d3da0c]/65 hover:border-[#d3da0c] hover:bg-black transition-all shadow-[0_0_32px_rgba(211,218,12,0.15)] group"
                  >
                    {/* Google Play Multi-color Triangle Icon */}
                    <svg
                      viewBox="0 0 24 24"
                      className="w-9 h-9 shrink-0"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        fill="#00E5FF"
                        d="M3.61 1.814L13.793 12 3.61 22.186a1.75 1.75 0 0 1-.61-1.33V3.144c0-.522.226-.996.61-1.33z"
                      />
                      <path
                        fill="#00E676"
                        d="M17.218 8.575L5.255 1.66a1.72 1.72 0 0 0-1.645.154L13.793 12l3.425-3.425z"
                      />
                      <path
                        fill="#FFEA00"
                        d="M20.665 10.566l-3.447-1.99L13.793 12l3.425 3.425 3.447-1.991c.98-.566.98-2.302 0-2.868z"
                      />
                      <path
                        fill="#FF3D00"
                        d="M3.61 22.186a1.72 1.72 0 0 0 1.645.154l11.963-6.915L13.793 12 3.61 22.186z"
                      />
                    </svg>

                    <div className="text-left pr-2">
                      <span className="block text-[0.625rem] font-bold tracking-[0.2em] uppercase text-gray-300">
                        GET IT ON
                      </span>
                      <span className="block text-xl lg:text-2xl font-bold text-white leading-tight">
                        Google Play
                      </span>
                    </div>

                    {/* Testing Version Pill inside Button */}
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

              {/* Right Column: Two Angled Phone Mockups (/web-hero/sds.png & /web-hero/wew.png) */}
              <motion.div
                custom={1}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                variants={sectionVariants}
                className="lg:col-span-6 relative flex items-center justify-center min-h-[460px]"
              >
                {/* Neon Yellow Backlight Glow */}
                <div className="absolute w-80 h-80 rounded-full bg-[#d3da0c]/20 blur-[90px] pointer-events-none" />

                {/* Left / Foreground Phone (sds.png) */}
                <Link
                  to="/download"
                  className="relative z-20 w-[min(100%,16.25rem)] xl:w-[min(100%,18.4375rem)] -rotate-6 hover:rotate-0 hover:scale-105 transition-all duration-500 drop-shadow-[0_25px_50px_rgba(0,0,0,0.85)]"
                >
                  <img
                    src="/web-hero/sds.png"
                    alt="Sound It App Home Screen"
                    className="w-full h-auto object-contain"
                  />
                </Link>

                {/* Right / Secondary Phone (wew.png) */}
                <Link
                  to="/download"
                  className="relative z-10 w-[min(100%,15.3125rem)] xl:w-[min(100%,17.1875rem)] -ml-14 mt-10 rotate-6 hover:rotate-0 hover:scale-105 transition-all duration-500 drop-shadow-[0_25px_50px_rgba(0,0,0,0.85)]"
                >
                  <img
                    src="/web-hero/wew.png"
                    alt="Sound It App Discovery Hub"
                    className="w-full h-auto object-contain"
                  />
                </Link>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ==================== 4. UPCOMING EVENTS — Events You Don't Want to Miss (Only Live Platform Events) ==================== */}
        <section className="py-16 lg:py-20 relative">
          <div className="max-w-7xl mx-auto px-6 lg:px-10 relative">
            {/* Header Row */}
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
                      className="hidden lg:flex absolute -left-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 dark:bg-[#141720]/90 border border-black/10 dark:border-white/15 text-[#020b00] dark:text-white items-center justify-center hover:border-[#233818] dark:hover:border-[#d3da0c] hover:text-[#233818] dark:hover:text-[#d3da0c] transition-all shadow-xl"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>

                    <button
                      type="button"
                      aria-label="Next events"
                      onClick={() =>
                        upcomingScrollRef.current?.scrollBy({ left: 340, behavior: 'smooth' })
                      }
                      className="hidden lg:flex absolute -right-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 dark:bg-[#141720]/90 border border-black/10 dark:border-white/15 text-[#020b00] dark:text-white items-center justify-center hover:border-[#233818] dark:hover:border-[#d3da0c] hover:text-[#233818] dark:hover:text-[#d3da0c] transition-all shadow-xl"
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
                        <div className="group relative h-[280px] rounded-2xl overflow-hidden bg-neutral-900 dark:bg-[#101218] border border-black/10 dark:border-[#D4E600]/[0.14] hover:border-[#233818] dark:hover:border-[#d3da0c]/60 transition-all duration-300 shadow-lg dark:shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
                          <img
                            src={ev.flyer_image || '/web-hero/C48A0889.jpg'}
                            alt={ev.title}
                            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/10" />

                          {/* Top-left Date Badge matching Reference */}
                          <div
                            className="absolute top-4 left-4 w-13 h-14 px-3 py-1.5 rounded-xl flex flex-col items-center justify-center shadow-lg"
                            style={{ backgroundColor: badge.bg, color: badge.text }}
                          >
                            <span className="text-[0.625rem] font-extrabold tracking-wider uppercase leading-none">
                              {month}
                            </span>
                            <span className="text-xl font-black leading-tight mt-0.5">{day}</span>
                          </div>

                          {/* Bottom Event Title & Location */}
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
              <div className="rounded-2xl bg-neutral-50 dark:bg-[#0d0f14] border border-black/10 dark:border-[#D4E600]/[0.14] p-10 text-center text-gray-600 dark:text-gray-400">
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

        {/* ==================== 6. OUR PLATFORMS & WEBSITES (Single Section with the 4 External Links) ==================== */}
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
                  className="group rounded-2xl bg-white dark:bg-[#0d0f14] border border-black/10 dark:border-[#D4E600]/[0.14] hover:border-[#233818]/70 dark:hover:border-[#d3da0c]/70 overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-1.5 shadow-sm hover:shadow-md dark:shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
                >
                  {/* Browser Chrome Header */}
                  <div className="px-3.5 py-2.5 bg-neutral-100 dark:bg-[#141720] border-b border-black/10 dark:border-[#D4E600]/[0.14] flex items-center justify-between gap-2">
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

                  {/* Actual Website Landing Page Preview (Static optimized preview image — avoids loading 6 live external iframes) */}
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
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent dark:from-[#0d0f14]" />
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

                  {/* Site Info Footer */}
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

        {/* ==================== 7. PLATFORM FEATURES & CITY GUIDE ==================== */}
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
                    className="rounded-2xl bg-neutral-50 dark:bg-[#0d0f14] border border-black/10 dark:border-[#D4E600]/[0.14] p-5 text-center"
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
    </div>
  );
};

export default Home;
