import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  User,
  Store,
  Bell,
  Music2,
  MapPin,
  Disc3,
  Camera,
  Image as ImageIcon,
  Check,
  Loader2,
  ShieldCheck,
  Compass,
} from 'lucide-react';
import { Camera as CapacitorCamera } from '@capacitor/camera';
import { chinaCities } from '@/data/constants';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/store/onboardingStore';
import { NativePush } from '@/lib/nativePush';
import { isNativeMobileApp } from '@/lib/platform';
import { toast } from 'sonner';

export const ONBOARDING_COMPLETED_KEY = 'soundit_onboarding_completed';

const INTEREST_OPTIONS = [
  { id: 'afrobeats', label: 'Afrobeats' },
  { id: 'hip_hop', label: 'Hip-Hop' },
  { id: 'amapiano', label: 'Amapiano' },
  { id: 'rnb', label: 'R&B & Soul' },
  { id: 'djs', label: 'DJs & Sets' },
  { id: 'live_music', label: 'Live Music' },
  { id: 'nightlife', label: 'Nightlife & Clubs' },
  { id: 'festivals', label: 'Festivals' },
  { id: 'restaurants', label: 'Food & Restaurants' },
  { id: 'venues', label: 'Lounges & Venues' },
  { id: 'artists', label: 'Artists & Performers' },
  { id: 'culture', label: 'Culture & Community' },
];

interface OnboardingProps {
  onComplete?: () => void;
}

