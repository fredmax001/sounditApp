import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  QrCode,
  ClipboardList,
  LogOut,
  Calendar,
  MapPin,
  ScanLine,
  Loader2,
  AlertCircle,
  CheckCircle,
  Users,
  Ticket,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useStaffAuthStore } from '@/store/staffAuthStore';
import { PageContainer } from '@/components/ui/PageContainer';

export default function OnSiteTools() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { token, staff, event, permissions, isLoading, error, login, logout, canScan, canViewCheckedIn } = useStaffAuthStore();

  const [eventUrl, setEventUrl] = useState('');
  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const isLoggedIn = !!token && !!staff && !!event;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventUrl.trim() || !emailOrPhone.trim() || !password.trim()) {
      toast.error(t('onSite.fillAllFields', 'Please fill in all fields'));
      return;
    }
    const success = await login(eventUrl.trim(), emailOrPhone.trim(), password.trim());
    if (success) {
      toast.success(t('onSite.welcomeUser', 'Welcome, {{name}}!', { name: useStaffAuthStore.getState().staff?.full_name || '' }));
    } else {
      toast.error(useStaffAuthStore.getState().error || t('onSite.loginFailed', 'Login failed'));
    }
  };

  const handleLogout = () => {
    logout();
    toast.info(t('onSite.loggedOut', 'Logged out'));
  };

  // Login Screen
  if (!isLoggedIn) {
    return (
      <PageContainer className="flex items-center justify-center px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md"
        >
          {/* Logo */}
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-[#d3da0c] rounded-2xl flex items-center justify-center mx-auto mb-4">
              <ScanLine className="w-8 h-8 text-black" />
            </div>
            <h1 className="text-2xl font-bold text-[#020b00] dark:text-white">{t('onSite.title', 'On Site Tools')}</h1>
            <p className="text-gray-600 dark:text-gray-400 text-sm mt-1">{t('onSite.subtitle', 'Staff login for event management')}</p>
          </div>

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-gray-600 dark:text-gray-400 text-sm mb-2">{t('onSite.eventLinkLabel', 'Event Link or ID')}</label>
              <input
                type="text"
                value={eventUrl}
                onChange={(e) => setEventUrl(e.target.value)}
                placeholder={t('onSite.eventLinkPlaceholder', 'https://sounditent.com/events/10 or Event ID 10')}
                className="w-full px-4 py-3 bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl text-[#020b00] dark:text-white placeholder-gray-500 focus:border-[#d3da0c] focus:outline-none transition-colors"
                required
              />
              <p className="text-gray-500 dark:text-gray-600 text-xs mt-1">{t('onSite.eventLinkHint', 'Paste event URL or enter Event ID (e.g. 10)')}</p>
            </div>

            <div>
              <label className="block text-gray-600 dark:text-gray-400 text-sm mb-2">{t('onSite.emailOrPhoneLabel', 'Email or Phone')}</label>
              <input
                type="text"
                value={emailOrPhone}
                onChange={(e) => setEmailOrPhone(e.target.value)}
                placeholder={t('onSite.emailOrPhonePlaceholder', 'staff@example.com or +86...')}
                className="w-full px-4 py-3 bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl text-[#020b00] dark:text-white placeholder-gray-500 focus:border-[#d3da0c] focus:outline-none transition-colors"
                required
              />
            </div>

            <div>
              <label className="block text-gray-600 dark:text-gray-400 text-sm mb-2">{t('onSite.passwordLabel', 'Password')}</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('onSite.passwordPlaceholder', 'Password set by your admin')}
                  className="w-full px-4 py-3 bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl text-[#020b00] dark:text-white placeholder-gray-500 focus:border-[#d3da0c] focus:outline-none transition-colors"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm"
                >
                  {showPassword ? t('onSite.hide', 'Hide') : t('onSite.show', 'Show')}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-red-600 dark:text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-4 py-3">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-[#d3da0c] text-black rounded-xl font-bold hover:bg-[#c2c80b] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  {t('onSite.loggingIn', 'Logging in...')}
                </>
              ) : (
                t('onSite.accessEventTools', 'Access Event Tools')
              )}
            </button>
          </form>

          <p className="text-center text-gray-500 dark:text-gray-600 text-xs mt-6">
            {t('onSite.noAccessHint', "Don't have access? Contact your event admin to create a staff account.")}
          </p>
        </motion.div>
      </PageContainer>
    );
  }

  // Dashboard Screen
  return (
    <PageContainer className="bg-neutral-50 dark:bg-[#020b00]">
      {/* Header */}
      <div className="bg-white dark:bg-[#111111] border-b border-black/10 dark:border-white/5 px-4 py-4">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-[#020b00] dark:text-white font-bold text-lg">{t('onSite.title', 'On Site Tools')}</h1>
            <p className="text-gray-500 text-xs">{staff?.full_name} • {staff?.role}</p>
          </div>
          <button
            onClick={handleLogout}
            className="p-2 text-gray-600 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition-colors"
            title={t('onSite.logoutTitle', 'Logout')}
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
        {/* Event Card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white dark:bg-[#111111] rounded-2xl border border-black/10 dark:border-white/5 shadow-sm dark:shadow-none overflow-hidden"
        >
          {event?.flyer_image && (
            <div className="h-32 bg-cover bg-center" style={{ backgroundImage: `url(${event.flyer_image})` }} />
          )}
          <div className="p-4">
            <h2 className="text-[#020b00] dark:text-white font-bold text-lg">{event?.title}</h2>
            <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-gray-600 dark:text-gray-400">
              {event?.start_date && (
                <span className="flex items-center gap-1">
                  <Calendar className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
                  {new Date(event.start_date).toLocaleDateString(i18n.language || undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
              {event?.venue && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
                  {event.venue}
                </span>
              )}
              {event?.city && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
                  {event.city}
                </span>
              )}
            </div>
          </div>
        </motion.div>

        {/* Tools Grid */}
        <div className="grid grid-cols-1 gap-4">
          <AnimatePresence>
            {canScan() && (
              <motion.button
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => navigate('/scan')}
                className="flex items-center gap-4 p-5 bg-white dark:bg-[#111111] border border-black/10 dark:border-white/5 shadow-sm dark:shadow-none rounded-2xl hover:border-[#233818]/40 dark:hover:border-[#233818]/25 dark:border-[#D4E600]/30 transition-colors text-left group"
              >
                <div className="w-14 h-14 rounded-xl bg-[#d3da0c]/15 dark:bg-[#d3da0c]/10 flex items-center justify-center group-hover:bg-[#d3da0c]/25 dark:group-hover:bg-[#d3da0c]/20 transition-colors">
                  <QrCode className="w-7 h-7 text-[#233818] dark:text-[#d3da0c]" />
                </div>
                <div className="flex-1">
                  <h3 className="text-[#020b00] dark:text-white font-bold text-lg">{t('onSite.qrScanner', 'QR Scanner')}</h3>
                  <p className="text-gray-600 dark:text-gray-400 text-sm">{t('onSite.qrScannerDesc', 'Scan and validate guest tickets')}</p>
                </div>
                <ScanLine className="w-6 h-6 text-gray-500 dark:text-gray-600 group-hover:text-[#233818] dark:group-hover:text-[#d3da0c] transition-colors" />
              </motion.button>
            )}

            {canViewCheckedIn() && (
              <motion.button
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => navigate(`/on-site-tools/guests?event=${event?.id}`)}
                className="flex items-center gap-4 p-5 bg-white dark:bg-[#111111] border border-black/10 dark:border-white/5 shadow-sm dark:shadow-none rounded-2xl hover:border-[#233818]/40 dark:hover:border-[#233818]/25 dark:border-[#D4E600]/30 transition-colors text-left group"
              >
                <div className="w-14 h-14 rounded-xl bg-blue-500/10 flex items-center justify-center group-hover:bg-blue-500/20 transition-colors">
                  <ClipboardList className="w-7 h-7 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="flex-1">
                  <h3 className="text-[#020b00] dark:text-white font-bold text-lg">{t('onSite.checkedInGuests', 'Checked-in Guests')}</h3>
                  <p className="text-gray-600 dark:text-gray-400 text-sm">{t('onSite.checkedInGuestsDesc', 'View guest list and check-in status')}</p>
                </div>
                <Users className="w-6 h-6 text-gray-500 dark:text-gray-600 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
              </motion.button>
            )}

            {!canScan() && !canViewCheckedIn() && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center py-12 bg-white dark:bg-[#111111] border border-black/10 dark:border-white/5 shadow-sm dark:shadow-none rounded-2xl"
              >
                <AlertCircle className="w-12 h-12 text-yellow-600 dark:text-yellow-400 mx-auto mb-3" />
                <h3 className="text-[#020b00] dark:text-white font-bold">{t('onSite.noPermissions', 'No Permissions')}</h3>
                <p className="text-gray-600 dark:text-gray-400 text-sm mt-1">
                  {t('onSite.noPermissionsDesc', "You don't have any tools assigned. Contact your admin.")}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-white dark:bg-[#111111] border border-black/10 dark:border-white/5 shadow-sm dark:shadow-none rounded-xl p-4 text-center">
            <Ticket className="w-6 h-6 text-[#233818] dark:text-[#d3da0c] mx-auto mb-2" />
            <p className="text-2xl font-bold text-[#020b00] dark:text-white">—</p>
            <p className="text-gray-500 text-xs">{t('onSite.ticketsScanned', 'Tickets Scanned')}</p>
          </div>
          <div className="bg-white dark:bg-[#111111] border border-black/10 dark:border-white/5 shadow-sm dark:shadow-none rounded-xl p-4 text-center">
            <CheckCircle className="w-6 h-6 text-green-600 dark:text-green-400 mx-auto mb-2" />
            <p className="text-2xl font-bold text-[#020b00] dark:text-white">—</p>
            <p className="text-gray-500 text-xs">{t('onSite.checkedIn', 'Checked In')}</p>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
