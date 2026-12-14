import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
  ChevronLeft, ChevronRight, LogOut, Share2, Ticket, Heart, Armchair, Users,
  Settings as SettingsIcon, UserPen, X, CalendarCheck, Mic, BarChart3,
  MessageCircle, ShoppingBag, UtensilsCrossed, Wallet, CalendarDays,
  UserCog, LayoutDashboard, Banknote, Camera, Loader2, Images,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/config/api';
import UniversalShareModal from '@/components/ui/UniversalShareModal';
import { triggerNativeShare } from '@/lib/nativeShare';
import VerificationBadge from '@/components/VerificationBadge';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';

type RoleKey = 'user' | 'artist' | 'business' | 'admin';

const getRoleKey = (profile: any): RoleKey => {
  const rt = (profile?.role_type || '').toString().toLowerCase();
  const r = (profile?.role || '').toString().toLowerCase();
  if (rt === 'admin' || rt === 'super_admin' || r === 'admin' || r === 'super_admin') return 'admin';
  if (rt === 'artist' || rt === 'artist_dj' || r === 'dj') return 'artist';
  if (rt === 'business' || rt === 'organizer' || r === 'organizer') return 'business';
  return 'user';
};

const Profile = () => {
  const { t } = useTranslation();
  const { profile, businessProfile, artistProfile, session, logout, uploadBanner, uploadAvatar } = useAuthStore();
  const navigate = useNavigate();
  const roleKey = getRoleKey(profile);
  const [primaryStat, setPrimaryStat] = useState<number>(0);
  const [secondaryStat, setSecondaryStat] = useState<number | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const fetchRoleStats = async () => {
      if (!session?.access_token) {
        setIsLoadingStats(false);
        return;
      }

      const headers = { 'Authorization': `Bearer ${session.access_token}` };

      try {
        if (roleKey === 'user') {
          const eventIds = new Set<number>();
          const [ticketsRes, ordersRes] = await Promise.all([
            fetch(`${API_BASE_URL}/payments/tickets/user`, { headers }),
            fetch(`${API_BASE_URL}/tickets/my-orders`, { headers })
          ]);

          if (ticketsRes.ok) {
            const tickets = await ticketsRes.json() as Array<{
              event?: { id?: number };
              event_id?: number;
              ticket_tier?: { event?: { id?: number } };
            }>;
            tickets.forEach(tk => {
              const eid = tk.event?.id ?? tk.event_id ?? tk.ticket_tier?.event?.id;
              if (eid) eventIds.add(eid);
            });
          }

          if (ordersRes.ok) {
            const data = await ordersRes.json() as {
              orders?: Array<{ status?: string; event?: { id?: number } }>;
            };
            (data.orders || []).forEach(o => {
              if ((o.status === 'approved' || o.status === 'used') && o.event?.id) {
                eventIds.add(o.event.id);
              }
            });
          }

          setPrimaryStat(eventIds.size);
        } else if (roleKey === 'artist') {
          const res = await fetch(`${API_BASE_URL}/artist/bookings`, { headers });
          if (res.ok) {
            const data = await res.json();
            setPrimaryStat(Array.isArray(data) ? data.length : (data.bookings || []).length);
          }
        } else if (roleKey === 'business') {
          const [eventsRes, ticketsRes] = await Promise.all([
            fetch(`${API_BASE_URL}/events/me`, { headers }),
            fetch(`${API_BASE_URL}/tickets/business/tickets`, { headers })
          ]);
          if (eventsRes.ok) {
            const data = await eventsRes.json();
            setPrimaryStat(Array.isArray(data) ? data.length : (data.events || []).length);
          }
          if (ticketsRes.ok) {
            const data = await ticketsRes.json();
            const list = Array.isArray(data) ? data : (data.tickets || data.orders || []);
            setSecondaryStat(list.length);
          }
        } else if (roleKey === 'admin') {
          const res = await fetch(`${API_BASE_URL}/admin/dashboard`, { headers });
          if (res.ok) {
            const data = await res.json();
            setPrimaryStat(data.total_users ?? 0);
            setSecondaryStat(data.total_events ?? 0);
          }
        }
      } catch (error) {
        console.error('Failed to fetch profile stats:', error);
      } finally {
        setIsLoadingStats(false);
      }
    };

    fetchRoleStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, roleKey]);

  const fullName = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim();
  const displayName =
    (roleKey === 'business'
      ? businessProfile?.business_name ||
        (profile as any)?.business_name ||
        (profile as any)?.business_profile?.business_name ||
        (profile as any)?.organizer_profile?.organization_name ||
        fullName
      : roleKey === 'artist'
      ? artistProfile?.stage_name ||
        (profile as any)?.artist_profile?.stage_name ||
        fullName
      : fullName) ||
    profile?.username ||
    profile?.email?.split('@')[0] ||
    t('user.profile.user');

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const editItem = { icon: UserPen, label: t('kit.profile.editProfile'), path: '/profile/edit' };
  const settingsItem = { icon: SettingsIcon, label: t('kit.profile.settings'), path: '/settings' };

  const menuItemsByRole: Record<RoleKey, Array<{ icon: any; label: string; path: string }>> = {
    user: [
      editItem,
      { icon: Ticket, label: t('kit.profile.myTickets'), path: '/tickets' },
      { icon: Heart, label: t('kit.profile.favorites'), path: '/favorites' },
      { icon: Armchair, label: t('kit.profile.tableBookings'), path: '/table-bookings' },
      { icon: Users, label: t('kit.profile.followers'), path: '/followers' },
      settingsItem,
    ],
    artist: [
      editItem,
      { icon: LayoutDashboard, label: 'DJ Dashboard', path: '/dashboard/artist' },
      { icon: Ticket, label: t('kit.profile.myTickets') || 'My Bought Tickets', path: '/tickets' },
      { icon: Heart, label: t('kit.profile.favorites') || 'Favorites', path: '/favorites' },
      { icon: CalendarCheck, label: t('kit.profile.myBookings'), path: '/dashboard/artist/bookings' },
      { icon: Mic, label: t('kit.profile.performances'), path: '/dashboard/artist/performances' },
      { icon: BarChart3, label: t('kit.profile.analytics'), path: '/dashboard/artist/analytics' },
      { icon: MessageCircle, label: t('kit.profile.messages'), path: '/dashboard/artist/messages' },
      { icon: Armchair, label: t('kit.profile.tableBookings') || 'Table Bookings', path: '/table-bookings' },
      { icon: Users, label: t('kit.profile.followers'), path: '/followers' },
      settingsItem,
    ],
    business: [
      editItem,
      { icon: UserPen, label: t('business.profile.title', 'Business Profile'), path: '/dashboard/business/profile' },
      { icon: LayoutDashboard, label: 'Business Dashboard', path: '/dashboard/business' },
      { icon: CalendarDays, label: t('kit.profile.myEvents'), path: '/dashboard/business/events' },
      { icon: Images, label: 'Photo Gallery & Media', path: '/dashboard/business/gallery' },
      { icon: Camera, label: 'Event Photos & Recaps', path: '/dashboard/business/recaps' },
      { icon: Ticket, label: t('kit.profile.ticketOrders'), path: '/dashboard/business/ticket-orders' },
      { icon: UserCog, label: t('kit.profile.staff'), path: '/dashboard/business/staff' },
      { icon: Armchair, label: t('kit.profile.tableReservations'), path: '/dashboard/business/tables' },
      { icon: Wallet, label: t('kit.profile.payouts'), path: '/dashboard/business/payouts' },
      { icon: BarChart3, label: t('kit.profile.analytics'), path: '/dashboard/business/analytics' },
      { icon: Ticket, label: t('kit.profile.myTickets') || 'My Bought Tickets', path: '/tickets' },
      { icon: Heart, label: t('kit.profile.favorites') || 'Favorites', path: '/favorites' },
      settingsItem,
    ],
    admin: [
      editItem,
      { icon: LayoutDashboard, label: t('kit.profile.adminDashboard'), path: '/admin' },
      { icon: Ticket, label: t('kit.profile.myTickets') || 'My Bought Tickets', path: '/tickets' },
      { icon: Heart, label: t('kit.profile.favorites') || 'Favorites', path: '/favorites' },
      { icon: Users, label: t('kit.profile.manageUsers'), path: '/admin/users' },
      { icon: CalendarDays, label: t('kit.profile.manageEvents'), path: '/admin/events' },
      { icon: Banknote, label: t('kit.profile.financials'), path: '/admin/financial' },
      settingsItem,
    ],
  };

  const menuItems = menuItemsByRole[roleKey];

  const statsByRole: Record<RoleKey, Array<{ label: string; value: string | number; path: string }>> = {
    user: [
      { label: t('kit.profile.events'), value: isLoadingStats ? '…' : primaryStat, path: '/tickets' },
      { label: t('kit.profile.followers'), value: profile?.followers_count || 0, path: '/followers' },
      { label: t('kit.profile.following'), value: profile?.following_count || 0, path: '/followers' },
    ],
    artist: [
      { label: t('kit.profile.statBookings'), value: isLoadingStats ? '…' : primaryStat, path: '/dashboard/artist/bookings' },
      { label: t('kit.profile.followers'), value: profile?.followers_count || 0, path: '/followers' },
      { label: t('kit.profile.following'), value: profile?.following_count || 0, path: '/followers' },
    ],
    business: [
      { label: t('kit.profile.events'), value: isLoadingStats ? '…' : primaryStat, path: '/dashboard/business/events' },
      { label: t('kit.profile.statTickets'), value: isLoadingStats ? '…' : (secondaryStat ?? 0), path: '/dashboard/business/ticket-orders' },
      { label: t('kit.profile.followers'), value: profile?.followers_count || 0, path: '/dashboard/business/followers' },
    ],
    admin: [
      { label: t('kit.profile.statUsers'), value: isLoadingStats ? '…' : primaryStat, path: '/admin/users' },
      { label: t('kit.profile.events'), value: isLoadingStats ? '…' : (secondaryStat ?? 0), path: '/admin/events' },
      { label: t('kit.profile.followers'), value: profile?.followers_count || 0, path: '/followers' },
    ],
  };

  const stats = statsByRole[roleKey];
  const bgImage = profile?.background_url || profile?.banner_url || (profile as any)?.vendor_profile?.banner_url || null;
  const avatarImage = profile?.avatar_url || (profile as any)?.vendor_profile?.logo_url || null;

  const handleBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingBanner(true);
    try {
      await uploadBanner(file);
      toast.success(t('business.profile.coverImageUpdated', 'Background image updated'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('business.profile.failedToUploadCoverImage', 'Failed to upload background image'));
    } finally {
      setIsUploadingBanner(false);
      if (bannerInputRef.current) bannerInputRef.current.value = '';
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAvatar(true);
    try {
      await uploadAvatar(file);
      toast.success(t('user.profile.avatarUpdated', 'Profile photo updated!'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('user.profile.avatarUploadFailed', 'Failed to upload photo'));
    } finally {
      setIsUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const avatarInitials =
    displayName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w: string) => w[0]?.toUpperCase() || '')
      .join('') || 'S';

  return (
    <div className="min-h-dvh bg-[#F4F6F0] dark:bg-[#060D06] text-[#060D06] dark:text-white pb-[calc(env(safe-area-inset-bottom,0px)+96px)] pt-3 md:pt-6 transition-colors duration-200">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-2 md:py-4">
        {/* Top bar with back button & title */}
        <div className="flex items-center gap-2 mb-4">
          <button
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
            aria-label="Go back"
            className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-[#060D06] dark:text-white hover:bg-[#EBF0DC] dark:hover:bg-[#142014] active:scale-95 transition-all"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-xl font-bold font-display text-[#060D06] dark:text-white flex-1">
            {t('kit.profile.title', { defaultValue: 'Profile' })}
          </h1>
        </div>

        {/* Profile header — Cover banner on top with overlapping circular avatar below */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center text-center mb-6"
        >
          {/* Clean Top Cover Banner */}
          <div className="relative w-full h-36 sm:h-44 rounded-2xl overflow-hidden border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] bg-[#EBF0DC] dark:bg-[#0D160D]">
            {bgImage ? (
              <img
                src={bgImage}
                alt=""
                className="w-full h-full object-cover"
              />
            ) : avatarImage ? (
              <img
                src={avatarImage}
                alt=""
                className="w-full h-full object-cover scale-110 blur-xl opacity-45"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#EBF0DC] via-[#F4F6F0] to-[#DCE4C8] dark:from-[#142014] dark:via-[#0D160D] dark:to-[#060D06]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent dark:from-black/45" />

            <input
              ref={bannerInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleBannerChange}
            />
            <button
              type="button"
              onClick={() => bannerInputRef.current?.click()}
              disabled={isUploadingBanner}
              title={t('business.profile.coverImageUpdated', 'Change background image')}
              className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 hover:bg-white dark:bg-[#0D160D]/90 dark:hover:bg-[#142014] backdrop-blur-md border border-[rgba(6,13,6,0.12)] dark:border-[#D4E600]/[0.20] text-xs font-semibold text-[#060D06] dark:text-white transition-colors disabled:opacity-50 shadow-sm"
            >
              {isUploadingBanner ? (
                <Loader2 className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600] animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600]" />
              )}
              <span>{bgImage ? 'Edit Cover' : 'Add Cover'}</span>
            </button>
          </div>

          {/* Centered Overlapping Circular Avatar */}
          <div className="-mt-12 relative z-10 flex flex-col items-center">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarChange}
            />
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={isUploadingAvatar}
              className="relative group cursor-pointer focus:outline-none"
              aria-label="Change profile photo"
            >
              <div className="w-24 h-24 rounded-full overflow-hidden border-[3px] border-[#060D06] dark:border-[#D4E600] ring-4 ring-[#F4F6F0] dark:ring-[#060D06] bg-[#EBF0DC] dark:bg-[#142014] shadow-xl relative flex items-center justify-center">
                {avatarImage ? (
                  <img
                    src={avatarImage}
                    alt={displayName}
                    className="w-full h-full object-cover group-hover:opacity-80 transition-opacity"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                  />
                ) : (
                  <span className="text-2xl font-extrabold text-[#060D06] dark:text-[#D4E600]">
                    {avatarInitials}
                  </span>
                )}
                {isUploadingAvatar && (
                  <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                    <Loader2 className="w-7 h-7 text-[#D4E600] animate-spin" />
                  </div>
                )}
              </div>
              <span className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] border-2 border-[#F4F6F0] dark:border-[#060D06] flex items-center justify-center shadow-lg group-hover:scale-110 active:scale-95 transition-transform">
                <Camera className="w-4 h-4 stroke-[2.5]" />
              </span>
            </button>

            <div className="flex items-center justify-center gap-2 mt-3">
              <h1 className="text-2xl font-bold text-[#060D06] dark:text-white">{displayName}</h1>
              {(profile?.is_verified || (profile as any)?.verification_badge) && (
                <VerificationBadge size="md" className="shrink-0" />
              )}
              <button
                onClick={async () => {
                  if (!profile) return;
                  const handled = await triggerNativeShare({
                    type: profile.role_type === 'business' ? 'business' : profile.role_type === 'artist' ? 'artist' : profile.role_type === 'vendor' ? 'vendor' : 'user',
                    id: profile.id,
                    title: displayName,
                    subtitle: (profile.role || 'User').toUpperCase(),
                    image: profile.avatar_url || (profile as any).avatar || (profile as any).artist_profile?.avatar_url || (profile as any).vendor_profile?.logo_url,
                    location: profile.city?.name,
                    description: profile.bio
                  });
                  if (!handled) setIsShareModalOpen(true);
                }}
                aria-label={t('kit.invite.title')}
                className="w-8 h-8 rounded-full bg-white dark:bg-[#142014] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] flex items-center justify-center text-[#233818] dark:text-[#D4E600] hover:bg-[#EBF0DC] transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            </div>
            {profile?.username && <p className="text-[#4A554A] dark:text-[#9AA89A] text-sm mt-0.5">@{profile.username}</p>}
            <span className="mt-2 inline-flex items-center px-3 py-0.5 rounded-full text-[0.6875rem] font-semibold uppercase tracking-wide bg-[#EBF0DC] text-[#233818] border border-[rgba(6,13,6,0.08)] dark:bg-[#142014] dark:text-[#D4E600] dark:border-[#D4E600]/30">
              {roleKey === 'user' ? t('user.profile.user') : t(`kit.profile.role.${roleKey}`, roleKey)}
            </span>
            {profile?.bio && <p className="text-[#4A554A] dark:text-[#D4DDD4] text-sm mt-2 max-w-sm leading-relaxed">{profile.bio}</p>}
          </div>

          {/* 3-stat row */}
          <div className="flex w-full max-w-sm mt-5 bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] rounded-2xl divide-x divide-[rgba(6,13,6,0.08)] dark:divide-[#D4E600]/[0.10] shadow-xs dark:shadow-none">
            {stats.map(stat => (
              <button
                key={stat.label}
                onClick={() => navigate(stat.path)}
                className="flex-1 py-3.5 flex flex-col items-center gap-0.5 hover:bg-[#EBF0DC]/50 dark:hover:bg-[#142014] transition-colors"
              >
                <span className="text-lg font-bold text-[#060D06] dark:text-white">{stat.value}</span>
                <span className="text-[0.6875rem] text-[#4A554A] dark:text-[#9AA89A]">{stat.label}</span>
              </button>
            ))}
          </div>
        </motion.div>

        {/* Menu list */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] rounded-2xl overflow-hidden shadow-xs dark:shadow-none"
        >
          {menuItems.map((item, index) => {
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={`w-full flex items-center gap-3 px-4 py-4 min-h-[44px] text-left hover:bg-[#EBF0DC]/50 dark:hover:bg-[#142014] active:bg-[#EBF0DC] dark:active:bg-[#142014] transition-colors ${index > 0 ? 'border-t border-[rgba(6,13,6,0.08)] dark:border-[#D4E600]/[0.10]' : ''}`}
              >
                <div className="w-10 h-10 rounded-xl bg-[#EBF0DC] dark:bg-[#142014] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-[#233818] dark:text-[#D4E600]" />
                </div>
                <span className="text-sm font-medium text-[#060D06] dark:text-white flex-1">{item.label}</span>
                <ChevronRight className="w-5 h-5 text-[#4A554A] dark:text-[#9AA89A]" />
              </button>
            );
          })}
        </motion.div>

        {/* Log out */}
        <motion.button
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          onClick={() => setShowLogoutConfirm(true)}
          className="w-full mt-4 flex items-center justify-center gap-2 py-4 min-h-[48px] rounded-2xl bg-white dark:bg-[#0D160D] border border-red-500/25 text-red-600 dark:text-red-400 font-semibold text-sm hover:bg-red-500/5 transition-colors shadow-xs dark:shadow-none"
        >
          <LogOut className="w-5 h-5" />
          {t('kit.profile.logOut')}
        </motion.button>
      </div>

      {/* Logout confirmation dialog */}
      {createPortal(
      <AnimatePresence>
        {showLogoutConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 backdrop-blur-sm p-6"
            onClick={() => setShowLogoutConfirm(false)}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="bg-white dark:bg-[#111111] border border-black/10 dark:border-white/10 rounded-2xl p-6 w-full max-w-sm shadow-2xl text-[#020b00] dark:text-white"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-bold text-[#020b00] dark:text-white">{t('kit.profile.logOut')}</h3>
                <button onClick={() => setShowLogoutConfirm(false)} className="p-1.5 bg-neutral-100 dark:bg-white/5 rounded-full text-gray-500 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-gray-600 dark:text-gray-400 text-sm mb-5">{t('kit.profile.logOutConfirm')}</p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowLogoutConfirm(false)}
                  className="flex-1 min-h-[44px] bg-neutral-100 dark:bg-white/5 text-[#020b00] dark:text-white text-sm rounded-xl hover:bg-neutral-200 dark:hover:bg-white/10 transition-colors font-medium"
                >
                  {t('kit.common.cancel')}
                </button>
                <button
                  onClick={handleLogout}
                  className="flex-1 min-h-[44px] bg-red-500 text-white text-sm font-semibold rounded-xl hover:bg-red-600 transition-colors"
                >
                  {t('kit.profile.logOut')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body)}

      {/* Universal Share Modal */}
      {isShareModalOpen && profile && (
        <UniversalShareModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          item={{
            type: profile.role_type === 'business' ? 'business' : profile.role_type === 'artist' ? 'artist' : profile.role_type === 'vendor' ? 'vendor' : 'user',
            id: profile.id,
            title: displayName,
            subtitle: (profile.role || 'User').toUpperCase(),
            image: profile.avatar_url || (profile as any).avatar || (profile as any).artist_profile?.avatar_url || (profile as any).vendor_profile?.logo_url,
            location: profile.city?.name,
            description: profile.bio
          }}
        />
      )}
    </div>
  );
};

export default Profile;