export const Onboarding = ({ onComplete }: OnboardingProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const mode = searchParams.get('mode') === 'setup' ? 'setup' : 'carousel';
  const stepParam = parseInt(searchParams.get('step') || '0', 10);

  const interestOptions = [
    { id: 'afrobeats', label: t('onboarding.interests.afrobeats', 'Afrobeats') },
    { id: 'hip_hop', label: t('onboarding.interests.hipHop', 'Hip-Hop') },
    { id: 'amapiano', label: t('onboarding.interests.amapiano', 'Amapiano') },
    { id: 'rnb', label: t('onboarding.interests.rnb', 'R&B & Soul') },
    { id: 'djs', label: t('onboarding.interests.djs', 'DJs & Sets') },
    { id: 'live_music', label: t('onboarding.interests.liveMusic', 'Live Music') },
    { id: 'nightlife', label: t('onboarding.interests.nightlife', 'Nightlife & Clubs') },
    { id: 'festivals', label: t('onboarding.interests.festivals', 'Festivals') },
    { id: 'restaurants', label: t('onboarding.interests.restaurants', 'Food & Restaurants') },
    { id: 'venues', label: t('onboarding.interests.venues', 'Lounges & Venues') },
    { id: 'artists', label: t('onboarding.interests.artists', 'Artists & Performers') },
    { id: 'culture', label: t('onboarding.interests.culture', 'Culture & Community') },
  ];

  const { profile, isAuthenticated } = useAuthStore();
  const { data: obData, fetchState, saveProgress, completeOnboarding, startTour, isSaving } = useOnboardingStore();

  const maxCarouselStep = 3; // 4-slide welcome carousel (0..3)
  const maxWizardStep = 2; // 3-step setup wizard (0: City, 1: Interests, 2: Permissions)

  const initialStep =
    !isNaN(stepParam) && stepParam >= 0 && stepParam <= (mode === 'setup' ? maxWizardStep : maxCarouselStep)
      ? stepParam
      : mode === 'setup'
      ? Math.min(maxWizardStep, obData.current_step || 0)
      : 0;

  const [currentStep, setCurrentStep] = useState(initialStep);
  const [direction, setDirection] = useState(1);
  const [selectedRole, setSelectedRole] = useState<'user' | 'business' | 'artist' | null>(null);

  // Setup Wizard State (auto-saved & resumable)
  const [selectedCity, setSelectedCity] = useState<string>(
    obData.preferred_city || (profile?.city?.name ? profile.city.name : '')
  );
  const [selectedInterests, setSelectedInterests] = useState<string[]>(obData.selected_interests || []);
  const [permBusy, setPermBusy] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  // Preload existing artwork for instantaneous transitions
  useEffect(() => {
    const img1 = new Image();
    img1.src = '/onboarding/screen2-woman.png';
    const img2 = new Image();
    img2.src = '/onboarding/screen3-event.png';
    const img3 = new Image();
    img3.src = '/onboarding/screen4-dj.jpg';
  }, []);

  // Hydrate persisted backend state when in setup mode
  useEffect(() => {
    if (mode === 'setup' && isAuthenticated && isNativeMobileApp()) {
      fetchState(profile?.id).then((state) => {
        if (!state) return;
        if (state.completed && !searchParams.get('step')) {
          navigate(getRoleHomePath(), { replace: true });
          return;
        }
        if (state.preferred_city) setSelectedCity(state.preferred_city);
        if (state.selected_interests?.length) setSelectedInterests(state.selected_interests);
        if (!searchParams.get('step') && state.current_step > 0 && state.current_step <= maxWizardStep) {
          setCurrentStep(state.current_step);
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, isAuthenticated]);

  const getRoleHomePath = () => {
    const role = String(profile?.role_type || profile?.role || 'user').toLowerCase();
    if (role === 'business' || role === 'organizer') return '/dashboard/business';
    if (role === 'artist' || role === 'dj') return '/dashboard/artist';
    return '/';
  };

  const handleFinishCarousel = (targetPath: string = '/login') => {
    try {
      localStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
    } catch (e) {
      console.warn('Failed to save onboarding completion state:', e);
    }
    if (onComplete) {
      onComplete();
    } else {
      navigate(targetPath);
    }
  };

  const handleNext = () => {
    if (currentStep < maxCarouselStep) {
      setDirection(1);
      setCurrentStep((prev) => prev + 1);
    } else {
      if (selectedRole) {
        handleFinishCarousel(`/register?role=${selectedRole}`);
      } else {
        handleFinishCarousel('/register');
      }
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setDirection(-1);
      setCurrentStep((prev) => prev - 1);
    }
  };

  const handleDotClick = (index: number) => {
    setDirection(index > currentStep ? 1 : -1);
    setCurrentStep(index);
  };

  const handleSelectRoleAndProceed = (role: 'user' | 'business' | 'artist') => {
    setSelectedRole(role);
    handleFinishCarousel(`/register?role=${role}`);
  };

  // ==================== SETUP WIZARD HANDLERS ====================

  const toggleInterest = (id: string) => {
    setValidationError(null);
    setSelectedInterests((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleWizardNext = async () => {
    setValidationError(null);

    if (currentStep === 0) {
      if (!selectedCity.trim()) {
        setValidationError(t('onboarding.wizard.selectCityError', 'Please select your primary city to tailor nearby events.'));
        return;
      }
      await saveProgress({ preferred_city: selectedCity.trim(), current_step: 1 });
      setDirection(1);
      setCurrentStep(1);
      return;
    }

    if (currentStep === 1) {
      if (selectedInterests.length === 0) {
        setValidationError(t('onboarding.wizard.selectInterestError', 'Pick at least one interest so we can personalize your discovery feed.'));
        return;
      }
      await saveProgress({ selected_interests: selectedInterests, current_step: 2 });
      setDirection(1);
      setCurrentStep(2);
      return;
    }

    // Final step -> complete onboarding persistently in backend
    await completeOnboarding({
      selected_interests: selectedInterests,
      preferred_city: selectedCity.trim() || undefined,
      skipped: false,
    });
    toast.success(t('onboarding.wizard.completedToast', 'Welcome to Sound It! Your experience is personalized.'));
    const target = getRoleHomePath();
    navigate(target, { replace: true });
    // Offer contextual interactive coach marks tour on real screens
    if (!obData.tour_completed) {
      window.setTimeout(() => startTour(), 650);
    }
  };

  const handleWizardBack = async () => {
    setValidationError(null);
    if (currentStep > 0) {
      const prevStep = currentStep - 1;
      setDirection(-1);
      setCurrentStep(prevStep);
      saveProgress({ current_step: prevStep }).catch(() => {});
    }
  };

  const handleSkipWizard = async () => {
    await completeOnboarding({
      selected_interests: selectedInterests.length ? selectedInterests : undefined,
      preferred_city: selectedCity.trim() || undefined,
      skipped: true,
    });
    navigate(getRoleHomePath(), { replace: true });
  };

  // Permission Priming (never re-prompts after decline)
  const requestPrimedPermission = async (perm: 'notifications' | 'location' | 'camera' | 'photos') => {
    if (obData.permissions_prompted[perm] === 'denied') {
      toast.info(t('onboarding.perms.previouslyDeclined', 'You previously declined this permission. You can enable it anytime in your device Settings.'));
      return;
    }
    setPermBusy(perm);
    try {
      let result: 'granted' | 'denied' | 'unsupported' = 'denied';

      if (perm === 'notifications') {
        const ok = await NativePush.enable();
        result = ok ? 'granted' : 'denied';
      } else if (perm === 'location') {
        if ('geolocation' in navigator) {
          result = await new Promise<'granted' | 'denied'>((resolve) => {
            navigator.geolocation.getCurrentPosition(
              () => resolve('granted'),
              () => resolve('denied'),
              { timeout: 8000 }
            );
          });
        } else {
          result = 'unsupported';
        }
      } else if (perm === 'camera' || perm === 'photos') {
        try {
          const status = await CapacitorCamera.requestPermissions({
            permissions: [perm === 'camera' ? 'camera' : 'photos'],
          });
          const val = perm === 'camera' ? status.camera : status.photos;
          result = val === 'granted' || val === 'limited' ? 'granted' : 'denied';
        } catch {
          result = 'denied';
        }
      }

      await saveProgress({ permissions_prompted: { [perm]: result } });
      if (result === 'granted') {
        toast.success(t('onboarding.perms.enabledToast', '{{perm}} access enabled', { perm: perm.charAt(0).toUpperCase() + perm.slice(1) }));
      } else {
        toast.info(t('onboarding.perms.declinedToast', 'No problem — you can change permissions anytime in device Settings.'));
      }
    } finally {
      setPermBusy(null);
    }
  };

  // Touch Swipe Gesture detection (Welcome Carousel mode)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (mode === 'setup') return;
    touchStartX.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (mode === 'setup') return;
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (mode === 'setup' || !touchStartX.current || !touchEndX.current) return;
    const distance = touchStartX.current - touchEndX.current;
    const minSwipeDistance = 45;
    if (distance > minSwipeDistance && currentStep < maxCarouselStep) {
      handleNext();
    } else if (distance < -minSwipeDistance && currentStep > 0) {
      handlePrev();
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  const slideVariants = {
    enter: (dir: number) => ({
      x: dir > 0 ? '100%' : '-100%',
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
      transition: {
        x: { type: 'spring' as const, stiffness: 320, damping: 32 },
        opacity: { duration: 0.25 },
      },
    },
    exit: (dir: number) => ({
      x: dir > 0 ? '-100%' : '100%',
      opacity: 0,
      transition: {
        x: { type: 'spring' as const, stiffness: 320, damping: 32 },
        opacity: { duration: 0.2 },
      },
    }),
  };

  // ==================== RENDER SETUP WIZARD MODE (POST-REGISTRATION NATIVE ONLY) ====================
  if (mode === 'setup') {
    const progressPercent = Math.round(((currentStep + 1) / (maxWizardStep + 1)) * 100);
    const permsConfig: {
      id: 'notifications' | 'location' | 'camera' | 'photos';
      title: string;
      reason: string;
      icon: typeof Bell;
    }[] = [
      {
        id: 'notifications',
        title: t('onboarding.perms.notificationsTitle', 'Notifications'),
        reason: t('onboarding.perms.notificationsReason', 'Instant alerts for ticket approvals, event invitations, messages, and artist drops.'),
        icon: Bell,
      },
      {
        id: 'location',
        title: t('onboarding.perms.locationTitle', 'Location'),
        reason: t('onboarding.perms.locationReason', 'Discover nearby nightlife, live events, clubs, and African & international restaurants.'),
        icon: MapPin,
      },
      {
        id: 'camera',
        title: t('onboarding.perms.cameraTitle', 'Camera'),
        reason: t('onboarding.perms.cameraReason', 'Capture live event moments, reels, and scan QR tickets effortlessly.'),
        icon: Camera,
      },
      {
        id: 'photos',
        title: t('onboarding.perms.photosTitle', 'Photos & Media'),
        reason: t('onboarding.perms.photosReason', 'Upload flyers, profile photos, recaps, and portfolio highlights.'),
        icon: ImageIcon,
      },
    ];

    return (
      <div
        className="fixed inset-0 z-[80] flex flex-col justify-between bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white overflow-y-auto font-['Inter',sans-serif]"
        style={{
          paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
          paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
        }}
      >
        {/* Top Bar with Progress */}
        <header className="px-5 pt-2 pb-3 space-y-3 shrink-0 max-w-md w-full mx-auto">
          <div className="flex items-center justify-between">
            <img
              src="/brand-logo-light.png"
              alt="Sound It"
              className="h-5 w-auto object-contain dark:hidden"
            />
            <img
              src="/intro_sound.png"
              alt="Sound It"
              className="h-5 w-auto object-contain hidden dark:block drop-shadow-[0_0_12px_rgba(211,218,12,0.5)]"
            />
            <button
              type="button"
              onClick={handleSkipWizard}
              disabled={isSaving}
              className="px-3.5 py-1.5 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 text-xs font-semibold text-gray-700 dark:text-white/80"
            >
              {t('onboarding.wizard.skipForNow', 'Skip for now')}
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[0.6875rem] font-bold text-gray-500 dark:text-neutral-400">
              <span>{t('onboarding.wizard.stepOf', 'Step {{current}} of {{total}}', { current: currentStep + 1, total: maxWizardStep + 1 })}</span>
              <span className="text-[#233818] dark:text-[#d3da0c]">{progressPercent}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#d3da0c] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </header>

        {/* Main Wizard Step Area */}
        <div className="flex-1 overflow-y-auto px-5 py-2 max-w-md w-full mx-auto">
          <AnimatePresence initial={false} custom={direction} mode="wait">
            {currentStep === 0 && (
              <motion.div
                key="wiz-city"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="space-y-5"
              >
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#233818]/35 dark:border-[#d3da0c]/40 bg-[#d3da0c]/20 dark:bg-[#d3da0c]/10 text-[#233818] dark:text-[#d3da0c] text-[0.6875rem] font-bold uppercase tracking-wider">
                    <MapPin className="w-3.5 h-3.5" /> {t('onboarding.wizard.yourCityBadge', 'Your City')}
                  </span>
                  <h1 className="text-2xl font-extrabold tracking-tight">{t('onboarding.wizard.cityTitle', 'Where are you exploring?')}</h1>
                  <p className="text-xs sm:text-sm text-gray-600 dark:text-neutral-300 leading-relaxed">
                    {t('onboarding.wizard.citySubtitle', 'Choose your main city so we surface local events, DJs, venues, and food spots first.')}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {chinaCities.map((city) => {
                    const active = selectedCity.toLowerCase() === city.name.toLowerCase();
                    return (
                      <button
                        key={city.id}
                        type="button"
                        onClick={() => {
                          setSelectedCity(city.name);
                          setValidationError(null);
                        }}
                        className={`p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between ${
                          active
                            ? 'bg-[#d3da0c] text-black border-[#d3da0c] font-extrabold shadow-md shadow-[#d3da0c]/25'
                            : 'bg-neutral-50 dark:bg-[#081304] text-[#020b00] dark:text-white border-black/10 dark:border-white/10 hover:border-[#233818]/40 dark:hover:border-[#d3da0c]/40 font-semibold'
                        }`}
                      >
                        <span className="text-sm truncate">{city.name}</span>
                        {active && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {currentStep === 1 && (
              <motion.div
                key="wiz-interests"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="space-y-5"
              >
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#233818]/35 dark:border-[#d3da0c]/40 bg-[#d3da0c]/20 dark:bg-[#d3da0c]/10 text-[#233818] dark:text-[#d3da0c] text-[0.6875rem] font-bold uppercase tracking-wider">
                    <Disc3 className="w-3.5 h-3.5" /> {t('onboarding.wizard.personalizeBadge', 'Personalize Feed')}
                  </span>
                  <h1 className="text-2xl font-extrabold tracking-tight">{t('onboarding.wizard.vibesTitle', 'What vibes do you love?')}</h1>
                  <p className="text-xs sm:text-sm text-gray-600 dark:text-neutral-300 leading-relaxed">
                    {t('onboarding.wizard.vibesSubtitle', 'Pick your favorite genres and categories to power personalized recommendations.')}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {interestOptions.map((item) => {
                    const active = selectedInterests.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleInterest(item.id)}
                        className={`px-[1.1em] py-[0.65em] rounded-full text-xs sm:text-sm font-bold border transition-all flex items-center gap-1.5 ${
                          active
                            ? 'bg-[#d3da0c] text-black border-[#d3da0c] shadow-sm shadow-[#d3da0c]/30'
                            : 'bg-neutral-50 dark:bg-[#081304] text-gray-800 dark:text-neutral-200 border-black/15 dark:border-white/15 hover:border-[#233818]/50 dark:hover:border-[#d3da0c]/50'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {currentStep === 2 && (
              <motion.div
                key="wiz-perms"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#233818]/35 dark:border-[#d3da0c]/40 bg-[#d3da0c]/20 dark:bg-[#d3da0c]/10 text-[#233818] dark:text-[#d3da0c] text-[0.6875rem] font-bold uppercase tracking-wider">
                    <ShieldCheck className="w-3.5 h-3.5" /> {t('onboarding.wizard.permissionsBadge', 'App Permissions')}
                  </span>
                  <h1 className="text-2xl font-extrabold tracking-tight">{t('onboarding.wizard.permsTitle', 'Get the full experience')}</h1>
                  <p className="text-xs sm:text-sm text-gray-600 dark:text-neutral-300 leading-relaxed">
                    {t('onboarding.wizard.permsSubtitle', 'Choose which optional permissions to enable now. We never ask again if you decline.')}
                  </p>
                </div>

                <div className="space-y-2.5">
                  {permsConfig.map((p) => {
                    const Icon = p.icon;
                    const status = obData.permissions_prompted[p.id];
                    const granted = status === 'granted';
                    const declined = status === 'denied';
                    return (
                      <div
                        key={p.id}
                        className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-[#081304] border border-black/10 dark:border-white/10 flex items-center gap-3"
                      >
                        <div className="w-10 h-10 rounded-xl bg-[#d3da0c]/20 dark:bg-[#d3da0c]/15 border border-[#233818]/30 dark:border-[#233818]/25 dark:border-[#D4E600]/30 flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5 text-[#233818] dark:text-[#d3da0c]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-[#020b00] dark:text-white">{p.title}</p>
                          <p className="text-[0.6875rem] text-gray-600 dark:text-neutral-400 leading-snug mt-0.5">{p.reason}</p>
                        </div>
                        <button
                          type="button"
                          disabled={granted || declined || permBusy === p.id}
                          onClick={() => requestPrimedPermission(p.id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-extrabold shrink-0 transition-all ${
                            granted
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                              : declined
                              ? 'bg-black/5 dark:bg-white/5 text-gray-500 dark:text-neutral-500 border border-black/10 dark:border-white/10'
                              : 'bg-[#d3da0c] text-black hover:brightness-105'
                          }`}
                        >
                          {permBusy === p.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : granted ? (
                            t('onboarding.perms.enabled', 'Enabled')
                          ) : declined ? (
                            t('onboarding.perms.declined', 'Declined')
                          ) : (
                            t('onboarding.perms.allow', 'Allow')
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {validationError && (
            <p className="mt-4 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/25 rounded-xl px-3.5 py-2.5">
              {validationError}
            </p>
          )}
        </div>

        {/* Sticky Wizard Footer: Back & Continue */}
        <footer className="px-5 pt-3 max-w-md w-full mx-auto shrink-0">
          <div className="flex items-center gap-3">
            {currentStep > 0 && (
              <button
                type="button"
                onClick={handleWizardBack}
                disabled={isSaving}
                className="h-[3.25rem] px-5 rounded-full bg-black/5 dark:bg-white/10 text-[#020b00] dark:text-white font-bold text-sm flex items-center justify-center gap-1.5 shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                {t('common.back', 'Back')}
              </button>
            )}
            <button
              type="button"
              onClick={handleWizardNext}
              disabled={isSaving}
              className="flex-1 h-[3.25rem] rounded-full bg-[#d3da0c] text-black font-extrabold text-base flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(211,218,12,0.3)] disabled:opacity-60"
            >
              {isSaving ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  <span>
                    {currentStep === maxWizardStep
                      ? t('onboarding.wizard.startExploring', 'Start Exploring')
                      : t('common.continue', 'Continue')}
                  </span>
                  <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                </>
              )}
            </button>
          </div>
        </footer>
      </div>
    );
  }

  // ==================== RENDER ENHANCED 4-SLIDE WELCOME CAROUSEL ====================
  const isNative = isNativeMobileApp();

  const renderDots = () => (
    <div className="flex items-center justify-center gap-2">
      {[0, 1, 2, 3].map((idx) => (
        <button
          key={idx}
          type="button"
          onClick={() => handleDotClick(idx)}
          aria-label={`Go to slide ${idx + 1}`}
          className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
            currentStep === idx
              ? 'w-7 bg-[#d3da0c] shadow-[0_0_10px_rgba(211,218,12,0.75)]'
              : 'w-2 bg-white/35'
          }`}
        />
      ))}
    </div>
  );

  // ==================== NATIVE iOS & ANDROID ONLY: FULL-BLEED EDGE-TO-EDGE ONBOARDING ====================
  if (isNative) {
    const nativeSlideVariants = {
      enter: (dir: number) => ({
        x: dir > 0 ? '28%' : '-28%',
        opacity: 0,
      }),
      center: {
        x: 0,
        opacity: 1,
        transition: {
          x: { type: 'spring' as const, stiffness: 300, damping: 32 },
          opacity: { duration: 0.28, ease: 'easeOut' as const },
        },
      },
      exit: (dir: number) => ({
        x: dir > 0 ? '-24%' : '24%',
        opacity: 0,
        transition: {
          x: { type: 'spring' as const, stiffness: 300, damping: 32 },
          opacity: { duration: 0.22, ease: 'easeIn' as const },
        },
      }),
    };

    const nativeFeatures = [
      {
        icon: Compass,
        title: t('onboarding.features.discoveryTitle', 'Tailored Discovery'),
        desc: t('onboarding.features.discoveryDesc', 'Events, clubs, DJs, and restaurants personalized to your city and music taste.'),
      },
      {
        icon: Bell,
        title: t('onboarding.features.alertsTitle', 'Smart Real-Time Alerts'),
        desc: t('onboarding.features.alertsDesc', 'Instant updates on ticket approvals, artist bookings, messages, and event drops.'),
      },
      {
        icon: Music2,
        title: t('onboarding.features.recapsTitle', 'Live Recaps & Direct Bookings'),
        desc: t('onboarding.features.recapsDesc', 'Relive the night through reels, book top DJs, or grow your own event brand.'),
      },
    ];

    const nativeRoles = [
      { id: 'user' as const, title: t('onboarding.roles.userTitle', 'User'), desc: t('onboarding.roles.userDesc', 'Discover events and buy tickets'), icon: User, accent: 'border-[#d3da0c]/50 text-[#d3da0c] bg-[#d3da0c]/10' },
      { id: 'business' as const, title: t('onboarding.roles.businessTitle', 'Business'), desc: t('onboarding.roles.businessDesc', 'Bar, Club, or Event Organizer'), icon: Store, accent: 'border-rose-500/40 text-rose-400 bg-rose-500/10' },
      { id: 'artist' as const, title: t('onboarding.roles.artistTitle', 'Artist / DJ'), desc: t('onboarding.roles.artistDesc', 'Performers & creators'), icon: Music2, accent: 'border-purple-500/40 text-purple-400 bg-purple-500/10' },
    ];

    return (
      <div
        className="fixed inset-0 z-[80] bg-[#020b00] text-white select-none overflow-hidden font-['Inter',sans-serif]"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Floating Edge-to-Edge Safe-Area Top Header: Logo Left + Skip Right */}
        <header
          className="absolute top-0 left-0 right-0 z-30 flex items-center justify-between px-5 pb-3"
          style={{ paddingTop: 'max(0.85rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center">
            <img
              src="/intro_sound.png"
              alt="Sound It"
              className="h-6 w-auto object-contain drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]"
            />
          </div>

          <button
            type="button"
            onClick={() => handleFinishCarousel('/')}
            className="px-4 py-1.5 rounded-full bg-black/45 hover:bg-black/65 active:scale-95 border border-white/20 backdrop-blur-md text-xs font-semibold text-white/95 transition-all shadow-lg cursor-pointer"
          >
            {t('onboarding.skip', 'Skip')}
          </button>
        </header>

        {/* Full-Bleed Slide Viewport */}
        <div className="relative w-full h-full overflow-hidden">
          <AnimatePresence initial={false} custom={direction} mode="sync">
            {/* ==================== NATIVE SLIDE 1: FULL-BLEED DISCOVER & CONNECT ==================== */}
            {currentStep === 0 && (
              <motion.div
                key="native-screen-1"
                custom={direction}
                variants={nativeSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="absolute inset-0 w-full h-full flex flex-col justify-end"
              >
                {/* Full-bleed edge-to-edge portrait photography */}
                <img
                  src="/onboarding/screen2-woman.png"
                  alt="Discover and connect on Sound It"
                  className="absolute inset-0 w-full h-full object-cover object-[center_18%]"
                />
                {/* Top vignette for status bar & header clarity */}
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-36"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(2,11,0,0.72) 0%, rgba(2,11,0,0.28) 52%, transparent 100%)',
                  }}
                />
                {/* Bottom cinematic gradient for legible typography & CTA */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, transparent 36%, rgba(2,11,0,0.42) 56%, rgba(2,11,0,0.92) 74%, #020b00 88%, #020b00 100%)',
                  }}
                />

                {/* Overlaid Bottom Copy & Controls */}
                <div
                  className="relative z-20 w-full max-w-md mx-auto px-5 pt-6 space-y-5"
                  style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
                >
                  <div className="text-center px-1">
                    <h1 className="font-['Inter',sans-serif] text-[1.75rem] sm:text-[2rem] font-black leading-[1.12] tracking-tight text-white uppercase drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
                      {t('onboarding.slide1.titlePart1', 'DISCOVER.')}{' '}
                      <span className="text-[#d3da0c]">{t('onboarding.slide1.titleHighlight', 'CONNECT.')}</span>
                      <br />
                      {t('onboarding.slide1.titlePart2', 'EXPERIENCE.')}
                    </h1>
                    <p className="mt-3 text-[0.8125rem] sm:text-sm font-normal text-neutral-200 leading-relaxed max-w-[20.5rem] mx-auto">
                      {t('onboarding.slide1.desc', 'Explore events, discover DJs and artists, connect with entertainment businesses and find exciting experiences around you.')}
                    </p>
                  </div>

                  <div className="space-y-4">
                    {renderDots()}
                    <button
                      type="button"
                      onClick={handleNext}
                      className="w-full h-[3.375rem] rounded-full bg-[#d3da0c] text-black font-extrabold text-base hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-[0_8px_28px_rgba(211,218,12,0.38)] cursor-pointer"
                    >
                      <span>{t('onboarding.next', 'Next')}</span>
                      <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ==================== NATIVE SLIDE 2: FULL-BLEED EVENTS & COMMUNITY ==================== */}
            {currentStep === 1 && (
              <motion.div
                key="native-screen-2"
                custom={direction}
                variants={nativeSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="absolute inset-0 w-full h-full flex flex-col justify-end"
              >
                {/* Full-bleed edge-to-edge event crowd photo */}
                <img
                  src="/onboarding/screen3-event.png"
                  alt="African events and community in China"
                  className="absolute inset-0 w-full h-full object-cover object-[center_20%]"
                />
                {/* Top vignette */}
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-36"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(2,11,0,0.72) 0%, rgba(2,11,0,0.28) 52%, transparent 100%)',
                  }}
                />
                {/* Bottom cinematic gradient */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, transparent 36%, rgba(2,11,0,0.45) 56%, rgba(2,11,0,0.93) 74%, #020b00 88%, #020b00 100%)',
                  }}
                />

                {/* Overlaid Bottom Copy & Controls */}
                <div
                  className="relative z-20 w-full max-w-md mx-auto px-5 pt-6 space-y-5"
                  style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
                >
                  <div className="text-center px-1">
                    <h1 className="font-['Inter',sans-serif] text-[1.75rem] sm:text-[2rem] font-black leading-[1.12] tracking-tight text-white uppercase drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
                      {t('onboarding.slide2.titlePart1', 'YOUR EXPERIENCE')}
                      <br />
                      <span className="text-[#d3da0c]">{t('onboarding.slide2.titleHighlight', 'STARTS HERE.')}</span>
                    </h1>
                    <p className="mt-3 text-[0.8125rem] sm:text-sm font-normal text-neutral-200 leading-relaxed max-w-[20.5rem] mx-auto">
                      {t('onboarding.slide2.desc', 'Discover African events in China, connect with the community, enjoy unforgettable experiences and become part of the Sound It movement.')}
                    </p>
                  </div>

                  <div className="space-y-4">
                    {renderDots()}
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handlePrev}
                        aria-label={t('onboarding.prevSlideAria', 'Previous slide')}
                        className="w-[3.375rem] h-[3.375rem] rounded-full bg-[#141a12]/90 border border-white/15 backdrop-blur-md text-white flex items-center justify-center shrink-0 active:scale-95 transition-transform cursor-pointer"
                      >
                        <ArrowLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        className="flex-1 h-[3.375rem] rounded-full bg-[#d3da0c] text-black font-extrabold text-base hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-[0_8px_28px_rgba(211,218,12,0.38)] cursor-pointer"
                      >
                        <span>{t('onboarding.next', 'Next')}</span>
                        <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ==================== NATIVE SLIDE 3: FULL-BLEED TOP HERO + VALUE CARDS ==================== */}
            {currentStep === 2 && (
              <motion.div
                key="native-screen-3"
                custom={direction}
                variants={nativeSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="absolute inset-0 w-full h-full flex flex-col justify-end bg-[#020b00]"
              >
                {/* Full-bleed edge-to-edge top DJ hero banner */}
                <div className="absolute top-0 left-0 right-0 h-[44dvh] min-h-[16rem] overflow-hidden">
                  <img
                    src="/onboarding/screen4-dj.jpg"
                    alt="DJ mixing live on decks"
                    className="w-full h-full object-cover object-center"
                    onError={(e) => {
                      const img = e.currentTarget as HTMLImageElement;
                      if (!img.dataset.fallback) {
                        img.dataset.fallback = '1';
                        img.src = '/hero-event.jpg';
                      }
                    }}
                  />
                  {/* Top vignette for logo & skip */}
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-28"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(2,11,0,0.72) 0%, rgba(2,11,0,0.22) 55%, transparent 100%)',
                    }}
                  />
                  {/* Seamless melt into #020b00 dark background */}
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, transparent 30%, rgba(2,11,0,0.58) 68%, #020b00 100%)',
                    }}
                  />
                </div>

                {/* Content + 3 Dark Glass Feature Cards + Bottom Navigation */}
                <div
                  className="relative z-20 w-full max-w-md mx-auto px-5 flex flex-col justify-end gap-4"
                  style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
                >
                  <div className="text-center">
                    <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0a1207]/90 border border-[#d3da0c]/45 text-[#d3da0c] text-[0.6875rem] font-extrabold tracking-wider uppercase mx-auto mb-2.5 backdrop-blur-md">
                      <Disc3 className="w-3.5 h-3.5" />
                      <span>{t('onboarding.slide3.badge', 'BUILT FOR THE CULTURE')}</span>
                    </div>
                    <h1 className="font-['Inter',sans-serif] text-[1.625rem] sm:text-[1.875rem] font-black leading-tight tracking-tight text-white uppercase">
                      {t('onboarding.slide3.titlePart1', 'NEVER MISS A')} <span className="text-[#d3da0c]">{t('onboarding.slide3.titleHighlight', 'BEAT.')}</span>
                    </h1>
                  </div>

                  <div className="space-y-2.5">
                    {nativeFeatures.map((feature) => {
                      const Icon = feature.icon;
                      return (
                        <div
                          key={feature.title}
                          className="p-3.5 rounded-2xl bg-[#0d140b]/95 border border-[#1f261e] flex items-center gap-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
                        >
                          <div className="w-11 h-11 rounded-xl bg-[#d3da0c]/12 border border-[#d3da0c]/40 flex items-center justify-center shrink-0">
                            <Icon className="w-5 h-5 text-[#d3da0c]" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-bold text-sm text-white leading-snug">{feature.title}</h3>
                            <p className="text-[0.75rem] text-neutral-300 mt-0.5 leading-snug">{feature.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-4 pt-1">
                    {renderDots()}
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handlePrev}
                        aria-label={t('onboarding.prevSlideAria', 'Previous slide')}
                        className="w-[3.375rem] h-[3.375rem] rounded-full bg-[#141a12]/90 border border-white/15 backdrop-blur-md text-white flex items-center justify-center shrink-0 active:scale-95 transition-transform cursor-pointer"
                      >
                        <ArrowLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        className="flex-1 h-[3.375rem] rounded-full bg-[#d3da0c] text-black font-extrabold text-base hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-[0_8px_28px_rgba(211,218,12,0.38)] cursor-pointer"
                      >
                        <span>{t('onboarding.next', 'Next')}</span>
                        <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ==================== NATIVE SLIDE 4: FULL-BLEED AMBIENT ROLE SELECTION ==================== */}
            {currentStep === 3 && (
              <motion.div
                key="native-screen-4"
                custom={direction}
                variants={nativeSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="absolute inset-0 w-full h-full flex flex-col justify-end bg-[#020b00]"
              >
                {/* Full-bleed atmospheric top backdrop */}
                <div className="absolute top-0 left-0 right-0 h-[34dvh] min-h-[12rem] overflow-hidden">
                  <img
                    src="/onboarding/screen3-event.png"
                    alt="Join the Sound It community"
                    className="w-full h-full object-cover object-center opacity-55"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(2,11,0,0.72) 0%, rgba(2,11,0,0.45) 45%, #020b00 100%)',
                    }}
                  />
                </div>

                <div
                  className="relative z-20 w-full max-w-md mx-auto px-5 flex flex-col justify-end gap-3.5"
                  style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
                >
                  <div className="text-center">
                    <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0a1207]/90 border border-[#d3da0c]/45 text-[#d3da0c] text-[0.6875rem] font-extrabold tracking-wider uppercase mx-auto mb-2">
                      <User className="w-3.5 h-3.5" />
                      <span>{t('onboarding.slide4.badge', 'CHOOSE YOUR ROLE')}</span>
                    </div>
                    <h1 className="font-['Inter',sans-serif] text-[1.5rem] sm:text-[1.75rem] font-black leading-tight tracking-tight text-white uppercase">
                      {t('onboarding.slide4.titlePart1', 'JOIN THE SOUND IT')} <span className="text-[#d3da0c]">{t('onboarding.slide4.titleHighlight', 'COMMUNITY')}</span>
                    </h1>
                    <p className="mt-1 text-xs text-neutral-300 leading-relaxed max-w-[20rem] mx-auto">
                      {t('onboarding.slide4.desc', 'Whatever your role in the entertainment space, Sound It has a place for you.')}
                    </p>
                  </div>

                  <div className="space-y-2">
                    {nativeRoles.map((r) => {
                      const Icon = r.icon;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => handleSelectRoleAndProceed(r.id)}
                          className={`w-full flex items-center justify-between p-3 rounded-2xl bg-[#0d140b]/95 border transition-all text-left group cursor-pointer ${
                            selectedRole === r.id
                              ? 'border-[#d3da0c] shadow-[0_0_18px_rgba(211,218,12,0.35)]'
                              : 'border-[#1f261e] hover:border-[#d3da0c]/50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${r.accent}`}>
                              <Icon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="font-bold text-sm text-white">{r.title}</h3>
                              <p className="text-xs text-neutral-400 truncate">{r.desc}</p>
                            </div>
                          </div>
                          <ChevronRight className="w-5 h-5 text-neutral-400 group-hover:text-white transition-all shrink-0" />
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-3 pt-1">
                    {renderDots()}
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handlePrev}
                        aria-label={t('onboarding.prevSlideAria', 'Previous slide')}
                        className="w-[3.375rem] h-[3.375rem] rounded-full bg-[#141a12]/90 border border-white/15 backdrop-blur-md text-white flex items-center justify-center shrink-0 active:scale-95 transition-transform cursor-pointer"
                      >
                        <ArrowLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        className="flex-1 h-[3.375rem] rounded-full bg-[#d3da0c] text-black font-extrabold text-base hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-[0_8px_28px_rgba(211,218,12,0.38)] cursor-pointer"
                      >
                        <span>{t('onboarding.getStarted', 'Get Started')}</span>
                        <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                      </button>
                    </div>

                    <div className="flex items-center justify-center gap-4 text-xs">
                      <button
                        type="button"
                        onClick={() => handleFinishCarousel('/')}
                        className="text-neutral-300 hover:text-[#d3da0c] font-semibold transition-colors cursor-pointer"
                      >
                        {t('onboarding.exploreFirst', 'Explore Platform First')}
                      </button>
                      <span className="text-neutral-600">•</span>
                      <button
                        type="button"
                        onClick={() => handleFinishCarousel('/login')}
                        className="text-[#d3da0c] font-bold hover:underline transition-colors cursor-pointer"
                      >
                        {t('onboarding.signIn', 'Sign In')}
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    );
  }

  // ==================== WEBSITE / PWA ONBOARDING (UNMODIFIED) ====================

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col justify-between bg-[#020b00] text-white select-none overflow-hidden font-['Inter',sans-serif]"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
      }}
    >
      {/* Top Header Bar: Sound It Wordmark + Skip Button */}
      <header className="relative z-20 flex items-center justify-between px-6 py-2">
        <div className="flex items-center gap-2">
          <img
            src="/intro_sound.png"
            alt="Sound It"
            className="h-6 w-auto object-contain drop-shadow-[0_0_12px_rgba(211,218,12,0.5)]"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleFinishCarousel('/')}
            className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 border border-white/10 backdrop-blur-md text-xs font-semibold text-white/80 hover:text-white transition-all shadow-md cursor-pointer"
          >
            <span>{t('onboarding.skip', 'Skip')}</span>
          </button>
        </div>
      </header>

      {/* Main Slide Carousel Area */}
      <div className="relative z-10 flex-1 flex flex-col justify-between min-h-0 overflow-hidden">
        <AnimatePresence initial={false} custom={direction} mode="wait">
          {/* ==================== SLIDE 1: DISCOVER & CONNECT (EXISTING) ==================== */}
          {currentStep === 0 && (
            <motion.div
              key="screen-1"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full max-w-md mx-auto flex flex-col justify-between h-full px-5 pb-3"
            >
              <div className="relative w-full h-[50dvh] max-h-[26.25rem] rounded-3xl overflow-hidden bg-black/60 shadow-[0_12px_36px_rgba(0,0,0,0.6)]">
                <img
                  src="/onboarding/screen2-woman.png"
                  alt="Discover & Connect on Sound It"
                  className="w-full h-full object-cover object-top"
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(2,11,0,0.3) 0%, rgba(2,11,0,0) 30%, rgba(2,11,0,0.4) 70%, #020b00 100%)',
                  }}
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(ellipse at center, transparent 65%, rgba(2,11,0,0.6) 100%)',
                  }}
                />
              </div>

              <div className="flex-1 flex flex-col justify-center text-center px-2 py-3">
                <h1 className="font-['Inter',sans-serif] text-2xl sm:text-[1.75rem] font-extrabold leading-tight tracking-tight text-white uppercase">
                  {t('onboarding.slide1.titlePart1', 'DISCOVER.')}{' '}
                  <span className="text-[#d3da0c]">{t('onboarding.slide1.titleHighlight', 'CONNECT.')}</span>
                  <br />
                  {t('onboarding.slide1.titlePart2', 'EXPERIENCE.')}
                </h1>
                <p className="mt-2.5 text-xs sm:text-sm font-light text-neutral-300 leading-relaxed max-w-[20rem] mx-auto">
                  {t('onboarding.slide1.desc', 'Explore events, discover DJs and artists, connect with entertainment businesses and find exciting experiences around you.')}
                </p>
              </div>

              <div className="space-y-4 pt-1">
                {renderDots()}
                <button
                  type="button"
                  onClick={handleNext}
                  className="w-full h-[3.25rem] rounded-full bg-[#d3da0c] text-black font-extrabold text-base hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(211,218,12,0.3)] cursor-pointer"
                >
                  <span>{t('onboarding.next', 'Next')}</span>
                  <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            </motion.div>
          )}

          {/* ==================== SLIDE 2: EVENTS & COMMUNITY (EXISTING) ==================== */}
          {currentStep === 1 && (
            <motion.div
              key="screen-2"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full max-w-md mx-auto flex flex-col justify-between h-full px-5 pb-3"
            >
              <div className="relative w-full h-[50dvh] max-h-[26.25rem] rounded-3xl overflow-hidden bg-black/60 shadow-[0_12px_36px_rgba(0,0,0,0.6)]">
                <img
                  src="/onboarding/screen3-event.png"
                  alt="African events and community in China"
                  className="w-full h-full object-cover object-top"
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(2,11,0,0.3) 0%, rgba(2,11,0,0) 30%, rgba(2,11,0,0.4) 70%, #020b00 100%)',
                  }}
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(ellipse at center, transparent 65%, rgba(2,11,0,0.6) 100%)',
                  }}
                />
              </div>

              <div className="flex-1 flex flex-col justify-center text-center px-2 py-3">
                <h1 className="font-['Inter',sans-serif] text-2xl sm:text-[1.75rem] font-extrabold leading-tight tracking-tight text-white uppercase">
                  {t('onboarding.slide2.titlePart1', 'YOUR EXPERIENCE')}
                  <br />
                  <span className="text-[#d3da0c]">{t('onboarding.slide2.titleHighlight', 'STARTS HERE.')}</span>
                </h1>
                <p className="mt-2.5 text-xs sm:text-sm font-light text-neutral-300 leading-relaxed max-w-[20rem] mx-auto">
                  {t('onboarding.slide2.desc', 'Discover African events in China, connect with the community, enjoy unforgettable experiences and become part of the Sound It movement.')}
                </p>
              </div>

              <div className="space-y-4 pt-1">
                {renderDots()}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="h-[3.25rem] px-5 rounded-full bg-white/10 text-white font-bold text-sm flex items-center justify-center"
                    aria-label={t('onboarding.prevSlideAria', 'Previous slide')}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    className="flex-1 h-[3.25rem] rounded-full bg-[#d3da0c] text-black font-extrabold text-base hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(211,218,12,0.3)] cursor-pointer"
                  >
                    <span>{t('onboarding.next', 'Next')}</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== SLIDE 3: LIVE RECAPS, TICKETS & SMART ALERTS (NEW VALUE SLIDE) ==================== */}
          {currentStep === 2 && (
            <motion.div
              key="screen-3-value"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full max-w-md mx-auto flex flex-col justify-between h-full px-5 pb-3"
            >
              <div className="flex-1 flex flex-col justify-center space-y-3 py-4">
                <div className="text-center mb-2">
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border border-[#d3da0c] text-[#d3da0c] text-[0.6875rem] font-bold tracking-wider uppercase mx-auto mb-3">
                    <Disc3 className="w-3.5 h-3.5" />
                    <span>{t('onboarding.slide3.badge', 'BUILT FOR THE CULTURE')}</span>
                  </div>
                  <h1 className="font-['Inter',sans-serif] text-2xl sm:text-[1.75rem] font-extrabold leading-tight tracking-tight text-white uppercase">
                    {t('onboarding.slide3.titlePart1', 'NEVER MISS A')} <span className="text-[#d3da0c]">{t('onboarding.slide3.titleHighlight', 'BEAT.')}</span>
                  </h1>
                </div>

                {[
                  {
                    icon: Compass,
                    title: t('onboarding.features.discoveryTitle', 'Tailored Discovery'),
                    desc: t('onboarding.features.discoveryDesc', 'Events, clubs, DJs, and restaurants personalized to your city and music taste.'),
                  },
                  {
                    icon: Bell,
                    title: t('onboarding.features.alertsTitle', 'Smart Real-Time Alerts'),
                    desc: t('onboarding.features.alertsDesc', 'Instant updates on ticket approvals, artist bookings, messages, and event drops.'),
                  },
                  {
                    icon: Music2,
                    title: t('onboarding.features.recapsTitle', 'Live Recaps & Direct Bookings'),
                    desc: t('onboarding.features.recapsDesc', 'Relive the night through reels, book top DJs, or grow your own event brand.'),
                  },
                ].map((feature) => {
                  const Icon = feature.icon;
                  return (
                    <div
                      key={feature.title}
                      className="p-4 rounded-2xl bg-[#081304]/90 border border-white/10 flex items-start gap-3.5"
                    >
                      <div className="w-11 h-11 rounded-xl bg-[#d3da0c]/15 border border-[#d3da0c]/40 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5 text-[#d3da0c]" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-sm sm:text-base text-white">{feature.title}</h3>
                        <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">{feature.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-4 pt-1">
                {renderDots()}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="h-[3.25rem] px-5 rounded-full bg-white/10 text-white font-bold text-sm flex items-center justify-center"
                    aria-label={t('onboarding.prevSlideAria', 'Previous slide')}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    className="flex-1 h-[3.25rem] rounded-full bg-[#d3da0c] text-black font-extrabold text-base hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(211,218,12,0.3)] cursor-pointer"
                  >
                    <span>{t('onboarding.next', 'Next')}</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== SLIDE 4: CHOOSE YOUR ROLE (EXISTING) ==================== */}
          {currentStep === 3 && (
            <motion.div
              key="screen-4"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full max-w-md mx-auto flex flex-col justify-between h-full px-5 pb-3"
            >
              <div className="text-center pt-1">
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border border-[#d3da0c] text-[#d3da0c] text-[0.6875rem] font-bold tracking-wider uppercase mx-auto mb-2.5">
                  <User className="w-3.5 h-3.5" />
                  <span>{t('onboarding.slide4.badge', 'CHOOSE YOUR ROLE')}</span>
                </div>
                <h1 className="font-['Inter',sans-serif] text-2xl sm:text-[1.625rem] font-extrabold leading-tight tracking-tight text-white uppercase">
                  {t('onboarding.slide4.titlePart1', 'JOIN THE SOUND IT')}
                  <br />
                  <span className="text-[#d3da0c]">{t('onboarding.slide4.titleHighlight', 'COMMUNITY')}</span>
                </h1>
                <p className="mt-1.5 text-xs font-light text-neutral-300 leading-relaxed max-w-[20rem] mx-auto">
                  {t('onboarding.slide4.desc', 'Whatever your role in the entertainment space, Sound It has a place for you.')}
                </p>
              </div>

              <div className="space-y-2.5 my-auto py-2">
                {[
                  { id: 'user' as const, title: t('onboarding.roles.userTitle', 'User'), desc: t('onboarding.roles.userDesc', 'Discover events and buy tickets'), icon: User, accent: 'border-[#d3da0c] text-[#d3da0c] bg-transparent' },
                  { id: 'business' as const, title: t('onboarding.roles.businessTitle', 'Business'), desc: t('onboarding.roles.businessDesc', 'Bar, Club, or Event Organizer'), icon: Store, accent: 'border-rose-500/40 text-rose-400 bg-rose-500/10' },
                  { id: 'artist' as const, title: t('onboarding.roles.artistTitle', 'Artist / DJ'), desc: t('onboarding.roles.artistDesc', 'Performers & creators'), icon: Music2, accent: 'border-purple-500/40 text-purple-400 bg-purple-500/10' },
                ].map((r) => {
                  const Icon = r.icon;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => handleSelectRoleAndProceed(r.id)}
                      className={`w-full flex items-center justify-between p-3.5 rounded-2xl bg-[#081304]/90 border transition-all text-left group cursor-pointer ${
                        selectedRole === r.id
                          ? 'border-[#d3da0c] shadow-[0_0_18px_rgba(211,218,12,0.35)]'
                          : 'border-white/10 hover:border-[#d3da0c]/50'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${r.accent}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-['Inter',sans-serif] font-bold text-sm sm:text-base text-white">
                            {r.title}
                          </h3>
                          <p className="font-['Inter',sans-serif] font-light text-xs text-neutral-400 mt-0.5 truncate">
                            {r.desc}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-neutral-400 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                    </button>
                  );
                })}
              </div>

              <div className="space-y-4 pt-1">
                {renderDots()}
                <button
                  type="button"
                  onClick={handleNext}
                  className="w-full h-[3.25rem] rounded-full bg-[#d3da0c] text-black font-extrabold text-base hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(211,218,12,0.3)] cursor-pointer"
                >
                  <span>{t('onboarding.getStarted', 'Get Started')}</span>
                  <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                </button>

                <div className="flex items-center justify-center gap-4 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => handleFinishCarousel('/')}
                    className="text-neutral-300 hover:text-[#d3da0c] font-semibold transition-colors cursor-pointer"
                  >
                    {t('onboarding.exploreFirst', 'Explore Platform First')}
                  </button>
                  <span className="text-neutral-600">•</span>
                  <button
                    type="button"
                    onClick={() => handleFinishCarousel('/login')}
                    className="text-[#d3da0c] font-bold hover:underline transition-colors cursor-pointer"
                  >
                    {t('onboarding.signIn', 'Sign In')}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Onboarding;
