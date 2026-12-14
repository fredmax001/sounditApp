/**
 * Mobile Header - Consistent across Home, Discover, Events, Community, and Reels
 * Left: Sound It Logo + City/Date or Page Title
 * Right: Search + Notification Bell + Profile Avatar (opens full-height Profile Menu Drawer)
 */
import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '@/store/authStore';
import { lockBodyScroll } from '@/lib/scrollLock';
import {
  MapPin,
  User,
  Settings,
  LogOut,
  Ticket,
  Heart,
  LayoutDashboard,
  X,
  ScanLine,
  ChevronDown,
  ChevronRight,
  Search,
  Edit3,
  Calendar,
  FileText,
  PlaySquare,
  Coins,
  ShieldCheck,
  BadgeCheck,
  Headphones,
} from 'lucide-react';
import NotificationBell from '@/components/NotificationBell';
import { useStaffStore } from '@/store/staffStore';
import { toast } from 'sonner';
import { chinaCities } from '@/data/constants';
import { useHaptic } from '@/hooks/useHaptic';
import { useTranslation } from 'react-i18next';
import VerificationBadge from '@/components/VerificationBadge';
import { useThemeStore } from '@/store/themeStore';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';

const MobileHeader = ({ hideBar = false }: { hideBar?: boolean }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user, profile, session, selectedCity, setSelectedCity, logout } = useAuthStore();
  const { isDark } = useThemeStore();
  const [showDrawer, setShowDrawer] = useState(false);
  const [showCitySheet, setShowCitySheet] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isHidden, setIsHidden] = useState(false);
  const [scrollDepth, setScrollDepth] = useState(0);
  const [pointsBalance, setPointsBalance] = useState<number>((profile as any)?.points_balance || 0);
  const lastScrollY = useRef(0);
  const headerRef = useRef<HTMLElement>(null);
  const { trigger } = useHaptic();
  const { t } = useTranslation();

  const currentCity = chinaCities.find((c) => c.id === selectedCity) || chinaCities[0];
  const role = (profile?.role_type || profile?.role || 'user').toLowerCase();
  const isBusiness = role === 'business' || role === 'organizer';
  const isArtist = role === 'artist' || role === 'dj';
  const isAdmin = role === 'admin' || role === 'super_admin';
  const isVerified = Boolean(profile?.is_verified || (profile as any)?.verification_badge);

  const dashboardPath = isBusiness
    ? '/dashboard/business'
    : isArtist
    ? '/dashboard/artist'
    : isAdmin
    ? '/admin'
    : '/dashboard';

  const dashboardLabel = isArtist
    ? t('nav.artistStudio', 'DJ / Artist Studio')
    : isBusiness
    ? t('nav.businessWorkspace', 'Business Workspace')
    : isAdmin
    ? t('nav.adminPanel', 'Admin Panel')
    : t('nav.dashboard', 'Dashboard');

  const customOccupation =
    typeof (profile as any)?.profile_data?.occupation === 'string'
      ? (profile as any).profile_data.occupation.trim()
      : '';

  const roleSubtitle = isArtist
    ? t('nav.roleArtist', 'Artist / DJ')
    : isBusiness
    ? t('nav.roleBusiness', 'Event Organizer')
    : isAdmin
    ? t('nav.roleAdmin', 'Platform Administrator')
    : customOccupation || t('nav.roleMember', 'Community Member');

  // Today's date for header display
  const today = new Date();
  const dayStr = today.toLocaleDateString('en-US', { weekday: 'short' });
  const dateStr = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  // Always restore header visibility and close transient overlays on navigation
  useEffect(() => {
    setIsHidden(false);
    setScrollDepth(0);
    setShowDrawer(false);
    setShowCitySheet(false);
    setShowSearchModal(false);
    lastScrollY.current = 0;
  }, [location.pathname, location.search]);

  // Lock background scroll while any header drawer/modal/sheet is open
  useEffect(() => {
    if (!showDrawer && !showCitySheet && !showSearchModal) return;
    return lockBodyScroll();
  }, [showDrawer, showCitySheet, showSearchModal]);

  // Publish exact rendered header height & live sticky offset to CSS custom properties
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (hideBar) {
      root.style.setProperty('--mobile-header-height', '0px');
      root.style.setProperty('--mobile-header-offset', '0px');
      return;
    }

    const updateHeaderMetrics = () => {
      const h = headerRef.current ? Math.ceil(headerRef.current.getBoundingClientRect().height) : 60;
      root.style.setProperty('--mobile-header-height', `${h}px`);
      root.style.setProperty('--mobile-header-offset', isHidden ? '0px' : `${h}px`);
    };

    updateHeaderMetrics();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateHeaderMetrics) : null;
    if (ro && headerRef.current) {
      ro.observe(headerRef.current);
    }
    return () => {
      ro?.disconnect();
    };
  }, [hideBar, isHidden]);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY || document.documentElement.scrollTop || 0;
      setScrollDepth(currentScrollY);
      if (currentScrollY <= 16) {
        setIsHidden(false);
      } else if (currentScrollY > lastScrollY.current + 6 && currentScrollY > 80) {
        setIsHidden(true);
      } else if (currentScrollY < lastScrollY.current - 6) {
        setIsHidden(false);
      }
      lastScrollY.current = currentScrollY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Fetch live points balance when drawer opens or user authenticates
  useEffect(() => {
    if (isAuthenticated && session?.access_token) {
      fetch(`${API_BASE_URL}/points/me`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && typeof data.balance === 'number') {
            setPointsBalance(data.balance);
          }
        })
        .catch(() => {});
    }
  }, [isAuthenticated, session?.access_token, showDrawer]);

  useEffect(() => {
    const openMenuHandler = () => setShowDrawer(true);
    window.addEventListener('open-profile-drawer', openMenuHandler);
    const openCityHandler = () => setShowCitySheet(true);
    window.addEventListener('open-city-picker', openCityHandler);
    return () => {
      window.removeEventListener('open-profile-drawer', openMenuHandler);
      window.removeEventListener('open-city-picker', openCityHandler);
    };
  }, []);

  const handleLogout = () => {
    trigger('medium');
    logout();
    toast.success(t('nav.loggedOutSuccessfully') || 'Logged out successfully');
    navigate('/');
    setShowDrawer(false);
  };

  const handleCitySelect = (cityId: string) => {
    trigger('light');
    setSelectedCity(cityId);
    setShowCitySheet(false);
    toast.success(`${chinaCities.find((c) => c.id === cityId)?.name}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setShowSearchModal(false);
    if (q) {
      navigate(`/events?search=${encodeURIComponent(q)}`);
      setSearchQuery('');
    } else {
      navigate('/discovery');
    }
  };

  const { canScan, fetchMemberships } = useStaffStore();
  const isStaffScanner = canScan();

  useEffect(() => {
    if (isAuthenticated) {
      fetchMemberships();
    }
  }, [isAuthenticated, fetchMemberships]);

  // Determine contextual page title if on Discover / Events / Community
  const getPageTitle = () => {
    if (location.pathname === '/discovery') return 'Discover';
    if (location.pathname === '/events') return 'Events';
    if (location.pathname === '/recaps' || location.pathname === '/community') return 'Recaps';
    return null;
  };
  const pageTitle = getPageTitle();

  // Required Profile Menu Options (Section 3 of Specification)
  const profileMenuItems = isAuthenticated
    ? [
        {
          icon: User,
          label: t('nav.profile', 'My Profile'),
          onClick: () => navigate('/profile'),
        },
        {
          icon: Edit3,
          label: t('profile.editProfile', 'Edit Profile'),
          onClick: () => navigate('/profile/edit'),
        },
        {
          icon: Ticket,
          label: t('nav.myTickets', 'My Tickets'),
          onClick: () => navigate('/tickets'),
        },
        {
          icon: Heart,
          label: t('nav.favorites', 'Favorites'),
          onClick: () => navigate('/favorites'),
        },
        {
          icon: Calendar,
          label: t('nav.myEvents', 'My Events'),
          onClick: () => navigate(isBusiness ? '/dashboard/business/events' : '/events?my=true'),
        },
        {
          icon: FileText,
          label: t('nav.myPosts', 'My Posts'),
          onClick: () => navigate('/community?filter=my_posts'),
        },
        {
          icon: PlaySquare,
          label: t('nav.myReels', 'My Reels'),
          onClick: () => navigate('/reels?filter=my_reels'),
        },
        {
          icon: Coins,
          label: t('nav.points', 'Points'),
          badge: `${pointsBalance.toLocaleString()} pts`,
          onClick: () => navigate('/points'),
        },
        {
          icon: ShieldCheck,
          label: t('nav.getVerified', 'Get Verified'),
          badge: isVerified ? t('common.verified', 'Verified') : undefined,
          onClick: () => navigate('/get-verified'),
        },
        ...((isArtist || isBusiness || isAdmin)
          ? [
              {
                icon: LayoutDashboard,
                label: dashboardLabel,
                onClick: () => navigate(dashboardPath),
              },
            ]
          : []),
        ...(isStaffScanner
          ? [
              {
                icon: ScanLine,
                label: t('nav.ticketScanner', 'Ticket Scanner'),
                onClick: () => navigate('/scan'),
              },
            ]
          : []),
        {
          icon: Settings,
          label: t('nav.settings', 'Settings'),
          onClick: () => navigate('/settings'),
        },
      ]
    : [
        { icon: User, label: t('nav.signInOrRegister', 'Sign In / Register'), onClick: () => navigate('/login') },
        { icon: Settings, label: t('nav.settings', 'Settings'), onClick: () => navigate('/settings') },
      ];

  const headerOpacity = Math.min(scrollDepth / 80, 1);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const fullName =
    `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() ||
    profile?.username ||
    user?.email?.split('@')[0] ||
    'Sound It Member';
  const avatarInitials =
    fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'S';
  useEffect(() => {
    setAvatarImgFailed(false);
  }, [profile?.avatar_url]);
  const usernameHandle = profile?.username
    ? `@${profile.username.replace(/^@/, '')}`
    : `@${(profile?.first_name || user?.email?.split('@')[0] || 'soundit').toLowerCase().replace(/\s+/g, '')}_`;

  return (
    <>
      {!hideBar && (
      <motion.header
        ref={headerRef}
        initial={false}
        animate={{ y: isHidden ? '-100%' : 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="fixed top-0 left-0 right-0 z-40 safe-area-pt transition-colors"
        style={{
          background: isDark
            ? `rgba(6, 13, 6, ${0.88 + headerOpacity * 0.1})`
            : `rgba(244, 246, 240, ${0.92 + headerOpacity * 0.06})`,
          backdropFilter: 'blur(20px) saturate(160%)',
          WebkitBackdropFilter: 'blur(20px) saturate(160%)',
          borderBottom: isDark
            ? `1px solid rgba(212, 230, 0, ${0.08 + headerOpacity * 0.06})`
            : `1px solid rgba(6, 13, 6, ${0.08 + headerOpacity * 0.04})`,
        }}
      >
        <div className="flex items-center gap-2.5 px-4 py-2">
          {/* Left: Official Full Sound It Logo (as used on web layout) */}
          <Link to="/" className="flex items-center flex-shrink-0">
            <motion.img
              src={isDark ? '/logo-dark.png' : '/logo-light.png'}
              alt="SOUND IT"
              className="h-8 sm:h-9 w-auto object-contain"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              onError={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                if (!img.dataset.fallback) {
                  img.dataset.fallback = '1';
                  img.src = '/logo.png';
                }
              }}
            />
          </Link>

          {/* Right: Search icon (hidden on Home where inline bar lives), Notification bell, User profile avatar */}
          <div className="ml-auto flex items-center gap-2">
            {location.pathname !== '/' && location.pathname !== '/home' && (
              <button
                onClick={() => setShowSearchModal(true)}
                aria-label="Search"
                className="w-9 h-9 rounded-full bg-black/5 dark:bg-[#142014] border border-black/8 dark:border-[#D4E600]/[0.14] flex items-center justify-center text-[#020b00] dark:text-gray-200 hover:text-black dark:hover:text-white active:scale-90 transition-transform"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>
            )}

            {/* 2. Notification Bell (Full Page Navigation) */}
            <NotificationBell mobile />

            {/* 3. User Profile Avatar (Opens Full-Height Account Menu) */}
            <button
              onClick={() => {
                trigger('light');
                setShowDrawer(true);
              }}
              aria-label="Account Menu"
              className="relative shrink-0 rounded-full flex items-center justify-center overflow-hidden active:scale-90 transition-transform"
              style={{ width: '36px', height: '36px', minWidth: '36px', minHeight: '36px', maxWidth: '36px', maxHeight: '36px' }}
            >
              <div
                className="w-full h-full rounded-full border-[1.5px] border-[#060D06] dark:border-[#D4E600] p-[1.5px] bg-[#EBF0DC] dark:bg-[#142014] overflow-hidden flex items-center justify-center"
                style={{ width: '36px', height: '36px', boxSizing: 'border-box' }}
              >
                {profile?.avatar_url && !avatarImgFailed ? (
                  <img
                    src={profile.avatar_url}
                    alt={fullName}
                    width={32}
                    height={32}
                    className="rounded-full object-cover"
                    style={{
                      width: '32px',
                      height: '32px',
                      minWidth: '32px',
                      minHeight: '32px',
                      maxWidth: '32px',
                      maxHeight: '32px',
                      objectFit: 'cover',
                      borderRadius: '9999px',
                      display: 'block',
                      flexShrink: 0,
                    }}
                    onError={() => setAvatarImgFailed(true)}
                  />
                ) : (
                  <span className="w-full h-full rounded-full bg-[#EBF0DC] dark:bg-[#142014] text-[#060D06] dark:text-[#D4E600] text-xs font-extrabold flex items-center justify-center select-none">
                    {avatarInitials}
                  </span>
                )}
              </div>
            </button>
          </div>
        </div>
      </motion.header>
      )}

      {/* Quick Search Modal, Profile Drawer & City Picker — portaled to document.body */}
      {typeof document !== 'undefined' && createPortal(
      <>
      <AnimatePresence>
        {showSearchModal && (
          <motion.div
            data-modal-open="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-md p-4 safe-area-pt"
            onClick={() => setShowSearchModal(false)}
          >
            <motion.div
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -20, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#0a1408] border border-black/10 dark:border-white/15 rounded-2xl p-4 shadow-2xl mt-2"
            >
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-gray-500 dark:text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('events.searchPlaceholder', 'Search events, artists, venues, businesses...')}
                    className="w-full pl-10 pr-4 py-2.5 bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl text-sm text-[#020b00] dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:border-[#233818] dark:focus:border-[#d3da0c]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowSearchModal(false)}
                  className="p-2.5 text-gray-500 dark:text-gray-400 hover:text-black dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </form>
              <div className="mt-3 flex flex-wrap gap-2">
                {['Afrobeats', 'Amapiano', 'DJs', 'Venues', 'This Weekend'].map((tag) => (
                  <button
                    key={tag}
                    onClick={() => {
                      setShowSearchModal(false);
                      navigate(`/events?search=${encodeURIComponent(tag)}`);
                    }}
                    className="px-3 py-1 rounded-full bg-black/5 dark:bg-white/5 hover:bg-[#d3da0c]/20 border border-black/10 dark:border-[#D4E600]/[0.14] text-xs text-gray-700 dark:text-gray-300 hover:text-[#233818] dark:hover:text-[#d3da0c] transition-colors"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top-Right Profile Menu (Full-Height Account Menu Drawer matching reference UI) */}
      <AnimatePresence>
        {showDrawer && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[rgba(6,13,6,0.35)] dark:bg-black/75 backdrop-blur-sm z-[110]"
              onClick={() => setShowDrawer(false)}
            />
            <motion.div
              data-modal-open="true"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
              className="fixed right-0 top-0 bottom-0 w-[86vw] max-w-[21.25rem] bg-[#F4F6F0] dark:bg-[#0D160D] border-l border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] z-[120] safe-area-pt shadow-2xl text-[#060D06] dark:text-white flex flex-col"
            >
              <div className="flex flex-col h-full px-5 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
                {/* Close button at top right of card */}
                <div className="flex items-center justify-end">
                  <button
                    onClick={() => setShowDrawer(false)}
                    className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:text-black dark:hover:text-white transition-colors"
                    aria-label="Close profile menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* User Identity Header */}
                <div
                  onClick={() => {
                    setShowDrawer(false);
                    if (isAuthenticated) {
                      navigate('/profile');
                    } else {
                      navigate('/login');
                    }
                  }}
                  className="flex items-center gap-3.5 mt-1 mb-4 pb-4 border-b border-black/10 dark:border-[#D4E600]/[0.14] cursor-pointer group"
                >
                  <div
                    className="relative shrink-0 rounded-full overflow-hidden flex items-center justify-center"
                    style={{ width: '56px', height: '56px', minWidth: '56px', minHeight: '56px', maxWidth: '56px', maxHeight: '56px' }}
                  >
                    <div
                      className="rounded-full border-[1.5px] border-[#060D06] dark:border-[#D4E600] p-[2px] bg-[#EBF0DC] dark:bg-[#142014] overflow-hidden flex items-center justify-center"
                      style={{ width: '56px', height: '56px', minWidth: '56px', minHeight: '56px', maxWidth: '56px', maxHeight: '56px', boxSizing: 'border-box' }}
                    >
                      {profile?.avatar_url && !avatarImgFailed ? (
                        <img
                          src={profile.avatar_url}
                          alt={fullName}
                          width={52}
                          height={52}
                          className="rounded-full object-cover"
                          style={{
                            width: '52px',
                            height: '52px',
                            minWidth: '52px',
                            minHeight: '52px',
                            maxWidth: '52px',
                            maxHeight: '52px',
                            objectFit: 'cover',
                            borderRadius: '9999px',
                            display: 'block',
                            flexShrink: 0,
                          }}
                          onError={() => setAvatarImgFailed(true)}
                        />
                      ) : (
                        <span className="w-full h-full rounded-full bg-[#EBF0DC] dark:bg-[#142014] text-[#060D06] dark:text-[#D4E600] text-lg font-extrabold flex items-center justify-center select-none">
                          {avatarInitials}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-[#060D06] dark:text-white font-bold text-base truncate group-hover:text-[#233818] dark:group-hover:text-[#D4E600] transition-colors">
                        {isAuthenticated ? fullName : t('nav.guestUser', 'Guest User')}
                      </p>
                      {isAuthenticated && isVerified && (
                        <VerificationBadge size="sm" className="shrink-0" />
                      )}
                    </div>
                    <p className="text-[#4A554A] dark:text-[#9AA89A] text-xs truncate mt-0.5">
                      {isAuthenticated ? usernameHandle : t('nav.tapToSignIn', 'Tap to sign in or create account')}
                    </p>
                    {isAuthenticated && (
                      <div className="flex items-center gap-1.5 mt-1 text-[0.6875rem] text-[#233818] dark:text-[#D4DDD4] font-medium">
                        <span>{roleSubtitle}</span>
                        <Headphones className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600]" />
                      </div>
                    )}
                  </div>
                </div>

                {/* Menu Items List */}
                <div className="flex-1 overflow-y-auto -mx-2 px-2 divide-y divide-[rgba(6,13,6,0.08)] dark:divide-[#D4E600]/[0.10]">
                  {profileMenuItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        onClick={() => {
                          trigger('light');
                          item.onClick();
                          setShowDrawer(false);
                        }}
                        className="w-full flex items-center justify-between py-3 px-2.5 rounded-xl hover:bg-[#EBF0DC] active:bg-[#EBF0DC] dark:hover:bg-[#142014] transition-colors group text-left"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <Icon className="w-[18px] h-[18px] text-[#233818] dark:text-[#D4E600] shrink-0" />
                          <span className="text-sm font-medium text-[#060D06] dark:text-[#D4DDD4] group-hover:font-bold group-hover:text-[#060D06] dark:group-hover:text-white truncate">
                            {item.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {(item as any).badge && (
                            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#EBF0DC] dark:bg-[#142014] text-[#233818] dark:text-[#D4E600]">
                              {(item as any).badge}
                            </span>
                          )}
                          <ChevronRight className="w-4 h-4 text-[#4A554A] dark:text-[#9AA89A] group-hover:text-[#233818] dark:group-hover:text-white" />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Log Out Footer (Always visible in Profile Menu) */}
                <div className="pt-3 mt-2 border-t border-black/10 dark:border-[#D4E600]/[0.14] space-y-2">
                  {!isAuthenticated && (
                    <button
                      onClick={() => {
                        setShowDrawer(false);
                        navigate('/login');
                      }}
                      className="w-full flex items-center justify-center py-2.5 px-3 rounded-xl bg-[#d3da0c] text-black text-xs font-extrabold transition-opacity hover:opacity-90"
                    >
                      {t('nav.signInSwitchAccount', 'Sign In / Switch Account')}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      if (isAuthenticated) {
                        handleLogout();
                      } else {
                        setShowDrawer(false);
                        navigate('/login');
                      }
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/15 text-red-600 dark:text-red-400 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <LogOut className="w-4 h-4" />
                      <span className="text-sm font-semibold">{t('nav.logout') || 'Log Out'}</span>
                    </div>
                    <ChevronRight className="w-4 h-4 opacity-60" />
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* City Picker Bottom Sheet */}
      <AnimatePresence>
        {showCitySheet && (
          <div className="bottom-sheet" data-modal-open="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="bottom-sheet-backdrop"
              onClick={() => setShowCitySheet(false)}
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="bottom-sheet-content bg-white dark:bg-[#111111] text-[#020b00] dark:text-white border-t border-black/8 dark:border-[#D4E600]/[0.14]"
            >
              <div className="bottom-sheet-handle bg-black/20 dark:bg-white/20" />
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[#020b00] dark:text-white font-semibold">
                  {t('nav.selectCity') || 'Select City'}
                </h3>
                <button
                  onClick={() => setShowCitySheet(false)}
                  className="p-2 text-gray-500 hover:text-black dark:text-gray-400 dark:hover:text-white touch-feedback"
                  aria-label="Close city picker"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 max-h-[50dvh] overflow-y-auto pb-4">
                {chinaCities.map((city) => (
                  <button
                    key={city.id}
                    onClick={() => handleCitySelect(city.id)}
                    className={`px-3 py-3 rounded-xl text-sm font-medium whitespace-nowrap truncate transition-colors touch-feedback ${
                      selectedCity === city.id
                        ? 'bg-[#d3da0c] text-black font-semibold'
                        : 'bg-black/5 dark:bg-white/5 border border-black/5 dark:border-[#D4E600]/[0.14] text-gray-700 dark:text-gray-300 hover:bg-black/10 dark:hover:bg-white/10'
                    }`}
                  >
                    {city.id === 'all' ? t('events.allCities', 'All Cities') : city.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </>,
      document.body
      )}
    </>
  );
};

export default MobileHeader;
