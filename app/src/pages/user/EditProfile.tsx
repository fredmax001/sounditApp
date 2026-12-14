/**
 * Edit Profile (/profile/edit)
 * Header: Back, "Edit Profile", yellow Save pill.
 * Cover banner + avatar with camera badges.
 * 5 horizontally scrollable tabs: Account, Profile, Work/Edu, Social, Privacy.
 * Extended fields persist through PUT /auth/me (profile_data JSON).
 */
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Loader2, Camera, Check, ShieldCheck, Lock, ChevronRight, ChevronDown, Link2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { chinaCities } from '@/data/constants';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/config/api';
import GoogleAuthButton from '@/components/GoogleAuthButton';

type TabId = 'account' | 'profile' | 'work' | 'social' | 'privacy';

const TABS: { id: TabId; labelKey: string; defaultLabel: string }[] = [
  { id: 'account', labelKey: 'user.editProfile.tabAccount', defaultLabel: 'Account' },
  { id: 'profile', labelKey: 'user.editProfile.tabProfile', defaultLabel: 'Profile' },
  { id: 'work', labelKey: 'user.editProfile.tabWork', defaultLabel: 'Work/Edu' },
  { id: 'social', labelKey: 'user.editProfile.tabSocial', defaultLabel: 'Social' },
  { id: 'privacy', labelKey: 'user.editProfile.tabPrivacy', defaultLabel: 'Privacy' },
];

const INDUSTRY_OPTIONS = [
  { value: 'Entertainment', labelKey: 'user.editProfile.industryEntertainment', defaultLabel: 'Entertainment' },
  { value: 'Music', labelKey: 'user.editProfile.industryMusic', defaultLabel: 'Music' },
  { value: 'Hospitality', labelKey: 'user.editProfile.industryHospitality', defaultLabel: 'Hospitality' },
  { value: 'Food & Beverage', labelKey: 'user.editProfile.industryFoodBeverage', defaultLabel: 'Food & Beverage' },
  { value: 'Fashion', labelKey: 'user.editProfile.industryFashion', defaultLabel: 'Fashion' },
  { value: 'Media', labelKey: 'user.editProfile.industryMedia', defaultLabel: 'Media' },
  { value: 'Technology', labelKey: 'user.editProfile.industryTechnology', defaultLabel: 'Technology' },
  { value: 'Education', labelKey: 'user.editProfile.industryEducation', defaultLabel: 'Education' },
  { value: 'Trade', labelKey: 'user.editProfile.industryTrade', defaultLabel: 'Trade' },
  { value: 'Other', labelKey: 'user.editProfile.industryOther', defaultLabel: 'Other' },
];

const inputCls =
  'w-full h-11 px-3.5 rounded-xl bg-neutral-100 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] text-base text-[#020b00] dark:text-white placeholder:text-gray-500 dark:placeholder:text-[#9AA89A] focus:border-[#233818] dark:focus:border-[#D4E600] focus:outline-none';
const selectCls =
  'w-full h-11 px-3 pr-8 rounded-xl bg-neutral-100 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] text-base text-[#020b00] dark:text-white focus:border-[#233818] dark:focus:border-[#D4E600] focus:outline-none appearance-none';

const Field = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
  <div className="min-w-0">
    <label className="block text-xs text-gray-600 dark:text-[#9AA89A] mb-1.5 font-semibold">{label}</label>
    {children}
    {hint && <p className="text-[0.6875rem] text-gray-500 dark:text-[#9AA89A] mt-1">{hint}</p>}
  </div>
);

