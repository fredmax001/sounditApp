import { useCallback, useEffect, useState, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';

import { Toaster } from 'sonner';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { chinaCities } from './data/constants';
import { captureUtmParams } from './lib/utm';
import { useAuthStore } from './store/authStore';
import { useThemeStore } from './store/themeStore';

import Onboarding, { ONBOARDING_COMPLETED_KEY } from './pages/intro/Onboarding';

// Layouts - Unified System
import MainLayout from './layouts/MainLayout';
import AuthLayout from './layouts/AuthLayout';
import ResponsiveLayout from './layouts/ResponsiveLayout';
import AdminLayout from './pages/admin/AdminLayout';

// Public Pages (Home eager; secondary entry tabs lazy-loaded to slim initial JS)
import Home from './pages/Home';
const Events = lazy(() => import('./pages/Events'));
const CityGuide = lazy(() => import('./pages/CityGuide'));
const NotFound = lazy(() => import('./pages/NotFound'));

// Auth Entry Pages (lazy-loaded)
const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));

// Secondary Public & Detail Pages (lazy-loaded to cut initial bundle evaluation by >55%)
const EventDetail = lazy(() => import('./pages/EventDetail'));
const Artists = lazy(() => import('./pages/Artists'));
const ArtistDetail = lazy(() => import('./pages/ArtistDetail'));
const PublicProfile = lazy(() => import('./pages/PublicProfile'));
const Community = lazy(() => import('./pages/Community'));
const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));
const Download = lazy(() => import('./pages/Download'));
const Scan = lazy(() => import('./pages/Scan'));
const OnSiteTools = lazy(() => import('./pages/OnSiteTools'));
const CheckedInGuests = lazy(() => import('./pages/CheckedInGuests'));

// Secondary Auth Pages (lazy-loaded)
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'));
const VerifyOTP = lazy(() => import('./pages/auth/VerifyOTP'));
const EmailVerification = lazy(() => import('./pages/auth/EmailVerification'));

// Components
import LoadingScreen, { sanitizeIntroSettings } from './components/LoadingScreen';
import GlobalAudioPlayer from './components/ui/GlobalAudioPlayer';
import ProtectedRoute from './components/ProtectedRoute';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';
import ErrorBoundary from './components/ErrorBoundary';
import SmartAppBanner from './components/SmartAppBanner';
import { DeepLinkHandler } from './components/DeepLinkHandler';
import CookieConsent from './components/CookieConsent';
import { MobileViewportManager } from './hooks/useMobileViewport';
import { NavigationScrollManager, resetAllScrollContainers } from './components/NavigationScrollManager';
import RouteDefaultsManager from './components/RouteDefaultsManager';
import SurveyPromptModal from './components/SurveyPromptModal';
import PullToRefreshManager, { SKIP_SPLASH_ONCE_KEY } from './components/PullToRefreshManager';
import LiveNotificationBridge from './components/notifications/LiveNotificationBridge';
import { PayPalReturnHandler } from './components/PayPalCardCheckout';
import UploadProgressHUD from './components/notifications/UploadProgressHUD';
import NativeProductTour from './components/onboarding/NativeProductTour';
import { isNativeMobileApp, isPWAInstalled } from './lib/platform';
import { useTranslation } from 'react-i18next';

// ── Lazy-loaded pages (code-split by route) ──

// Legal Pages
const Press = lazy(() => import('./pages/Press'));
const BeatzOfAfrikaRecap = lazy(() => import('./pages/BeatzOfAfrikaRecap'));
const Recaps = lazy(() => import('./pages/Recaps'));
const Careers = lazy(() => import('./pages/Careers'));
const Help = lazy(() => import('./pages/Help'));
const Terms = lazy(() => import('./pages/Terms'));
const Privacy = lazy(() => import('./pages/Privacy'));
const RefundPolicy = lazy(() => import('./pages/RefundPolicy'));
const UserAgreement = lazy(() => import('./pages/UserAgreement'));
const OrganizerAgreement = lazy(() => import('./pages/OrganizerAgreement'));
const CrossBorderConsent = lazy(() => import('./pages/CrossBorderConsent'));
const VerificationPolicy = lazy(() => import('./pages/VerificationPolicy'));
const Validate = lazy(() => import('./pages/Validate'));

