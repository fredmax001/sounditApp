import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/authStore';
import { API_BASE_URL } from '@/config/api';
import { toast } from 'sonner';
import {
  Activity,
  Bell,
  Calendar,
  Check,
  CheckCheck,
  Clock,
  Eye,
  Loader2,
  Mail,
  MousePointerClick,
  Play,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';

interface AgentMetric {
  preview_drafts: number;
  queued: number;
  sent: number;
  opened: number;
  clicked: number;
  open_rate_pct: number;
  ctr_pct: number;
}

interface AgentItem {
  agent_key: string;
  name: string;
  description: string;
  schedule_label?: string;
  is_enabled: boolean;
  mode: 'preview' | 'autopilot';
  default_send_hour: number;
  max_per_week: number;
  cooldown_days: number;
  channels: string[];
  last_run_at: string | null;
  last_run_summary: Record<string, any> | null;
  metrics: AgentMetric;
}

interface OverviewResponse {
  global_mode: 'preview' | 'autopilot' | 'mixed';
  live_metrics: {
    active_subscribers: number;
    user_clicks_tracked_7d: number;
    morning_reminders_queued: number;
    weekly_digests_queued: number;
    auto_throttled_users: number;
  };
  telemetry: {
    pending_preview_drafts: number;
    total_sent: number;
    total_opened: number;
    total_clicked: number;
    overall_ctr_pct: number;
    overall_open_rate_pct: number;
    auto_throttled_users: number;
  };
  agents: AgentItem[];
}

interface DraftItem {
  id: number;
  agent_key: string;
  user_id: number;
  recipient_name: string;
  recipient_email: string | null;
  recipient_role: string | null;
  city: string | null;
  language: string;
  angle_key: string;
  entity_type: string | null;
  title: string;
  message: string;
  action_url: string | null;
  reasoning: string | null;
  channels: string[];
  payload?: {
    city_display?: string;
    top_genres?: string[];
    digest_items?: {
      events?: { title: string }[];
      artists?: { title: string }[];
      venues?: { title: string }[];
    };
  } | null;
  local_send_hour: number | null;
  scheduled_for_utc: string | null;
  status: string;
  sent_at: string | null;
  opened_at: string | null;
  clicked_at: string | null;
  created_at: string | null;
}

const AGENT_ICONS: Record<string, React.ElementType> = {
  morning_reminder: Bell,
  weekly_digest: Calendar,
};

const STATUS_BADGE: Record<string, string> = {
  draft: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  queued: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
  sent: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  opened: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
  clicked: 'bg-[#d3da0c]/20 text-[#233818] dark:text-[#d3da0c] border-[#d3da0c]/40',
  rejected: 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30',
};

const AutonomousAgentsPanel: React.FC = () => {
  const { t } = useTranslation();
  const { session } = useAuthStore();
  const token = session?.access_token || localStorage.getItem('auth-token') || localStorage.getItem('token');

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('draft');
  const [agentFilter, setAgentFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [runningAgent, setRunningAgent] = useState<string | null>(null);
  const [switchingGlobal, setSwitchingGlobal] = useState(false);
  const [actingDraftId, setActingDraftId] = useState<number | null>(null);
  const [approvingAll, setApprovingAll] = useState(false);

  const fetchOverview = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/admin/agents/overview`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setOverview(await res.json());
      }
    } catch (e) {
      console.error('Failed to load notification engines overview:', e);
    }
  }, [token]);

  const fetchDrafts = useCallback(async () => {
    if (!token) return;
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (agentFilter) params.set('agent_key', agentFilter);
      params.set('limit', '50');
      const res = await fetch(`${API_BASE_URL}/admin/agents/drafts?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setDrafts(data.items || []);
      }
    } catch (e) {
      console.error('Failed to load notification drafts:', e);
    }
  }, [token, statusFilter, agentFilter]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    await Promise.all([fetchOverview(), fetchDrafts()]);
    setLoading(false);
  }, [fetchOverview, fetchDrafts]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleGlobalMode = async (mode: 'preview' | 'autopilot') => {
    setSwitchingGlobal(true);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/agents/set-global-mode`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      if (res.ok) {
        toast.success(
          mode === 'autopilot'
            ? t('admin.autonomousAgentsPanel.autopilotEnabledToast', 'Autopilot enabled — engines will schedule and deliver automatically.')
            : t('admin.autonomousAgentsPanel.manualReviewEnabledToast', 'Manual Review enabled — drafts wait here for approval before sending.')
        );
        await fetchOverview();
      } else {
        toast.error(t('admin.autonomousAgentsPanel.failedToUpdateGlobalMode', 'Failed to update global mode'));
      }
    } catch {
      toast.error(t('admin.autonomousAgentsPanel.networkErrorUpdatingMode', 'Network error updating engine mode'));
    } finally {
      setSwitchingGlobal(false);
    }
  };

  const handleUpdateAgent = async (agentKey: string, patch: Record<string, any>) => {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/agents/${agentKey}/config`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        toast.success(t('admin.autonomousAgentsPanel.agentSettingsSaved', 'Engine settings saved'));
        await fetchOverview();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.detail || t('admin.autonomousAgentsPanel.failedToUpdateAgent', 'Failed to update engine'));
      }
    } catch {
      toast.error(t('admin.autonomousAgentsPanel.networkErrorSavingAgent', 'Network error saving engine settings'));
    }
  };

  const handleRunNow = async (agentKey?: string) => {
    setRunningAgent(agentKey || 'all');
    try {
      const res = await fetch(`${API_BASE_URL}/admin/agents/run-now`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent_key: agentKey || null }),
      });
      if (res.ok) {
        const data = await res.json();
        const agents = data.result?.agents || {};
        const draftedTotal = Object.values(agents).reduce<number>(
          (sum, a: any) => sum + Number(a?.drafted || 0),
          0
        );
        toast.success(t('admin.autonomousAgentsPanel.cycleFinishedToast', 'Cycle finished: {{count}} new message(s) drafted.', { count: draftedTotal }));
        await refreshAll();
      } else {
        toast.error(t('admin.autonomousAgentsPanel.failedToExecuteAgents', 'Failed to run notification engines'));
      }
    } catch {
      toast.error(t('admin.autonomousAgentsPanel.networkErrorExecutingAgents', 'Network error executing notification engines'));
    } finally {
      setRunningAgent(null);
    }
  };

  const handleApproveDraft = async (draftId: number) => {
    setActingDraftId(draftId);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/agents/drafts/${draftId}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        toast.success(t('admin.autonomousAgentsPanel.draftApprovedToast', 'Draft #{{id}} approved and dispatched.', { id: draftId }));
        await refreshAll();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.detail || t('admin.autonomousAgentsPanel.failedToApproveDraft', 'Failed to approve draft'));
      }
    } catch {
      toast.error(t('admin.autonomousAgentsPanel.networkErrorApprovingDraft', 'Network error approving draft'));
    } finally {
      setActingDraftId(null);
    }
  };

  const handleRejectDraft = async (draftId: number) => {
    setActingDraftId(draftId);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/agents/drafts/${draftId}/reject`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        toast.success(t('admin.autonomousAgentsPanel.draftDismissedToast', 'Draft #{{id}} dismissed.', { id: draftId }));
        await refreshAll();
      } else {
        toast.error(t('admin.autonomousAgentsPanel.failedToDismissDraft', 'Failed to dismiss draft'));
      }
    } catch {
      toast.error(t('admin.autonomousAgentsPanel.networkErrorDismissingDraft', 'Network error dismissing draft'));
    } finally {
      setActingDraftId(null);
    }
  };

  const handleApproveAll = async () => {
    setApprovingAll(true);
    try {
      const params = agentFilter ? `?agent_key=${encodeURIComponent(agentFilter)}` : '';
      const res = await fetch(`${API_BASE_URL}/admin/agents/drafts/approve-all${params}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        toast.success(t('admin.autonomousAgentsPanel.queuedApprovedDraftsToast', 'Queued {{count}} approved drafts for delivery.', { count: data.queued_count || 0 }));
        await refreshAll();
      } else {
        toast.error(t('admin.autonomousAgentsPanel.batchApprovalFailed', 'Batch approval failed'));
      }
    } catch {
      toast.error(t('admin.autonomousAgentsPanel.networkErrorBatchApproval', 'Network error during batch approval'));
    } finally {
      setApprovingAll(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-gray-600 dark:text-gray-400">
        <Loader2 className="w-8 h-8 animate-spin text-[#233818] dark:text-[#d3da0c] mb-3" />
        <p className="text-sm">{t('admin.autonomousAgentsPanel.loadingMessaging', 'Loading automated notifications...')}</p>
      </div>
    );
  }

  const metrics = overview?.live_metrics;

  return (
    <div className="space-y-6">
      {/* Top Control Bar: Single Autopilot / Manual Review Toggle + 4 Live Metrics */}
      <div className="rounded-2xl bg-[#F4F6F0] dark:bg-[#060D06] border border-black/10 dark:border-[#D4E600]/[0.14] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#d3da0c]/15 border border-[#d3da0c]/35 dark:border-[#233818]/25 dark:border-[#D4E600]/30 flex items-center justify-center text-[#233818] dark:text-[#d3da0c] shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[#020b00] dark:text-white text-base font-semibold">
                  {t('admin.autonomousAgentsPanel.enginesTitle', 'User Notification Engines')}
                </h3>
                <span
                  className={`text-[0.625rem] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                    overview?.global_mode === 'autopilot'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
                  }`}
                >
                  {overview?.global_mode === 'autopilot'
                    ? t('admin.autonomousAgentsPanel.modeAutopilot', 'Autopilot')
                    : overview?.global_mode === 'mixed'
                    ? t('admin.autonomousAgentsPanel.modeMixed', 'Mixed Mode')
                    : t('admin.autonomousAgentsPanel.modeManualReview', 'Manual Review')}
                </span>
              </div>
              <p className="text-xs text-gray-600 dark:text-[#9AA89A] mt-1">
                {t(
                  'admin.autonomousAgentsPanel.enginesSubtitle',
                  'Click-personalized morning reminders and Thursday city digests calibrated to each user timezone.'
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Clean Single Autopilot / Manual Review Segmented Toggle */}
            <div className="inline-flex items-center p-1 rounded-xl bg-neutral-100 dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14]">
              <button
                type="button"
                onClick={() => handleGlobalMode('preview')}
                disabled={switchingGlobal}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                  overview?.global_mode !== 'autopilot'
                    ? 'bg-white dark:bg-[#142014] text-[#020b00] dark:text-white shadow-xs'
                    : 'text-gray-600 dark:text-[#9AA89A] hover:text-[#020b00] dark:hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                {t('admin.autonomousAgentsPanel.manualReviewToggle', 'Manual Review')}
              </button>
              <button
                type="button"
                onClick={() => handleGlobalMode('autopilot')}
                disabled={switchingGlobal}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                  overview?.global_mode === 'autopilot'
                    ? 'bg-[#D4E600] text-[#060D06]'
                    : 'text-gray-600 dark:text-[#9AA89A] hover:text-[#020b00] dark:hover:text-white'
                }`}
              >
                {switchingGlobal ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Radio className="w-3.5 h-3.5" />}
                {t('admin.autonomousAgentsPanel.autopilotToggle', 'Autopilot')}
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleRunNow()}
              disabled={runningAgent !== null}
              className="px-3.5 py-2 rounded-xl bg-neutral-100 dark:bg-[#142014] hover:bg-neutral-200 dark:hover:bg-white/15 border border-black/10 dark:border-[#D4E600]/[0.14] text-[#020b00] dark:text-white text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {runningAgent === 'all' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              {t('admin.autonomousAgentsPanel.runEnginesNow', 'Run Engines Now')}
            </button>

            <button
              type="button"
              onClick={refreshAll}
              aria-label={t('admin.autonomousAgentsPanel.refreshWorkersAria', 'Refresh notification engines')}
              className="p-2 rounded-xl bg-neutral-100 dark:bg-[#142014] hover:bg-neutral-200 dark:hover:bg-white/10 border border-black/10 dark:border-[#D4E600]/[0.14] text-gray-600 dark:text-[#D4DDD4]"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* 4 Live Metrics Strip */}
        {overview && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-black/10 dark:border-[#D4E600]/[0.14]">
            <div className="rounded-xl bg-neutral-50 dark:bg-[#0D160D] border border-black/5 dark:border-[#D4E600]/[0.14] p-3.5">
              <div className="flex items-center justify-between text-[0.6875rem] text-gray-600 dark:text-[#9AA89A]">
                <span>{t('admin.autonomousAgentsPanel.metricActiveSubscribers', 'Active Subscribers')}</span>
                <Users className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600]" />
              </div>
              <p className="text-xl font-bold text-[#020b00] dark:text-white mt-1.5">
                {metrics?.active_subscribers ?? 0}
              </p>
            </div>

            <div className="rounded-xl bg-neutral-50 dark:bg-[#0D160D] border border-black/5 dark:border-[#D4E600]/[0.14] p-3.5">
              <div className="flex items-center justify-between text-[0.6875rem] text-gray-600 dark:text-[#9AA89A]">
                <span>{t('admin.autonomousAgentsPanel.metricClicks7d', 'User Clicks Tracked (7d)')}</span>
                <MousePointerClick className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600]" />
              </div>
              <p className="text-xl font-bold text-[#020b00] dark:text-white mt-1.5">
                {metrics?.user_clicks_tracked_7d ?? 0}
              </p>
            </div>

            <div className="rounded-xl bg-neutral-50 dark:bg-[#0D160D] border border-black/5 dark:border-[#D4E600]/[0.14] p-3.5">
              <div className="flex items-center justify-between text-[0.6875rem] text-gray-600 dark:text-[#9AA89A]">
                <span>{t('admin.autonomousAgentsPanel.metricMorningQueued', 'Morning Reminders Queued')}</span>
                <Bell className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600]" />
              </div>
              <p className="text-xl font-bold text-[#020b00] dark:text-white mt-1.5">
                {metrics?.morning_reminders_queued ?? 0}
              </p>
            </div>

            <div className="rounded-xl bg-neutral-50 dark:bg-[#0D160D] border border-black/5 dark:border-[#D4E600]/[0.14] p-3.5">
              <div className="flex items-center justify-between text-[0.6875rem] text-gray-600 dark:text-[#9AA89A]">
                <span>{t('admin.autonomousAgentsPanel.metricDigestQueued', 'Weekly Digests Queued')}</span>
                <Send className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600]" />
              </div>
              <p className="text-xl font-bold text-[#020b00] dark:text-white mt-1.5">
                {metrics?.weekly_digests_queued ?? 0}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Strictly 2 User-Facing Engine Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(overview?.agents || []).map((agent) => {
          const Icon = AGENT_ICONS[agent.agent_key] || Bell;
          const isWeekly = agent.agent_key === 'weekly_digest';
          const emailEnabled = (agent.channels || []).includes('email');

          const toggleEmailChannel = () => {
            const current = agent.channels || (isWeekly ? ['email', 'push'] : ['push', 'in_app']);
            const next = emailEnabled
              ? current.filter((c) => c !== 'email')
              : Array.from(new Set([...current, 'email']));
            handleUpdateAgent(agent.agent_key, { channels: next });
          };

          const displayName = isWeekly
            ? t('admin.autonomousAgentsPanel.weeklyDigestName', 'Weekly Personalized City Digest')
            : t('admin.autonomousAgentsPanel.morningReminderName', 'Morning Smart Reminder');

          const scheduleText = isWeekly
            ? t('admin.autonomousAgentsPanel.weeklyScheduleLabel', 'Thursday 09:00 user local time · Email + Push')
            : t('admin.autonomousAgentsPanel.morningScheduleLabel', 'Daily 09:00 user local time · Push + In-App');

          return (
            <div
              key={agent.agent_key}
              className="rounded-2xl bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] shadow-sm dark:shadow-none p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#d3da0c]/15 border border-[#233818]/25 dark:border-[#D4E600]/30 flex items-center justify-center text-[#233818] dark:text-[#D4E600] shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-[#020b00] dark:text-white text-sm font-semibold">{displayName}</h4>
                      <span className="text-[0.6875rem] text-gray-500 dark:text-[#9AA89A] font-mono">
                        {agent.agent_key}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleUpdateAgent(agent.agent_key, { is_enabled: !agent.is_enabled })}
                    className={`px-2.5 py-1 rounded-full text-[0.6875rem] font-medium border transition-colors ${
                      agent.is_enabled
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : 'bg-neutral-100 dark:bg-[#142014] text-gray-600 dark:text-[#9AA89A] border-black/10 dark:border-[#D4E600]/[0.14]'
                    }`}
                  >
                    {agent.is_enabled ? t('admin.autonomousAgentsPanel.enabled', 'Enabled') : t('admin.autonomousAgentsPanel.disabled', 'Disabled')}
                  </button>
                </div>

                <div className="inline-flex items-center gap-1.5 text-[0.7rem] text-[#233818] dark:text-[#D4E600] bg-[#d3da0c]/10 px-2.5 py-1 rounded-full">
                  <Clock className="w-3 h-3" />
                  <span>{scheduleText}</span>
                </div>

                <p className="text-xs text-gray-600 dark:text-[#D4DDD4] leading-relaxed">{agent.description}</p>

                {/* Metrics Row */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="rounded-lg bg-neutral-50 dark:bg-[#060D06] px-2.5 py-2 border border-black/5 dark:border-[#D4E600]/[0.14]">
                    <p className="text-[0.625rem] text-gray-500 dark:text-[#9AA89A] uppercase">{t('admin.autonomousAgentsPanel.previewQueue', 'Queued')}</p>
                    <p className="text-sm font-semibold text-amber-600 dark:text-amber-300">{agent.metrics.queued}</p>
                  </div>
                  <div className="rounded-lg bg-neutral-50 dark:bg-[#060D06] px-2.5 py-2 border border-black/5 dark:border-[#D4E600]/[0.14]">
                    <p className="text-[0.625rem] text-gray-500 dark:text-[#9AA89A] uppercase">{t('admin.autonomousAgentsPanel.sent', 'Sent')}</p>
                    <p className="text-sm font-semibold text-[#020b00] dark:text-white">{agent.metrics.sent}</p>
                  </div>
                  <div className="rounded-lg bg-neutral-50 dark:bg-[#060D06] px-2.5 py-2 border border-black/5 dark:border-[#D4E600]/[0.14]">
                    <p className="text-[0.625rem] text-gray-500 dark:text-[#9AA89A] uppercase">{t('admin.autonomousAgentsPanel.ctr', 'CTR')}</p>
                    <p className="text-sm font-semibold text-[#233818] dark:text-[#D4E600]">{agent.metrics.ctr_pct}%</p>
                  </div>
                </div>
              </div>

              {/* Per-Engine Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-black/10 dark:border-[#D4E600]/[0.14]">
                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-700 dark:text-[#D4DDD4]">
                  <select
                    value={agent.default_send_hour}
                    onChange={(e) =>
                      handleUpdateAgent(agent.agent_key, {
                        default_send_hour: Number(e.target.value),
                      })
                    }
                    aria-label={t('admin.autonomousAgentsPanel.defaultSendHourAria', '{{name}} default send hour', { name: displayName })}
                    className="bg-neutral-100 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-lg px-2 py-1 text-xs text-[#020b00] dark:text-white"
                  >
                    {[8, 9, 10, 11, 12, 14, 17, 18, 19, 20].map((hr) => (
                      <option key={hr} value={hr}>
                        {t('admin.autonomousAgentsPanel.hourLocal', '{{hour}}:00 local', { hour: hr.toString().padStart(2, '0') })}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={toggleEmailChannel}
                    title={t('admin.autonomousAgentsPanel.toggleEmailTitle', 'Toggle email delivery for this engine')}
                    className={`px-2.5 py-1 rounded-lg text-[0.6875rem] font-medium border flex items-center gap-1 transition-colors ${
                      emailEnabled
                        ? 'bg-[#D4E600]/15 text-[#233818] dark:text-[#D4E600] border-[#D4E600]/40'
                        : 'bg-neutral-100 dark:bg-[#142014] text-gray-600 dark:text-[#9AA89A] border-black/10 dark:border-[#D4E600]/[0.14]'
                    }`}
                  >
                    <Mail className="w-3 h-3" />
                    {emailEnabled ? t('admin.autonomousAgentsPanel.emailOn', 'Email On') : t('admin.autonomousAgentsPanel.emailOff', 'Email Off')}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleRunNow(agent.agent_key)}
                  disabled={runningAgent !== null}
                  className="px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-[#142014] hover:bg-neutral-200 dark:hover:bg-white/15 border border-black/10 dark:border-[#D4E600]/[0.14] text-[#020b00] dark:text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                >
                  {runningAgent === agent.agent_key ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3 h-3" />
                  )}
                  {t('admin.autonomousAgentsPanel.run', 'Run')}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Preview Drafts & Delivery Log */}
      <div className="rounded-2xl bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-[#020b00] dark:text-white text-sm font-semibold flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#233818] dark:text-[#D4E600]" />
              {t('admin.autonomousAgentsPanel.draftsDeliveryHeading', 'Message Drafts & Delivery Log')}
            </h4>
            <p className="text-xs text-gray-600 dark:text-[#9AA89A]">
              {t(
                'admin.autonomousAgentsPanel.draftsDeliverySubtitleClean',
                'Review queued Morning Smart Reminders and Weekly Personalized City Digests, verify channels, and approve or switch to Autopilot.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label={t('admin.autonomousAgentsPanel.filterByStatusAria', 'Filter drafts by status')}
              className="bg-neutral-100 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl px-3 py-1.5 text-xs text-[#020b00] dark:text-white"
            >
              <option value="draft">{t('admin.autonomousAgentsPanel.filterPreviewDrafts', 'Manual Review Queue')}</option>
              <option value="">{t('admin.autonomousAgentsPanel.filterAllStatuses', 'All Statuses')}</option>
              <option value="queued">{t('admin.autonomousAgentsPanel.filterQueued', 'Queued')}</option>
              <option value="sent">{t('admin.autonomousAgentsPanel.filterSent', 'Sent')}</option>
              <option value="clicked">{t('admin.autonomousAgentsPanel.filterClicked', 'Clicked')}</option>
              <option value="rejected">{t('admin.autonomousAgentsPanel.filterRejected', 'Rejected')}</option>
            </select>

            <select
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value)}
              aria-label={t('admin.autonomousAgentsPanel.filterByEngineAria', 'Filter drafts by engine')}
              className="bg-neutral-100 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.14] rounded-xl px-3 py-1.5 text-xs text-[#020b00] dark:text-white"
            >
              <option value="">{t('admin.autonomousAgentsPanel.filterAllEngines', 'All Engines')}</option>
              <option value="morning_reminder">{t('admin.autonomousAgentsPanel.morningReminderName', 'Morning Smart Reminder')}</option>
              <option value="weekly_digest">{t('admin.autonomousAgentsPanel.weeklyDigestName', 'Weekly Personalized City Digest')}</option>
            </select>

            {statusFilter === 'draft' && drafts.length > 0 && (
              <button
                type="button"
                onClick={handleApproveAll}
                disabled={approvingAll}
                className="px-3 py-1.5 rounded-xl bg-[#D4E600] text-[#060D06] font-semibold text-xs hover:opacity-90 flex items-center gap-1.5 disabled:opacity-50"
              >
                {approvingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCheck className="w-3.5 h-3.5" />}
                {t('admin.autonomousAgentsPanel.approveQueueAll', 'Approve & Queue All ({{count}})', { count: drafts.length })}
              </button>
            )}
          </div>
        </div>

        {drafts.length === 0 ? (
          <div className="py-10 text-center text-gray-600 dark:text-[#9AA89A] text-xs border border-dashed border-black/15 dark:border-[#D4E600]/[0.14] rounded-xl">
            <Users className="w-7 h-7 mx-auto mb-2 opacity-40" />
            {t('admin.autonomousAgentsPanel.noMessagesYetClean', 'No messages in this view yet. Click Run Engines Now above to generate personalized reminders or weekly digests.')}
          </div>
        ) : (
          <div className="space-y-3">
            {drafts.map((d) => {
              const digest = d.payload?.digest_items;
              const eventCnt = digest?.events?.length || 0;
              const artistCnt = digest?.artists?.length || 0;
              const venueCnt = digest?.venues?.length || 0;

              return (
                <div
                  key={d.id}
                  className="rounded-xl bg-neutral-50 dark:bg-[#060D06] border border-black/10 dark:border-[#D4E600]/[0.14] p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[0.625rem] uppercase px-2 py-0.5 rounded-full border ${
                          STATUS_BADGE[d.status] || 'bg-black/5 dark:bg-white/10 text-gray-700 dark:text-gray-300 border-black/10 dark:border-white/15'
                        }`}
                      >
                        {d.status}
                      </span>
                      <span className="text-[0.6875rem] font-mono text-[#233818] dark:text-[#D4E600]">{d.agent_key}</span>
                      <span className="text-[0.6875rem] text-gray-600 dark:text-[#9AA89A]">
                        {t('admin.autonomousAgentsPanel.toPrefix', 'To:')}{' '}
                        <span className="text-[#020b00] dark:text-white font-medium">{d.recipient_name}</span> ({d.city || t('admin.autonomousAgentsPanel.chinaFallback', 'China')})
                      </span>
                      {d.channels && d.channels.length > 0 && (
                        <span className="text-[0.6875rem] text-gray-500 dark:text-[#9AA89A]">
                          {t('admin.autonomousAgentsPanel.channelsPrefix', 'Channels:')} {d.channels.join(', ')}
                        </span>
                      )}
                      {d.local_send_hour !== null && (
                        <span className="text-[0.6875rem] text-gray-500 dark:text-[#9AA89A]">
                          {t('admin.autonomousAgentsPanel.hourLocal', '{{hour}}:00 local', { hour: String(d.local_send_hour).padStart(2, '0') })}
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-medium text-[#020b00] dark:text-white">{d.title}</p>
                    <p className="text-xs text-gray-700 dark:text-[#D4DDD4] leading-relaxed">{d.message}</p>

                    {digest && (eventCnt + artistCnt + venueCnt > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[0.65rem] px-2 py-0.5 rounded-full bg-black/5 dark:bg-[#142014] text-gray-700 dark:text-[#D4DDD4]">
                          {t('admin.autonomousAgentsPanel.digestCuratedSummary', '{{events}} Events · {{artists}} DJs/Artists · {{venues}} Venue', {
                            events: eventCnt,
                            artists: artistCnt,
                            venues: venueCnt,
                          })}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[0.6875rem] text-gray-600 dark:text-[#9AA89A]">
                      {d.reasoning && (
                        <span>
                          <span className="text-gray-800 dark:text-[#D4DDD4] font-medium">{t('admin.autonomousAgentsPanel.whyPrefix', 'Why:')}</span> {d.reasoning}
                        </span>
                      )}
                      {d.action_url && (
                        <span className="font-mono text-[#233818] dark:text-[#D4E600]/90">{t('admin.autonomousAgentsPanel.linkPrefix', 'Link:')} {d.action_url}</span>
                      )}
                    </div>
                  </div>

                  {d.status === 'draft' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleApproveDraft(d.id)}
                        disabled={actingDraftId === d.id}
                        className="px-3 py-2 rounded-xl bg-[#D4E600] text-[#060D06] font-semibold text-xs hover:opacity-90 flex items-center gap-1 disabled:opacity-50"
                      >
                        {actingDraftId === d.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        {t('admin.autonomousAgentsPanel.approveAndSend', 'Approve & Send')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRejectDraft(d.id)}
                        disabled={actingDraftId === d.id}
                        className="px-3 py-2 rounded-xl bg-neutral-100 dark:bg-[#142014] hover:bg-red-500/15 text-gray-700 dark:text-[#D4DDD4] hover:text-red-600 dark:hover:text-red-400 border border-black/10 dark:border-[#D4E600]/[0.14] text-xs flex items-center gap-1 disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        {t('admin.autonomousAgentsPanel.dismiss', 'Dismiss')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default AutonomousAgentsPanel;