const Section = ({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    className="bg-neutral-50 dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-2xl p-4 space-y-4"
  >
    <div>
      <h2 className="text-sm font-extrabold text-[#020b00] dark:text-white">{title}</h2>
      {subtitle && <p className="text-[0.6875rem] text-gray-500 dark:text-[#9AA89A] mt-0.5">{subtitle}</p>}
    </div>
    {children}
  </motion.div>
);

const Toggle = ({ checked, onChange, label, desc }: { checked: boolean; onChange: (v: boolean) => void; label: string; desc?: string }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className="w-full flex items-center justify-between gap-3 py-1 text-left"
  >
    <div className="min-w-0">
      <p className="text-sm text-[#020b00] dark:text-white font-medium">{label}</p>
      {desc && <p className="text-[0.6875rem] text-gray-500">{desc}</p>}
    </div>
    <span className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${checked ? 'bg-[#d3da0c]' : 'bg-black/15 dark:bg-white/15'}`}>
      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-black transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </span>
  </button>
);

const DEFAULT_PDATA: Record<string, any> = {
  country: '',
  hometown: '',
  occupation: '',
  company: '',
  industry: '',
  education: '',
  skills: '',
  facebook: '',
  youtube: '',
  other_links: '',
  profile_visibility: 'public',
  followers_visibility: 'public',
  messaging_permission: 'everyone',
  post_visibility: 'public',
  activity_visibility: true,
  show_online_status: true,
  blocked_users: '',
};

const EditProfile = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { session, profile, businessProfile, artistProfile, updateProfile, uploadAvatar, uploadBanner, cities } = useAuthStore();

  const [activeTab, setActiveTab] = useState<TabId>('profile');
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    username: '',
    email: '',
    business_name: '',
    stage_name: '',
    bio: '',
    preferred_city: '',
    website: '',
    phone: '',
    gender: '',
    date_of_birth: '',
    instagram: '',
    twitter: '',
    tiktok: '',
    wechat_id: '',
  });
  const [pdata, setPdata] = useState<Record<string, any>>(DEFAULT_PDATA);
  const [originalEmail, setOriginalEmail] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [backgroundUrl, setBackgroundUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [linkedAccounts, setLinkedAccounts] = useState<{ google: boolean; apple: boolean }>({ google: false, apple: false });
  const [isLinkingGoogle, setIsLinkingGoogle] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<{
    morning_reminders_enabled: boolean;
    weekly_digest_enabled: boolean;
    email_enabled: boolean;
  }>({
    morning_reminders_enabled: true,
    weekly_digest_enabled: true,
    email_enabled: true,
  });
  const [savingNotifKey, setSavingNotifKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const token = () => session?.access_token || localStorage.getItem('auth-token') || localStorage.getItem('token');

  const roleKey = (profile?.role_type || profile?.role || 'user').toString().toLowerCase();
  const isBusinessOrVendor = roleKey === 'business' || roleKey === 'organizer' || roleKey === 'vendor';
  const isArtist = roleKey === 'artist' || roleKey === 'artist_dj' || roleKey === 'dj';

  const cityOptions = cities.length > 0
    ? cities.map(c => ({ id: c.id, name: c.name }))
    : chinaCities.filter(c => c.id !== 'all').map(c => ({ id: c.id, name: c.name }));

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/linked-accounts`, { headers: { Authorization: `Bearer ${token()}` } });
        if (res.ok) setLinkedAccounts(await res.json());
      } catch { /* defaults */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const fetchMe = async () => {
      const tk = token();
      if (!tk) { setIsLoading(false); return; }
      try {
        const res = await fetch(`${API_BASE_URL}/auth/me`, { headers: { Authorization: `Bearer ${tk}` } });
        if (res.ok) {
          const me: any = await res.json();
          fetch(`${API_BASE_URL}/notifications/preferences`, {
            headers: { Authorization: `Bearer ${tk}` },
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((np) => {
              if (np) {
                setNotifPrefs({
                  morning_reminders_enabled: np.morning_reminders_enabled ?? true,
                  weekly_digest_enabled: np.weekly_digest_enabled ?? true,
                  email_enabled: np.email_enabled ?? true,
                });
              }
            })
            .catch(() => {});
          setForm({
            first_name: me.first_name || '',
            last_name: me.last_name || '',
            username: me.username || '',
            email: me.email || '',
            business_name:
              me.business_profile?.business_name || me.organizer_profile?.organization_name ||
              me.vendor_profile?.business_name || businessProfile?.business_name || '',
            stage_name: me.artist_profile?.stage_name || artistProfile?.stage_name || '',
            bio: me.bio || '',
            preferred_city: me.preferred_city || '',
            website: me.website || '',
            phone: me.phone || '',
            gender: me.gender || '',
            date_of_birth: me.date_of_birth ? String(me.date_of_birth).slice(0, 10) : '',
            instagram: me.instagram || '',
            twitter: me.twitter || '',
            tiktok: me.tiktok || '',
            wechat_id: me.wechat_id || '',
          });
          setPdata({ ...DEFAULT_PDATA, ...(me.profile_data || {}) });
          setOriginalEmail(me.email || '');
          setAvatar(me.avatar_url || profile?.avatar_url || null);
          setBackgroundUrl(me.background_url || profile?.background_url || profile?.banner_url || null);
        }
      } catch {
        if (profile) {
          setForm(prev => ({
            ...prev,
            first_name: profile.first_name || '',
            last_name: profile.last_name || '',
            username: profile.username || '',
            email: profile.email || '',
            bio: profile.bio || '',
            website: profile.website || '',
            phone: profile.phone || '',
          }));
          setAvatar(profile.avatar_url || null);
        }
      } finally {
        setIsLoading(false);
      }
    };
    fetchMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.access_token]);

  const set = (key: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm(prev => ({ ...prev, [key]: e.target.value }));

  const setP = (key: string) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setPdata(prev => ({ ...prev, [key]: e.target.value }));

  const handleGoogleLink = async (googleToken: string) => {
    setIsLinkingGoogle(true);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/linked-accounts/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
        body: JSON.stringify({ token: googleToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || data?.detail || t('user.editProfile.linkGoogleFailed', 'Failed to link Google'));
      setLinkedAccounts(prev => ({ ...prev, google: true }));
      toast.success(data?.email ? t('user.editProfile.googleConnectedEmail', 'Google connected ({{email}})', { email: data.email }) : t('user.editProfile.googleConnected', 'Google connected'));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setIsLinkingGoogle(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const url = await uploadAvatar(file);
      setAvatar(url);
      toast.success(t('user.profile.avatarUpdated', 'Profile photo updated!'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('user.profile.avatarUploadFailed', 'Failed to upload photo'));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingBanner(true);
    try {
      const url = await uploadBanner(file);
      setBackgroundUrl(url);
      toast.success(t('user.editProfile.coverPhotoUpdated', 'Cover photo updated'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('user.editProfile.coverPhotoFailed', 'Failed to upload cover photo'));
    } finally {
      setIsUploadingBanner(false);
      if (bannerInputRef.current) bannerInputRef.current.value = '';
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateProfile({
        first_name: form.first_name,
        last_name: form.last_name,
        username: form.username ? form.username.trim().replace(/^@/, '') : null,
        email: form.email && form.email.trim().toLowerCase() !== originalEmail.toLowerCase() ? form.email.trim() : undefined,
        business_name: isBusinessOrVendor && form.business_name.trim() ? form.business_name.trim() : undefined,
        stage_name: isArtist && form.stage_name.trim() ? form.stage_name.trim() : undefined,
        bio: form.bio,
        website: form.website,
        phone: form.phone,
        preferred_city: form.preferred_city || null,
        gender: form.gender || undefined,
        date_of_birth: form.date_of_birth || undefined,
        instagram: form.instagram,
        twitter: form.twitter,
        tiktok: form.tiktok,
        wechat_id: form.wechat_id,
        profile_data: pdata,
      } as any);
      toast.success(t('kit.editProfile.saved', 'Profile saved'));
      navigate('/profile');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('kit.editProfile.saveFailed', 'Failed to save profile'));
    } finally {
      setIsSaving(false);
    }
  };

  const displayName =
    (isBusinessOrVendor && form.business_name.trim()) ||
    (isArtist && form.stage_name.trim()) ||
    [form.first_name, form.last_name].filter(Boolean).join(' ') ||
    form.username ||
    form.email.split('@')[0];

  return (
    <div className="min-h-dvh bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white pb-24 transition-colors duration-200 overflow-x-hidden">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-white/95 dark:bg-[#060D06]/95 backdrop-blur-xl border-b border-black/10 dark:border-[#D4E600]/[0.14] safe-area-pt">
        <div className="max-w-2xl mx-auto px-4 py-3 grid grid-cols-[auto_1fr_auto] items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-black/5 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] hover:bg-black/10 dark:hover:bg-[#1A291A] flex items-center justify-center active:scale-95 transition-transform"
            aria-label={t('common.back', 'Back')}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-extrabold tracking-tight text-center truncate">{t('user.editProfile.title', 'Edit Profile')}</h1>
          <button
            onClick={handleSave}
            disabled={isSaving || isLoading}
            className="px-5 h-9 rounded-full bg-[#D4E600] text-[#060D06] text-sm font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-50 active:scale-95 transition-transform"
          >
            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            {t('user.editProfile.save', 'Save')}
          </button>
        </div>
      </div>

      <div className="max-w-2xl mx-auto">
        {/* Cover + Centered Avatar */}
        <div className="relative px-4 pt-3">
          <div className="relative h-36 sm:h-44 w-full rounded-2xl overflow-hidden bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14]">
            {backgroundUrl ? (
              <img src={backgroundUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <img src="/onboarding/screen3-event.png" alt="" className="w-full h-full object-cover opacity-70" />
            )}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: 'linear-gradient(to bottom, transparent 25%, rgba(6, 13, 6, 0.78) 100%)',
              }}
            />
            <input ref={bannerInputRef} type="file" accept="image/*,.heic,.heif" className="hidden" onChange={handleBannerUpload} />
            <button
              type="button"
              onClick={() => bannerInputRef.current?.click()}
              disabled={isUploadingBanner}
              className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-[#060D06]/80 backdrop-blur-md border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg disabled:opacity-60 active:scale-95 transition-transform"
              aria-label={t('user.editProfile.changeCoverPhoto', 'Edit Cover')}
            >
              {isUploadingBanner ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4E600]" /> : <Camera className="w-3.5 h-3.5 text-white" />}
              <span>{t('user.editProfile.editCover', 'Edit Cover')}</span>
            </button>
          </div>

          <div className="absolute left-1/2 -translate-x-1/2 -bottom-11 z-10">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="relative w-24 h-24 rounded-full border-[3px] border-[#233818] dark:border-[#D4E600] bg-[#F4F6F0] dark:bg-[#060D06] p-[2px] shadow-2xl"
              aria-label={t('user.editProfile.changeProfilePhoto', 'Change profile photo')}
            >
              <img
                src={avatar || '/default-avatar.png'}
                alt={displayName}
                className="w-full h-full rounded-full object-cover"
                onError={e => { (e.target as HTMLImageElement).src = '/default-avatar.png'; }}
              />
              {isUploading && (
                <div className="absolute inset-0 rounded-full bg-black/60 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 text-[#D4E600] animate-spin" />
                </div>
              )}
              <span className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#142014] text-white border-2 border-white dark:border-[#060D06] flex items-center justify-center shadow-md">
                <Camera className="w-3.5 h-3.5" />
              </span>
            </button>
            <input ref={fileInputRef} type="file" accept="image/*,.heic,.heif" className="hidden" onChange={handleAvatarUpload} />
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-16 px-4 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                activeTab === tab.id
                  ? 'bg-[#D4E600] text-[#060D06]'
                  : 'bg-neutral-100 dark:bg-[#142014] text-gray-700 dark:text-[#D4DDD4] border border-black/10 dark:border-[#D4E600]/[0.14]'
              }`}
            >
              {t(tab.labelKey, tab.defaultLabel)}
            </button>
          ))}
        </div>

        <div className="px-4 pt-4 space-y-4">
          {isLoading ? (
            <div className="space-y-3 animate-pulse">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-11 bg-black/5 dark:bg-[#142014] rounded-xl" />
              ))}
            </div>
          ) : (
            <>
              {activeTab === 'account' && (
                <>
                  <Section title={t('user.editProfile.sectionAccountTitle', 'Account')} subtitle={t('user.editProfile.sectionAccountSubtitle', 'Login details and contact information')}>
                    <Field label={t('user.editProfile.usernameLabel', 'Username')}>
                      <input value={form.username} onChange={set('username')} placeholder={t('user.editProfile.usernamePlaceholder', '@username')} className={inputCls} />
                    </Field>
                    <Field label={t('user.editProfile.emailLabel', 'Email')}>
                      <input value={form.email} onChange={set('email')} type="email" inputMode="email" className={inputCls} />
                    </Field>
                    <Field label={t('user.editProfile.phoneLabel', 'Phone')}>
                      <input value={form.phone} onChange={set('phone')} placeholder="+86 " inputMode="tel" className={inputCls} />
                    </Field>
                  </Section>

                  <Section title={t('user.editProfile.sectionSecurityTitle', 'Security')} subtitle={t('user.editProfile.sectionSecuritySubtitle', 'Password and two-factor authentication')}>
                    {[
                      { label: t('user.editProfile.changePassword', 'Change Password'), icon: Lock, path: '/settings/security' },
                      { label: t('user.editProfile.twoFactorAuth', 'Two-Factor Authentication'), icon: ShieldCheck, path: '/settings/security' },
                      { label: t('user.editProfile.deleteAccount', 'Delete Account'), icon: ShieldCheck, path: '/settings/security?action=delete', danger: true },
                    ].map(item => (
                      <button
                        key={item.path + item.label}
                        onClick={() => navigate(item.path)}
                        className="w-full flex items-center justify-between py-1"
                      >
                        <span className={`flex items-center gap-3 text-sm ${item.danger ? 'text-red-500 font-medium' : 'text-[#020b00] dark:text-white'}`}>
                          <item.icon className={`w-4 h-4 ${item.danger ? 'text-red-500' : 'text-[#233818] dark:text-[#d3da0c]'}`} />
                          {item.label}
                        </span>
                        <ChevronRight className="w-4 h-4 text-gray-500" />
                      </button>
                    ))}
                  </Section>

                  <Section title={t('user.editProfile.linkedAccountsTitle', 'Linked Accounts')}>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-black/5 dark:bg-[#142014] flex items-center justify-center shrink-0">
                        <Link2 className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{t('user.editProfile.google', 'Google')}</p>
                        <p className="text-[0.6875rem] text-gray-500">{t('user.editProfile.googleDesc', 'Sign in faster with your Google account')}</p>
                      </div>
                      {linkedAccounts.google ? (
                        <span className="flex items-center gap-1 px-3 h-8 rounded-full bg-[#d3da0c]/15 dark:bg-[#d3da0c]/10 text-[#233818] dark:text-[#d3da0c] text-xs font-bold border border-[#233818]/25 dark:border-[#D4E600]/30">
                          <Check className="w-3.5 h-3.5" /> {t('user.editProfile.connected', 'Connected')}
                        </span>
                      ) : isLinkingGoogle ? (
                        <Loader2 className="w-5 h-5 text-[#233818] dark:text-[#d3da0c] animate-spin" />
                      ) : (
                        <div className="[&>div>div]:!m-0">
                          <GoogleAuthButton
                            text="signin_with"
                            buttonLabel={t('user.editProfile.connect', 'Connect')}
                            onToken={handleGoogleLink}
                            onError={() => toast.error(t('user.editProfile.googleConnectionFailed', 'Google connection failed'))}
                          />
                        </div>
                      )}
                    </div>
                  </Section>
                </>
              )}

              {activeTab === 'profile' && (
                <Section title={t('user.editProfile.sectionIdentityTitle', 'Identity')} subtitle={t('user.editProfile.sectionIdentitySubtitle', 'Name, bio and profile basics')}>
                  {isBusinessOrVendor && (
                    <Field label={roleKey === 'vendor' ? t('user.editProfile.vendorNameLabel', 'Vendor / Shop Name') : t('user.editProfile.businessNameLabel', 'Business / Organization Name')}>
                      <input value={form.business_name} onChange={set('business_name')} className={inputCls} />
                    </Field>
                  )}
                  {isArtist && (
                    <Field label={t('user.editProfile.stageNameLabel', 'Stage / Artist Name')}>
                      <input value={form.stage_name} onChange={set('stage_name')} className={inputCls} />
                    </Field>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t('user.editProfile.firstNameLabel', 'First Name')}>
                      <input value={form.first_name} onChange={set('first_name')} className={inputCls} />
                    </Field>
                    <Field label={t('user.editProfile.lastNameLabel', 'Last Name')}>
                      <input value={form.last_name} onChange={set('last_name')} className={inputCls} />
                    </Field>
                  </div>
                  <Field label={t('user.editProfile.bioLabel', 'Biography')}>
                    <textarea
                      value={form.bio}
                      onChange={e => setForm(prev => ({ ...prev, bio: e.target.value.slice(0, 160) }))}
                      maxLength={160}
                      rows={3}
                      placeholder={t('user.editProfile.bioPlaceholder', 'Tell us about yourself, your music taste, or events you love...')}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-100 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] text-base text-[#020b00] dark:text-white placeholder:text-gray-500 dark:placeholder:text-[#9AA89A] focus:border-[#233818] dark:focus:border-[#D4E600] focus:outline-none resize-none"
                    />
                    <div className="flex justify-end mt-1">
                      <span className="text-[0.6875rem] text-gray-500 dark:text-[#9AA89A] tabular-nums">
                        {form.bio.length} / 160
                      </span>
                    </div>
                  </Field>
                  <Field label={t('user.editProfile.websiteLabel', 'Website')}>
                    <input value={form.website} onChange={set('website')} placeholder="https://" inputMode="url" className={inputCls} />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t('user.editProfile.genderLabel', 'Gender')}>
                      <div className="relative">
                        <select value={form.gender} onChange={set('gender')} className={selectCls}>
                          <option value="">{t('user.editProfile.genderPreferNot', 'Prefer not to say')}</option>
                          <option value="female">{t('user.editProfile.genderFemale', 'Female')}</option>
                          <option value="male">{t('user.editProfile.genderMale', 'Male')}</option>
                          <option value="non_binary">{t('user.editProfile.genderNonBinary', 'Non-binary')}</option>
                          <option value="other">{t('user.editProfile.genderOther', 'Other')}</option>
                        </select>
                        <ChevronDown className="w-4 h-4 text-gray-500 dark:text-[#9AA89A] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                      </div>
                    </Field>
                    <Field label={t('user.editProfile.birthdayLabel', 'Birthday')}>
                      <input type="date" value={form.date_of_birth} onChange={set('date_of_birth')} className={inputCls} />
                    </Field>
                  </div>
                  <Field label={t('user.editProfile.countryLabel', 'Country')}>
                    <input value={pdata.country} onChange={setP('country')} placeholder={t('user.editProfile.countryPlaceholder', 'e.g. Nigeria')} className={inputCls} />
                  </Field>
                  <Field label={t('user.editProfile.currentCityLabel', 'Current City')}>
                    <div className="relative">
                      <select value={form.preferred_city} onChange={set('preferred_city')} className={`${selectCls} capitalize`}>
                        <option value="">{t('user.editProfile.selectCity', 'Select city')}</option>
                        {cityOptions.map(city => (
                          <option key={city.id} value={city.id}>{city.name}</option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-gray-500 dark:text-[#9AA89A] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                    </div>
                  </Field>
                  <Field label={t('user.editProfile.hometownLabel', 'Hometown')}>
                    <input value={pdata.hometown} onChange={setP('hometown')} placeholder={t('user.editProfile.hometownPlaceholder', 'e.g. Lagos')} className={inputCls} />
                  </Field>
                </Section>
              )}

              {activeTab === 'work' && (
                <Section title={t('user.editProfile.sectionWorkTitle', 'Work & Education')} subtitle={t('user.editProfile.sectionWorkSubtitle', 'Share your professional background')}>
                  <Field label={t('user.editProfile.occupationLabel', 'Occupation')}>
                    <input value={pdata.occupation} onChange={setP('occupation')} placeholder={t('user.editProfile.occupationPlaceholder', 'e.g. Designer, Student, Music Fan')} className={inputCls} />
                  </Field>
                  <Field label={t('user.editProfile.companyLabel', 'Company')}>
                    <input value={pdata.company} onChange={setP('company')} className={inputCls} />
                  </Field>
                  <Field label={t('user.editProfile.industryLabel', 'Industry')}>
                    <select value={pdata.industry} onChange={setP('industry')} className={selectCls}>
                      <option value="">{t('user.editProfile.selectIndustry', 'Select industry')}</option>
                      {INDUSTRY_OPTIONS.map(ind => (
                        <option key={ind.value} value={ind.value}>{t(ind.labelKey, ind.defaultLabel)}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('user.editProfile.educationLabel', 'Education')}>
                    <input value={pdata.education} onChange={setP('education')} placeholder={t('user.editProfile.educationPlaceholder', 'University / School')} className={inputCls} />
                  </Field>
                  <Field label={t('user.editProfile.skillsLabel', 'Skills')} hint={t('user.editProfile.skillsHint', 'Separate skills with commas')}>
                    <input value={pdata.skills} onChange={setP('skills')} placeholder={t('user.editProfile.skillsPlaceholder', 'DJing, Event Planning, Photography')} className={inputCls} />
                  </Field>
                </Section>
              )}

              {activeTab === 'social' && (
                <Section title={t('user.editProfile.sectionSocialTitle', 'Social Links')} subtitle={t('user.editProfile.sectionSocialSubtitle', 'Help people find you on other platforms')}>
                  <Field label={t('user.editProfile.instagramLabel', 'Instagram')}>
                    <input value={form.instagram} onChange={set('instagram')} placeholder="@handle" className={inputCls} />
                  </Field>
                  <Field label={t('user.editProfile.facebookLabel', 'Facebook')}>
                    <input value={pdata.facebook} onChange={setP('facebook')} placeholder="facebook.com/..." className={inputCls} />
                  </Field>
                  <Field label={t('user.editProfile.tiktokLabel', 'TikTok')}>
                    <input value={form.tiktok} onChange={set('tiktok')} placeholder="@handle" className={inputCls} />
                  </Field>
                  <Field label={t('user.editProfile.youtubeLabel', 'YouTube')}>
                    <input value={pdata.youtube} onChange={setP('youtube')} placeholder="youtube.com/@..." className={inputCls} />
                  </Field>
                  <Field label={t('user.editProfile.twitterLabel', 'X (Twitter)')}>
                    <input value={form.twitter} onChange={set('twitter')} placeholder="@handle" className={inputCls} />
                  </Field>
                  <Field label={t('user.editProfile.wechatIdLabel', 'WeChat ID')}>
                    <input value={form.wechat_id} onChange={set('wechat_id')} className={inputCls} />
                  </Field>
                  <Field label={t('user.editProfile.otherLinksLabel', 'Other Links')} hint={t('user.editProfile.otherLinksHint', 'One link per line')}>
                    <textarea
                      value={pdata.other_links}
                      onChange={setP('other_links')}
                      rows={2}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-100 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] text-base text-[#020b00] dark:text-white placeholder:text-gray-500 focus:border-[#233818] dark:focus:border-[#D4E600] focus:outline-none resize-none"
                    />
                  </Field>
                </Section>
              )}

              {activeTab === 'privacy' && (
                <Section title={t('user.editProfile.sectionPrivacyTitle', 'Privacy')} subtitle={t('user.editProfile.sectionPrivacySubtitle', 'Control who sees your profile and activity')}>
                  <Field label={t('user.editProfile.profileVisibilityLabel', 'Profile Visibility')}>
                    <select value={pdata.profile_visibility} onChange={setP('profile_visibility')} className={selectCls}>
                      <option value="public">{t('user.editProfile.visibilityPublic', 'Public')}</option>
                      <option value="followers">{t('user.editProfile.visibilityFollowers', 'Followers only')}</option>
                      <option value="private">{t('user.editProfile.visibilityPrivate', 'Only me')}</option>
                    </select>
                  </Field>
                  <Field label={t('user.editProfile.followersVisibilityLabel', 'Who can see my followers')}>
                    <select value={pdata.followers_visibility} onChange={setP('followers_visibility')} className={selectCls}>
                      <option value="public">{t('user.editProfile.visibilityEveryone', 'Everyone')}</option>
                      <option value="followers">{t('user.editProfile.visibilityFollowers', 'Followers only')}</option>
                      <option value="private">{t('user.editProfile.visibilityPrivate', 'Only me')}</option>
                    </select>
                  </Field>
                  <Field label={t('user.editProfile.messagingPermissionLabel', 'Who can message me')}>
                    <select value={pdata.messaging_permission} onChange={setP('messaging_permission')} className={selectCls}>
                      <option value="everyone">{t('user.editProfile.visibilityEveryone', 'Everyone')}</option>
                      <option value="followers">{t('user.editProfile.peopleIFollow', 'People I follow')}</option>
                      <option value="nobody">{t('user.editProfile.nobody', 'Nobody')}</option>
                    </select>
                  </Field>
                  <Field label={t('user.editProfile.postVisibilityLabel', 'Default post visibility')}>
                    <select value={pdata.post_visibility} onChange={setP('post_visibility')} className={selectCls}>
                      <option value="public">{t('user.editProfile.visibilityPublic', 'Public')}</option>
                      <option value="followers">{t('user.editProfile.visibilityFollowers', 'Followers only')}</option>
                    </select>
                  </Field>
                  <Toggle
                    label={t('user.editProfile.showActivityLabel', 'Show my activity')}
                    desc={t('user.editProfile.showActivityDesc', 'Let others see events you attend and reels you like')}
                    checked={Boolean(pdata.activity_visibility)}
                    onChange={v => setPdata(prev => ({ ...prev, activity_visibility: v }))}
                  />
                  <Toggle
                    label={t('user.editProfile.showOnlineLabel', 'Show online status')}
                    checked={Boolean(pdata.show_online_status)}
                    onChange={v => setPdata(prev => ({ ...prev, show_online_status: v }))}
                  />
                  <Field label={t('user.editProfile.blockedUsersLabel', 'Blocked users')} hint={t('user.editProfile.blockedUsersHint', 'Usernames separated by commas')}>
                    <input value={pdata.blocked_users} onChange={setP('blocked_users')} placeholder="@user1, @user2" className={inputCls} />
                  </Field>

                  <div className="pt-3 mt-2 border-t border-black/10 dark:border-[#D4E600]/[0.14] space-y-1">
                    <p className="text-xs font-bold text-gray-600 dark:text-[#9AA89A] uppercase tracking-wider">
                      {t('user.editProfile.notificationsDigestSectionTitle', 'Notification & Digest Preferences')}
                    </p>
                    {([
                      {
                        key: 'morning_reminders_enabled',
                        label: t('user.notificationSettings.morningRemindersTitle', 'Morning Reminders'),
                        desc: t('user.notificationSettings.morningRemindersDesc', 'One daily 09:00 local reminder tailored to upcoming events, DJs, and venues in your city.'),
                      },
                      {
                        key: 'weekly_digest_enabled',
                        label: t('user.notificationSettings.weeklyDigestTitle', 'Weekly City Digest'),
                        desc: t('user.notificationSettings.weeklyDigestDesc', 'Every Thursday morning: up to 5 personalized city picks across events, DJs, and venues.'),
                      },
                      {
                        key: 'email_enabled',
                        label: t('user.notificationSettings.emailUpdatesTitle', 'Email Updates'),
                        desc: t('user.notificationSettings.emailUpdatesDesc', 'Personalized weekly digests, receipts, booking updates, and announcements'),
                      },
                    ] as const).map((item) => (
                      <Toggle
                        key={item.key}
                        label={item.label}
                        desc={item.desc}
                        checked={notifPrefs[item.key]}
                        onChange={async (nextVal) => {
                          if (savingNotifKey) return;
                          const prev = notifPrefs[item.key];
                          setNotifPrefs((p) => ({ ...p, [item.key]: nextVal }));
                          setSavingNotifKey(item.key);
                          try {
                            const tk = token();
                            const r = await fetch(`${API_BASE_URL}/notifications/preferences`, {
                              method: 'PUT',
                              headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${tk}`,
                              },
                              body: JSON.stringify({ [item.key]: nextVal }),
                            });
                            if (!r.ok) throw new Error('Save failed');
                            toast.success(t('user.notificationSettings.preferencesUpdated', 'Preferences updated'));
                          } catch {
                            setNotifPrefs((p) => ({ ...p, [item.key]: prev }));
                            toast.error(t('settings.saveFailed', 'Failed to save settings'));
                          } finally {
                            setSavingNotifKey(null);
                          }
                        }}
                      />
                    ))}
                  </div>
                </Section>
              )}

              <button
                onClick={handleSave}
                disabled={isSaving}
                className="w-full h-12 rounded-full bg-[#D4E600] text-[#060D06] font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                {t('user.editProfile.saveChanges', 'Save Changes')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default EditProfile;