// User Dashboard
const Profile = lazy(() => import('./pages/user/Profile'));
const Tickets = lazy(() => import('./pages/user/Tickets'));
const TicketReceipt = lazy(() => import('./pages/user/TicketReceipt'));
const TicketDeepLink = lazy(() => import('./pages/user/TicketDeepLink'));
const InviteLanding = lazy(() => import('./pages/InviteLanding'));
const TableBookings = lazy(() => import('./pages/user/TableBookings'));
const Favorites = lazy(() => import('./pages/user/Favorites'));
const Followers = lazy(() => import('./pages/user/Followers'));
const Settings = lazy(() => import('./pages/user/Settings'));
const EditProfile = lazy(() => import('./pages/user/EditProfile'));
const GetVerified = lazy(() => import('./pages/user/GetVerified'));
const PointsPage = lazy(() => import('./pages/user/Points'));
const NotificationsPage = lazy(() => import('./pages/Notifications'));
const NotificationDetailPage = lazy(() => import('./pages/NotificationDetail'));
const ReelsPage = lazy(() => import('./pages/Reels'));
const NotificationSettings = lazy(() => import('./pages/user/NotificationSettings'));
const SecuritySettings = lazy(() => import('./pages/user/SecuritySettings'));
const Unsubscribe = lazy(() => import('./pages/Unsubscribe'));
const LanguageSettings = lazy(() => import('./pages/user/LanguageSettings'));
const InviteFriends = lazy(() => import('./pages/user/InviteFriends'));
const UserDashboard = lazy(() => import('./pages/user/Dashboard'));

// Business Dashboard
const BusinessDashboard = lazy(() => import('./pages/business/Dashboard'));
const BusinessStaff = lazy(() => import('./pages/business/Staff'));
const BusinessFollowers = lazy(() => import('./pages/business/Followers'));
const BusinessPayouts = lazy(() => import('./pages/business/Payouts'));
const BusinessPromoters = lazy(() => import('./pages/business/Promoters'));
const BusinessProfile = lazy(() => import('./pages/business/Profile'));
const BusinessGallery = lazy(() => import('./pages/business/Gallery'));
const BusinessCommunity = lazy(() => import('./pages/business/Community'));
const BusinessTableReservations = lazy(() => import('./pages/business/TableReservations'));
const BusinessTicketOrders = lazy(() => import('./pages/business/TicketOrders'));
const BusinessFinanceWorkspace = lazy(() => import('./pages/business/FinanceWorkspace'));

// Artist Dashboard
const ArtistDashboard = lazy(() => import('./pages/artist/Dashboard'));
const ArtistBookings = lazy(() => import('./pages/artist/Bookings'));
const ArtistPerformances = lazy(() => import('./pages/artist/Performances'));
const ArtistAnalytics = lazy(() => import('./pages/artist/Analytics'));
const ArtistRecaps = lazy(() => import('./pages/artist/Recaps'));
const ArtistCommunity = lazy(() => import('./pages/artist/Community'));
const ArtistMessages = lazy(() => import('./pages/artist/Messages'));

// Organizer Pages
const CreateEvent = lazy(() => import('./pages/organizer/CreateEvent'));
const EditEvent = lazy(() => import('./pages/organizer/EditEvent'));
const ManageEvents = lazy(() => import('./pages/organizer/ManageEvents'));
const EventPromoters = lazy(() => import('./pages/organizer/EventPromoters'));
const Analytics = lazy(() => import('./pages/business/Analytics'));
const OrganizerRecaps = lazy(() => import('./pages/organizer/Recaps'));

