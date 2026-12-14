import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, MapPin, Users, Calendar } from 'lucide-react';
import { API_BASE_URL } from '@/config/api';
import { useAuthStore } from '@/store/authStore';
import { useCityGuideStore } from '@/store/cityGuideStore';
import { getEntitySlug, slugify } from '@/lib/slug';
import { queryCache, isAbortError } from '@/lib/queryCache';
import VerificationBadge from '@/components/VerificationBadge';
import FollowButton from '@/components/social/FollowButton';

interface FeedEvent {
  id: number;
  title: string;
  start_date?: string;
  city?: string;
  flyer_image?: string | null;
  views_count?: number;
  is_featured?: boolean;
  tags?: string[];
  ticket_price?: number | null;
  ticket_tiers?: { price?: number }[];
}

interface FeedArtist {
  id: number | string;
  user_id?: number | string;
  stage_name?: string;
  genre?: string | null;
  avatar_url?: string | null;
  city?: string | null;
  is_verified?: boolean;
  followers_count?: number;
}

interface FeedBusiness {
  id: number;
  user_id?: number;
  slug?: string;
  business_name: string;
  description?: string | null;
  avatar_url?: string | null;
  city?: string | null;
  is_verified?: boolean;
  is_featured?: boolean;
  events_count?: number;
  followers_count?: number;
  business_type?: string[];
  role?: string;
}

