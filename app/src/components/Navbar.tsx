import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '@/store/authStore';
import { useTranslation } from 'react-i18next';
import { changeAppLanguage } from '@/i18n';
import {
  Menu,
  X,
  User,
  Ticket,
  Heart,
  Settings,
  LogOut,
  ChevronDown,
  MapPin,
  Calendar,
  Users,
  Info,
  Mail,
  Utensils,
  Store,
  ShieldCheck,
  ShoppingCart,
  LayoutDashboard,
  Globe,
  MessageCircle,
  ScanLine,
  PlaySquare,
} from 'lucide-react';
import NotificationBell from '@/components/NotificationBell';
import { useStaffStore } from '@/store/staffStore';
import { useCartStore } from '@/store/cartStore';
import { useThemeStore } from '@/store/themeStore';
import { toast } from 'sonner';
import { chinaCities } from '@/data/constants';
import VerificationBadge from '@/components/VerificationBadge';
import { Sun, Moon } from 'lucide-react';

const Navbar = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile, isAuthenticated, logout, selectedCity, setSelectedCity } = useAuthStore();
  const { getTotalItems } = useCartStore();
  const { canScan, fetchMemberships } = useStaffStore();
  const { isDark, toggleTheme } = useThemeStore();
  const isStaffScanner = canScan();

  useEffect(() => {
    if (isAuthenticated) {
      fetchMemberships();
    }
  }, [isAuthenticated, fetchMemberships]);

  const cartItemsCount = getTotalItems();

  const currentCity = chinaCities.find(c => c.id === selectedCity) || chinaCities[0];

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on route change
  const prevPathname = useRef(location.pathname);
  useEffect(() => {
    if (prevPathname.current !== location.pathname) {
      prevPathname.current = location.pathname;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsMobileMenuOpen(false);
      setIsUserMenuOpen(false);
    }
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    toast.success(t('nav.loggedOutSuccessfully') || 'Logged out successfully');
    navigate('/');
  };

  const { t, i18n } = useTranslation();

  const changeLanguage = (lng: string) => {
    void changeAppLanguage(lng);
  };

  const navLinks = [
    { path: '/events', label: t('nav.events'), icon: Calendar },
    { path: '/discovery', label: t('nav.discovery') || 'Discovery', icon: Users },
    { path: '/recaps', label: t('nav.recaps', 'Recaps'), icon: PlaySquare },
    { path: '/about', label: t('nav.about'), icon: Info },
    { path: '/contact', label: t('nav.contact'), icon: Mail },
  ];

  const isActive = (path: string) => {
    if (path === '/recaps') {
      return (
        location.pathname.startsWith('/recaps') ||
        location.pathname.startsWith('/reels') ||
        location.pathname.startsWith('/community')
      );
    }
    return location.pathname.startsWith(path);
  };

  return (
    <>
      <motion.nav
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.5 }}
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${isScrolled || !isDark
          ? 'bg-white/95 dark:bg-[#060D06]/95 backdrop-blur-xl border-b border-black/8 dark:border-[#D4E600]/[0.14] shadow-xs'
          : 'bg-transparent'
          }`}
      >
        <div className="w-full">
          <div className="flex items-center justify-between h-16 lg:h-20 px-4 sm:px-6 lg:px-8 2xl:px-12">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2">
              <img
                src={isDark ? "/logo-dark.png" : "/logo-light.png"}
                alt="SOUND IT"
                className="h-8 lg:h-10 w-auto object-contain"
              />
            </Link>

            {/* Desktop Navigation */}
            <div className="hidden lg:flex items-center gap-8">
              {navLinks.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`relative text-sm font-medium transition-colors ${isActive(link.path)
                    ? 'text-[#233818] dark:text-[#d3da0c]'
                    : 'text-[#020b00]/80 hover:text-[#020b00] dark:text-gray-300 dark:hover:text-white'
                    }`}
                >
                  {link.label}
                  {isActive(link.path) && (
                    <motion.div
                      layoutId="navbarIndicator"
                      className="absolute -bottom-1 left-0 right-0 h-0.5 bg-[#d3da0c]"
                      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                    />
                  )}
                </Link>
              ))}
            </div>

            {/* Right Section */}
            <div className="flex items-center gap-4">
              {/* City Selector */}
              <div className="hidden md:block relative group">
                <button className="flex items-center gap-2 text-sm font-medium whitespace-nowrap text-gray-700 hover:text-black dark:text-gray-300 dark:hover:text-white transition-colors">
                  <MapPin className="w-4 h-4 shrink-0 text-[#020B00] dark:text-[#d3da0c]" />
                  <span className="whitespace-nowrap">{currentCity.id === 'all' ? t('events.allCities', 'All Cities') : currentCity.name}</span>
                  <ChevronDown className="w-3 h-3 shrink-0" />
                </button>

                {/* City Dropdown */}
                <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-[#0D160D] border border-black/8 dark:border-[#D4E600]/[0.14] rounded-xl overflow-hidden shadow-2xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 transform origin-top-right z-50">
                  <div className="p-2 max-h-80 overflow-y-auto">
                    {chinaCities.map((city) => (
                      <button
                        key={city.id}
                        onClick={() => setSelectedCity(city.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${selectedCity === city.id
                          ? 'bg-[#d3da0c]/15 text-[#020B00] dark:text-[#d3da0c] font-medium'
                          : 'text-gray-700 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/5 hover:text-black dark:hover:text-white'
                          }`}
                      >
                        <span className="text-sm whitespace-nowrap">{city.id === 'all' ? t('events.allCities', 'All Cities') : city.name}</span>
                        {selectedCity === city.id && <div className="w-1.5 h-1.5 rounded-full bg-[#d3da0c] ml-auto" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Cart Button - Only show for authenticated users */}
              {isAuthenticated && (
                <Link
                  to="/cart"
                  className="relative p-2 text-gray-700 dark:text-gray-300 hover:text-[#d3da0c] transition-colors"
                >
                  <ShoppingCart className="w-6 h-6" />
                  {cartItemsCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 bg-[#d3da0c] text-black text-[0.625rem] font-bold rounded-full flex items-center justify-center border-2 border-white dark:border-[#0D160D]">
                      {cartItemsCount}
                    </span>
                  )}
                </Link>
              )}

              {/* Notifications */}
              {isAuthenticated && <NotificationBell />}

              {/* Language Selector */}
              <div className="hidden md:block relative group">
                <button className="flex items-center gap-1 p-2 text-[#020b00] dark:text-gray-300 hover:text-[#d3da0c] transition-colors" aria-label="Language selector">
                  <Globe className="w-5 h-5" />
                  <span className="text-xs font-medium uppercase">{i18n.language?.split('-')[0] || 'en'}</span>
                </button>

                {/* Language Dropdown */}
                <div className="absolute right-0 mt-2 w-40 bg-white dark:bg-[#0D160D] border border-black/8 dark:border-[#D4E600]/[0.14] rounded-xl overflow-hidden shadow-2xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 transform origin-top-right z-50">
                  <div className="p-2">
                    {[
                      { code: 'en', label: 'English' },
                      { code: 'fr', label: 'Français' },
                      { code: 'zh', label: '中文' },
                    ].map((lang) => (
                      <button
                        key={lang.code}
                        onClick={() => changeLanguage(lang.code)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-colors ${i18n.language?.startsWith(lang.code)
                          ? 'bg-[#d3da0c]/15 text-[#020b00] dark:text-[#d3da0c] font-medium'
                          : 'text-[#020b00]/80 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#020b00] dark:hover:text-white'
                          }`}
                      >
                        <span className="text-sm">{lang.label}</span>
                        {i18n.language?.startsWith(lang.code) && (
                          <div className="w-1.5 h-1.5 rounded-full bg-[#d3da0c]" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Theme Toggle Button */}
              <button
                type="button"
                onClick={toggleTheme}
                className="p-2 text-[#020b00] dark:text-gray-300 hover:text-[#d3da0c] dark:hover:text-[#d3da0c] transition-colors rounded-lg"
                aria-label={`Toggle theme (currently ${isDark ? 'Dark' : 'Light'})`}
                title={`Theme: ${isDark ? 'Dark' : 'Light'} (click to toggle)`}
              >
                {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </button>

              {/* Auth Buttons */}
              {isAuthenticated ? (
                <div className="relative">
                  <button
                    onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                    className="flex items-center gap-2 text-[#020b00] dark:text-gray-300 hover:text-black dark:hover:text-white transition-colors"
                  >
                    <div className="w-8 h-8 rounded-full bg-[#EBF0DC] dark:bg-[#142014] flex items-center justify-center overflow-hidden border-[1.5px] border-[#060D06] dark:border-[#D4E600]">
                      {profile?.avatar_url ? (
                        <img
                          src={profile.avatar_url}
                          alt={`${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || t('nav.user') || 'User'}
                          className="w-full h-full object-cover"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        />
                      ) : (
                        <span className="text-[11px] font-extrabold text-[#060D06] dark:text-[#D4E600]">
                          {(profile?.first_name || profile?.username || 'S').slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <span className="hidden sm:block text-sm font-medium">{profile?.first_name || t('nav.user') || 'User'}</span>
                    <ChevronDown className={`w-4 h-4 transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {/* User Dropdown */}
                  <AnimatePresence>
                    {isUserMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 10 }}
                        className="absolute right-0 mt-2 w-56 bg-white dark:bg-[#0D160D] border border-black/8 dark:border-[#D4E600]/[0.14] rounded-xl overflow-hidden shadow-2xl z-50 text-[#020b00] dark:text-white"
                      >
                        <div className="p-4 border-b border-black/8 dark:border-[#D4E600]/[0.14]">
                          <div className="flex items-center gap-2">
                            <p className="text-[#020b00] dark:text-white font-medium">{`${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || t('nav.user', 'User')}</p>
                            {(profile?.verification_badge || user?.verification_badge || profile?.is_verified || (user as any)?.is_verified) && (
                              <VerificationBadge size="sm" />
                            )}
                          </div>
                          <p className="text-gray-500 dark:text-[#9AA89A] text-sm">{user?.email}</p>
                          {profile?.role_type === 'business' && (
                            <span className="inline-block mt-2 px-2 py-0.5 bg-[#d3da0c]/20 text-[#233818] dark:text-[#d3da0c] text-xs rounded font-medium">
                              {t('nav.business') || 'Business'}
                            </span>
                          )}
                        </div>

                        <div className="p-2">
                          <Link
                            to="/profile"
                            className="flex items-center gap-3 px-3 py-2 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/5 hover:text-black dark:hover:text-white transition-colors"
                          >
                            <User className="w-4 h-4 text-[#020B00] dark:text-[#d3da0c]" />
                            <span className="text-sm">{t('nav.profile')}</span>
                          </Link>
                          <Link
                            to="/tickets"
                            className="flex items-center gap-3 px-3 py-2 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/5 hover:text-black dark:hover:text-white transition-colors"
                          >
                            <Ticket className="w-4 h-4 text-[#020B00] dark:text-[#d3da0c]" />
                            <span className="text-sm">{t('nav.myTickets') || 'My Tickets'}</span>
                          </Link>
                          <Link
                            to="/favorites"
                            className="flex items-center gap-3 px-3 py-2 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/5 hover:text-black dark:hover:text-white transition-colors"
                          >
                            <Heart className="w-4 h-4 text-[#020B00] dark:text-[#d3da0c]" />
                            <span className="text-sm">{t('nav.favorites')}</span>
                          </Link>
                          <Link
                            to="/settings"
                            className="flex items-center gap-3 px-3 py-2 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/5 hover:text-black dark:hover:text-white transition-colors"
                          >
                            <Settings className="w-4 h-4 text-[#020B00] dark:text-[#d3da0c]" />
                            <span className="text-sm">{t('nav.settings')}</span>
                          </Link>

                          <Link
                            to="/dashboard"
                            className="flex items-center gap-3 px-3 py-2 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/5 hover:text-black dark:hover:text-white transition-colors"
                          >
                            <LayoutDashboard className="w-4 h-4 text-[#020B00] dark:text-[#d3da0c]" />
                            <span className="text-sm">{t('nav.dashboard')}</span>
                          </Link>

                          {profile?.role_type === 'business' && (
                            <Link
                              to="/dashboard/business"
                              className="flex items-center gap-3 px-3 py-2 rounded-lg text-[#020B00] dark:text-[#d3da0c] hover:bg-[#d3da0c]/15 transition-colors font-medium"
                            >
                              <User className="w-4 h-4" />
                              <span className="text-sm">{t('nav.businessDashboard') || 'Business Dashboard'}</span>
                            </Link>
                          )}

                          {isStaffScanner && (
                            <Link
                              to="/scan"
                              className="flex items-center gap-3 px-3 py-2 rounded-lg text-[#020B00] dark:text-[#d3da0c] hover:bg-[#d3da0c]/15 transition-colors font-medium"
                            >
                              <ScanLine className="w-4 h-4" />
                              <span className="text-sm">{t('nav.scan') || 'Scan Tickets'}</span>
                            </Link>
                          )}

                          {profile?.role_type === 'admin' && (
                            <Link
                              to="/admin/dashboard"
                              className="flex items-center gap-3 px-3 py-2 rounded-lg text-[#020B00] dark:text-[#d3da0c] hover:bg-[#d3da0c]/15 transition-colors font-medium"
                            >
                              <ShieldCheck className="w-4 h-4" />
                              <span className="text-sm">{t('nav.adminDashboard') || 'Admin Dashboard'}</span>
                            </Link>
                          )}
                        </div>

                        <div className="p-2 border-t border-black/8 dark:border-[#D4E600]/[0.14]">
                          <button
                            onClick={handleLogout}
                            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-red-500 dark:text-red-400 hover:bg-red-500/10 transition-colors"
                          >
                            <LogOut className="w-4 h-4" />
                            <span className="text-sm">{t('nav.logout')}</span>
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-3">
                  <Link
                    to="/login"
                    className="text-[#020B00] dark:text-gray-300 hover:text-black dark:hover:text-white transition-colors text-sm font-medium"
                  >
                    {t('nav.signIn') || 'Sign In'}
                  </Link>
                  <Link
                    to="/register"
                    className="px-4 py-2 bg-[#020B00] text-[#d3da0c] hover:bg-[#020B00]/90 dark:bg-[#d3da0c] dark:text-[#060D06] dark:hover:bg-[#bbc10b] font-medium rounded-lg transition-colors text-sm shadow-xs"
                  >
                    {t('nav.getStarted') || 'Get Started'}
                  </Link>
                </div>
              )}

              {/* Mobile Menu Button */}
              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="lg:hidden p-2 text-[#020B00] dark:text-gray-300 hover:text-black dark:hover:text-white transition-colors"
              >
                {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>
      </motion.nav>

      {/* Mobile Menu */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, x: '100%' }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed inset-0 z-40 lg:hidden"
          >
            {/* Backdrop */}
            <div
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              onClick={() => setIsMobileMenuOpen(false)}
            />

            {/* Menu Panel */}
            <motion.div
              className="absolute right-0 top-0 bottom-0 w-80 bg-white dark:bg-[#0D160D] border-l border-black/8 dark:border-[#D4E600]/[0.14] text-[#020B00] dark:text-white"
            >
              <div className="p-6 pt-20">
                {/* Mobile Nav Links */}
                <div className="space-y-2">
                  {navLinks.map((link, index) => {
                    const Icon = link.icon;
                    return (
                      <motion.div
                        key={link.path}
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.1 }}
                      >
                        <Link
                          to={link.path}
                          className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${isActive(link.path)
                            ? 'bg-[#d3da0c]/15 text-[#020B00] dark:text-[#d3da0c] font-medium'
                            : 'text-gray-700 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/5 hover:text-black dark:hover:text-white'
                            }`}
                        >
                          <Icon className="w-5 h-5 text-[#020B00] dark:text-[#d3da0c]" />
                          <span className="font-medium">{link.label}</span>
                        </Link>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Mobile Auth */}
                {!isAuthenticated && (
                  <div className="mt-6 pt-6 border-t border-black/8 dark:border-[#D4E600]/[0.14] space-y-3">
                    <Link
                      to="/login"
                      className="block w-full px-4 py-3 text-center text-gray-700 dark:text-gray-300 hover:text-black dark:hover:text-white transition-colors"
                    >
                      {t('nav.signIn') || 'Sign In'}
                    </Link>
                    <Link
                      to="/register"
                      className="block w-full px-4 py-3 bg-[#020B00] text-[#d3da0c] hover:bg-[#020B00]/90 dark:bg-[#d3da0c] dark:text-[#060D06] font-medium rounded-lg text-center hover:bg-[#bbc10b] transition-colors"
                    >
                      {t('nav.getStarted') || 'Get Started'}
                    </Link>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default Navbar;