// Admin Pages
const AdminLogin = lazy(() => import('./pages/admin/AdminLogin'));
const AdminDashboard = lazy(() => import('./pages/admin/DashboardOverview'));
const ManageUsers = lazy(() => import('./pages/admin/ManageUsers'));
const ManageArtists = lazy(() => import('./pages/admin/ManageArtists'));
const ManageBusinesses = lazy(() => import('./pages/admin/ManageBusinesses'));
const AdminManageEvents = lazy(() => import('./pages/admin/ManageEvents'));
const ManageBookings = lazy(() => import('./pages/admin/ManageBookings'));
const ManageRecaps = lazy(() => import('./pages/admin/ManageRecaps'));
const FinancialControl = lazy(() => import('./pages/admin/FinancialControl'));
const WithdrawalRequests = lazy(() => import('./pages/admin/WithdrawalRequests'));
const ReportsModeration = lazy(() => import('./pages/admin/ReportsModeration'));
const CMSContent = lazy(() => import('./pages/admin/CMSContent'));
const IntroScreen = lazy(() => import('./pages/admin/IntroScreen'));
const NotificationCenter = lazy(() => import('./pages/admin/NotificationCenter'));
const RolePermissions = lazy(() => import('./pages/admin/RolePermissions'));
const SystemSettings = lazy(() => import('./pages/admin/SystemSettings'));
const SecurityLogs = lazy(() => import('./pages/admin/SecurityLogs'));
const APIIntegrations = lazy(() => import('./pages/admin/APIIntegrations'));
const AdsManager = lazy(() => import('./pages/admin/AdsManager'));
const AdminSubscriptions = lazy(() => import('./pages/admin/AdminSubscriptions'));
const PlatformAnalytics = lazy(() => import('./pages/admin/Analytics'));
const VerificationCenter = lazy(() => import('./pages/admin/VerificationCenter'));
const CommunityMetrics = lazy(() => import('./pages/admin/CommunityMetrics'));
const ManageCommunitySections = lazy(() => import('./pages/admin/ManageCommunitySections'));
const ManageCommunityPosts = lazy(() => import('./pages/admin/ManageCommunityPosts'));
const ManageCommunityComments = lazy(() => import('./pages/admin/ManageCommunityComments'));
const SurveyManager = lazy(() => import('./pages/admin/SurveyManager'));
const Survey = lazy(() => import('./pages/Survey'));

// Payment & Subscriptions
const Subscriptions = lazy(() => import('./pages/Subscriptions'));
// const Assistant = lazy(() => import('./pages/Assistant')); // SIA temporarily removed
const Checkout = lazy(() => import('./pages/payment/Checkout'));
const PaymentSuccess = lazy(() => import('./pages/payment/PaymentSuccess'));
const Cart = lazy(() => import('./pages/Cart'));
const ProductCheckout = lazy(() => import('./pages/ProductCheckout'));
const MyOrders = lazy(() => import('./pages/user/MyOrders'));
const OrderTracking = lazy(() => import('./pages/user/OrderTracking'));

// Simple inline fallback while lazy chunks load.
// Ensures scroll is reset cleanly right after a lazy route finishes hydrating.
const PageLoader = () => {
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && !window.location.hash) {
        window.requestAnimationFrame(() => resetAllScrollContainers(0));
      }
    };
  }, []);

  return (
    <div className="min-h-[60dvh] w-full bg-white dark:bg-[#020b00] flex items-center justify-center flex-1">
      <div className="w-8 h-8 border-2 border-[#d3da0c] border-t-transparent rounded-full animate-spin" />
    </div>
  );
};

/**
 * Preserves :id / :code parameters, query strings, and hash fragments when resolving alias paths.
 */
const RouteAliasRedirect = ({ toPrefix, paramName = 'id' }: { toPrefix: string; paramName?: string }) => {
  const params = useParams();
  const location = useLocation();
  const paramVal = params[paramName];
  const basePath = paramVal ? `${toPrefix}/${encodeURIComponent(paramVal)}` : toPrefix;
  return <Navigate to={`${basePath}${location.search}${location.hash}`} replace />;
};

const isNativeApp = () => isNativeMobileApp();

const shouldShowAppSplash = () => {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const splashParam = params.get('splash');
    if (splashParam === '1' || splashParam === 'true') return true;

    // Never trap WeChat / social in-app WebView visitors behind a splash screen
    const ua = navigator.userAgent || '';
    if (/MicroMessenger|Weibo|Instagram|FBAN|FBAV|QQ\/|BytedanceWebview|TikTok/i.test(ua)) {
      return false;
    }

    // Auto-dismiss splash immediately when landing on any shared deep link (/events/..., /invite/..., /ticket/...)
    if (window.location.pathname && window.location.pathname !== '/') {
      return false;
    }
  }
  return isNativeMobileApp() || isPWAInstalled();
};

