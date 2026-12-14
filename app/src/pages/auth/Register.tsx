import { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Lock,
  User as UserIcon,
  Loader2,
  Check,
  MapPin,
  Mail,
  Headphones,
  Disc3,
  CalendarCheck2,
  Building2,
  ArrowRight,
  ChevronDown,
  Pencil,
  Search,
  X,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/store/onboardingStore';
import { isNativeMobileApp } from '@/lib/platform';
import { chinaCities } from '@/data/constants';
import { toast } from 'sonner';
import GoogleAuthButton from '@/components/GoogleAuthButton';
import { API_BASE_URL } from '@/config/api';

type CardRole = 'fan' | 'artist' | 'organizer' | 'business';

interface UsernameStatus {
  state: 'idle' | 'checking' | 'available' | 'taken' | 'invalid';
  reason?: string;
}

const QUICK_CITY_IDS = ['shanghai', 'guangzhou', 'shenzhen', 'beijing'] as const;

const Register = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { registerWithEmail, selectedCity, setSelectedCity, isLoading } = useAuthStore();

  const initialCityId = useMemo(() => {
    const valid = chinaCities.find(
      (c) => c.id !== 'all' && c.id === (selectedCity || '').toLowerCase()
    );
    return valid ? valid.id : 'shanghai';
  }, [selectedCity]);

  const [step, setStep] = useState<1 | 2>(1);
  const [selectedRole, setSelectedRole] = useState<CardRole>('fan');
  const [selectedCityId, setSelectedCityId] = useState<string>(initialCityId);
  const [showCitySheet, setShowCitySheet] = useState(false);
  const [citySearch, setCitySearch] = useState('');

  // Step 2 credential states (preserved when bouncing back to Step 1)
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>({ state: 'idle' });

  useEffect(() => {
    const roleParam = (searchParams.get('role') || '').toLowerCase();
    if (roleParam === 'user' || roleParam === 'fan') {
      setSelectedRole('fan');
    } else if (roleParam === 'artist' || roleParam === 'artist_dj' || roleParam === 'dj') {
      setSelectedRole('artist');
    } else if (roleParam === 'organizer') {
      setSelectedRole('organizer');
    } else if (roleParam === 'business' || roleParam === 'venue') {
      setSelectedRole('business');
    }
  }, [searchParams]);

  // Debounced live username check
  useEffect(() => {
    const clean = username.trim().replace(/^@+/, '');
    if (!clean) {
      setUsernameStatus({ state: 'idle' });
      return;
    }
    if (clean.length < 3) {
      setUsernameStatus({ state: 'invalid', reason: 'too_short' });
      return;
    }
    if (!/^[a-zA-Z0-9._]{3,30}$/.test(clean)) {
      setUsernameStatus({ state: 'invalid', reason: 'invalid_format' });
      return;
    }

    let cancelled = false;
    setUsernameStatus({ state: 'checking' });

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `${API_BASE_URL}/auth/check-username?username=${encodeURIComponent(clean)}`
        );
        if (cancelled) return;
        if (!res.ok) {
          setUsernameStatus({ state: 'idle' });
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        if (data?.available) {
          setUsernameStatus({ state: 'available', reason: 'ok' });
        } else {
          const reason = data?.reason || 'taken';
          setUsernameStatus({
            state: reason === 'taken' || reason === 'reserved' ? 'taken' : 'invalid',
            reason,
          });
        }
      } catch {
        if (!cancelled) setUsernameStatus({ state: 'idle' });
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username]);

  const roleCards = useMemo(
    () => [
      {
        id: 'fan' as CardRole,
        icon: Headphones,
        title: t('auth.register.roleFanTitle', 'Fan / Event-Goer'),
        desc: t(
          'auth.register.roleFanDesc',
          'Discover events, buy tickets & share recaps'
        ),
      },
      {
        id: 'artist' as CardRole,
        icon: Disc3,
        title: t('auth.register.roleArtistTitle', 'Artist / DJ'),
        desc: t(
          'auth.register.roleArtistDesc',
          'Share mixes, get booked & grow audience'
        ),
      },
      {
        id: 'organizer' as CardRole,
        icon: CalendarCheck2,
        title: t('auth.register.roleOrganizerTitle', 'Organizer'),
        desc: t(
          'auth.register.roleOrganizerDesc',
          'Host events, sell tickets & manage promoters'
        ),
      },
      {
        id: 'business' as CardRole,
        icon: Building2,
        title: t('auth.register.roleVenueTitle', 'Venue / Business'),
        desc: t(
          'auth.register.roleVenueDesc',
          'List your venue, reach crowds & partner up'
        ),
      },
    ],
    [t]
  );

  const selectedRoleMeta =
    roleCards.find((r) => r.id === selectedRole) || roleCards[0];

  const allSelectableCities = useMemo(
    () => chinaCities.filter((c) => c.id !== 'all'),
    []
  );

  const selectedCityObj =
    allSelectableCities.find((c) => c.id === selectedCityId) ||
    allSelectableCities[0];

  const isChinese = i18n.language.startsWith('zh');

  const formatCityName = (city: { name: string; nameCN: string }) =>
    isChinese && city.nameCN ? city.nameCN : city.name;

  const filteredCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return allSelectableCities;
    return allSelectableCities.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.nameCN.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
    );
  }, [allSelectableCities, citySearch]);

  const mapRoleForApi = (cardRole: CardRole) => {
    if (cardRole === 'fan') {
      return {
        regRole: 'user' as const,
        googleRole: 'user',
        artistType: undefined,
        businessType: undefined,
      };
    }
    if (cardRole === 'artist') {
      return {
        regRole: 'artist_dj' as const,
        googleRole: 'artist',
        artistType: 'DJ',
        businessType: undefined,
      };
    }
    if (cardRole === 'organizer') {
      return {
        regRole: 'business' as const,
        googleRole: 'organizer',
        artistType: undefined,
        businessType: 'organizer',
      };
    }
    return {
      regRole: 'business' as const,
      googleRole: 'business',
      artistType: undefined,
      businessType: 'venue',
    };
  };

  // 3-segment strength meter: 0 (empty), 1 (Weak), 2 (Medium), 3 (Strong)
  const passwordTier = useMemo(() => {
    if (!password) return 0;
    const hasLower = /[a-z]/.test(password);
    const hasUpper = /[A-Z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSymbol = /[^A-Za-z0-9]/.test(password);
    const score =
      (password.length >= 8 ? 1 : 0) +
      (hasLower && (hasUpper || hasNumber) ? 1 : 0) +
      (password.length >= 10 || (hasUpper && hasNumber && hasSymbol) ? 1 : 0);
    return Math.max(1, score);
  }, [password]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const effectiveName = name.trim();
    const cleanUsername = username.trim().replace(/^@+/, '');
    const cleanEmail = email.trim().toLowerCase();

    if (!effectiveName) {
      toast.error(t('auth.register.enterFullNameError', 'Please enter your full name.'));
      return;
    }

    if (cleanUsername && usernameStatus.state === 'taken') {
      toast.error(t('auth.register.usernameTakenError', 'This username is already taken.'));
      return;
    }

    if (cleanUsername && usernameStatus.state === 'invalid') {
      toast.error(
        t(
          'auth.register.usernameInvalidError',
          'Username must be 3–30 characters using letters, numbers, dots, or underscores.'
        )
      );
      return;
    }

    if (!cleanEmail) {
      toast.error(t('auth.register.enterEmailError', 'Please enter your email address.'));
      return;
    }

    if (password.length < 8) {
      toast.error(
        t(
          'auth.register.passwordMinLength',
          'Password must be at least 8 characters long.'
        )
      );
      return;
    }

    if (!agreeTerms) {
      toast.error(
        t(
          'auth.register.agreeTermsError',
          'Please agree to the Terms of Service and Privacy Policy.'
        )
      );
      return;
    }

    const { regRole, artistType, businessType } = mapRoleForApi(selectedRole);

    try {
      const nameParts = effectiveName.split(/\s+/);
      const firstName = nameParts[0] || effectiveName;
      const lastName = nameParts.slice(1).join(' ') || '';

      await registerWithEmail({
        email: cleanEmail,
        password,
        first_name: firstName,
        last_name: lastName,
        username: cleanUsername || undefined,
        city_id: selectedCityId,
        role_type: regRole,
        business_name: selectedRole !== 'fan' ? effectiveName : undefined,
        artist_type: artistType,
        business_type: businessType,
      });

      setSelectedCity(selectedCityId);
      toast.success(t('auth.register.accountCreated', 'Account created successfully!'));
      if (isNativeMobileApp()) {
        await useOnboardingStore.getState().initNewNativeUser();
        navigate('/onboarding?mode=setup', { replace: true });
      } else {
        navigate(
          regRole === 'business'
            ? '/dashboard/business'
            : regRole === 'artist_dj'
            ? '/dashboard/artist'
            : '/'
        );
      }
    } catch (error: unknown) {
      toast.error(
        (error as Error).message ||
          t('auth.register.registrationFailed', 'Registration failed')
      );
    }
  };

  const handleGoogleSuccess = async (token: string) => {
    try {
      const { googleRole, artistType, businessType } = mapRoleForApi(selectedRole);
      const response = await fetch(`${API_BASE_URL}/auth/google/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          role: googleRole,
          preferred_city: selectedCityId,
          city: selectedCityId,
          artist_type: artistType,
          business_type: businessType,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error(
          data?.error?.message ||
            data?.detail ||
            t('auth.register.googleSignUpFailed', 'Google sign-up failed')
        );
        return;
      }

      await useAuthStore.getState().loginWithEmail(data.user?.email || '', '', data);
      setSelectedCity(data.user?.preferred_city || selectedCityId);
      toast.success(t('auth.register.accountCreated', 'Account created successfully!'));

      if (isNativeMobileApp()) {
        const ob = await useOnboardingStore.getState().initNewNativeUser();
        if (ob?.is_first_time_eligible && !ob.completed) {
          navigate('/onboarding?mode=setup', { replace: true });
          return;
        }
      }
      navigate(data.redirect_url || '/');
    } catch (error) {
      toast.error(
        (error as Error)?.message ||
          t('auth.register.googleSignUpFailed', 'Google sign-up failed')
      );
      console.error(error);
    }
  };

  const handleGoogleError = (error?: unknown) => {
    console.error('Google sign-up error:', error);
    const msg =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
        ? error
        : (error as { message?: string })?.message || '';
    if (
      msg.toLowerCase().includes('cancel') ||
      (error as { code?: string })?.code === 'USER_CANCELLED'
    ) {
      return;
    }
    toast.error(
      msg
        ? `${t('auth.register.googleSignUpFailed', 'Google sign-up failed')}: ${msg}`
        : t('auth.register.googleSignUpFailed', 'Google sign-up failed')
    );
  };

  const isQuickCitySelected = QUICK_CITY_IDS.includes(
    selectedCityId as (typeof QUICK_CITY_IDS)[number]
  );

  return (
    <div>
      {step === 1 ? (
        /* ==================== STEP 1 OF 2: ROLE & CITY ==================== */
        <div>
          {/* Progress Bar Header */}
          <div className="mb-3">
            <p className="text-[11px] font-bold tracking-[0.06em] uppercase text-[#D4E600] mb-1.5">
              {t('auth.register.step1Of2', 'STEP 1 OF 2')}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="h-[4px] rounded-full bg-[#D4E600]" />
              <div className="h-[4px] rounded-full dark:bg-[#142014]" />
            </div>
          </div>

          {/* Heading */}
          <div className="mb-3">
            <h1 className="text-[20px] font-bold dark:text-white leading-tight tracking-tight">
              {t('auth.register.joinTitle', 'Join Sound It')}
            </h1>
            <p className="text-[12.5px] dark:text-[#9AA89A] mt-0.5">
              {t(
                'auth.register.joinSubtitle',
                'Choose your role to personalize your experience'
              )}
            </p>
          </div>

          {/* Role Label */}
          <div className="flex items-center gap-1.5 mb-2">
            <UserIcon className="w-3.5 h-3.5 text-[#D4E600]" />
            <span className="text-[12px] font-semibold dark:text-white">
              {t('auth.register.chooseRoleLabel', 'Choose Your Role *')}
            </span>
          </div>

          {/* 2x2 Role Card Grid */}
          <div className="grid grid-cols-2 gap-2 mb-3.5">
            {roleCards.map((card) => {
              const Icon = card.icon;
              const isSelected = selectedRole === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setSelectedRole(card.id)}
                  style={
                    isSelected
                      ? { backgroundColor: 'rgba(212, 230, 0, 0.08)' }
                      : { backgroundColor: 'rgba(30, 34, 43, 0.72)' }
                  }
                  className={`relative text-left p-[10px] rounded-[12px] border transition-all flex flex-col justify-between min-h-[82px] active:scale-[0.985] ${
                    isSelected
                      ? 'border-[1.5px] border-[#D4E600]'
                      : 'border border-[#D4E600]/[0.14] hover:border-white/20'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute top-2 right-2 w-4 h-4 rounded-full bg-[#D4E600] text-[#060D06] flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                  <Icon className="w-[18px] h-[18px] text-[#D4E600] mb-1.5" />
                  <div>
                    <p className="text-[13px] font-bold dark:text-white leading-tight pr-4">
                      {card.title}
                    </p>
                    <p className="text-[10.5px] dark:text-[#9AA89A] leading-[1.3] line-clamp-2 mt-0.5">
                      {card.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Compact City Selector Strip */}
          <div className="mb-3.5">
            <div className="flex items-center gap-1.5 mb-2">
              <MapPin className="w-3.5 h-3.5 text-[#D4E600]" />
              <span className="text-[12px] font-semibold dark:text-white">
                {t('auth.register.selectCityShort', 'Select Your City')}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_CITY_IDS.map((cid) => {
                const city = allSelectableCities.find((c) => c.id === cid);
                if (!city) return null;
                const active = selectedCityId === cid;
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => setSelectedCityId(cid)}
                    className={`h-[30px] px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-all ${
                      active
                        ? 'bg-[#D4E600] text-[#060D06]'
                        : 'dark:bg-[#142014] border border-[#D4E600]/[0.14] dark:text-[#D4DDD4] hover:border-white/25'
                    }`}
                  >
                    {active && <MapPin className="w-3 h-3 flex-shrink-0" />}
                    <span>{formatCityName(city)}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setCitySearch('');
                  setShowCitySheet(true);
                }}
                className={`h-[30px] px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-all ${
                  !isQuickCitySelected
                    ? 'bg-[#D4E600] text-[#060D06]'
                    : 'dark:bg-[#142014] border border-[#D4E600]/[0.14] dark:text-[#D4DDD4] hover:border-white/25'
                }`}
              >
                {!isQuickCitySelected && (
                  <MapPin className="w-3 h-3 flex-shrink-0" />
                )}
                <span>
                  {!isQuickCitySelected && selectedCityObj
                    ? formatCityName(selectedCityObj)
                    : t('auth.register.moreCities', 'More')}
                </span>
                <ChevronDown className="w-3 h-3 flex-shrink-0" />
              </button>
            </div>
          </div>

          {/* Continue Button */}
          <button
            type="button"
            onClick={() => setStep(2)}
            className="w-full h-[42px] rounded-full bg-[#D4E600] text-[#060D06] font-bold text-[14px] hover:brightness-95 active:scale-[0.985] transition-all flex items-center justify-center gap-1.5 mb-2.5"
          >
            <span>{t('auth.register.continueBtn', 'Continue')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {/* Dark Pill Google CTA (carries selected role & city) */}
          <GoogleAuthButton
            text="signup_with"
            buttonLabel={t('auth.register.googleContinue', 'Continue with Google')}
            onToken={handleGoogleSuccess}
            onError={handleGoogleError}
          />

          {/* Footer Link */}
          <p className="text-center dark:text-[#9AA89A] text-[12.5px] mt-3.5">
            {t('auth.register.alreadyHaveAccount', 'Already have an account?')}{' '}
            <Link to="/login" className="text-[#D4E600] font-semibold hover:underline">
              {t('auth.register.signInLink', 'Sign in')}
            </Link>
          </p>
        </div>
      ) : (
        /* ==================== STEP 2 OF 2: CREDENTIALS ==================== */
        <div>
          {/* Progress Bar + Tappable Role/City Context Pill */}
          <div className="mb-3">
            <div className="grid grid-cols-2 gap-1.5 mb-2">
              <div className="h-[4px] rounded-full bg-[#D4E600]" />
              <div className="h-[4px] rounded-full bg-[#D4E600]" />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#D4E600] whitespace-nowrap">
                {t('auth.register.step2Of2', 'Step 2 of 2')}
              </span>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-2.5 py-1 rounded-full border border-[#D4E600]/[0.14] dark:bg-[#142014] text-[#D4E600] text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap hover:border-[#D4E600]/60 transition-colors max-w-[235px]"
              >
                <span className="truncate">
                  {selectedRoleMeta.title} • {selectedCityObj ? formatCityName(selectedCityObj) : selectedCityId}
                </span>
                <Pencil className="w-3 h-3 flex-shrink-0" />
              </button>
            </div>
          </div>

          {/* Heading */}
          <div className="text-center mb-3">
            <h1 className="text-[20px] font-bold dark:text-white leading-tight tracking-tight">
              {t('auth.register.createAccountTitle', 'Create Your Account')}
            </h1>
            <p className="text-[12.5px] dark:text-[#9AA89A] mt-0.5">
              {t(
                'auth.register.createAccountSubtitle',
                'Set up your credentials to join the community'
              )}
            </p>
          </div>

          {/* 4-Field Streamlined Form */}
          <form onSubmit={handleSubmit} className="space-y-2.5">
            {/* Full Name */}
            <div>
              <label className="block dark:text-[#D4DDD4] text-[12px] font-medium mb-1">
                {t('auth.register.fullNameLabel', 'Full Name')}
              </label>
              <div className="relative">
                <UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9AA89A]" />
                <input
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('auth.register.fullNamePlaceholder', 'Alex Mercer')}
                  required
                  className="w-full h-[40px] pl-10 pr-3.5 rounded-[12px] border border-[#D4E600]/[0.14] dark:bg-[#142014] dark:text-white text-[16px] placeholder-[#6B7280] focus:border-[#D4E600] focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Username with Live Availability Pill */}
            <div>
              <label className="block dark:text-[#D4DDD4] text-[12px] font-medium mb-1">
                {t('kit.editProfile.username', 'Username')}
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9AA89A] text-[14px] font-semibold">
                  @
                </span>
                <input
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  value={username}
                  onChange={(e) =>
                    setUsername(e.target.value.replace(/\s+/g, '').replace(/^@+/, ''))
                  }
                  placeholder={t('auth.register.usernamePlaceholder', 'alexmercer')}
                  className={`w-full h-[40px] pl-9 pr-24 rounded-[12px] border dark:bg-[#142014] dark:text-white text-[16px] placeholder-[#6B7280] focus:outline-none transition-colors ${
                    usernameStatus.state === 'taken' || usernameStatus.state === 'invalid'
                      ? 'border-[#FF4D4F]/70 focus:border-[#FF4D4F]'
                      : 'border-[#D4E600]/[0.14] focus:border-[#D4E600]'
                  }`}
                />

                {/* Right Inline Status Badge */}
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center">
                  {usernameStatus.state === 'checking' && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9AA89A]" />
                  )}
                  {usernameStatus.state === 'available' && (
                    <span className="px-2 py-0.5 rounded-full bg-[#D4E600] text-[#060D06] text-[10.5px] font-bold inline-flex items-center gap-0.5 whitespace-nowrap">
                      <span>{t('auth.register.usernameAvailable', 'Available')}</span>
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                  {usernameStatus.state === 'taken' && (
                    <span className="px-2 py-0.5 rounded-full bg-[#FF4D4F]/15 border border-[#FF4D4F]/40 text-[#FF6B6D] text-[10.5px] font-semibold whitespace-nowrap">
                      {t('auth.register.usernameTaken', 'Taken')}
                    </span>
                  )}
                  {usernameStatus.state === 'invalid' && (
                    <span className="px-2 py-0.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FBBF24] text-[10.5px] font-semibold whitespace-nowrap">
                      {usernameStatus.reason === 'too_short'
                        ? t('auth.register.usernameMinChars', 'Min 3')
                        : t('auth.register.usernameInvalid', 'Invalid')}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Email Address */}
            <div>
              <label className="block dark:text-[#D4DDD4] text-[12px] font-medium mb-1">
                {t('auth.register.emailLabel', 'Email Address')}
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9AA89A]" />
                <input
                  type="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('auth.register.emailPlaceholder', 'alex@email.com')}
                  required
                  className="w-full h-[40px] pl-10 pr-3.5 rounded-[12px] border border-[#D4E600]/[0.14] dark:bg-[#142014] dark:text-white text-[16px] placeholder-[#6B7280] focus:border-[#D4E600] focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Password + Live 3-Segment Strength Meter */}
            <div>
              <label className="block dark:text-[#D4DDD4] text-[12px] font-medium mb-1">
                {t('auth.register.passwordLabel', 'Password')}
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9AA89A]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('auth.register.passwordPlaceholder', '••••••••')}
                  required
                  className="w-full h-[40px] pl-10 pr-10 rounded-[12px] border border-[#D4E600]/[0.14] dark:bg-[#142014] dark:text-white text-[16px] placeholder-[#6B7280] focus:border-[#D4E600] focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword
                      ? t('common.hidePassword', 'Hide password')
                      : t('common.showPassword', 'Show password')
                  }
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#9AA89A] hover:text-white transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>

              {password && (
                <div className="mt-1.5">
                  <div className="grid grid-cols-3 gap-1">
                    {[1, 2, 3].map((seg) => {
                      const active = passwordTier >= seg;
                      const barClass = !active
                        ? 'dark:bg-white/10'
                        : passwordTier === 1
                        ? 'bg-[#FF4D4F]'
                        : passwordTier === 2
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#D4E600]';
                      return (
                        <div
                          key={seg}
                          className={`h-[3px] rounded-full transition-colors ${barClass}`}
                        />
                      );
                    })}
                  </div>
                  <p
                    className={`text-[11px] font-semibold mt-1 ${
                      passwordTier === 1
                        ? 'text-[#FF4D4F]'
                        : passwordTier === 2
                        ? 'text-[#F59E0B]'
                        : 'text-[#D4E600]'
                    }`}
                  >
                    {passwordTier === 1
                      ? t('auth.register.strengthWeak', 'Weak')
                      : passwordTier === 2
                      ? t('auth.register.strengthMedium', 'Medium')
                      : t('auth.register.strengthStrong', 'Strong')}
                  </p>
                </div>
              )}
            </div>

            {/* Terms & Privacy Checkbox */}
            <div className="flex items-start gap-2.5 pt-1">
              <button
                type="button"
                role="checkbox"
                aria-checked={agreeTerms}
                onClick={() => setAgreeTerms(!agreeTerms)}
                className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center flex-shrink-0 mt-0.5 transition-colors ${
                  agreeTerms
                    ? 'bg-[#D4E600] text-[#060D06] border-[#D4E600]'
                    : 'border-white/25 dark:bg-[#142014] hover:border-white/45'
                }`}
              >
                {agreeTerms && <Check className="w-3 h-3 stroke-[3]" />}
              </button>
              <p className="dark:text-[#9AA89A] text-[11.5px] leading-[1.35]">
                {t('auth.register.agreeText', 'I agree to the')}{' '}
                <Link to="/terms" className="text-[#D4E600] font-semibold hover:underline">
                  {t('auth.register.termsOfService', 'Terms of Service')}
                </Link>{' '}
                {t('auth.register.and', 'and')}{' '}
                <Link to="/privacy" className="text-[#D4E600] font-semibold hover:underline">
                  {t('auth.register.privacyPolicy', 'Privacy Policy')}
                </Link>
              </p>
            </div>

            {/* Create Account CTA */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-[42px] mt-1 rounded-full bg-[#D4E600] text-[#060D06] font-bold text-[14px] hover:brightness-95 active:scale-[0.985] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('auth.register.creatingAccount', 'Creating Account...')}
                </>
              ) : (
                t('auth.register.createAccountButton', 'Create Account')
              )}
            </button>
          </form>

          {/* Footer Sign In Link */}
          <p className="text-center dark:text-[#9AA89A] text-[12.5px] mt-3.5">
            {t('auth.register.alreadyHaveAccount', 'Already have an account?')}{' '}
            <Link to="/login" className="text-[#D4E600] font-semibold hover:underline">
              {t('auth.register.signInLink', 'Sign in')}
            </Link>
          </p>
        </div>
      )}

      {/* Searchable City Picker Bottom Sheet */}
      {showCitySheet && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm"
          onClick={() => setShowCitySheet(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: '#0D160D', borderColor: 'rgba(255, 255, 255, 0.12)' }}
            className="w-full max-w-[420px] rounded-t-[24px] sm:rounded-[20px] border p-4 pb-6 max-h-[75dvh] flex flex-col shadow-2xl"
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[16px] font-bold dark:text-white">
                {t('auth.register.selectCityModalTitle', 'Select Your City')}
              </h2>
              <button
                type="button"
                onClick={() => setShowCitySheet(false)}
                className="w-8 h-8 rounded-full dark:bg-[#142014] text-[#9AA89A] hover:text-white flex items-center justify-center"
                aria-label={t('common.close', 'Close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative mb-3">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9AA89A]" />
              <input
                type="text"
                value={citySearch}
                onChange={(e) => setCitySearch(e.target.value)}
                placeholder={t('auth.register.searchCityPlaceholder', 'Search cities...')}
                className="w-full h-[40px] pl-10 pr-3.5 rounded-[12px] border border-[#D4E600]/[0.14] dark:bg-[#142014] dark:text-white text-[16px] placeholder-[#6B7280] focus:border-[#D4E600] focus:outline-none"
              />
            </div>

            <div className="overflow-y-auto space-y-1 pr-1 flex-1">
              {filteredCities.length === 0 ? (
                <p className="text-center text-[13px] text-[#9AA89A] py-6">
                  {t('common.noResults', 'No cities found')}
                </p>
              ) : (
                filteredCities.map((city) => {
                  const active = selectedCityId === city.id;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => {
                        setSelectedCityId(city.id);
                        setShowCitySheet(false);
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-[12px] flex items-center justify-between text-left transition-colors ${
                        active
                          ? 'bg-[#D4E600] text-[#060D06] font-bold'
                          : 'dark:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="text-[14px]">
                        {city.name}
                        {city.nameCN ? (
                          <span
                            className={`ml-2 text-[12px] ${
                              active ? 'text-[#060D06]/75' : 'text-[#9AA89A]'
                            }`}
                          >
                            {city.nameCN}
                          </span>
                        ) : null}
                      </span>
                      {active && <Check className="w-4 h-4 stroke-[2.5]" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Register;
