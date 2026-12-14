import { useEffect, useState } from 'react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useTranslation } from 'react-i18next';
import {
    Search,
    UserPlus,
    User,
    ShieldAlert,
    Lock,
    Unlock,
    Mail,
    Loader2,
    X,
    Trash2,
    Award,
    MapPin,
    Eye
} from 'lucide-react';
import { toast } from 'sonner';
import { useAdminStore } from '@/store/adminStore';
import { useAuthStore } from '@/store/authStore';
import { API_BASE_URL } from '@/config/api';
import type { AdminUser } from '@/store/adminStore';
import EntityDetailModal from '@/components/admin/EntityDetailModal';

const ManageUsers = () => {
    const { t } = useTranslation();
    const { users, fetchUsers, frozenUserIds, freezeUser, unfreezeUser } = useAdminStore();
    const { session, profile, cities } = useAuthStore();
    const isSuperAdmin = profile?.role === 'super_admin' || profile?.role_type === 'super_admin';
    const [searchQuery, setSearchQuery] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [showInviteModal, setShowInviteModal] = useState(false);
    const [showBroadcastModal, setShowBroadcastModal] = useState(false);
    const [roleFilter, setRoleFilter] = useState('');
    const [cityFilter, setCityFilter] = useState('');
    const [selectedUserId, setSelectedUserId] = useState<string | number | null>(null);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

    const handleViewUserCard = (userId: string | number) => {
        setSelectedUserId(userId);
        setIsDetailModalOpen(true);
    };

    // Invite form state
    const [inviteForm, setInviteForm] = useState({
        email: '',
        first_name: '',
        last_name: '',
        role: 'user'
    });
    const [sendingInvite, setSendingInvite] = useState(false);

    // Broadcast form state
    const [broadcastSubject, setBroadcastSubject] = useState('');
    const [broadcastMessage, setBroadcastMessage] = useState('');
    const [sendingBroadcast, setSendingBroadcast] = useState(false);

    useEffect(() => {
        loadUsers();
    }, []);

    // Reload users when component becomes visible
    useEffect(() => {
        const handleVisibilityChange = () => {
            if (!document.hidden) {
                loadUsers();
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, []);

    const loadUsers = async () => {
        setIsLoading(true);
        try {
            await fetchUsers(session?.access_token || '');
        } catch (error) {
            console.error('Failed to fetch users:', error);
            toast.error(t('admin.manageUsers.failedToLoadUsers'));
        } finally {
            setIsLoading(false);
        }
    };

    const isFrozen = (userId: string) => frozenUserIds.includes(userId);

    const filteredUsers = users.filter((user: AdminUser) => {
        if (!searchQuery && !roleFilter) return true;
        const q = searchQuery.toLowerCase();
        const matchesSearch = !searchQuery || (
            user.email?.toLowerCase().includes(q) ||
            user.role?.toLowerCase().includes(q) ||
            user.first_name?.toLowerCase().includes(q) ||
            user.last_name?.toLowerCase().includes(q) ||
            `${user.first_name || ''} ${user.last_name || ''}`.trim().toLowerCase().includes(q) ||
            user.preferred_city?.toLowerCase().includes(q)
        );
        const matchesRole = !roleFilter || user.role === roleFilter;
        const matchesCity = !cityFilter || user.preferred_city === cityFilter;
        return matchesSearch && matchesRole && matchesCity;
    });

    const getRoleColor = (role: string) => {
        switch (role) {
            case 'super_admin': return 'text-purple-400 bg-purple-400/10';
            case 'admin': return 'text-red-500 bg-red-500/10';
            case 'business':
            case 'organizer': return 'text-purple-400 bg-purple-400/10';
            case 'dj':
            case 'artist': return 'text-[#d3da0c] bg-[#d3da0c]/10';
            case 'vendor': return 'text-blue-400 bg-blue-400/10';
            default: return 'text-blue-400 bg-blue-400/10';
        }
    };

    const handleInviteUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!inviteForm.email) {
            toast.error(t('admin.manageUsers.emailRequired'));
            return;
        }

        setSendingInvite(true);
        try {
            const token = session?.access_token;
            const res = await fetch(`${API_BASE_URL}/admin/users/invite`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(inviteForm)
            });

            if (res.ok) {
                toast.success(t('admin.manageUsers.invitationSent', { email: inviteForm.email }));
                setShowInviteModal(false);
                setInviteForm({ email: '', first_name: '', last_name: '', role: 'user' });
            } else {
                const err = await res.json();
                toast.error(err.detail || t('admin.manageUsers.failedToSendInvitation'));
            }
        } catch {
            toast.error(t('admin.manageUsers.networkError'));
        } finally {
            setSendingInvite(false);
        }
    };

    const handleSendBroadcast = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!broadcastMessage.trim()) {
            toast.error(t('admin.manageUsers.messageRequired'));
            return;
        }

        setSendingBroadcast(true);
        try {
            const token = session?.access_token;
            const res = await fetch(`${API_BASE_URL}/admin/broadcast`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ subject: broadcastSubject.trim() || undefined, message: broadcastMessage })
            });

            if (res.ok) {
                toast.success(t('admin.manageUsers.broadcastSent'));
                setShowBroadcastModal(false);
                setBroadcastSubject('');
                setBroadcastMessage('');
            } else {
                const err = await res.json();
                toast.error(err.detail || t('admin.manageUsers.failedToSendBroadcast'));
            }
        } catch {
            toast.error(t('admin.manageUsers.networkError'));
        } finally {
            setSendingBroadcast(false);
        }
    };

    const handleDeleteUser = async (userId: string) => {
        if (!confirm(t('admin.manageUsers.confirmDeleteUser'))) return;

        setActionLoading(`delete-${userId}`);
        try {
            const token = session?.access_token;
            const res = await fetch(`${API_BASE_URL}/admin/users/${userId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (res.ok) {
                toast.success(t('admin.manageUsers.userDeleted'));
                loadUsers();
            } else {
                const err = await res.json().catch(() => ({ detail: 'Failed to delete user' }));
                toast.error(err.detail || t('admin.manageUsers.failedToDeleteUser'));
            }
        } catch {
            toast.error(t('admin.manageUsers.networkError'));
        } finally {
            setActionLoading(null);
        }
    };

    const handleToggleVerification = async (userId: string, currentStatus: boolean) => {
        setActionLoading(`verify-${userId}`);
        try {
            const token = session?.access_token;
            const res = await fetch(`${API_BASE_URL}/admin/verification-badge`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ user_id: parseInt(userId), badge_status: !currentStatus })
            });

            if (res.ok) {
                toast.success(currentStatus ? t('admin.manageUsers.verificationRemoved') || 'Verification badge removed' : t('admin.manageUsers.verificationGranted') || 'Verification badge granted');
                loadUsers();
            } else {
                const err = await res.json().catch(() => ({ detail: 'Failed to update verification' }));
                toast.error(err.detail || t('admin.manageUsers.failedToUpdateVerification') || 'Failed to update verification');
            }
        } catch {
            toast.error(t('admin.manageUsers.networkError'));
        } finally {
            setActionLoading(null);
        }
    };

    const ARTIST_SUBROLES = [
        { value: 'DJ', label: t('admin.manageUsers.subroleDj', 'DJ') },
        { value: 'Singer', label: t('admin.manageUsers.subroleSinger', 'Singer') },
        { value: 'MC', label: t('admin.manageUsers.subroleMc', 'MC / Host') },
        { value: 'Dancer', label: t('admin.manageUsers.subroleDancer', 'Dancer') },
        { value: 'Photographer', label: t('admin.manageUsers.subrolePhotographer', 'Photographer') },
        { value: 'Band', label: t('admin.manageUsers.subroleBand', 'Musician / Band') },
        { value: 'Artist', label: t('admin.manageUsers.subroleOtherArtist', 'Other Artist') },
    ];

    const VENDOR_SUBROLES = [
        { value: 'food', label: t('admin.manageUsers.subroleFoodVendor', 'Food Vendor') },
        { value: 'beverage', label: t('admin.manageUsers.subroleBeverage', 'Beverage') },
        { value: 'merch', label: t('admin.manageUsers.subroleMerch', 'Retail & Merch') },
        { value: 'service', label: t('admin.manageUsers.subroleService', 'Services') },
        { value: 'other', label: t('admin.manageUsers.subroleOther', 'Other') },
    ];

    const BUSINESS_SUBROLES = [
        { value: 'organizer', label: t('admin.manageUsers.subroleOrganizer', 'Event Organizer') },
        { value: 'club', label: t('admin.manageUsers.subroleClub', 'Club') },
        { value: 'bar', label: t('admin.manageUsers.subroleBar', 'Bar') },
        { value: 'lounge', label: t('admin.manageUsers.subroleLounge', 'Lounge') },
        { value: 'restaurant', label: t('admin.manageUsers.subroleRestaurant', 'Restaurant') },
        { value: 'venue', label: t('admin.manageUsers.subroleVenue', 'Venue') },
    ];

    const handleEditRole = async (
        userId: string,
        newRole: string,
        subrolePayload?: { artist_type?: string; vendor_type?: string; business_type?: string }
    ) => {
        setActionLoading(`edit-${userId}`);
        try {
            const token = session?.access_token;
            const payload: Record<string, string> = { role: newRole };
            if (subrolePayload?.artist_type) payload.artist_type = subrolePayload.artist_type;
            if (subrolePayload?.vendor_type) payload.vendor_type = subrolePayload.vendor_type;
            if (subrolePayload?.business_type) payload.business_type = subrolePayload.business_type;

            const res = await fetch(`${API_BASE_URL}/admin/users/${userId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                const subLabel = subrolePayload?.artist_type || subrolePayload?.vendor_type || subrolePayload?.business_type;
                toast.success(
                    subLabel
                        ? t('admin.manageUsers.roleUpdatedWithSub', 'Updated role to {{role}} ({{sub}})', { role: newRole, sub: subLabel })
                        : t('admin.manageUsers.userRoleUpdated', 'User role updated')
                );
                loadUsers();
            } else {
                const err = await res.json().catch(() => ({ detail: 'Failed to update role' }));
                toast.error(err.detail || t('admin.manageUsers.failedToUpdateRole'));
            }
        } catch {
            toast.error(t('admin.manageUsers.networkError'));
        } finally {
            setActionLoading(null);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <AdminPageHeader chip={t('admin.manageUsers.chipManagement', 'Management')} title={t('admin.manageUsers.title')} subtitle={t('admin.manageUsers.subtitle')} />
                <button
                    onClick={() => setShowInviteModal(true)}
                    className="px-4 py-2 bg-[#d3da0c] text-black font-extrabold rounded-xl hover:bg-[#b8be0a] transition-colors flex items-center gap-2 shadow-md shadow-[#d3da0c]/20 text-xs sm:text-sm"
                >
                    <UserPlus className="w-4 h-4 text-black stroke-[2.5]" />
                    {t('admin.manageUsers.inviteUser')}
                </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-4">
                <div className="flex-1 relative min-w-0">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
                    <input
                        type="text"
                        placeholder={t('admin.manageUsers.searchPlaceholder')}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 sm:py-3 bg-white dark:bg-[#0F140D] border border-black/10 dark:border-[#1F261E] rounded-xl text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 text-sm focus:border-[#d3da0c] focus:outline-none"
                    />
                </div>
                <div className="grid grid-cols-2 sm:flex gap-2.5 sm:gap-3">
                    <select
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                        className="w-full sm:w-auto px-3 sm:px-4 py-2.5 sm:py-3 bg-white dark:bg-[#0F140D] border border-black/10 dark:border-[#1F261E] rounded-xl text-[#020b00] dark:text-white text-sm focus:border-[#d3da0c] focus:outline-none"
                    >
                        <option value="" className="bg-white dark:bg-[#0F140D]">{t('admin.manageUsers.allRoles')}</option>
                        <option value="user" className="bg-white dark:bg-[#0F140D]">{t('admin.manageUsers.roleUser', 'User')}</option>
                        <option value="business" className="bg-white dark:bg-[#0F140D]">{t('admin.manageUsers.roleBusiness', 'Business')}</option>
                        <option value="artist" className="bg-white dark:bg-[#0F140D]">{t('admin.manageUsers.roleArtist', 'Artist')}</option>
                        <option value="organizer" className="bg-white dark:bg-[#0F140D]">{t('admin.manageUsers.roleOrganizer', 'Organizer')}</option>
                        <option value="admin" className="bg-white dark:bg-[#0F140D]">{t('admin.manageUsers.roleAdmin', 'Admin')}</option>
                        {isSuperAdmin && <option value="super_admin" className="bg-white dark:bg-[#0F140D]">{t('admin.manageUsers.roleSuperAdmin', 'Super Admin')}</option>}
                    </select>
                    <select
                        value={cityFilter}
                        onChange={(e) => setCityFilter(e.target.value)}
                        className="w-full sm:w-auto px-3 sm:px-4 py-2.5 sm:py-3 bg-white dark:bg-[#0F140D] border border-black/10 dark:border-[#1F261E] rounded-xl text-[#020b00] dark:text-white text-sm focus:border-[#d3da0c] focus:outline-none"
                    >
                        <option value="" className="bg-white dark:bg-[#0F140D]">{t('admin.manageUsers.allCities', 'All Cities')}</option>
                        {cities.map((city) => (
                            <option key={city.id} value={city.id} className="bg-white dark:bg-[#0F140D]">{city.name}</option>
                        ))}
                    </select>
                    <button
                        onClick={loadUsers}
                        disabled={isLoading}
                        className="col-span-2 sm:col-span-1 flex items-center justify-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 bg-white dark:bg-[#0F140D] border border-black/10 dark:border-[#1F261E] rounded-xl text-[#020b00] dark:text-white text-sm hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors disabled:opacity-50"
                    >
                        <Loader2 className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                        {t('admin.manageUsers.refresh')}
                    </button>
                </div>
            </div>

            {/* Active filtered count */}
            <div className="flex items-center justify-between text-xs font-semibold text-gray-500 dark:text-[#9AA89A] px-1">
                <span>{t('admin.manageUsers.usersCount', '{{count}} users', { count: filteredUsers.length })}</span>
            </div>

            <div className="bg-white dark:bg-[#111111] rounded-2xl overflow-hidden border border-black/8 dark:border-[#D4E600]/[0.14] shadow-xs dark:shadow-none">
                {isLoading ? (
                    <div className="flex justify-center py-20">
                        <Loader2 className="w-8 h-8 text-[#d3da0c] animate-spin" />
                    </div>
                ) : filteredUsers.length === 0 ? (
                    <div className="text-center py-20">
                        <User className="w-12 h-12 text-gray-400 dark:text-gray-600 mx-auto mb-4" />
                        <h3 className="text-[#020b00] dark:text-white font-semibold text-lg mb-2">
                            {searchQuery || roleFilter ? t('admin.manageUsers.noMatchingUsers') : t('admin.manageUsers.noUsersFound')}
                        </h3>
                        <p className="text-gray-500 dark:text-gray-400">
                            {searchQuery || roleFilter ? t('admin.manageUsers.tryAdjustingFilters') : t('admin.manageUsers.usersWillAppearHere')}
                        </p>
                    </div>
                ) : (
                    <>
                    {/* Mobile Native Card List */}
                    <div className="md:hidden divide-y divide-black/5 dark:divide-white/5">
                        {filteredUsers.map((user: AdminUser) => (
                            <div key={user.id} className={`p-4 space-y-3 ${isFrozen(user.id) ? 'opacity-60' : ''}`}>
                                <div className="flex items-start justify-between gap-3">
                                    <div
                                        onClick={() => handleViewUserCard(user.id)}
                                        className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                                    >
                                        <div className="w-11 h-11 rounded-xl bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-gray-500 dark:text-gray-400 relative overflow-hidden shrink-0">
                                            {user.avatar_url ? (
                                                <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
                                            ) : (
                                                <User className="w-5 h-5" />
                                            )}
                                            {isFrozen(user.id) && (
                                                <div className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 rounded-full flex items-center justify-center border-2 border-white dark:border-[#111111]">
                                                    <Lock className="w-2 h-2 text-white" />
                                                </div>
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[#020b00] dark:text-white font-semibold text-sm truncate">
                                                {`${user.first_name || ''} ${user.last_name || ''}`.trim() || t('admin.manageUsers.unknownName', 'Unknown')}
                                            </p>
                                            <p className="text-gray-500 dark:text-gray-400 text-xs truncate">{user.email}</p>
                                        </div>
                                    </div>
                                    {user.status === 'suspended' || isFrozen(user.id) ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 text-red-500 text-[0.625rem] font-bold uppercase shrink-0">
                                            <ShieldAlert className="w-3 h-3" />
                                            {user.status === 'suspended' ? t('admin.manageUsers.statusSuspended') : t('admin.manageUsers.statusFrozen')}
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-500/10 text-green-600 dark:text-green-400 text-[0.625rem] font-bold uppercase shrink-0">
                                            <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                                            {t('admin.manageUsers.statusActive')}
                                        </span>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 dark:text-gray-400">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <select
                                            value={user.role}
                                            onChange={(e) => handleEditRole(user.id, e.target.value)}
                                            disabled={actionLoading === `edit-${user.id}` || user.role === 'super_admin' || (user.role === 'admin' && !isSuperAdmin)}
                                            className={`px-2.5 py-1 rounded-lg text-[0.6875rem] uppercase tracking-wider border-0 ${getRoleColor(user.role)} disabled:opacity-50`}
                                        >
                                            <option value="user" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleUser', 'User')}</option>
                                            <option value="business" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleBusiness', 'Business')}</option>
                                            <option value="artist" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleArtist', 'Artist')}</option>
                                            <option value="organizer" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleOrganizer', 'Organizer')}</option>
                                            <option value="admin" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleAdmin', 'Admin')}</option>
                                            {isSuperAdmin && <option value="super_admin" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleSuperAdmin', 'Super Admin')}</option>}
                                        </select>
                                        {user.role === 'artist' && (
                                            <select
                                                value={user.artist_profile?.artist_type || 'Artist'}
                                                onChange={(e) => handleEditRole(user.id, 'artist', { artist_type: e.target.value })}
                                                disabled={actionLoading === `edit-${user.id}`}
                                                aria-label={t('admin.manageUsers.artistSubroleAria', 'Artist subrole')}
                                                className="px-2 py-1 rounded-lg text-[0.6875rem] bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-[#D4E600]/[0.14] text-[#020b00] dark:text-gray-200 disabled:opacity-50"
                                            >
                                                {ARTIST_SUBROLES.map(opt => (
                                                    <option key={opt.value} value={opt.value} className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{opt.label}</option>
                                                ))}
                                            </select>
                                        )}
                                        {(user.role === 'business' || user.role === 'organizer') && (
                                            <select
                                                value={(user.business_profile?.business_type || 'organizer').toLowerCase()}
                                                onChange={(e) => handleEditRole(user.id, user.role, { business_type: e.target.value })}
                                                disabled={actionLoading === `edit-${user.id}`}
                                                aria-label={t('admin.manageUsers.businessSubroleAria', 'Business subrole')}
                                                className="px-2 py-1 rounded-lg text-[0.6875rem] bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-[#D4E600]/[0.14] text-[#020b00] dark:text-gray-200 disabled:opacity-50"
                                            >
                                                {BUSINESS_SUBROLES.map(opt => (
                                                    <option key={opt.value} value={opt.value} className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{opt.label}</option>
                                                ))}
                                            </select>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-3">
                                        {user.preferred_city && (
                                            <span className="inline-flex items-center gap-1">
                                                <MapPin className="w-3 h-3 text-[#d3da0c]" />
                                                {cities.find(c => c.id === user.preferred_city)?.name || user.preferred_city}
                                            </span>
                                        )}
                                        <span>{user.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}</span>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 pt-1">
                                    <button
                                        onClick={() => handleViewUserCard(user.id)}
                                        className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-neutral-100 dark:bg-white/[0.06] text-xs font-semibold text-[#020b00] dark:text-white active:scale-95 transition-all"
                                    >
                                        <Eye className="w-3.5 h-3.5 text-[#d3da0c]" />
                                        {t('admin.manageUsers.detailsButton', 'Details')}
                                    </button>
                                    <button
                                        onClick={() => handleToggleVerification(user.id, !!user.is_verified)}
                                        disabled={actionLoading === `verify-${user.id}` || user.role === 'super_admin' || (user.role === 'admin' && !isSuperAdmin)}
                                        className={`p-2.5 rounded-xl transition-colors disabled:opacity-50 ${user.is_verified ? 'bg-[#d3da0c]/20 text-yellow-700 dark:text-[#d3da0c]' : 'bg-neutral-100 dark:bg-white/[0.06] text-gray-500 dark:text-gray-400'}`}
                                        aria-label={t('admin.manageUsers.toggleVerificationAria', 'Toggle verification')}
                                    >
                                        {actionLoading === `verify-${user.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
                                    </button>
                                    {isFrozen(user.id) || user.status === 'suspended' ? (
                                        <button
                                            onClick={async () => {
                                                unfreezeUser(session?.access_token || '', user.id);
                                                try {
                                                    const token = session?.access_token;
                                                    await fetch(`${API_BASE_URL}/admin/users/${user.id}/activate`, {
                                                        method: 'POST',
                                                        headers: { 'Authorization': `Bearer ${token}` }
                                                    });
                                                    toast.success(t('admin.manageUsers.accountRestored'));
                                                    loadUsers();
                                                } catch {
                                                    toast.error(t('admin.manageUsers.failedToRestoreAccount'));
                                                }
                                            }}
                                            className="p-2.5 bg-green-500/10 text-green-600 dark:text-green-400 rounded-xl"
                                            aria-label={t('admin.manageUsers.restoreAccessTitle', 'Restore access')}
                                        >
                                            <Unlock className="w-4 h-4" />
                                        </button>
                                    ) : (
                                        <button
                                            onClick={async () => {
                                                if (user.role === 'super_admin') return toast.error(t('admin.manageUsers.cannotFreezeSuperAdmin', 'Cannot freeze super admin'));
                                                if (user.role === 'admin' && !isSuperAdmin) return toast.error(t('admin.manageUsers.cannotFreezeAdmin', 'Cannot freeze another admin'));
                                                freezeUser(session?.access_token || '', user.id);
                                                try {
                                                    const token = session?.access_token;
                                                    await fetch(`${API_BASE_URL}/admin/users/${user.id}/suspend`, {
                                                        method: 'POST',
                                                        headers: { 'Authorization': `Bearer ${token}` }
                                                    });
                                                    toast.error(t('admin.manageUsers.accountLocked'));
                                                    loadUsers();
                                                } catch {
                                                    toast.error(t('admin.manageUsers.failedToLockAccount'));
                                                }
                                            }}
                                            disabled={user.role === 'super_admin' || (user.role === 'admin' && !isSuperAdmin)}
                                            className="p-2.5 bg-red-500/10 text-red-500 rounded-xl disabled:opacity-50"
                                            aria-label={t('admin.manageUsers.suspendUserAria', 'Suspend user')}
                                        >
                                            <Lock className="w-4 h-4" />
                                        </button>
                                    )}
                                    <button
                                        onClick={() => handleDeleteUser(user.id)}
                                        disabled={actionLoading === `delete-${user.id}` || user.role === 'super_admin' || (user.role === 'admin' && !isSuperAdmin)}
                                        className="p-2.5 bg-neutral-100 dark:bg-white/[0.06] text-gray-500 hover:text-red-500 rounded-xl disabled:opacity-50"
                                        aria-label={t('admin.manageUsers.deleteUserTitle', 'Delete user')}
                                    >
                                        {actionLoading === `delete-${user.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-black/8 dark:border-[#D4E600]/[0.14] bg-neutral-50 dark:bg-white/5">
                                <th className="px-6 py-4 text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wider">{t('admin.manageUsers.identityHeader')}</th>
                                <th className="px-6 py-4 text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wider">{t('admin.manageUsers.accessLevelHeader')}</th>
                                <th className="px-6 py-4 text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wider">{t('admin.manageUsers.cityHeader') || 'City'}</th>
                                <th className="px-6 py-4 text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wider">{t('admin.manageUsers.joinDateHeader')}</th>
                                <th className="px-6 py-4 text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wider">{t('admin.manageUsers.securityStateHeader')}</th>
                                <th className="px-6 py-4 text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wider text-right">{t('admin.manageUsers.overridesHeader')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-black/5 dark:divide-white/5">
                            {filteredUsers.map((user: AdminUser) => (
                                <tr key={user.id} className={`hover:bg-neutral-50/70 dark:hover:bg-white/5 transition-colors ${isFrozen(user.id) ? 'opacity-50' : ''}`}>
                                    <td className="px-6 py-4">
                                         <div 
                                            onClick={() => handleViewUserCard(user.id)}
                                            className="flex items-center gap-4 cursor-pointer group"
                                            title={t('admin.manageUsers.viewDetailedUserCardTitle', 'Click to view detailed user card')}
                                         >
                                            <div className="w-10 h-10 rounded-xl bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-gray-500 dark:text-gray-400 relative overflow-hidden group-hover:ring-2 group-hover:ring-[#d3da0c] transition-all">
                                                {user.avatar_url ? (
                                                    <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
                                                ) : (
                                                    <User className="w-5 h-5 group-hover:text-[#d3da0c] transition-colors" />
                                                )}
                                                {isFrozen(user.id) && (
                                                    <div className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full flex items-center justify-center border-2 border-white dark:border-[#111111]">
                                                        <Lock className="w-2 h-2 text-white" />
                                                    </div>
                                                )}
                                            </div>
                                            <div>
                                                <p className="text-[#020b00] dark:text-white font-medium group-hover:text-[#d3da0c] transition-colors flex items-center gap-1.5">
                                                    {`${user.first_name || ''} ${user.last_name || ''}`.trim() || t('admin.manageUsers.unknownName', 'Unknown')}
                                                    <Eye className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[#d3da0c] transition-opacity" />
                                                </p>
                                                <p className="text-gray-500 dark:text-gray-400 text-xs">{user.email}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <select
                                                value={user.role}
                                                onChange={(e) => handleEditRole(user.id, e.target.value)}
                                                disabled={actionLoading === `edit-${user.id}` || user.role === 'super_admin' || (user.role === 'admin' && !isSuperAdmin)}
                                                className={`px-2.5 py-1 rounded text-[0.6875rem] uppercase tracking-wider border-0 cursor-pointer ${getRoleColor(user.role)} disabled:opacity-50`}
                                            >
                                                <option value="user" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleUser', 'User')}</option>
                                                <option value="business" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleBusiness', 'Business')}</option>
                                                <option value="artist" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleArtist', 'Artist')}</option>
                                                <option value="organizer" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleOrganizer', 'Organizer')}</option>
                                                <option value="admin" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleAdmin', 'Admin')}</option>
                                                {isSuperAdmin && <option value="super_admin" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleSuperAdmin', 'Super Admin')}</option>}
                                            </select>

                                            {user.role === 'artist' && (
                                                <select
                                                    value={user.artist_profile?.artist_type || 'Artist'}
                                                    onChange={(e) => handleEditRole(user.id, 'artist', { artist_type: e.target.value })}
                                                    disabled={actionLoading === `edit-${user.id}`}
                                                    aria-label={t('admin.manageUsers.artistSubroleAria', 'Artist subrole')}
                                                    className="px-2 py-1 rounded text-[0.6875rem] bg-neutral-100 dark:bg-white/[0.04] border border-black/10 dark:border-white/[0.1] text-[#020b00] dark:text-gray-200 cursor-pointer focus:border-[#d3da0c]/60 focus:outline-none disabled:opacity-50"
                                                >
                                                    {ARTIST_SUBROLES.map(opt => (
                                                        <option key={opt.value} value={opt.value} className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{opt.label}</option>
                                                    ))}
                                                </select>
                                            )}

                                            {(user.role === 'business' || user.role === 'organizer') && (
                                                <select
                                                    value={(user.business_profile?.business_type || 'organizer').toLowerCase()}
                                                    onChange={(e) => handleEditRole(user.id, user.role, { business_type: e.target.value })}
                                                    disabled={actionLoading === `edit-${user.id}`}
                                                    aria-label={t('admin.manageUsers.businessSubroleAria', 'Business subrole')}
                                                    className="px-2 py-1 rounded text-[0.6875rem] bg-neutral-100 dark:bg-white/[0.04] border border-black/10 dark:border-white/[0.1] text-[#020b00] dark:text-gray-200 cursor-pointer focus:border-[#d3da0c]/60 focus:outline-none disabled:opacity-50"
                                                >
                                                    {BUSINESS_SUBROLES.map(opt => (
                                                        <option key={opt.value} value={opt.value} className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{opt.label}</option>
                                                    ))}
                                                </select>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        {user.preferred_city ? (
                                            <span className="inline-flex items-center gap-1.5 text-gray-700 dark:text-gray-300 text-xs">
                                                <MapPin className="w-3 h-3 text-[#d3da0c]" />
                                                {cities.find(c => c.id === user.preferred_city)?.name || user.preferred_city.charAt(0).toUpperCase() + user.preferred_city.slice(1)}
                                            </span>
                                        ) : (
                                            <span className="text-gray-400 dark:text-gray-600 text-xs">—</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                                        {user.created_at ? new Date(user.created_at).toLocaleDateString() : t('admin.manageUsers.notApplicable')}
                                    </td>
                                    <td className="px-6 py-4">
                                        {user.status === 'suspended' || isFrozen(user.id) ? (
                                            <span className="inline-flex items-center gap-1.5 text-red-500 text-xs font-bold uppercase">
                                                <ShieldAlert className="w-3.5 h-3.5" />
                                                {user.status === 'suspended' ? t('admin.manageUsers.statusSuspended') : t('admin.manageUsers.statusFrozen')}
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1.5 text-green-600 dark:text-green-500 text-xs font-bold uppercase">
                                                <span className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]" />
                                                {t('admin.manageUsers.statusActive')}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <button
                                                onClick={() => handleViewUserCard(user.id)}
                                                className="p-2 rounded-lg bg-neutral-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 hover:text-[#d3da0c] hover:bg-[#d3da0c]/10 transition-colors"
                                                title={t('admin.manageUsers.viewCardPerformanceTitle', 'View User Card & Performance')}
                                            >
                                                <Eye className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => handleDeleteUser(user.id)}
                                                disabled={actionLoading === `delete-${user.id}` || user.role === 'super_admin' || (user.role === 'admin' && !isSuperAdmin)}
                                                className="p-2 text-gray-400 hover:text-red-500 transition-colors disabled:opacity-50"
                                                title={t('admin.manageUsers.deleteUserTitle')}
                                            >
                                                {actionLoading === `delete-${user.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                            </button>
                                            <button
                                                onClick={() => handleToggleVerification(user.id, !!user.is_verified)}
                                                disabled={actionLoading === `verify-${user.id}` || user.role === 'super_admin' || (user.role === 'admin' && !isSuperAdmin)}
                                                className={`p-2 rounded-lg transition-colors disabled:opacity-50 ${user.is_verified ? 'bg-[#d3da0c]/20 text-yellow-700 dark:text-[#d3da0c] hover:bg-[#d3da0c]/30' : 'bg-neutral-100 dark:bg-white/5 text-gray-500 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-white/10'}`}
                                                title={user.is_verified ? (t('admin.manageUsers.removeVerificationTitle') || 'Remove verification badge') : (t('admin.manageUsers.grantVerificationTitle') || 'Grant verification badge')}
                                            >
                                                {actionLoading === `verify-${user.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
                                            </button>
                                            {isFrozen(user.id) || user.status === 'suspended' ? (
                                                <button
                                                    onClick={async () => {
                                                        unfreezeUser(session?.access_token || '', user.id);
                                                        try {
                                                            const token = session?.access_token;
                                                            await fetch(`${API_BASE_URL}/admin/users/${user.id}/activate`, {
                                                                method: 'POST',
                                                                headers: { 'Authorization': `Bearer ${token}` }
                                                            });
                                                            toast.success(t('admin.manageUsers.accountRestored'));
                                                            loadUsers();
                                                        } catch {
                                                            toast.error(t('admin.manageUsers.failedToRestoreAccount'));
                                                        }
                                                    }}
                                                    disabled={actionLoading === `activate-${user.id}`}
                                                    className="p-2 bg-green-500/10 text-green-600 dark:text-green-500 rounded-lg hover:bg-green-500/20 transition-colors disabled:opacity-50"
                                                    title={t('admin.manageUsers.restoreAccessTitle')}
                                                >
                                                    <Unlock className="w-4 h-4" />
                                                </button>
                                            ) : (
                                                <button
                                                    onClick={async () => {
                                                        if (user.role === 'super_admin') return toast.error(t('admin.manageUsers.cannotFreezeSuperAdmin', 'Cannot freeze super admin'));
                                                        if (user.role === 'admin' && !isSuperAdmin) return toast.error(t('admin.manageUsers.cannotFreezeAdmin', 'Cannot freeze another admin'));
                                                        freezeUser(session?.access_token || '', user.id);
                                                        try {
                                                            const token = session?.access_token;
                                                            await fetch(`${API_BASE_URL}/admin/users/${user.id}/suspend`, {
                                                                method: 'POST',
                                                                headers: { 'Authorization': `Bearer ${token}` }
                                                             });
                                                            toast.error(t('admin.manageUsers.accountLocked'));
                                                            loadUsers();
                                                        } catch {
                                                            toast.error(t('admin.manageUsers.failedToLockAccount'));
                                                        }
                                                    }}
                                                    disabled={user.role === 'super_admin' || (user.role === 'admin' && !isSuperAdmin)}
                                                    className="p-2 bg-red-500/10 text-red-500 rounded-lg hover:bg-red-500/20 transition-colors disabled:opacity-50"
                                                    title={t('admin.manageUsers.freezeAccountTitle')}
                                                >
                                                    <Lock className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    </div>
                    </>
                )}
            </div>

            <div className="flex items-center justify-between p-6 bg-white dark:bg-[#111111] rounded-2xl border border-black/8 dark:border-[#D4E600]/[0.14] shadow-xs dark:shadow-none">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-500/20 text-blue-600 dark:text-blue-400 rounded-lg">
                        <Mail className="w-5 h-5" />
                    </div>
                    <div>
                        <p className="text-[#020b00] dark:text-white text-sm font-medium">{t('admin.manageUsers.broadcastTitle')}</p>
                        <p className="text-gray-500 dark:text-gray-400 text-xs">{t('admin.manageUsers.broadcastSubtitle')}</p>
                    </div>
                </div>
                <button
                    onClick={() => setShowBroadcastModal(true)}
                    className="px-4 py-2 bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-[#D4E600]/[0.14] text-[#020b00] dark:text-white rounded-lg hover:bg-neutral-200 dark:hover:bg-white/10 transition-colors text-xs font-bold uppercase tracking-widest"
                >
                    {t('admin.manageUsers.draftMessage')}
                </button>
            </div>

            {/* Invite User Modal */}
            {showInviteModal && (
                <div className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-xs flex items-center justify-center z-[80] p-4">
                    <div className="bg-white dark:bg-[#111111] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-2xl p-6 w-full max-w-md shadow-2xl">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="text-xl font-semibold text-[#020b00] dark:text-white">{t('admin.manageUsers.inviteNewUser')}</h3>
                            <button
                                onClick={() => setShowInviteModal(false)}
                                className="p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-lg text-gray-500 dark:text-gray-400"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={handleInviteUser} className="space-y-4">
                            <div>
                                <label className="block text-gray-700 dark:text-gray-400 text-sm mb-2">{t('admin.manageUsers.emailLabel')}</label>
                                <input
                                    type="email"
                                    value={inviteForm.email}
                                    onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                                    className="w-full px-4 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-[#D4E600]/[0.14] rounded-lg text-[#020b00] dark:text-white focus:border-[#d3da0c] focus:outline-none"
                                    required
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-gray-700 dark:text-gray-400 text-sm mb-2">{t('admin.manageUsers.firstNameLabel')}</label>
                                    <input
                                        type="text"
                                        value={inviteForm.first_name}
                                        onChange={(e) => setInviteForm({ ...inviteForm, first_name: e.target.value })}
                                        className="w-full px-4 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-[#D4E600]/[0.14] rounded-lg text-[#020b00] dark:text-white focus:border-[#d3da0c] focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-gray-700 dark:text-gray-400 text-sm mb-2">{t('admin.manageUsers.lastNameLabel')}</label>
                                    <input
                                        type="text"
                                        value={inviteForm.last_name}
                                        onChange={(e) => setInviteForm({ ...inviteForm, last_name: e.target.value })}
                                        className="w-full px-4 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-[#D4E600]/[0.14] rounded-lg text-[#020b00] dark:text-white focus:border-[#d3da0c] focus:outline-none"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-gray-700 dark:text-gray-400 text-sm mb-2">{t('admin.manageUsers.roleLabel')}</label>
                                <select
                                    value={inviteForm.role}
                                    onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value })}
                                    className="w-full px-4 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-[#D4E600]/[0.14] rounded-lg text-[#020b00] dark:text-white focus:border-[#d3da0c] focus:outline-none"
                                >
                                    <option value="user" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleUser', 'User')}</option>
                                    <option value="business" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleBusiness', 'Business')}</option>
                                    <option value="artist" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleArtist', 'Artist')}</option>
                                    <option value="organizer" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleOrganizer', 'Organizer')}</option>
                                    <option value="admin" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('admin.manageUsers.roleAdmin', 'Admin')}</option>
                                </select>
                            </div>
                            <button
                                type="submit"
                                disabled={sendingInvite}
                                className="w-full py-3 bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black font-bold rounded-lg hover:bg-neutral-800 dark:hover:bg-[#bbc10b] disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
                            >
                                {sendingInvite ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                                {t('admin.manageUsers.sendInvitation')}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Broadcast Modal */}
            {showBroadcastModal && (
                <div className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-xs flex items-center justify-center z-[80] p-4">
                    <div className="bg-white dark:bg-[#111111] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-2xl p-6 w-full max-w-lg shadow-2xl">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="text-xl font-semibold text-[#020b00] dark:text-white">{t('admin.manageUsers.broadcastMessageTitle')}</h3>
                            <button
                                onClick={() => setShowBroadcastModal(false)}
                                className="p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-lg text-gray-500 dark:text-gray-400"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={handleSendBroadcast} className="space-y-4">
                            <div>
                                <label className="block text-gray-700 dark:text-gray-400 text-sm mb-2">{t('admin.manageUsers.subjectLabel') || 'Subject (optional)'}</label>
                                <input
                                    type="text"
                                    value={broadcastSubject}
                                    onChange={(e) => setBroadcastSubject(e.target.value)}
                                    className="w-full px-4 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-[#D4E600]/[0.14] rounded-lg text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#d3da0c] focus:outline-none"
                                    placeholder={t('admin.manageUsers.subjectPlaceholder') || 'Announcement from Sound It'}
                                />
                            </div>
                            <div>
                                <label className="block text-gray-700 dark:text-gray-400 text-sm mb-2">{t('admin.manageUsers.messageLabel')}</label>
                                <textarea
                                    value={broadcastMessage}
                                    onChange={(e) => setBroadcastMessage(e.target.value)}
                                    rows={4}
                                    className="w-full px-4 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-[#D4E600]/[0.14] rounded-lg text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#d3da0c] focus:outline-none resize-none"
                                    placeholder={t('admin.manageUsers.broadcastPlaceholder')}
                                    required
                                />
                            </div>
                            <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                                <Mail className="w-4 h-4" />
                                <span>{t('admin.manageUsers.broadcastHint')}</span>
                            </div>
                            <button
                                type="submit"
                                disabled={sendingBroadcast}
                                className="w-full py-3 bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black font-bold rounded-lg hover:bg-neutral-800 dark:hover:bg-[#bbc10b] disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
                            >
                                {sendingBroadcast ? <Loader2 className="w-5 h-5 animate-spin" /> : <Mail className="w-5 h-5" />}
                                {t('admin.manageUsers.sendBroadcast')}
                            </button>
                        </form>
                    </div>
                </div>
            )}
            {/* User Detail & Performance Card Modal */}
            <EntityDetailModal
                isOpen={isDetailModalOpen}
                onClose={() => {
                    setIsDetailModalOpen(false);
                    setSelectedUserId(null);
                }}
                type="user"
                entityId={selectedUserId}
                onUpdated={loadUsers}
            />
        </div>
    );
};

export default ManageUsers;
