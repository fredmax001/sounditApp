import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/config/api';
import { useAuthStore } from '@/store/authStore';
import { useAppDefaults } from '@/hooks/useAppDefaults';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { Q6_ASPECTS } from '@/data/survey2026';

interface BreakdownEntry {
  label: string;
  count: number;
}

interface SurveyConfig {
  enabled: boolean;
  popup_enabled: boolean;
  popup_audience: 'all' | 'attendees' | 'logged_in';
  popup_delay_seconds: number;
}

interface SurveySummary {
  config: SurveyConfig;
  total_responses: number;
  avg_overall_rating: number;
  rating_distribution: Record<string, number>;
  nps: {
    score: number;
    avg: number;
    respondents: number;
    promoters: number;
    passives: number;
    detractors: number;
  };
  aspect_averages: Record<string, number>;
  breakdowns: {
    discovery: BreakdownEntry[];
    attendance_count: BreakdownEntry[];
    cities: BreakdownEntry[];
    events_attended: BreakdownEntry[];
    favourite_event: BreakdownEntry[];
    enjoy_most: BreakdownEntry[];
    disappointing: BreakdownEntry[];
    more_in_2027: BreakdownEntry[];
    official_community: BreakdownEntry[];
    language: BreakdownEntry[];
    source_channel: BreakdownEntry[];
  };
}

interface SurveySubmissionItem {
  id: number;
  user_id?: number | null;
  user_name?: string | null;
  respondent_email?: string | null;
  source_channel: string;
  language: string;
  q1_discovery?: string | null;
  q2_attendance_count?: string | null;
  q3_primary_city?: string | null;
  q3_city_other?: string | null;
  q4_events_attended: string[];
  q5_overall_rating?: number | null;
  q6_aspect_ratings: Record<string, number>;
  q7_favourite_event?: string | null;
  q7_favourite_reason?: string | null;
  q8_enjoy_most: string[];
  q9_does_well?: string | null;
  q10_needs_improvement?: string | null;
  q11_had_disappointing?: string | null;
  q11_disappointing_details?: string | null;
  q12_nps_score?: number | null;
  q13_more_in_2027: string[];
  q14_desired_artists?: string | null;
  q15_attend_more_often?: string | null;
  q16_official_community?: string | null;
  q17_one_change?: string | null;
  q18_additional_comments?: string | null;
  created_at?: string | null;
}

const PUBLIC_SURVEY_URL = 'https://sounditent.com/survey';