const SectionHeader = ({ title, seeAllPath }: { title: string; seeAllPath?: string }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div className="flex items-center justify-between mb-3 px-4">
      <h2 className="text-base font-semibold text-[#060D06] dark:text-white">{title}</h2>
      {seeAllPath && (
        <button
          onClick={() => navigate(seeAllPath)}
          className="flex items-center gap-0.5 text-xs text-[#233818] dark:text-[#D4E600] font-semibold min-h-[32px] hover:underline"
        >
          {t('discovery.seeAll', 'See all')}
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

const getInitials = (name?: string | null) => {
  const words = (name || 'B').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return (words[0] || 'B').slice(0, 2).toUpperCase();
};

const SkeletonCard = ({ className }: { className: string }) => (
  <div className={`bg-neutral-100 dark:bg-[#0D160D] border border-black/5 dark:border-[#D4E600]/[0.14] rounded-2xl animate-pulse ${className}`} />
);

const DiscoveryFeed = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { selectedCity } = useAuthStore();
  const { guideItems } = useCityGuideStore();

  const [events, setEvents] = useState<FeedEvent[]>([]);
  const [artists, setArtists] = useState<FeedArtist[]>([]);
  const [businesses, setBusinesses] = useState<FeedBusiness[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const city = selectedCity && selectedCity !== 'all' ? selectedCity : undefined;

  useEffect(() => {
    let cancelled = false;
    const cityKey = queryCache.normalizeCity(city);
    const params: Record<string, unknown> = cityKey !== 'all' ? { city: cityKey } : {};

    const cachedEv = queryCache.get<FeedEvent[]>(`discovery:events:${cityKey}`);
    const cachedArt = queryCache.get<FeedArtist[]>(`discovery:artists:${cityKey}`);
    const cachedBiz = queryCache.get<FeedBusiness[]>(`discovery:businesses:${cityKey}`);

    if (cachedEv && cachedArt && cachedBiz) {
      setEvents(cachedEv);
      setArtists(cachedArt);
      setBusinesses(cachedBiz);
      setIsLoading(false);
      return;
    }

    const fetchFeed = async () => {
      setIsLoading(true);
      try {
        const [evData, artData, bizData] = await Promise.all([
          queryCache
            .fetchJson<unknown>(`discovery:events:${cityKey}`, `${API_BASE_URL}/events`, {
              params: { limit: 30, ...params },
              ttlMs: 40_000,
              scope: 'city:discovery-events',
            })
            .catch((e) => (isAbortError(e) ? '__ABORT__' : null)),
          queryCache
            .fetchJson<unknown>(`discovery:artists:${cityKey}`, `${API_BASE_URL}/artists`, {
              params: { limit: 20, ...params },
              ttlMs: 45_000,
              scope: 'city:discovery-artists',
            })
            .catch((e) => (isAbortError(e) ? '__ABORT__' : null)),
          queryCache
            .fetchJson<unknown>(`discovery:businesses:${cityKey}`, `${API_BASE_URL}/businesses`, {
              params: { limit: 20, ...params },
              ttlMs: 45_000,
              scope: 'city:discovery-businesses',
            })
            .catch((e) => (isAbortError(e) ? '__ABORT__' : null)),
        ]);

        if (cancelled) return;
        if (evData === '__ABORT__' || artData === '__ABORT__' || bizData === '__ABORT__') {
          return;
        }

        if (evData) {
          const d = evData as Record<string, unknown>;
          const list = Array.isArray(evData) ? evData : (Array.isArray(d?.items) ? d.items : (Array.isArray(d?.events) ? d.events : []));
          setEvents(list as FeedEvent[]);
        }
        if (artData) {
          const d = artData as Record<string, unknown>;
          const list = Array.isArray(artData) ? artData : (Array.isArray(d?.items) ? d.items : (Array.isArray(d?.artists) ? d.artists : []));
          setArtists(list as FeedArtist[]);
        }
        if (bizData) {
          const d = bizData as Record<string, unknown>;
          const list = Array.isArray(bizData) ? bizData : (Array.isArray(d?.items) ? d.items : (Array.isArray(d?.businesses) ? d.businesses : []));
          setBusinesses(list as FeedBusiness[]);
        }
      } catch {
        // sections render empty
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    fetchFeed();
    return () => {
      cancelled = true;
    };
  }, [city]);

  const topEvents = useMemo(
    () => (Array.isArray(events) ? [...events] : []).sort((a, b) => (b?.views_count || 0) - (a?.views_count || 0)).slice(0, 10),
    [events]
  );

  // Deterministic daily rotation so "Pick For You" refreshes every day
  const picks = useMemo(() => {
    if (!Array.isArray(events) || events.length === 0) return [];
    const pool = [...events].sort((a, b) => Number(b?.is_featured || 0) - Number(a?.is_featured || 0));
    if (pool.length === 0) return [];
    const daySeed = Math.floor(Date.now() / 86400000);
    const rotated = pool.map((_, i) => pool[(i + daySeed) % pool.length]).filter(Boolean);
    return rotated.slice(0, 5);
  }, [events]);

  const spots = useMemo(
    () => (Array.isArray(guideItems) ? guideItems : []).filter(i => i && (i.type === 'venue' || i.type === 'food')).slice(0, 10),
    [guideItems]
  );

  const eventPrice = (ev: FeedEvent) => {
    const tierPrice = ev.ticket_tiers?.length ? Math.min(...ev.ticket_tiers.map(t => t.price ?? Infinity)) : null;
    const price = tierPrice !== null && isFinite(tierPrice) ? tierPrice : ev.ticket_price;
    return price != null && price > 0 ? `¥${price}` : null;
  };

  const formatDate = (d?: string) => {
    if (!d) return '';
    const date = new Date(d);
    return isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  return (
    <div className="space-y-7 pb-4">
      {/* Pick For You */}
      {(isLoading || picks.length > 0) && (
        <section>
          <SectionHeader title={t('discovery.pickForYou', 'Pick For You')} seeAllPath="/events" />
          {isLoading ? (
            <div className="flex gap-3 px-4 overflow-hidden">
              {Array.from({ length: 2 }).map((_, i) => <SkeletonCard key={i} className="w-64 h-44 shrink-0" />)}
            </div>
          ) : (
            <div className="flex gap-3 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {picks.map((ev, i) => (
                <motion.button
                  key={ev.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i * 0.06, 0.3) }}
                  onClick={() => navigate(`/events/${ev.id}`)}
                  className="relative w-64 shrink-0 rounded-2xl overflow-hidden border border-white/5 text-left active:scale-[0.98] transition-transform"
                >
                  <div className="h-40 bg-white/5">
                    {ev.flyer_image && (
                      <img src={ev.flyer_image} alt={ev.title} loading="lazy" className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                  {ev.start_date && (
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#d3da0c] text-black text-[0.6875rem] font-bold">
                      {formatDate(ev.start_date)}
                    </span>
                  )}
                  {eventPrice(ev) && (
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-sm text-[#d3da0c] text-[0.6875rem] font-bold">
                      {eventPrice(ev)}
                    </span>
                  )}
                  <div className="absolute bottom-3 left-3 right-3">
                    <h3 className="text-white font-semibold text-sm truncate">{ev.title}</h3>
                    {ev.city && (
                      <p className="text-gray-400 text-xs mt-0.5 capitalize flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#d3da0c]" />{ev.city}
                      </p>
                    )}
                  </div>
                </motion.button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Top Events — Full-Width Horizontal Cards */}
      {(isLoading || topEvents.length > 0) && (
        <section>
          <SectionHeader title={t('discovery.topEvents', 'Top Events')} seeAllPath="/events" />
          {isLoading ? (
            <div className="space-y-3 px-4">
              {Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} className="w-full h-24" />)}
            </div>
          ) : (
            <div className="flex flex-col gap-3 px-4">
              {topEvents.slice(0, 6).map((ev, i) => {
                const priceLabel = eventPrice(ev);
                const evDate = ev.start_date ? new Date(ev.start_date) : null;
                const dateTimeLabel =
                  evDate && !isNaN(evDate.getTime())
                    ? `${evDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} • ${evDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`
                    : '';
                return (
                  <motion.button
                    key={ev.id}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.05, 0.25) }}
                    onClick={() => navigate(`/events/${ev.id}`)}
                    className="w-full flex items-center gap-3.5 p-3 rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] text-left active:scale-[0.98] transition-transform shadow-xs dark:shadow-none"
                  >
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#EBF0DC] dark:bg-[#142014] shrink-0 border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14]">
                      <img
                        src={ev.flyer_image || '/web-hero/C48A0775.jpg'}
                        alt={ev.title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = '/web-hero/C48A0775.jpg';
                        }}
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-[#EBF0DC] dark:bg-[#142014] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] text-[#233818] dark:text-[#D4E600] text-[0.625rem] font-bold">
                        {t('cityGuide.event', 'Event')}
                      </span>
                      <h3 className="text-[#060D06] dark:text-white text-sm font-bold leading-snug line-clamp-2 break-words">
                        {ev.title}
                      </h3>
                      {(ev as any).venue_name || ev.city ? (
                        <p className="text-[#4A554A] dark:text-[#9AA89A] text-xs truncate capitalize">
                          {[(ev as any).venue_name, ev.city].filter(Boolean).join(' • ')}
                        </p>
                      ) : null}
                      {dateTimeLabel && (
                        <p className="text-[#4A554A] dark:text-[#9AA89A] text-[0.6875rem] truncate">
                          {dateTimeLabel}
                        </p>
                      )}
                    </div>
                    {priceLabel && (
                      <span className="shrink-0 px-3 py-1.5 rounded-full bg-[#EBF0DC] text-[#233818] dark:bg-[#D4E600] dark:text-[#060D06] text-xs font-extrabold">
                        {priceLabel}
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Top Artists — Vertical Rows with + Follow Pills */}
      {(isLoading || artists.length > 0) && (
        <section>
          <SectionHeader title={t('cityGuide.artists', 'Artists')} seeAllPath="/artists" />
          {isLoading ? (
            <div className="space-y-2.5 px-4">
              {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} className="w-full h-16" />)}
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 px-4">
              {artists.slice(0, 6).map((artist, i) => {
                const targetUserId = artist.user_id || artist.id;
                const followerCount = Number(artist.followers_count || 0);
                const metaLine = [
                  artist.genre || t('cityGuide.artist', 'Artist'),
                  `${followerCount} ${t('publicProfile.followersLabel', 'followers')}`,
                ]
                  .filter(Boolean)
                  .join(' • ');

                return (
                  <motion.div
                    key={artist.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.04, 0.25) }}
                    onClick={() => navigate(`/artists/${getEntitySlug(artist, 'stage_name')}`)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] cursor-pointer active:scale-[0.98] transition-transform shadow-xs dark:shadow-none"
                  >
                    <div className="w-11 h-11 rounded-full overflow-hidden bg-[#EBF0DC] dark:bg-[#142014] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] flex items-center justify-center shrink-0">
                      {artist.avatar_url ? (
                        <img
                          src={artist.avatar_url}
                          alt={artist.stage_name || ''}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-extrabold text-[#060D06] dark:text-[#D4E600]">
                          {getInitials(artist.stage_name)}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-[#060D06] dark:text-white text-sm font-semibold truncate">
                          {artist.stage_name}
                        </h3>
                        {artist.is_verified && <VerificationBadge size="sm" />}
                      </div>
                      <p className="text-[#4A554A] dark:text-[#9AA89A] text-xs mt-0.5 truncate capitalize">
                        {metaLine}
                      </p>
                    </div>
                    <div
                      className="shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                      }}
                    >
                      <FollowButton
                        targetUserId={targetUserId}
                        targetUsername={artist.stage_name}
                        entityKind="artist"
                        size="sm"
                        variant="subtle"
                        onFollowChange={(_state, delta) => {
                          setArtists((prev) =>
                            prev.map((a) =>
                              a.id === artist.id
                                ? { ...a, followers_count: Math.max(0, Number(a.followers_count || 0) + delta) }
                                : a
                            )
                          );
                        }}
                      />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Top Businesses & Organizers */}
      {(isLoading || businesses.length > 0) && (
        <section>
          <SectionHeader
            title={t('discovery.topBusinesses', 'Top Businesses')}
            seeAllPath="/discovery?tab=business"
          />
          {isLoading ? (
            <div className="flex gap-3 px-4 overflow-hidden">
              {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} className="w-32 h-40 shrink-0" />)}
            </div>
          ) : (
            <div className="flex gap-3 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {businesses.slice(0, 10).map((biz, i) => {
                const targetSlug = biz.slug || slugify(biz.business_name) || biz.id;
                return (
                  <motion.button
                    key={`biz-${biz.id}-${biz.user_id}`}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.05, 0.3) }}
                    onClick={() => navigate(`/profiles/${targetSlug}`)}
                    className="w-32 shrink-0 bg-white dark:bg-[#0D160D] rounded-2xl border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] p-3 text-center active:scale-[0.97] transition-transform shadow-xs dark:shadow-none"
                  >
                    <div className="w-16 h-16 mx-auto rounded-full overflow-hidden bg-[#EBF0DC] dark:bg-[#142014] flex items-center justify-center mb-2 border-[1.5px] border-[#233818] dark:border-[#D4E600]">
                      {biz.avatar_url ? (
                        <img
                          src={biz.avatar_url}
                          alt={biz.business_name}
                          loading="lazy"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            const el = e.currentTarget;
                            el.style.display = 'none';
                            if (el.parentElement) {
                              el.parentElement.innerHTML = `<span class="text-lg font-extrabold text-[#060D06] dark:text-[#D4E600]">${getInitials(biz.business_name)}</span>`;
                            }
                          }}
                        />
                      ) : (
                        <span className="text-[#060D06] dark:text-[#D4E600] font-extrabold text-lg tracking-wide">
                          {getInitials(biz.business_name)}
                        </span>
                      )}
                    </div>
                    <h3 className="text-[#060D06] dark:text-white text-xs font-semibold truncate flex items-center justify-center gap-1">
                      <span className="truncate">{biz.business_name}</span>
                      {biz.is_verified && <VerificationBadge size="sm" />}
                    </h3>
                    <p className="text-[#4A554A] dark:text-[#9AA89A] text-[0.625rem] mt-0.5 capitalize truncate">
                      {biz.city || 'Organizer'}
                    </p>
                    {(biz.events_count ?? 0) > 0 ? (
                      <p className="text-[#233818] dark:text-[#D4E600] text-[0.625rem] mt-1 flex items-center justify-center gap-1 font-semibold">
                        <Calendar className="w-3 h-3" />
                        <span>{biz.events_count} event{biz.events_count !== 1 ? 's' : ''}</span>
                      </p>
                    ) : (biz.followers_count ?? 0) > 0 ? (
                      <p className="text-[#233818] dark:text-[#D4E600] text-[0.625rem] mt-1 flex items-center justify-center gap-1 font-semibold">
                        <Users className="w-3 h-3" />
                        <span>{biz.followers_count}</span>
                      </p>
                    ) : null}
                  </motion.button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Top Spots */}
      {spots.length > 0 && (
        <section>
          <SectionHeader title={t('discovery.topSpots', 'Top Spots')} />
          <div className="flex gap-3 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {spots.map((spot, i) => (
              <motion.button
                key={`${spot.type}-${spot.id}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.05, 0.3) }}
                onClick={() => navigate('/discovery')}
                className="relative w-40 shrink-0 h-36 rounded-2xl overflow-hidden border border-black/8 dark:border-[#D4E600]/[0.14] text-left active:scale-[0.97] transition-transform shadow-sm dark:shadow-none"
              >
                <div className="absolute inset-0 bg-neutral-100 dark:bg-white/5">
                  {spot.image && <img src={spot.image} alt={spot.name} loading="lazy" className="w-full h-full object-cover" />}
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent" />
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-sm text-[#d3da0c] text-[0.5625rem] font-bold uppercase tracking-wide border border-[#233818]/25 dark:border-[#D4E600]/30">
                  {spot.type === 'food' ? t('nav.food', 'Food') : t('cityGuide.venue', 'Venue')}
                </span>
                <div className="absolute bottom-2.5 left-3 right-3">
                  <h3 className="text-white text-xs font-semibold truncate">{spot.name}</h3>
                  {spot.address && <p className="text-gray-300 text-[0.625rem] truncate">{spot.address}</p>}
                </div>
              </motion.button>
            ))}
          </div>
        </section>
      )}

    </div>
  );
};

export default DiscoveryFeed;
