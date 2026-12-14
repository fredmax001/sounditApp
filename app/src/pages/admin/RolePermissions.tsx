import { useState, useEffect } from 'react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/authStore';
import { useAdminStore } from '@/store/adminStore';
import { API_BASE_URL } from '@/config/api';
import { toast } from 'sonner';
import {
  Shield, Check, X, Loader2, UserCog, Crown, AlertTriangle,
  Plus, Trash2, Save, ChevronDown, ChevronUp, UserPlus, Mail
} from 'lucide-react';

interface PermissionDef {
  key: string;
  label: string;
  labelKey?: string;
  category: string;
  categoryKey?: string;
}

interface Admin {
  id: number;
  first_name?: string;
  last_name?: string;
  email: string;
  role: string;
  admin_role_id?: number | null;
}

const AVAILABLE_PERMISSIONS: PermissionDef[] = [
  { key: 'dashboard', label: 'Dashboard', labelKey: 'admin.rolePermissions.permDashboard', category: 'Core', categoryKey: 'admin.rolePermissions.catCore' },
  { key: 'analytics_read', label: 'View Analytics', labelKey: 'admin.rolePermissions.permAnalyticsRead', category: 'Core', categoryKey: 'admin.rolePermissions.catCore' },
  { key: 'users_read', label: 'View Users & Profiles', labelKey: 'admin.rolePermissions.permUsersRead', category: 'Platform', categoryKey: 'admin.rolePermissions.catPlatform' },
  { key: 'events_read', label: 'View Events & Bookings', labelKey: 'admin.rolePermissions.permEventsRead', category: 'Platform', categoryKey: 'admin.rolePermissions.catPlatform' },
  { key: 'financials_read', label: 'View Financials', labelKey: 'admin.rolePermissions.permFinancialsRead', category: 'Finance', categoryKey: 'admin.rolePermissions.catFinance' },
  { key: 'subscriptions_read', label: 'View Subscriptions', labelKey: 'admin.rolePermissions.permSubscriptionsRead', category: 'Finance', categoryKey: 'admin.rolePermissions.catFinance' },
  { key: 'content_read', label: 'View Content', labelKey: 'admin.rolePermissions.permContentRead', category: 'Content', categoryKey: 'admin.rolePermissions.catContent' },
  { key: 'marketing_read', label: 'View Marketing', labelKey: 'admin.rolePermissions.permMarketingRead', category: 'Marketing', categoryKey: 'admin.rolePermissions.catMarketing' },
  { key: 'support_read', label: 'View Support & Community', labelKey: 'admin.rolePermissions.permSupportRead', category: 'Support', categoryKey: 'admin.rolePermissions.catSupport' },
  { key: 'verifications_read', label: 'View Verifications', labelKey: 'admin.rolePermissions.permVerificationsRead', category: 'Verification', categoryKey: 'admin.rolePermissions.catVerification' },
  { key: 'settings_read', label: 'View Settings & Logs', labelKey: 'admin.rolePermissions.permSettingsRead', category: 'System', categoryKey: 'admin.rolePermissions.catSystem' },
  { key: 'admins_write', label: 'Manage Admin Roles', labelKey: 'admin.rolePermissions.permAdminsWrite', category: 'System', categoryKey: 'admin.rolePermissions.catSystem' },
];

const CATEGORY_COLORS: Record<string, string> = {
  Core: 'text-blue-400',
  Platform: 'text-purple-400',
  Finance: 'text-green-400',
  Content: 'text-orange-400',
  Marketing: 'text-pink-400',
  Support: 'text-cyan-400',
  Verification: 'text-yellow-400',
  System: 'text-red-400',
};