const BreakdownBarList = ({
  title,
  items,
  total,
  emptyLabel,
}: {
  title: string;
  items: BreakdownEntry[];
  total: number;
  emptyLabel: string;
}) => (
  <div className="rounded-xl bg-white dark:bg-[#0D130D] border border-black/8 dark:border-white/[0.08] p-5">
    <h3 className="text-sm font-semibold text-[#020b00] dark:text-white mb-4">{title}</h3>
    {items.length === 0 ? (
      <p className="text-xs text-gray-500 dark:text-gray-400">{emptyLabel}</p>
    ) : (
      <div className="space-y-3">
        {items.map((item) => {
          const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="text-gray-700 dark:text-gray-300 truncate">{item.label}</span>
                <span className="text-gray-500 dark:text-gray-400 tabular-nums shrink-0">
                  {item.count} ({pct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-black/8 dark:bg-white/[0.06] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#d3da0c]"
                  style={{ width: `${Math.min(100, Math.max(pct, item.count > 0 ? 4 : 0))}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>
);

const SurveyManager = () => {
  const { t } = useAppDefaults();
  const { session } = useAuthStore();

  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [activeTab, setActiveTab] = useState<'analytics' | 'responses'>('analytics');
  const [copiedLink, setCopiedLink] = useState(false);

  const [summary, setSummary] = useState<SurveySummary | null>(null);
  const [responses, setResponses] = useState<SurveySubmissionItem[]>([]);
  const [totalResponses, setTotalResponses] = useState(0);
  const [selectedResponse, setSelectedResponse] = useState<SurveySubmissionItem | null>(null);

  const [search, setSearch] = useState('');
  const [filterFav, setFilterFav] = useState('');
  const [filterDisappointing, setFilterDisappointing] = useState('');
  const [filterCommunity, setFilterCommunity] = useState('');

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = {};
    if (session?.access_token) h.Authorization = `Bearer ${session.access_token}`;
    return h;
  }, [session?.access_token]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '100', offset: '0' });
      if (search.trim()) params.set('search', search.trim());
      if (filterFav) params.set('favourite_event', filterFav);
      if (filterDisappointing) params.set('disappointing', filterDisappointing);
      if (filterCommunity) params.set('community', filterCommunity);

      const [sumRes, listRes] = await Promise.all([
        fetch(`${API_BASE_URL}/survey/2026/admin/summary`, {
          headers: authHeaders(),
          credentials: 'include',
        }),
        fetch(`${API_BASE_URL}/survey/2026/admin/responses?${params.toString()}`, {
          headers: authHeaders(),
          credentials: 'include',
        }),
      ]);

      if (sumRes.ok) {
        setSummary(await sumRes.json());
      }
      if (listRes.ok) {
        const data = await listRes.json();
        setResponses(data.items || []);
        setTotalResponses(Number(data.total || 0));
      }
    } catch {
      toast.error(t('admin.survey.loadError', 'Failed to load survey analytics'));
    } finally {
      setLoading(false);
    }
  }, [authHeaders, filterCommunity, filterDisappointing, filterFav, search, t]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const updateConfig = async (patch: Partial<SurveyConfig>) => {
    setSavingConfig(true);
    try {
      const res = await fetch(`${API_BASE_URL}/survey/2026/admin/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('Update failed');
      const updated = await res.json();
      setSummary((prev) => (prev ? { ...prev, config: updated } : prev));
      toast.success(t('admin.survey.configSaved', 'Survey settings updated'));
    } catch {
      toast.error(t('admin.survey.configError', 'Failed to update survey settings'));
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(PUBLIC_SURVEY_URL);
      setCopiedLink(true);
      toast.success(t('survey.linkCopied', 'Survey link copied to clipboard'));
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error(t('survey.copyFailed', 'Could not copy link'));
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/survey/2026/admin/export`, {
        headers: authHeaders(),
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'soundit_2026_experience_survey.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(t('admin.survey.exportError', 'Failed to export CSV'));
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await fetch(`${API_BASE_URL}/survey/2026/admin/responses/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Delete failed');
      toast.success(t('admin.survey.deletedToast', 'Response deleted'));
      setSelectedResponse(null);
      fetchAll();
    } catch {
      toast.error(t('admin.survey.deleteError', 'Failed to delete response'));
    }
  };

  const cfg = summary?.config || {
    enabled: true,
    popup_enabled: true,
    popup_audience: 'all' as const,
    popup_delay_seconds: 6,
  };
  const total = summary?.total_responses || 0;
  const communityOptIns = (summary?.breakdowns.official_community || [])
    .filter((x) => x.label === 'yes' || x.label === 'maybe')
    .reduce((acc, x) => acc + x.count, 0);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        chip={t('admin.adminLayout.contentAndGrowth', 'Content & Growth')}
        title={t('admin.survey.title', '2026 Experience Survey')}
        subtitle={t(
          'admin.survey.subtitle',
          'Collect attendee feedback, control the website & app popup prompt, and analyze ratings toward 2027.'
        )}
        actions={
          <>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-white/[0.04] text-xs font-medium text-[#020b00] dark:text-white hover:border-[#d3da0c]/60 transition-colors"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {t('admin.survey.copyShareLink', 'Copy Share Link')}
            </button>
            <a
              href="/survey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-white/[0.04] text-xs font-medium text-[#020b00] dark:text-white hover:border-[#d3da0c]/60 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {t('admin.survey.openForm', 'Open Survey Page')}
            </a>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#d3da0c] hover:bg-[#bbc10b] text-black text-xs font-semibold transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              {t('admin.survey.exportCsv', 'Export CSV')}
            </button>
          </>
        }
      />

      {/* Popup & Share Link Control Bar */}
      <div className="rounded-xl bg-white dark:bg-[#0D130D] border border-black/8 dark:border-white/[0.08] p-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-5 min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#233818] dark:text-[#d3da0c] mb-1">
              {t('admin.survey.shareLinkLabel', 'Direct Attendee Link')}
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate px-3 py-2 rounded-lg bg-neutral-100 dark:bg-black/40 border border-black/8 dark:border-white/10 text-xs text-[#020b00] dark:text-gray-200">
                {PUBLIC_SURVEY_URL}
              </code>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="px-3 py-2 rounded-lg bg-black/5 dark:bg-white/10 text-xs font-medium text-[#020b00] dark:text-white hover:bg-black/10 dark:hover:bg-white/15 shrink-0"
              >
                {copiedLink ? t('common.copied', 'Copied') : t('common.copy', 'Copy')}
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-wrap items-center justify-start lg:justify-end gap-4">
            <label className="inline-flex items-center gap-2.5 cursor-pointer text-xs text-[#020b00] dark:text-white">
              <input
                type="checkbox"
                checked={cfg.enabled}
                disabled={savingConfig}
                onChange={(e) => updateConfig({ enabled: e.target.checked })}
                className="rounded border-black/20 dark:border-white/20 accent-[#d3da0c] w-4 h-4"
              />
              <span>{t('admin.survey.toggleEnabled', 'Survey Accepting Responses')}</span>
            </label>

            <label className="inline-flex items-center gap-2.5 cursor-pointer text-xs text-[#020b00] dark:text-white">
              <input
                type="checkbox"
                checked={cfg.popup_enabled}
                disabled={savingConfig}
                onChange={(e) => updateConfig({ popup_enabled: e.target.checked })}
                className="rounded border-black/20 dark:border-white/20 accent-[#d3da0c] w-4 h-4"
              />
              <span>{t('admin.survey.togglePopup', 'Show Website & App Popup')}</span>
            </label>

            <select
              value={cfg.popup_audience}
              disabled={savingConfig}
              onChange={(e) =>
                updateConfig({ popup_audience: e.target.value as SurveyConfig['popup_audience'] })
              }
              aria-label={t('admin.survey.popupAudience', 'Popup Audience')}
              className="px-3 py-2 rounded-lg bg-neutral-100 dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-xs text-[#020b00] dark:text-white"
            >
              <option value="all" className="bg-white dark:bg-[#111]">
                {t('admin.survey.audienceAll', 'Audience: All Visitors & App Users')}
              </option>
              <option value="logged_in" className="bg-white dark:bg-[#111]">
                {t('admin.survey.audienceLoggedIn', 'Audience: Signed-in Users Only')}
              </option>
              <option value="attendees" className="bg-white dark:bg-[#111]">
                {t('admin.survey.audienceAttendees', 'Audience: Ticketed Attendees Only')}
              </option>
            </select>

            <button
              type="button"
              onClick={fetchAll}
              className="p-2 rounded-lg border border-black/10 dark:border-white/10 text-gray-600 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/10"
              title={t('common.refresh', 'Refresh')}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#0D130D] border border-black/8 dark:border-white/[0.08] p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {t('admin.survey.kpiTotal', 'Total Responses')}
            </span>
            <ClipboardList className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
          </div>
          <p className="text-2xl text-[#020b00] dark:text-white tabular-nums">{total}</p>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#0D130D] border border-black/8 dark:border-white/[0.08] p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {t('admin.survey.kpiAvgStars', 'Avg Event Rating (Q5)')}
            </span>
            <Star className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
          </div>
          <p className="text-2xl text-[#020b00] dark:text-white tabular-nums">
            {summary?.avg_overall_rating ?? 0} / 5
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#0D130D] border border-black/8 dark:border-white/[0.08] p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {t('admin.survey.kpiNps', 'NPS Score (Q12)')}
            </span>
            <Sparkles className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
          </div>
          <p className="text-2xl text-[#020b00] dark:text-white tabular-nums">
            {summary?.nps.score ?? 0}
            <span className="text-xs text-gray-500 dark:text-gray-400 ml-2">
              (Avg {summary?.nps.avg ?? 0}/10)
            </span>
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#0D130D] border border-black/8 dark:border-white/[0.08] p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {t('admin.survey.kpiCommunityOptIn', 'Official Community Opt-In (Q16)')}
            </span>
            <Users className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
          </div>
          <p className="text-2xl text-[#020b00] dark:text-white tabular-nums">
            {communityOptIns}
            <span className="text-xs text-gray-500 dark:text-gray-400 ml-2">
              ({total > 0 ? Math.round((communityOptIns / total) * 100) : 0}%)
            </span>
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex items-center p-1 rounded-xl bg-black/5 dark:bg-white/[0.04] border border-black/8 dark:border-white/[0.08]">
        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
            activeTab === 'analytics'
              ? 'bg-[#d3da0c] text-black'
              : 'text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          {t('admin.survey.tabAnalytics', 'Analytics & Breakdowns')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('responses')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
            activeTab === 'responses'
              ? 'bg-[#d3da0c] text-black'
              : 'text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          {t('admin.survey.tabResponses', 'Individual Responses')} ({totalResponses})
        </button>
      </div>

      {loading && !summary ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#233818] dark:text-[#d3da0c]" />
        </div>
      ) : activeTab === 'analytics' ? (
        <div className="space-y-6">
          {/* Q6 Aspect Ratings Matrix */}
          <div className="rounded-xl bg-white dark:bg-[#0D130D] border border-black/8 dark:border-white/[0.08] p-5">
            <h3 className="text-sm font-semibold text-[#020b00] dark:text-white mb-4">
              {t('admin.survey.aspectRatingsTitle', 'Q6. Event Quality Scores (1 = Poor to 5 = Excellent)')}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {Q6_ASPECTS.map((aspect) => {
                const avg = summary?.aspect_averages?.[aspect.value] ?? 0;
                const pct = Math.round((avg / 5) * 100);
                return (
                  <div
                    key={aspect.value}
                    className="p-3.5 rounded-lg bg-neutral-50 dark:bg-white/[0.03] border border-black/8 dark:border-white/[0.06]"
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                      <span className="text-gray-700 dark:text-gray-300 truncate">
                        {t(aspect.key, aspect.defaultLabel)}
                      </span>
                      <span className="font-semibold text-[#233818] dark:text-[#d3da0c] tabular-nums shrink-0">
                        {avg} / 5
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                      <div className="h-full bg-[#d3da0c]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <BreakdownBarList
              title={t('admin.survey.chartQ13', 'Q13. What Attendees Want in 2027')}
              items={summary?.breakdowns.more_in_2027 || []}
              total={total}
              emptyLabel={t('admin.survey.noDataYet', 'No responses recorded yet')}
            />
            <BreakdownBarList
              title={t('admin.survey.chartQ7', 'Q7. Favourite 2026 Event')}
              items={summary?.breakdowns.favourite_event || []}
              total={total}
              emptyLabel={t('admin.survey.noDataYet', 'No responses recorded yet')}
            />
            <BreakdownBarList
              title={t('admin.survey.chartQ8', 'Q8. Most Enjoyed Highlights')}
              items={summary?.breakdowns.enjoy_most || []}
              total={total}
              emptyLabel={t('admin.survey.noDataYet', 'No responses recorded yet')}
            />
            <BreakdownBarList
              title={t('admin.survey.chartQ1', 'Q1. Discovery Channels')}
              items={summary?.breakdowns.discovery || []}
              total={total}
              emptyLabel={t('admin.survey.noDataYet', 'No responses recorded yet')}
            />
            <BreakdownBarList
              title={t('admin.survey.chartQ2', 'Q2. 2026 Attendance Frequency')}
              items={summary?.breakdowns.attendance_count || []}
              total={total}
              emptyLabel={t('admin.survey.noDataYet', 'No responses recorded yet')}
            />
            <BreakdownBarList
              title={t('admin.survey.chartQ3', 'Q3. Primary Cities')}
              items={summary?.breakdowns.cities || []}
              total={total}
              emptyLabel={t('admin.survey.noDataYet', 'No responses recorded yet')}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('admin.survey.searchPlaceholder', 'Search feedback, cities, artists...')}
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-[#0D130D] border border-black/10 dark:border-white/10 text-xs text-[#020b00] dark:text-white"
              />
            </div>

            <select
              value={filterFav}
              onChange={(e) => setFilterFav(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white dark:bg-[#0D130D] border border-black/10 dark:border-white/10 text-xs text-[#020b00] dark:text-white"
            >
              <option value="">{t('admin.survey.allFavEvents', 'All Favourite Events')}</option>
              <option value="R&B & Slow Sessions">R&B & Slow Sessions</option>
              <option value="Beatz of Afrika">Beatz of Afrika</option>
              <option value="Sound It Party">Sound It Party</option>
              <option value="Other / Haven’t attended">Other / Haven’t attended</option>
            </select>

            <select
              value={filterDisappointing}
              onChange={(e) => setFilterDisappointing(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white dark:bg-[#0D130D] border border-black/10 dark:border-white/10 text-xs text-[#020b00] dark:text-white"
            >
              <option value="">{t('admin.survey.allDisappointing', 'Q11: All Experience Types')}</option>
              <option value="yes">{t('admin.survey.onlyDisappointing', 'Had Disappointing Experience (Yes)')}</option>
              <option value="no">{t('admin.survey.noDisappointing', 'No Disappointing Experience (No)')}</option>
            </select>

            <select
              value={filterCommunity}
              onChange={(e) => setFilterCommunity(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white dark:bg-[#0D130D] border border-black/10 dark:border-white/10 text-xs text-[#020b00] dark:text-white"
            >
              <option value="">{t('admin.survey.allCommunity', 'Q16: All Community Interest')}</option>
              <option value="yes">{t('survey.common.yes', 'Yes')}</option>
              <option value="maybe">{t('survey.common.maybe', 'Maybe')}</option>
              <option value="no">{t('survey.common.no', 'No')}</option>
            </select>
          </div>

          {/* Responses List */}
          {responses.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#0D130D] border border-black/8 dark:border-white/[0.08] p-12 text-center text-sm text-gray-500 dark:text-gray-400">
              {t('admin.survey.noResponsesFound', 'No survey responses match your filters.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {responses.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedResponse(item)}
                  className="cursor-pointer rounded-xl bg-white dark:bg-[#0D130D] border border-black/8 dark:border-white/[0.08] hover:border-[#d3da0c]/60 p-4 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold text-[#020b00] dark:text-white">
                        #{item.id} · {item.user_name || item.respondent_email || t('admin.survey.anonymous', 'Anonymous Attendee')}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[0.6875rem] text-gray-600 dark:text-gray-300">
                        {item.q3_city_other || item.q3_primary_city || '—'}
                      </span>
                      {item.q7_favourite_event && (
                        <span className="px-2 py-0.5 rounded bg-[#d3da0c]/15 text-[#233818] dark:text-[#d3da0c] text-[0.6875rem]">
                          {item.q7_favourite_event}
                        </span>
                      )}
                      {item.q11_had_disappointing === 'yes' && (
                        <span className="px-2 py-0.5 rounded bg-red-500/15 text-red-600 dark:text-red-400 text-[0.6875rem]">
                          {t('admin.survey.flaggedIssue', 'Issue Reported')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400 shrink-0">
                      {item.q5_overall_rating && (
                        <span className="inline-flex items-center gap-1 text-[#233818] dark:text-[#d3da0c] tabular-nums">
                          <Star className="w-3.5 h-3.5 fill-current" />
                          {item.q5_overall_rating}/5
                        </span>
                      )}
                      {item.q12_nps_score !== null && item.q12_nps_score !== undefined && (
                        <span className="tabular-nums">NPS: {item.q12_nps_score}/10</span>
                      )}
                      <Eye className="w-4 h-4 text-gray-400" />
                    </div>
                  </div>
                  {(item.q9_does_well || item.q10_needs_improvement || item.q17_one_change || item.q18_additional_comments) && (
                    <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2">
                      {item.q10_needs_improvement || item.q17_one_change || item.q9_does_well || item.q18_additional_comments}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Detail Drawer / Modal */}
      {selectedResponse && (
        <div
          data-modal-open="true"
          className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedResponse(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#111111] border border-black/10 dark:border-white/15 p-6 text-[#020b00] dark:text-white space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-black/8 dark:border-white/10 pb-3">
              <div>
                <h3 className="text-lg font-semibold">
                  {t('admin.survey.responseDetailTitle', 'Survey Response')} #{selectedResponse.id}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {selectedResponse.user_name || selectedResponse.respondent_email || t('admin.survey.anonymous', 'Anonymous Attendee')} ·{' '}
                  {selectedResponse.source_channel} · {selectedResponse.language?.toUpperCase()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDelete(selectedResponse.id)}
                  className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 transition-colors"
                  title={t('common.delete', 'Delete')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedResponse(null)}
                  className="p-2 rounded-lg text-gray-500 hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03]">
                <p className="text-gray-500 mb-0.5">Q1 Discovery</p>
                <p>{selectedResponse.q1_discovery || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03]">
                <p className="text-gray-500 mb-0.5">Q2 2026 Attendance</p>
                <p>{selectedResponse.q2_attendance_count || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03]">
                <p className="text-gray-500 mb-0.5">Q3 City</p>
                <p>{selectedResponse.q3_city_other || selectedResponse.q3_primary_city || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03]">
                <p className="text-gray-500 mb-0.5">Q5 Stars & Q12 NPS</p>
                <p>
                  Stars: {selectedResponse.q5_overall_rating ?? '—'}/5 · NPS: {selectedResponse.q12_nps_score ?? '—'}/10
                </p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03] sm:col-span-2">
                <p className="text-gray-500 mb-0.5">Q4 Events Attended</p>
                <p>{(selectedResponse.q4_events_attended || []).join(', ') || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03] sm:col-span-2">
                <p className="text-gray-500 mb-0.5">Q7 Favourite Event & Why</p>
                <p className="font-medium">{selectedResponse.q7_favourite_event || '—'}</p>
                {selectedResponse.q7_favourite_reason && (
                  <p className="text-gray-600 dark:text-gray-300 mt-1">{selectedResponse.q7_favourite_reason}</p>
                )}
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03] sm:col-span-2">
                <p className="text-gray-500 mb-0.5">Q8 Enjoy Most</p>
                <p>{(selectedResponse.q8_enjoy_most || []).join(', ') || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03] sm:col-span-2">
                <p className="text-gray-500 mb-0.5">Q9 Does Well</p>
                <p>{selectedResponse.q9_does_well || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03] sm:col-span-2">
                <p className="text-gray-500 mb-0.5">Q10 Needs Improvement</p>
                <p>{selectedResponse.q10_needs_improvement || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03] sm:col-span-2">
                <p className="text-gray-500 mb-0.5">Q11 Disappointing Experience ({selectedResponse.q11_had_disappointing || '—'})</p>
                <p>{selectedResponse.q11_disappointing_details || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03] sm:col-span-2">
                <p className="text-gray-500 mb-0.5">Q13 More in 2027</p>
                <p>{(selectedResponse.q13_more_in_2027 || []).join(', ') || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03] sm:col-span-2">
                <p className="text-gray-500 mb-0.5">Q14 Desired Artists / DJs</p>
                <p>{selectedResponse.q14_desired_artists || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03] sm:col-span-2">
                <p className="text-gray-500 mb-0.5">Q15 Attend More Often</p>
                <p>{selectedResponse.q15_attend_more_often || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03] sm:col-span-2">
                <p className="text-gray-500 mb-0.5">Q16 Official Community Opt-In</p>
                <p>
                  {selectedResponse.q16_official_community || '—'}
                  {selectedResponse.respondent_email ? ` (${selectedResponse.respondent_email})` : ''}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03] sm:col-span-2">
                <p className="text-gray-500 mb-0.5">Q17 One Change</p>
                <p>{selectedResponse.q17_one_change || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-white/[0.03] sm:col-span-2">
                <p className="text-gray-500 mb-0.5">Q18 Additional Comments</p>
                <p>{selectedResponse.q18_additional_comments || '—'}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SurveyManager;