// Root route handler:
// Onboarding is exclusively for native mobile apps (iOS & Android).
// Web, Mobile Web, and PWA land directly on Home with zero onboarding changes.
const RootEntry = () => {
  const { isAuthenticated } = useAuthStore();
  const isApp = isNativeApp();
  const hasCompletedOnboarding = localStorage.getItem(ONBOARDING_COMPLETED_KEY) === 'true';

  // First-time unauthenticated user on native iOS / Android App:
  if (isApp && !hasCompletedOnboarding && !isAuthenticated) {
    return <Navigate to="/onboarding" replace />;
  }

  // Web, Mobile Web, PWA, and returning App users browse Home directly
  return <Home />;
};

const OnboardingGuard = () => {
  // Strictly native iOS & Android apps ONLY — never expose on web or PWA
  if (!isNativeApp()) {
    return <Navigate to="/" replace />;
  }
  return <Onboarding />;
};

/**
 * Hard isolation boundary for authenticated Admin / Super Admin sessions:
 * Admins operate exclusively inside /admin/* and are immediately returned
 * to /admin if they hit any public website, settings, checkout, or consumer route.
 */
const AdminSessionIsolationGuard = () => {
  const { isAuthenticated, isAdmin } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isAuthenticated || !isAdmin()) return;
    const p = location.pathname;
    if (!p.startsWith('/admin') || p === '/admin/login') {
      navigate('/admin', { replace: true });
    }
  }, [isAuthenticated, isAdmin, location.pathname, navigate]);

  return null;
};

