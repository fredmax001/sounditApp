import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Loader2, Mail, Lock, Eye, EyeOff } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { toast } from 'sonner';
import GoogleAuthButton from '@/components/GoogleAuthButton';
import { API_BASE_URL } from '@/config/api';

const Login = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { setSelectedCity, loginWithEmail } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [twoFactor, setTwoFactor] = useState<{ token: string; mode: string } | null>(null);
  const [otpCode, setOtpCode] = useState('');

  // Preload dashboard chunks while user enters credentials so post-login navigation is instant
  useEffect(() => {
    const timer = setTimeout(() => {
      import('@/pages/business/Dashboard').catch(() => {});
      import('@/pages/artist/Dashboard').catch(() => {});
      import('@/pages/vendor/Dashboard').catch(() => {});
      import('@/pages/user/Dashboard').catch(() => {});
    }, 150);
    return () => clearTimeout(timer);
  }, []);

  interface Profile {
    role?: string;
    role_type?: string;
    staff_role?: string | null;
    staff_permissions?: Record<string, boolean> | null;
  }

  const getRedirectPath = (profile: Profile | null): string => {
    if (!profile) {
      return '/';
    }

    const staffRole = (profile.staff_role || '').toLowerCase();
    if (staffRole === 'finance' || profile.staff_permissions?.financials) {
      return '/dashboard/business/finance';
    }

    const roleType = profile.role_type || profile.role;
    const legacyRole = profile.role;

    if (
      roleType === 'admin' ||
      roleType === 'super_admin' ||
      legacyRole === 'admin' ||
      legacyRole === 'super_admin' ||
      profile.role === 'ADMIN' ||
      profile.role === 'SUPER_ADMIN'
    ) {
      return '/admin/dashboard';
    }

    if (
      roleType === 'business' ||
      legacyRole === 'organizer' ||
      legacyRole === 'business' ||
      profile.role === 'BUSINESS' ||
      profile.role === 'ORGANIZER'
    ) {
      return '/dashboard/business';
    }

    if (
      roleType === 'artist' ||
      legacyRole === 'dj' ||
      legacyRole === 'artist' ||
      profile.role === 'ARTIST'
    ) {
      return '/dashboard/artist';
    }

    if (
      roleType === 'vendor' ||
      legacyRole === 'vendor' ||
      profile.role === 'VENDOR'
    ) {
      return '/dashboard/vendor';
    }

    return '/';
  };

  const finalizeLogin = (userProfile: Profile | null | undefined) => {
    const storeProfile = useAuthStore.getState().profile;
    const profileCity =
      (storeProfile as { preferred_city?: string; city_id?: string } | null)?.preferred_city ||
      (storeProfile as { preferred_city?: string; city_id?: string } | null)?.city_id ||
      '';
    if (profileCity) setSelectedCity(profileCity);
    toast.success(t('auth.login.welcomeBack', 'Welcome back!'));
    const returnTo = (location.state as { from?: string } | null)?.from;
    if (returnTo && returnTo.startsWith('/') && !returnTo.startsWith('/admin')) {
      navigate(returnTo, { replace: true });
      return;
    }
    navigate(getRedirectPath(userProfile || null));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email) {
      toast.error(t('auth.login.enterIdentifierError', { method: t('auth.login.email') }));
      return;
    }

    if (!password) {
      toast.error(t('auth.login.enterPasswordError'));
      return;
    }

    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timeoutId));
      const data = await res.json();
      if (data?.requires_2fa) {
        setTwoFactor({ token: data.two_factor_token, mode: 'email' });
        setOtpCode('');
        setPassword('');
        setIsSubmitting(false);
        return;
      }
      if (!res.ok) throw new Error(data?.error?.message || data?.detail || t('auth.login.loginFailed'));

      const userProfile = await loginWithEmail(email.trim().toLowerCase(), password, data);
      import('@/lib/analytics')
        .then(({ Analytics }) => {
          Analytics.trackEvent('login', 'engagement', { method: 'email' });
        })
        .catch(() => {});
      finalizeLogin(userProfile || useAuthStore.getState().profile);
    } catch (error) {
      const errMsg =
        (error as Error)?.name === 'AbortError'
          ? t('auth.login.connectionTimeout', 'Connection timed out. Please check your network and try again.')
          : (error as Error).message || t('auth.login.loginFailed');
      toast.error(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerify2fa = async () => {
    if (!twoFactor || otpCode.length !== 6 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/2fa/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ two_factor_token: twoFactor.token, code: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || data?.detail || t('kit.security.wrongCode'));
      const userProfile = await loginWithEmail(email, password, data);
      finalizeLogin(userProfile || useAuthStore.getState().profile);
    } catch (error) {
      toast.error((error as Error).message || t('kit.security.wrongCode'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSuccess = async (token: string) => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/google/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });

      const data = await response.json();

      if (response.ok) {
        const userProfile = await loginWithEmail(data.user?.email || '', '', data);
        const googleCity = data.user?.preferred_city || data.user?.city_id || '';
        if (googleCity) {
          setSelectedCity(googleCity);
        }
        toast.success(t('auth.login.loginSuccessful'));
        navigate(data.redirect_url || getRedirectPath(userProfile || useAuthStore.getState().profile));
      } else {
        toast.error(data?.error?.message || data?.detail || t('auth.login.googleLoginFailed'));
      }
    } catch (error) {
      toast.error((error as Error)?.message || t('auth.login.googleLoginError'));
      console.error(error);
    }
  };

  const handleGoogleError = (error?: unknown) => {
    console.error('Google login failed:', error);
    const errorMsg =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
        ? error
        : (error as { message?: string })?.message || '';
    if (errorMsg.toLowerCase().includes('cancel') || (error as { code?: string })?.code === 'USER_CANCELLED') {
      return;
    }
    if (errorMsg) {
      toast.error(`${t('auth.login.googleLoginFailed')}: ${errorMsg}`);
    } else {
      toast.error(t('auth.login.googleLoginFailed'));
    }
  };

  if (twoFactor) {
    return (
      <div>
        <div className="text-center mb-4">
          <h1 className="text-[20px] font-bold dark:text-white tracking-tight">
            {t('kit.security.loginTwoFactorTitle', 'Two-Factor Verification')}
          </h1>
          <p className="dark:text-[#9AA89A] text-[13px] mt-1">
            {t('kit.security.loginTwoFactorDesc', 'Enter the 6-digit code from your authenticator or email')}
          </p>
        </div>

        <div className="space-y-3">
          <input
            type="text"
            inputMode="numeric"
            autoFocus
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleVerify2fa();
            }}
            placeholder="••••••"
            className="w-full h-[46px] px-4 rounded-[12px] border border-[#D4E600]/[0.14] dark:bg-[#142014] dark:text-white text-center text-[20px] tracking-[0.55em] placeholder-[#6B7280] focus:border-[#D4E600] focus:outline-none transition-colors"
          />
          <button
            type="button"
            onClick={handleVerify2fa}
            disabled={isSubmitting || otpCode.length !== 6}
            className="w-full h-[42px] rounded-full bg-[#D4E600] text-[#060D06] font-bold text-[14px] hover:brightness-95 active:scale-[0.985] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : t('kit.security.verify', 'Verify')}
          </button>
          <button
            type="button"
            onClick={() => {
              setTwoFactor(null);
              setOtpCode('');
            }}
            className="w-full py-1.5 text-[13px] dark:text-[#9AA89A] hover:text-white transition-colors"
          >
            {t('kit.common.back', 'Back')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="text-center mb-4">
        <h1 className="text-[20px] font-bold dark:text-white leading-tight tracking-tight">
          {t('auth.login.title', 'Welcome Back')}
        </h1>
        <p className="dark:text-[#9AA89A] text-[13px] mt-1">
          {t('auth.login.subtitle', 'Sign in to continue to Sound It')}
        </p>
      </div>

      {/* Login Form */}
      <form onSubmit={handleSubmit} className="space-y-3">
        {/* Email Address */}
        <div>
          <label className="block dark:text-[#D4DDD4] text-[12px] font-medium mb-1.5">
            {t('auth.login.emailLabel', 'Email Address')}
          </label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9AA89A]" />
            <input
              type="text"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('auth.login.emailPlaceholder', 'your@email.com')}
              required
              className="w-full h-[42px] pl-10 pr-3.5 rounded-[12px] border border-[#D4E600]/[0.14] dark:bg-[#142014] dark:text-white text-[16px] placeholder-[#6B7280] focus:border-[#D4E600] focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Password */}
        <div>
          <label className="block dark:text-[#D4DDD4] text-[12px] font-medium mb-1.5">
            {t('auth.login.passwordLabel', 'Password')}
          </label>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9AA89A]" />
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('auth.login.passwordPlaceholder', '••••••••')}
              className="w-full h-[42px] pl-10 pr-10 rounded-[12px] border border-[#D4E600]/[0.14] dark:bg-[#142014] dark:text-white text-[16px] placeholder-[#6B7280] focus:border-[#D4E600] focus:outline-none transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? t('common.hidePassword', 'Hide password') : t('common.showPassword', 'Show password')}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#9AA89A] hover:text-white transition-colors"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <div className="flex justify-end mt-1.5">
            <Link
              to="/forgot-password"
              className="text-[#D4E600] text-[12px] font-medium hover:underline"
            >
              {t('auth.login.forgotPasswordLink', 'Forgot password?')}
            </Link>
          </div>
        </div>

        {/* Primary CTA */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full h-[42px] rounded-full bg-[#D4E600] text-[#060D06] font-bold text-[14px] hover:brightness-95 active:scale-[0.985] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {t('auth.login.signingIn', 'Signing in...')}
            </>
          ) : (
            t('auth.login.signIn', 'Sign In')
          )}
        </button>
      </form>

      {/* Hairline Divider */}
      <div className="flex items-center gap-3 my-3.5">
        <div className="flex-1 h-px bg-[#D4E600]/[0.14]" />
        <span className="text-[12px] dark:text-[#9AA89A] whitespace-nowrap">
          {t('auth.login.orContinueWith', 'Or continue with')}
        </span>
        <div className="flex-1 h-px bg-[#D4E600]/[0.14]" />
      </div>

      {/* Dark Pill Google OAuth CTA */}
      <GoogleAuthButton
        text="signin_with"
        buttonLabel={t('auth.login.googleSignIn', 'Continue with Google')}
        onToken={handleGoogleSuccess}
        onError={handleGoogleError}
      />

      {/* Sign Up Link */}
      <p className="text-center dark:text-[#9AA89A] text-[12.5px] mt-3.5">
        {t('auth.login.noAccountText', "Don't have an account?")}{' '}
        <Link to="/register" className="text-[#D4E600] font-semibold hover:underline">
          {t('auth.login.signUpLink', 'Sign up')}
        </Link>
      </p>

      {/* Explore as Guest Pill */}
      <button
        type="button"
        onClick={() => navigate('/')}
        className="w-full h-[40px] mt-3 rounded-full border border-[#D4E600]/[0.14] dark:bg-[#142014]/60 text-[#D4E600] text-[13px] font-semibold hover:bg-white/[0.06] active:scale-[0.985] transition-all"
      >
        {t('auth.login.exploreAsGuest', 'Explore as Guest')}
      </button>
    </div>
  );
};

export default Login;
