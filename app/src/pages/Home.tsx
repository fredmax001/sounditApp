import { useEffect, useState, useCallback, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  MapPin,
  Star,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Camera,
  Video,
  FileText,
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
import ArtistCard from '@/components/ArtistCard';
import AdBanner from '@/components/AdBanner';
import MobileEventCard from '@/components/ui/MobileEventCard';
import MobileListRow from '@/components/ui/MobileListRow';
import MobileSectionHeader from '@/components/ui/MobileSectionHeader';
import MobileFilterPills from '@/components/ui/MobileFilterPills';
import type { DateFilter } from '@/components/ui/MobileFilterPills';
import type { DJ, EventWithDetails } from '@/store/eventStore';
import { queryCache, isAbortError } from '@/lib/queryCache';

const DesktopHome = lazy(() => import('@/components/home/DesktopHome'));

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

const Home = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { featuredEvents, fetchFeaturedEvents, isLoading } = useEventStore();
  const { user, profile, selectedCity } = useAuthStore();
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : false
  );

  useEffect(() => {
    const mql = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsDesktopViewport(mql.matches);
    mql.addEventListener('change', onChange);
    setIsDesktopViewport(mql.matches);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const hour = new Date().getHours();
  const greetingKey = hour < 12 ? 'home.greetingMorning' : hour < 18 ? 'home.greetingAfternoon' : 'home.greetingEvening';
  const [featuredDJs, setFeaturedDJs] = useState<DJ[]>([]);
  const [pastEvents, setPastEvents] = useState<EventWithDetails[]>([]);
  const [pastEventsLoading, setPastEventsLoading] = useState(false);
  const [pastSlideIndex, setPastSlideIndex] = useState(0);

  useEffect(() => {
    if (isDesktopViewport || pastEvents.length <= 1) return;
    const interval = setInterval(() => {
      setPastSlideIndex((prev) => (prev + 1) % pastEvents.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [isDesktopViewport, pastEvents.length]);

  const [mobileDateFilter, setMobileDateFilter] = useState<DateFilter>('all');
  const [mobileCategoryFilter, setMobileCategoryFilter] = useState('');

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
    if (!isDesktopViewport) {
      fetchCityGuideCounts();
      fetchTrendingReels();
    }
  }, [fetchFeaturedEvents, selectedCity, fetchDJs, isDesktopViewport, fetchCityGuideCounts, fetchTrendingReels]);

  useEffect(() => {
    if (isDesktopViewport) return;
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
  }, [isDesktopViewport, selectedCity]);

  const userCity = selectedCity && selectedCity !== 'all' ? (chinaCities.find(c => c.id === selectedCity)?.name || selectedCity) : 'China';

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

  if (isDesktopViewport) {
    return (
      <div className="relative bg-[#F4F6F0] dark:bg-[#060D06]">
        <Suspense
          fallback={
            <div className="min-h-[80dvh] flex items-center justify-center bg-[#F4F6F0] dark:bg-[#060D06]">
              <div className="w-8 h-8 border-2 border-[#D4E600] border-t-transparent rounded-full animate-spin" />
            </div>
          }
        >
          <DesktopHome
            user={user}
            userCity={userCity}
            selectedCity={selectedCity}
            featuredEvents={featuredEvents}
            featuredDJs={featuredDJs}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="relative bg-[#F4F6F0] dark:bg-[#060D06]">
      {/* ==================== MOBILE HOME ==================== */}
      <section className="pt-1 pb-[calc(env(safe-area-inset-bottom,0px)+96px)]">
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

        {/* Native-Only First-Time User Getting Started Checklist */}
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
                    loading="lazy"
                    decoding="async"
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
                    loading="lazy"
                    decoding="async"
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
                    loading="lazy"
                    decoding="async"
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
                      fetchPriority="high"
                      decoding="async"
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

                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none z-10">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md border border-[#d3da0c]/40 text-[#d3da0c] text-[0.625rem] font-extrabold uppercase">
                        <Star className="w-3 h-3 text-[#d3da0c] fill-[#d3da0c]" />
                        {t('home.featuredEventBadge', 'Featured Event')}
                      </span>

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

        {/* Trending Reels Section */}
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
                      decoding="async"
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

        {/* Popular Events */}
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

        {/* Events list rows */}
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
                <img src={item.image} alt={item.title} className="absolute inset-0 w-full h-full object-cover" loading="lazy" decoding="async" />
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

        {/* Create Bottom Action Sheet */}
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
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-bold text-[#020b00] dark:text-white">
                                {action.title}
                              </div>
                              <div className="text-xs text-gray-600 dark:text-[#9AA89A] line-clamp-1">
                                {action.desc}
                              </div>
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
    </div>
  );
};

export default Home;