function App() {
  const { t } = useTranslation();
  const showSplashOnBoot = shouldShowAppSplash();
  const [isLoading, setIsLoading] = useState(() => {
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SKIP_SPLASH_ONCE_KEY) === '1') {
        sessionStorage.removeItem(SKIP_SPLASH_ONCE_KEY);
        return false;
      }
    } catch {
      // Ignore storage access errors in restricted contexts
    }
    return showSplashOnBoot;
  });
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [introScreen, setIntroScreen] = useState<{ enabled?: boolean; logo_url?: string; title?: string; tagline?: string } | null>(null);
  const initialize = useAuthStore((state) => state.initialize);
  const profile = useAuthStore((state) => state.profile);
  const initTheme = useThemeStore((state) => state.initTheme);
  const isDark = useThemeStore((state) => state.isDark);

  useEffect(() => {
    // Initialize theme system
    initTheme();

    // Capture UTM tracking parameters from URL
    captureUtmParams();

    // Initialize auth state
    initialize();

    // Fetch admin-configured intro/splash screen content (with 2s timeout guard)
    const introCtrl = new AbortController();
    const introTimeout = setTimeout(() => introCtrl.abort(), 2000);
    fetch(`${API_BASE_URL}/system/intro-screen`, { signal: introCtrl.signal })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        clearTimeout(introTimeout);
        setIntroScreen(sanitizeIntroSettings(data));
      })
      .catch(() => {
        clearTimeout(introTimeout);
        setIntroScreen({});
      });

    const checkMaintenance = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const statusCtrl = new AbortController();
      const statusTimeout = setTimeout(() => statusCtrl.abort(), 2000);
      fetch(`${API_BASE_URL}/system/status`, { signal: statusCtrl.signal })
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          clearTimeout(statusTimeout);
          setMaintenanceMode(!!(data && data.maintenance_mode));
        })
        .catch(() => {
          clearTimeout(statusTimeout);
          // Silent fail - don't block app if status endpoint is unreachable
        });
    };

    // Check maintenance mode immediately
    checkMaintenance();

    // Re-check when window regains focus (important for mobile)
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        checkMaintenance();
      }
    };

    // Re-check periodically (every 30s) to catch toggles while app is open
    const interval = setInterval(checkMaintenance, 30000);

    const handleDismissSplashEvent = () => setIsLoading(false);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', checkMaintenance);
    window.addEventListener('soundit:dismiss-splash', handleDismissSplashEvent);

    // Safety fallback timer for animated intro if onFinish does not fire
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 6000);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', checkMaintenance);
      window.removeEventListener('soundit:dismiss-splash', handleDismissSplashEvent);
    };
  }, [initialize]);

  // Skip the intro screen entirely when an admin has disabled it
  useEffect(() => {
    if (introScreen && introScreen.enabled === false) {
      setIsLoading(false);
    }
  }, [introScreen]);

  const isAdminUser = profile?.role_type === 'admin' || profile?.role_type === 'super_admin' || profile?.role === 'admin' || profile?.role === 'super_admin';
  const handleLoadingFinish = useCallback(() => setIsLoading(false), []);

  if (maintenanceMode && !isAdminUser) {
    return (
      <div className="min-h-dvh bg-white dark:bg-[#020b00] text-[#020b00] dark:text-white flex items-center justify-center px-4 transition-colors duration-200">
        <div className="text-center max-w-md">
          <div className="w-20 h-20 bg-[#d3da0c]/15 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-10 h-10 text-[#8a8f04] dark:text-[#d3da0c]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-[#020b00] dark:text-white mb-4">
            {t('system.underMaintenance', 'Under Maintenance')}
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mb-8">
            {t('system.maintenanceMessage', 'We are currently performing scheduled maintenance. Please check back soon.')}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-3 bg-[#d3da0c] text-black font-bold rounded-lg hover:bg-[#bbc10b] transition-colors"
          >
            {t('system.refreshPage', 'Refresh Page')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
    <MobileViewportManager />
    {/* App splash screen renders on native iOS/Android, installed PWA, or ?splash=1 preview while Router mounts */}
    {isLoading && showSplashOnBoot && (
      <LoadingScreen settings={introScreen} onFinish={handleLoadingFinish} />
    )}
    <Router>
      <DeepLinkHandler />
      <RouteDefaultsManager />
      <AdminSessionIsolationGuard />
      <NavigationScrollManager />
      <LiveNotificationBridge />
      <PayPalReturnHandler />
      <UploadProgressHUD />
      <NativeProductTour />
      <GlobalAudioPlayer />
      <Toaster
        position="top-center"
        icons={{
          success: <CheckCircle2 className="w-4 h-4 text-[#7a8000] dark:text-[#D4E600] shrink-0" />,
          error: <AlertCircle className="w-4 h-4 text-[#FF4D4F] shrink-0" />,
          info: <Info className="w-4 h-4 text-[#38BDF8] shrink-0" />,
        }}
        toastOptions={{
          style: isDark
            ? {
                background: 'rgba(13, 22, 13, 0.96)',
                color: '#FFFFFF',
                border: '1px solid rgba(212, 230, 0, 0.4)',
                borderRadius: '9999px',
                fontSize: '13.5px',
                fontWeight: 600,
                width: 'max-content',
                minWidth: '120px',
                maxWidth: 'calc(100vw - 32px)',
                padding: '10px 16px',
                boxShadow: '0 12px 32px rgba(0, 0, 0, 0.55)',
                zIndex: 9999,
              }
            : {
                background: 'rgba(255, 255, 255, 0.96)',
                color: '#060D06',
                border: '1px solid rgba(6, 13, 6, 0.14)',
                borderRadius: '9999px',
                fontSize: '13.5px',
                fontWeight: 600,
                width: 'max-content',
                minWidth: '120px',
                maxWidth: 'calc(100vw - 32px)',
                padding: '10px 16px',
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
                zIndex: 9999,
              },
        }}
      />
      <div className="min-h-dvh bg-[#F4F6F0] dark:bg-[#060D06] text-[#060D06] dark:text-white transition-colors duration-200 flex-1 flex flex-col">
      <Suspense fallback={<PageLoader />}>
      <Routes>
          {/* Onboarding Flow (Native Apps Only) */}
          <Route path="/onboarding" element={<OnboardingGuard />} />

          {/* Public & Simulator-Accessible Routes */}
          <Route element={<MainLayout />}>
            <Route path="/" element={<RootEntry />} />
            <Route path="/notifications" element={<Suspense fallback={<PageLoader />}><NotificationsPage /></Suspense>} />
            <Route path="/notifications/:id" element={<Suspense fallback={<PageLoader />}><NotificationDetailPage /></Suspense>} />
            <Route path="/points" element={<Suspense fallback={<PageLoader />}><PointsPage /></Suspense>} />
            <Route path="/get-verified" element={<Suspense fallback={<PageLoader />}><GetVerified /></Suspense>} />
            <Route path="/profile" element={<Suspense fallback={<PageLoader />}><Profile /></Suspense>} />
            <Route path="/profile/edit" element={<Suspense fallback={<PageLoader />}><EditProfile /></Suspense>} />
            <Route path="/profile/:id" element={<RouteAliasRedirect toPrefix="/profiles" />} />
            <Route path="/favorites" element={<Suspense fallback={<PageLoader />}><Favorites /></Suspense>} />
            <Route path="/settings" element={<Suspense fallback={<PageLoader />}><Settings /></Suspense>} />
            <Route path="/settings/notifications" element={<Suspense fallback={<PageLoader />}><NotificationSettings /></Suspense>} />
            <Route path="/settings/security" element={<Suspense fallback={<PageLoader />}><SecuritySettings /></Suspense>} />
            <Route path="/settings/language" element={<Suspense fallback={<PageLoader />}><LanguageSettings /></Suspense>} />
            <Route path="/settings/invite" element={<Suspense fallback={<PageLoader />}><InviteFriends /></Suspense>} />
            <Route path="/events" element={<Events />} />
            <Route path="/events/:id" element={<EventDetail />} />
            <Route path="/event" element={<RouteAliasRedirect toPrefix="/events" />} />
            <Route path="/event/:id" element={<RouteAliasRedirect toPrefix="/events" />} />
            <Route path="/artists" element={<Artists />} />
            <Route path="/artists/:id" element={<ArtistDetail />} />
            <Route path="/artist/:id" element={<RouteAliasRedirect toPrefix="/artists" />} />
            <Route path="/vendors" element={<Navigate to="/events" replace />} />
            <Route path="/vendors/:id" element={<Navigate to="/events" replace />} />
            <Route path="/marketplace" element={<Navigate to="/events" replace />} />
            <Route path="/profiles/:id" element={<PublicProfile />} />
            <Route path="/organizers/:id" element={<PublicProfile />} />
            <Route path="/organizer/:id" element={<RouteAliasRedirect toPrefix="/organizers" />} />
            <Route path="/business/:id" element={<PublicProfile />} />
            <Route path="/venues/:id" element={<PublicProfile />} />
            <Route path="/invite" element={<Suspense fallback={<PageLoader />}><InviteLanding /></Suspense>} />
            <Route path="/invite/:code" element={<Suspense fallback={<PageLoader />}><InviteLanding /></Suspense>} />
            <Route path="/city-guide" element={<CityGuide />} />
            <Route path="/discovery" element={<CityGuide />} />
            <Route path="/recaps" element={<Suspense fallback={<PageLoader />}><Recaps /></Suspense>} />
            <Route path="/food" element={<Navigate to="/discovery" replace />} />
            <Route path="/community" element={<Suspense fallback={<PageLoader />}><Recaps /></Suspense>} />
            <Route path="/reels" element={<Suspense fallback={<PageLoader />}><Recaps /></Suspense>} />
            <Route path="/about" element={<About />} />
            <Route path="/survey" element={<Suspense fallback={<PageLoader />}><Survey /></Suspense>} />
            <Route path="/2026-experience" element={<Suspense fallback={<PageLoader />}><Survey /></Suspense>} />
            <Route path="/download" element={<Download />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/press" element={<Suspense fallback={<PageLoader />}><Press /></Suspense>} />
            <Route path="/news/beatz-of-afrika-2026-shanghai-recap" element={<Suspense fallback={<PageLoader />}><BeatzOfAfrikaRecap /></Suspense>} />
            <Route path="/careers" element={<Suspense fallback={<PageLoader />}><Careers /></Suspense>} />
            <Route path="/help" element={<Suspense fallback={<PageLoader />}><Help /></Suspense>} />
            <Route path="/unsubscribe" element={<Suspense fallback={<PageLoader />}><Unsubscribe /></Suspense>} />
            <Route path="/terms" element={<Suspense fallback={<PageLoader />}><Terms /></Suspense>} />
            <Route path="/privacy" element={<Suspense fallback={<PageLoader />}><Privacy /></Suspense>} />
            <Route path="/refund-policy" element={<Suspense fallback={<PageLoader />}><RefundPolicy /></Suspense>} />
            <Route path="/user-agreement" element={<Suspense fallback={<PageLoader />}><UserAgreement /></Suspense>} />
            <Route path="/organizer-agreement" element={<Suspense fallback={<PageLoader />}><OrganizerAgreement /></Suspense>} />
            <Route path="/cross-border-consent" element={<Suspense fallback={<PageLoader />}><CrossBorderConsent /></Suspense>} />
            <Route path="/verification-policy" element={<Suspense fallback={<PageLoader />}><VerificationPolicy /></Suspense>} />
            <Route path="/cart" element={<Suspense fallback={<PageLoader />}><Cart /></Suspense>} />
            <Route path="/vendor-store/:vendorId" element={<Navigate to="/events" replace />} />
            <Route path="/checkout/vendor/:vendorId" element={<Navigate to="/events" replace />} />
            <Route path="/orders" element={<Suspense fallback={<PageLoader />}><MyOrders /></Suspense>} />
            <Route path="/orders/:orderId" element={<Suspense fallback={<PageLoader />}><OrderTracking /></Suspense>} />
            <Route path="/checkout/:eventId" element={<Suspense fallback={<PageLoader />}><Checkout /></Suspense>} />
            <Route path="/tickets" element={<Suspense fallback={<PageLoader />}><Tickets /></Suspense>} />
            <Route path="/tickets/receipt/:orderId" element={<Suspense fallback={<PageLoader />}><TicketReceipt /></Suspense>} />
            <Route path="/ticket" element={<RouteAliasRedirect toPrefix="/tickets" />} />
            <Route path="/ticket/:id" element={<Suspense fallback={<PageLoader />}><TicketDeepLink /></Suspense>} />
            {/* <Route path="/assistant" element={<Suspense fallback={<PageLoader />}><Assistant /></Suspense>} /> */}
          </Route>

          {/* Standalone Public Staff & Tool Routes (No platform login required) */}
          <Route path="/on-site-tools" element={<OnSiteTools />} />
          <Route path="/on-site-tools/guests" element={<CheckedInGuests />} />
          <Route path="/scan" element={<Scan />} />
          <Route path="/validate/:token" element={<Suspense fallback={<PageLoader />}><Validate /></Suspense>} />

          {/* Dedicated Hardened Admin Login Portal */}
          <Route path="/admin/login" element={<Suspense fallback={<PageLoader />}><AdminLogin /></Suspense>} />

          {/* Auth Routes */}
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/verify-otp" element={<Navigate to="/login" replace />} />
            <Route path="/verify-email" element={<EmailVerification />} />
          </Route>

          {/* Protected User Routes - Public Layout */}
          <Route element={<ProtectedRoute />}>
            <Route element={<MainLayout />}>
              <Route path="/dashboard" element={<Suspense fallback={<PageLoader />}><UserDashboard /></Suspense>} />
              <Route path="/dashboard/user" element={<Suspense fallback={<PageLoader />}><UserDashboard /></Suspense>} />
              <Route path="/table-bookings" element={<Suspense fallback={<PageLoader />}><TableBookings /></Suspense>} />
              <Route path="/followers" element={<Suspense fallback={<PageLoader />}><Followers /></Suspense>} />
              <Route path="/payment/success" element={<Suspense fallback={<PageLoader />}><PaymentSuccess /></Suspense>} />
            </Route>

            {/* Dashboard Routes - Auto-switch between Mobile and Desktop layouts */}

            {/* Business Routes */}
            <Route path="/dashboard/business" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><BusinessDashboard /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/create-event" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><CreateEvent /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/events" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><ManageEvents /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/events/:id/edit" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><EditEvent /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/events/:id/promoters" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><EventPromoters /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/promoters" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><BusinessPromoters /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/analytics" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><Analytics /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/staff" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><BusinessStaff /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/followers" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><BusinessFollowers /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/payouts" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><BusinessPayouts /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/profile" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><BusinessProfile /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/gallery" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><BusinessGallery /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/recaps" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><OrganizerRecaps /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/tables" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><BusinessTableReservations /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/ticket-orders" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><BusinessTicketOrders /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/finance" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><BusinessFinanceWorkspace /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/business/community" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><BusinessCommunity /></Suspense>
              </ResponsiveLayout>
            } />

            {/* Legacy Vendor Routes (disabled — entertainment-only platform) */}
            <Route path="/dashboard/vendor/*" element={<Navigate to="/" replace />} />
            <Route path="/dashboard/vendor" element={<Navigate to="/" replace />} />

            {/* Artist Routes */}
            <Route path="/dashboard/artist" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><ArtistDashboard /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/artist/bookings" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><ArtistBookings /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/artist/messages" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><ArtistMessages /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/artist/performances" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><ArtistPerformances /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/artist/analytics" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><ArtistAnalytics /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/artist/recaps" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><ArtistRecaps /></Suspense>
              </ResponsiveLayout>
            } />
            <Route path="/dashboard/artist/community" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><ArtistCommunity /></Suspense>
              </ResponsiveLayout>
            } />

            {/* Subscription Route */}
            <Route path="/subscriptions" element={
              <ResponsiveLayout>
                <Suspense fallback={<PageLoader />}><Subscriptions /></Suspense>
              </ResponsiveLayout>
            } />

            {/* Admin Routes */}
            <Route path="/admin" element={
              <ErrorBoundary>
                <AdminLayout>
                  <Suspense fallback={<PageLoader />}><AdminDashboard /></Suspense>
                </AdminLayout>
              </ErrorBoundary>
            } />
            <Route path="/admin/analytics" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><PlatformAnalytics /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/users" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><ManageUsers /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/artists" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><ManageArtists /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/vendors" element={<Navigate to="/admin/users" replace />} />
            <Route path="/admin/businesses" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><ManageBusinesses /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/events" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><AdminManageEvents /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/bookings" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><ManageBookings /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/financial" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><FinancialControl /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/withdrawals" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><WithdrawalRequests /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/reports" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><ReportsModeration /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/recaps" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><ManageRecaps /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/cms" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><CMSContent /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/intro-screen" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><IntroScreen /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/notifications" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><NotificationCenter /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/roles" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><RolePermissions /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/settings" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><SystemSettings /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/logs" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><SecurityLogs /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/api" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><APIIntegrations /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/ads" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><AdsManager /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/subscriptions" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><AdminSubscriptions /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/verification-center" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><VerificationCenter /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/community" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><CommunityMetrics /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/community/sections" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><ManageCommunitySections /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/community/posts" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><ManageCommunityPosts /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/community/comments" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><ManageCommunityComments /></Suspense>
              </AdminLayout>
            } />
            <Route path="/admin/survey" element={
              <AdminLayout>
                <Suspense fallback={<PageLoader />}><SurveyManager /></Suspense>
              </AdminLayout>
            } />

            {/* Legacy & alias redirects */}
            <Route path="/admin/dashboard" element={<Navigate to="/admin" replace />} />
            <Route path="/admin/finance" element={<Navigate to="/admin/financial" replace />} />
            <Route path="/admin/payments" element={<Navigate to="/admin/financial" replace />} />
          </Route>

          {/* Quick alias redirects */}
          <Route path="/finance" element={<Navigate to="/admin/financial" replace />} />
          <Route path="/financial" element={<Navigate to="/admin/financial" replace />} />

          {/* Fallback */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      </div>
      <SmartAppBanner />
      <SurveyPromptModal />
      <PullToRefreshManager />
      <CookieConsent />
    </Router>
    </ErrorBoundary>
  );
}

export default App;
