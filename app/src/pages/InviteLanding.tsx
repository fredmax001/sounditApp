import { useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Calendar, MapPin, Ticket, UserPlus, ArrowRight, Loader2, Sparkles } from 'lucide-react';
import { PageContainer } from '@/components/ui/PageContainer';
import { API_BASE_URL } from '@/config/api';
import { getMediaUrl } from '@/lib/appUrl';
import { isValidSegment, PENDING_INVITE_STORAGE_KEY } from '@/lib/deepLinkResolver';
import { useAuthStore } from '@/store/authStore';

interface InvitePreviewData {
  valid: boolean;
  invite_code: string;
  event?: {
    id: number;
    slug?: string | null;
    title: string;
    start_date?: string | null;
    venue_name?: string | null;
    city?: string | null;
    flyer_image?: string | null;
  } | null;
  inviter_name?: string | null;
}

export default function InviteLanding() {
  const { code } = useParams<{ code?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { isAuthenticated } = useAuthStore();

  const resolvedCode = (code || searchParams.get('code') || searchParams.get('invite') || '').trim();
  const queryEventId = (searchParams.get('event') || searchParams.get('event_id') || '').trim();

  const [loading, setLoading] = useState(Boolean(resolvedCode && isValidSegment(resolvedCode)));
  const [preview, setPreview] = useState<InvitePreviewData | null>(null);

  useEffect(() => {
    if (resolvedCode && isValidSegment(resolvedCode)) {
      try {
        sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, resolvedCode);
        localStorage.setItem(PENDING_INVITE_STORAGE_KEY, resolvedCode);
      } catch {
        // Ignore storage restrictions
      }
    }

    if (!resolvedCode || !isValidSegment(resolvedCode)) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    fetch(`${API_BASE_URL}/events/invite/${encodeURIComponent(resolvedCode)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setPreview(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [resolvedCode]);

  const targetEventId =
    preview?.event?.slug ||
    preview?.event?.id ||
    (isValidSegment(queryEventId) ? queryEventId : null);

  const eventTargetUrl = targetEventId
    ? `/events/${targetEventId}${resolvedCode ? `?invite=${encodeURIComponent(resolvedCode)}` : ''}`
    : null;

  const signupUrl = `/register${resolvedCode ? `?invite=${encodeURIComponent(resolvedCode)}` : ''}`;

  return (
    <PageContainer className="flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/20 p-6 sm:p-8 shadow-xl">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-11 h-11 rounded-2xl bg-[#020b00] dark:bg-[#d3da0c]/15 border border-[#d3da0c]/40 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-[#d3da0c]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-[#233818] dark:text-[#d3da0c]">
              {t('deepLink.inviteEyebrow', 'Sound It Invitation')}
            </p>
            <h1 className="text-xl font-bold text-[#020b00] dark:text-white break-words">
              {preview?.inviter_name
                ? t('deepLink.invitedBy', '{{name}} invited you to Sound It', { name: preview.inviter_name })
                : t('deepLink.inviteTitle', "You're Invited to Sound It")}
            </h1>
          </div>
        </div>

        {loading ? (
          <div className="py-10 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-[#233818] dark:text-[#d3da0c]" />
            <p className="text-sm text-gray-600 dark:text-[#9AA89A]">
              {t('deepLink.loadingInvite', 'Loading invitation details...')}
            </p>
          </div>
        ) : (
          <>
            {preview?.event ? (
              <div className="rounded-2xl overflow-hidden bg-neutral-50 dark:bg-[#142014] border border-black/10 dark:border-white/10 mb-6">
                {preview.event.flyer_image && (
                  <img
                    src={getMediaUrl(preview.event.flyer_image)}
                    alt={preview.event.title}
                    className="w-full h-44 object-cover"
                  />
                )}
                <div className="p-4 space-y-1.5">
                  <h2 className="font-bold text-base text-[#020b00] dark:text-white break-words">
                    {preview.event.title}
                  </h2>
                  {preview.event.start_date && (
                    <p className="text-xs text-gray-600 dark:text-[#D4DDD4] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#233818] dark:text-[#d3da0c] shrink-0" />
                      <span>
                        {new Date(preview.event.start_date).toLocaleDateString('en-US', {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </p>
                  )}
                  {(preview.event.venue_name || preview.event.city) && (
                    <p className="text-xs text-gray-600 dark:text-[#9AA89A] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#233818] dark:text-[#d3da0c] shrink-0" />
                      <span className="truncate">
                        {[preview.event.venue_name, preview.event.city].filter(Boolean).join(' • ')}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-600 dark:text-[#D4DDD4] leading-relaxed mb-6">
                {t(
                  'deepLink.inviteDescription',
                  'Discover upcoming concerts, nightlife experiences, DJ bookings, and exclusive events across China on Sound It.'
                )}
              </p>
            )}

            <div className="space-y-3">
              {eventTargetUrl ? (
                <button
                  onClick={() => navigate(eventTargetUrl)}
                  className="w-full py-3.5 px-5 rounded-full bg-[#d3da0c] text-[#020b00] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#c4cf0a] transition-colors"
                >
                  <Ticket className="w-4 h-4" />
                  <span>{t('deepLink.viewEventInvite', 'Accept & View Event')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={() => navigate(isAuthenticated ? '/events' : signupUrl)}
                  className="w-full py-3.5 px-5 rounded-full bg-[#d3da0c] text-[#020b00] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#c4cf0a] transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {isAuthenticated
                      ? t('deepLink.exploreEvents', 'Explore Upcoming Events')
                      : t('deepLink.joinSoundIt', 'Join Sound It')}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              {!isAuthenticated && eventTargetUrl && (
                <Link
                  to={signupUrl}
                  className="w-full py-3 px-5 rounded-full bg-neutral-100 dark:bg-[#142014] text-[#020b00] dark:text-white font-semibold text-sm flex items-center justify-center gap-2 border border-black/10 dark:border-white/10"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{t('deepLink.createAccount', 'Create Sound It Account')}</span>
                </Link>
              )}

              <Link
                to="/events"
                className="block text-center text-xs font-medium text-gray-600 dark:text-[#9AA89A] hover:underline pt-1"
              >
                {t('deepLink.browseAllEvents', 'Browse all events on Web')}
              </Link>
            </div>
          </>
        )}
      </div>
    </PageContainer>
  );
}