const RolePermissions = () => {
  const { t } = useTranslation();
  const { session, isSuperAdmin } = useAuthStore();
  const {
    adminRoles,
    fetchAdminRoles,
    createAdminRole,
    updateAdminRole,
    deleteAdminRole,
    assignAdminRole,
    inviteAdminUser
  } = useAdminStore();
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [permissions, setPermissions] = useState<PermissionDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Role editor state
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', description: '', permissions: [] as string[] });
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', description: '', permissions: [] as string[] });
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteForm, setInviteForm] = useState({ email: '', role_id: 0, first_name: '', last_name: '' });
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        fetchAdminRoles(session?.access_token || ''),
        loadAdmins(),
        loadPermissions(),
      ]);
    } catch {
      toast.error(t('admin.rolePermissions.failedToLoadRolesData', 'Failed to load roles data'));
    } finally {
      setLoading(false);
    }
  };

  const loadAdmins = async () => {
    const res = await fetch(`${API_BASE_URL}/admin/admins`, {
      headers: { Authorization: `Bearer ${session?.access_token}` }
    });
    if (res.ok) setAdmins(await res.json());
  };

  const loadPermissions = async () => {
    const res = await fetch(`${API_BASE_URL}/admin/permissions`, {
      headers: { Authorization: `Bearer ${session?.access_token}` }
    });
    if (res.ok) {
      const data = await res.json();
      setPermissions(data);
    }
  };

  const selectedRole = adminRoles.find(r => r.id === selectedRoleId);

  const handleSelectRole = (roleId: number) => {
    setSelectedRoleId(roleId);
    const role = adminRoles.find(r => r.id === roleId);
    if (role) {
      setEditForm({
        name: role.name,
        description: role.description || '',
        permissions: role.permissions || [],
      });
      setIsEditing(false);
    }
  };

  const handleTogglePermission = (key: string, formType: 'edit' | 'create') => {
    const target = formType === 'edit' ? editForm : createForm;
    const setter = formType === 'edit' ? setEditForm : setCreateForm;
    const has = target.permissions.includes(key);
    setter({
      ...target,
      permissions: has ? target.permissions.filter(p => p !== key) : [...target.permissions, key],
    });
  };

  const handleSaveRole = async () => {
    if (!selectedRole) return;
    setActionLoading('save-role');
    try {
      await updateAdminRole(session?.access_token || '', selectedRole.id, {
        name: editForm.name,
        description: editForm.description,
        permissions: editForm.permissions,
      });
      toast.success(t('admin.rolePermissions.roleUpdated', 'Role updated'));
      setIsEditing(false);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || t('admin.rolePermissions.failedToUpdateRole', 'Failed to update role');
      toast.error(msg);
    } finally {
      setActionLoading(null);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name.trim()) {
      toast.error(t('admin.rolePermissions.roleNameRequired', 'Role name is required'));
      return;
    }
    setActionLoading('create-role');
    try {
      await createAdminRole(session?.access_token || '', {
        name: createForm.name,
        description: createForm.description,
        permissions: createForm.permissions,
      });
      toast.success(t('admin.rolePermissions.roleCreated', 'Role created'));
      setShowCreateForm(false);
      setCreateForm({ name: '', description: '', permissions: [] });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || t('admin.rolePermissions.failedToCreateRole', 'Failed to create role');
      toast.error(msg);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteRole = async (id: number) => {
    const targetRole = adminRoles.find(r => r.id === id);
    const confirmMsg = targetRole && targetRole.user_count > 0
      ? t('admin.rolePermissions.confirmDeleteRoleWithUsers', 'Are you sure you want to delete the "{{name}}" role? This will also unassign {{count}} user(s) from this role.', {
          name: targetRole.name,
          count: targetRole.user_count,
        })
      : t('admin.rolePermissions.confirmDeleteRole', 'Are you sure you want to delete this role?');
    if (!confirm(confirmMsg)) return;
    setActionLoading(`delete-${id}`);
    try {
      await deleteAdminRole(session?.access_token || '', id);
      toast.success(t('admin.rolePermissions.roleDeletedSuccess', 'Role deleted successfully'));
      if (selectedRoleId === id) {
        setSelectedRoleId(null);
        setIsEditing(false);
      }
      await loadAdmins();
    } catch (err: unknown) {
      const errData = (err as { response?: { data?: { detail?: string; error?: { message?: string } } } })?.response?.data;
      const msg = errData?.error?.message || errData?.detail || t('admin.rolePermissions.failedToDeleteRole', 'Failed to delete role');
      toast.error(msg);
    } finally {
      setActionLoading(null);
    }
  };

  const handleAssignRole = async (userId: number, roleId: number | null) => {
    if (roleId === -1 && !confirm(t('admin.rolePermissions.confirmRevokeAdminAccess', 'Revoke admin access for this user?'))) return;
    setActionLoading(`assign-${userId}`);
    try {
      await assignAdminRole(session?.access_token || '', String(userId), roleId);
      toast.success(
        roleId === -1
          ? t('admin.rolePermissions.adminAccessRevoked', 'Admin access revoked')
          : roleId
          ? t('admin.rolePermissions.roleAssigned', 'Role assigned')
          : t('admin.rolePermissions.roleUnassigned', 'Role unassigned')
      );
      await loadAdmins();
      await fetchAdminRoles(session?.access_token || '');
    } catch (err: unknown) {
      const errData = (err as { response?: { data?: { detail?: string; error?: { message?: string } } } })?.response?.data;
      const msg = errData?.error?.message || errData?.detail || t('admin.rolePermissions.failedToAssignRole', 'Failed to assign role');
      toast.error(msg);
    } finally {
      setActionLoading(null);
    }
  };

  const handleInviteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteForm.email.trim()) {
      toast.error(t('admin.rolePermissions.emailRequired', 'Email is required'));
      return;
    }
    if (!inviteForm.role_id) {
      toast.error(t('admin.rolePermissions.selectRoleToInvite', 'Please select a role to invite'));
      return;
    }
    setActionLoading('invite-admin');
    try {
      await inviteAdminUser(session?.access_token || '', {
        email: inviteForm.email.trim(),
        role_id: Number(inviteForm.role_id),
        first_name: inviteForm.first_name.trim() || undefined,
        last_name: inviteForm.last_name.trim() || undefined,
      });
      toast.success(t('admin.rolePermissions.invitationSentTo', 'Invitation sent to {{email}}', { email: inviteForm.email }));
      setShowInviteModal(false);
      setInviteForm({ email: '', role_id: 0, first_name: '', last_name: '' });
      await loadAdmins();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || t('admin.rolePermissions.failedToSendInvitation', 'Failed to send invitation');
      toast.error(msg);
    } finally {
      setActionLoading(null);
    }
  };

  const groupedPermissions = permissions.length > 0 ? permissions : AVAILABLE_PERMISSIONS;
  const categories = [...new Set(groupedPermissions.map(p => p.category))];

  const getPermissionLabel = (perm: PermissionDef) =>
    t(perm.labelKey || `admin.rolePermissions.permission.${perm.key}`, perm.label);

  const getCategoryLabel = (category: string) =>
    t(`admin.rolePermissions.cat${category}`, category);

  const renderPermissionToggles = (formType: 'edit' | 'create') => {
    const target = formType === 'edit' ? editForm : createForm;
    return (
      <div className="space-y-4">
        {categories.map(category => {
          const catPerms = groupedPermissions.filter(p => p.category === category);
          const isExpanded = expandedCategories[category] !== false;
          return (
            <div key={category} className="border border-black/10 dark:border-white/10 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setExpandedCategories(prev => ({ ...prev, [category]: !isExpanded }))}
                className="w-full flex items-center justify-between px-4 py-2 bg-neutral-100 dark:bg-white/5 hover:bg-neutral-200/70 dark:hover:bg-white/[0.07] transition-colors"
              >
                <span className={`text-xs font-bold uppercase tracking-wider ${CATEGORY_COLORS[category] || 'text-gray-600 dark:text-gray-400'}`}>
                  {getCategoryLabel(category)}
                </span>
                {isExpanded ? <ChevronUp className="w-3 h-3 text-gray-500" /> : <ChevronDown className="w-3 h-3 text-gray-500" />}
              </button>
              {isExpanded && (
                <div className="p-3 grid grid-cols-2 md:grid-cols-3 gap-2 bg-white dark:bg-[#111111]">
                  {catPerms.map(perm => {
                    const has = target.permissions.includes(perm.key);
                    return (
                      <button
                        key={perm.key}
                        type="button"
                        onClick={() => handleTogglePermission(perm.key, formType)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left text-xs transition-colors ${
                          has ? 'border-[#d3da0c]/40 bg-[#d3da0c]/10 text-[#020b00] dark:text-white font-medium' : 'border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-white/5 text-gray-700 dark:text-gray-400 hover:bg-neutral-100 dark:hover:bg-white/[0.07]'
                        }`}
                      >
                        {has ? <Check className="w-3 h-3 text-[#d3da0c] shrink-0" /> : <div className="w-3 h-3 rounded-sm border border-gray-400 dark:border-gray-600 shrink-0" />}
                        {getPermissionLabel(perm)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-8 h-8 text-[#d3da0c] animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <AdminPageHeader
        chip={t('admin.rolePermissions.chipSystem', 'System')}
        title={t('admin.rolePermissions.adminRolesTitle', 'Admin Roles & Permissions')}
        subtitle={t('admin.rolePermissions.adminRolesSubtitle', 'Create custom roles, assign permissions, and invite role managers')}
        actions={isSuperAdmin() ? (
          <>
            <button
              onClick={() => setShowInviteModal(true)}
              className="px-4 py-2 bg-neutral-100 dark:bg-white/10 text-[#020b00] dark:text-white font-semibold rounded-lg hover:bg-neutral-200 dark:hover:bg-white/20 transition-colors flex items-center gap-2 border border-black/10 dark:border-white/10"
            >
              <Mail className="w-4 h-4 text-[#d3da0c]" />
              {t('admin.rolePermissions.inviteAdmin', 'Invite Admin')}
            </button>
            <button
              onClick={() => setShowCreateForm(true)}
              className="px-4 py-2 bg-[#020b00] dark:bg-[#d3da0c] text-[#d3da0c] dark:text-black font-bold rounded-lg hover:bg-black/80 dark:hover:bg-white transition-colors flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              {t('admin.rolePermissions.createRole', 'Create Role')}
            </button>
          </>
        ) : undefined}
      />

      {/* Current Admins */}
      <div className="bg-white dark:bg-[#111111] border border-black/8 dark:border-white/10 rounded-xl p-6 shadow-xs dark:shadow-none">
        <h2 className="text-lg font-semibold text-[#020b00] dark:text-white mb-4 flex items-center gap-2">
          <Crown className="w-5 h-5 text-[#d3da0c]" />
          {t('admin.rolePermissions.platformAdministrators', 'Platform Administrators')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {admins.map((admin) => (
            <div key={admin.id} className="p-4 bg-neutral-50 dark:bg-white/5 border border-black/5 dark:border-white/5 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 bg-[#d3da0c] rounded-full flex items-center justify-center text-black font-bold shrink-0">
                  {(admin.first_name || admin.last_name || 'A')[0]}
                </div>
                <div className="min-w-0">
                  <p className="text-[#020b00] dark:text-white font-medium truncate">{`${admin.first_name || ''} ${admin.last_name || ''}`.trim() || t('admin.rolePermissions.unknownAdmin', 'Unknown')}</p>
                  <p className="text-gray-500 text-xs truncate">{admin.email}</p>
                  <span className="text-[#d3da0c] text-xs">{admin.role}</span>
                </div>
              </div>
              {isSuperAdmin() && admin.role !== 'super_admin' && (
                <select
                  value={admin.admin_role_id || ''}
                  onChange={(e) => handleAssignRole(admin.id, e.target.value ? parseInt(e.target.value) : null)}
                  disabled={actionLoading === `assign-${admin.id}`}
                  className="ml-2 px-2 py-1 bg-white dark:bg-[#111111] border border-black/10 dark:border-white/10 rounded text-xs text-[#020b00] dark:text-white focus:border-[#d3da0c] focus:outline-none disabled:opacity-50 shrink-0"
                >
                  <option value="">{t('admin.rolePermissions.fullAdmin', 'Full Admin')}</option>
                  {adminRoles.filter(r => !r.is_system).map(r => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                  <option value="-1" className="text-red-500">{t('admin.rolePermissions.removeAdminAccess', 'Remove Admin Access')}</option>
                </select>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Roles Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Role List */}
        <div className="bg-white dark:bg-[#111111] border border-black/8 dark:border-white/10 rounded-xl p-4 space-y-2 shadow-xs dark:shadow-none">
          <h3 className="text-[#020b00] dark:text-white font-semibold mb-3">{t('admin.rolePermissions.rolesHeading', 'Roles')}</h3>
          {adminRoles.map(role => (
            <div
              key={role.id}
              onClick={() => handleSelectRole(role.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleSelectRole(role.id); }}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-lg text-left transition-colors cursor-pointer ${
                selectedRoleId === role.id ? 'bg-[#d3da0c]/15 border border-[#233818]/25 dark:border-[#D4E600]/30 text-[#020b00] dark:text-white' : 'bg-neutral-50 dark:bg-white/5 border border-transparent hover:bg-neutral-100 dark:hover:bg-white/[0.07]'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-[#020b00] dark:text-white font-medium text-sm">{role.name}</p>
                  {role.is_system && (
                    <span className="px-1.5 py-0.5 bg-purple-500/20 text-purple-600 dark:text-purple-400 text-[0.625rem] font-bold uppercase rounded">{t('admin.rolePermissions.systemBadge', 'System')}</span>
                  )}
                </div>
                <p className="text-gray-500 text-xs">{t('admin.rolePermissions.userCount', '{{count}} users', { count: role.user_count })}</p>
              </div>
              {!role.is_system && isSuperAdmin() && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleDeleteRole(role.id); }}
                  disabled={actionLoading === `delete-${role.id}`}
                  title={t('admin.rolePermissions.deleteRoleTitle', 'Delete {{name}}', { name: role.name })}
                  className="p-1.5 text-gray-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-500/10 rounded transition-colors"
                >
                  {actionLoading === `delete-${role.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Role Editor */}
        <div className="lg:col-span-2 bg-white dark:bg-[#111111] border border-black/8 dark:border-white/10 rounded-xl p-6 shadow-xs dark:shadow-none">
          {selectedRole ? (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${
                    selectedRole.is_system ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400' : 'bg-[#d3da0c]/15 text-[#233818] dark:text-[#d3da0c]'
                  }`}>
                    {selectedRole.is_system ? <Crown className="w-5 h-5" /> : <Shield className="w-5 h-5" />}
                  </div>
                  <div>
                    <h3 className="text-[#020b00] dark:text-white font-semibold">{selectedRole.name}</h3>
                    <p className="text-gray-500 text-xs">{selectedRole.description || t('admin.rolePermissions.noDescription', 'No description')}</p>
                  </div>
                </div>
                {!selectedRole.is_system && isSuperAdmin() && (
                  <div className="flex gap-2">
                    {isEditing ? (
                      <>
                        <button
                          onClick={() => { setIsEditing(false); handleSelectRole(selectedRole.id); }}
                          className="px-3 py-1.5 border border-black/10 dark:border-white/10 text-gray-600 dark:text-gray-400 rounded-lg text-xs hover:bg-neutral-100 dark:hover:bg-white/5"
                        >
                          {t('admin.rolePermissions.cancelButton', 'Cancel')}
                        </button>
                        <button
                          onClick={handleSaveRole}
                          disabled={actionLoading === 'save-role'}
                          className="px-3 py-1.5 bg-[#020b00] dark:bg-[#d3da0c] text-[#d3da0c] dark:text-black font-bold rounded-lg text-xs hover:bg-black/80 dark:hover:bg-white disabled:opacity-50 flex items-center gap-1"
                        >
                          {actionLoading === 'save-role' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                          {t('admin.rolePermissions.saveButton', 'Save')}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => setIsEditing(true)}
                          className="px-3 py-1.5 bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white rounded-lg text-xs hover:bg-neutral-200 dark:hover:bg-white/10"
                        >
                          {t('admin.rolePermissions.editButton', 'Edit')}
                        </button>
                        <button
                          onClick={() => handleDeleteRole(selectedRole.id)}
                          disabled={actionLoading === `delete-${selectedRole.id}`}
                          className="px-3 py-1.5 bg-red-500/10 border border-red-500/20 text-red-500 dark:text-red-400 rounded-lg text-xs hover:bg-red-500/20 disabled:opacity-50 flex items-center gap-1"
                        >
                          {actionLoading === `delete-${selectedRole.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                          {t('admin.rolePermissions.deleteButton', 'Delete')}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {isEditing && !selectedRole.is_system ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-gray-700 dark:text-gray-400 text-sm mb-1">{t('admin.rolePermissions.roleNameLabel', 'Role Name')}</label>
                    <input
                      type="text"
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#d3da0c] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-700 dark:text-gray-400 text-sm mb-1">{t('admin.rolePermissions.descriptionLabel', 'Description')}</label>
                    <textarea
                      value={editForm.description}
                      onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                      rows={2}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#d3da0c] focus:outline-none resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-700 dark:text-gray-400 text-sm mb-2">{t('admin.rolePermissions.permissionsLabel', 'Permissions')}</label>
                    {renderPermissionToggles('edit')}
                  </div>
                </div>
              ) : (
                <div>
                  <p className="text-gray-600 dark:text-gray-400 text-sm mb-3">
                    {t('admin.rolePermissions.permissionsCountLabel', 'Permissions ({{count}})', { count: selectedRole.permissions?.length || 0 })}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(selectedRole.permissions || []).map(perm => {
                      const def = groupedPermissions.find(p => p.key === perm);
                      return (
                        <span key={perm} className="px-2.5 py-1 bg-[#d3da0c]/10 text-[#020b00] dark:text-[#d3da0c] text-xs font-medium rounded-lg border border-[#233818]/25 dark:border-[#D4E600]/30">
                          {def ? getPermissionLabel(def) : perm}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-12 text-gray-500">
              <Shield className="w-10 h-10 mx-auto mb-3 text-gray-400 dark:text-gray-700" />
              <p>{t('admin.rolePermissions.selectRoleHint', 'Select a role to view or edit its permissions')}</p>
            </div>
          )}
        </div>
      </div>

      {/* Create Role Modal */}
      {showCreateForm && (
        <div className="fixed inset-0 bg-black/60 dark:bg-black/80 flex items-center justify-center z-[80] p-4">
          <div className="bg-white dark:bg-[#111111] border border-black/10 dark:border-white/10 rounded-xl w-full max-w-lg p-6 max-h-[90dvh] overflow-y-auto shadow-2xl">
            <h2 className="text-xl font-bold text-[#020b00] dark:text-white mb-4">{t('admin.rolePermissions.createNewRoleTitle', 'Create New Role')}</h2>
            <form onSubmit={handleCreateRole} className="space-y-4">
              <div>
                <label className="block text-gray-700 dark:text-gray-400 text-sm mb-1">{t('admin.rolePermissions.roleNameRequiredLabel', 'Role Name *')}</label>
                <input
                  type="text"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#d3da0c] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-gray-700 dark:text-gray-400 text-sm mb-1">{t('admin.rolePermissions.descriptionLabel', 'Description')}</label>
                <textarea
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#d3da0c] focus:outline-none resize-none"
                />
              </div>
              <div>
                <label className="block text-gray-700 dark:text-gray-400 text-sm mb-2">{t('admin.rolePermissions.permissionsLabel', 'Permissions')}</label>
                {renderPermissionToggles('create')}
              </div>
              <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-yellow-600 dark:text-yellow-400 flex-shrink-0 mt-0.5" />
                <p className="text-yellow-700 dark:text-yellow-400 text-xs">
                  {t('admin.rolePermissions.newRoleRestrictionNote', 'New roles will restrict admins to only the selected permissions. Dashboard is always included.')}
                </p>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-4 py-2 border border-black/10 dark:border-white/10 text-gray-700 dark:text-white rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5"
                >
                  {t('admin.rolePermissions.cancelButton', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === 'create-role'}
                  className="px-4 py-2 bg-[#020b00] dark:bg-[#d3da0c] text-[#d3da0c] dark:text-black font-bold rounded-lg hover:bg-black/80 dark:hover:bg-white disabled:opacity-50 flex items-center gap-2"
                >
                  {actionLoading === 'create-role' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  {t('admin.rolePermissions.createRole', 'Create Role')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invite Admin Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-black/60 dark:bg-black/80 flex items-center justify-center z-[80] p-4">
          <div className="bg-white dark:bg-[#111111] border border-black/10 dark:border-white/10 rounded-xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-[#d3da0c]/10 text-[#d3da0c] rounded-lg">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#020b00] dark:text-white">{t('admin.rolePermissions.inviteRoleManagerTitle', 'Invite Role Manager')}</h2>
                  <p className="text-gray-600 dark:text-gray-400 text-xs">{t('admin.rolePermissions.inviteRoleManagerSubtitle', 'Send an invite link with dedicated dashboard access')}</p>
                </div>
              </div>
              <button
                onClick={() => setShowInviteModal(false)}
                className="text-gray-400 hover:text-black dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleInviteUser} className="space-y-4">
              <div>
                <label className="block text-gray-700 dark:text-gray-400 text-xs mb-1">{t('admin.rolePermissions.emailAddressRequiredLabel', 'Email Address *')}</label>
                <input
                  type="email"
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                  placeholder={t('admin.rolePermissions.inviteEmailPlaceholder', 'manager@example.com')}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white text-sm focus:border-[#d3da0c] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-700 dark:text-gray-400 text-xs mb-1">{t('admin.rolePermissions.firstNameLabel', 'First Name')}</label>
                  <input
                    type="text"
                    value={inviteForm.first_name}
                    onChange={(e) => setInviteForm({ ...inviteForm, first_name: e.target.value })}
                    placeholder={t('admin.rolePermissions.firstNamePlaceholder', 'Enter first name')}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white text-sm focus:border-[#d3da0c] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 dark:text-gray-400 text-xs mb-1">{t('admin.rolePermissions.lastNameLabel', 'Last Name')}</label>
                  <input
                    type="text"
                    value={inviteForm.last_name}
                    onChange={(e) => setInviteForm({ ...inviteForm, last_name: e.target.value })}
                    placeholder={t('admin.rolePermissions.lastNamePlaceholder', 'Enter last name')}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white text-sm focus:border-[#d3da0c] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-700 dark:text-gray-400 text-xs mb-1">{t('admin.rolePermissions.assignRoleRequiredLabel', 'Assign Role *')}</label>
                <select
                  value={inviteForm.role_id || ''}
                  onChange={(e) => setInviteForm({ ...inviteForm, role_id: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white text-sm focus:border-[#d3da0c] focus:outline-none"
                  required
                >
                  <option value="" disabled>{t('admin.rolePermissions.selectRolePlaceholder', 'Select a role...')}</option>
                  {adminRoles.filter(r => !r.is_system).map(role => (
                    <option key={role.id} value={role.id}>
                      {t('admin.rolePermissions.rolePermissionsOption', '{{name}} ({{count}} permissions)', {
                        name: role.name,
                        count: role.permissions?.length || 0,
                      })}
                    </option>
                  ))}
                </select>
                <p className="text-gray-500 text-[0.6875rem] mt-1">
                  {t('admin.rolePermissions.inviteEmailHelp', 'The user will be granted this role and emailed a direct login link to their dashboard.')}
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-black/10 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="px-4 py-2 border border-black/10 dark:border-white/10 text-gray-700 dark:text-white rounded-lg text-sm hover:bg-neutral-100 dark:hover:bg-white/5"
                >
                  {t('admin.rolePermissions.cancelButton', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === 'invite-admin'}
                  className="px-4 py-2 bg-[#020b00] dark:bg-[#d3da0c] text-[#d3da0c] dark:text-black font-bold rounded-lg text-sm hover:bg-black/80 dark:hover:bg-white disabled:opacity-50 flex items-center gap-2"
                >
                  {actionLoading === 'invite-admin' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                  {t('admin.rolePermissions.sendInvitation', 'Send Invitation')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default RolePermissions;
