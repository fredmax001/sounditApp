import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  HeartHandshake,
  Share2,
  Sparkles,
  Star,
  Send,
  Copy,
  Check,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/config/api';
import { useAuthStore } from '@/store/authStore';
import { useAppDefaults } from '@/hooks/useAppDefaults';
import { Capacitor } from '@capacitor/core';
import { triggerNativeShare } from '@/lib/nativeShare';
import {
  Q1_DISCOVERY_OPTIONS,
  Q2_ATTENDANCE_OPTIONS,
  Q3_CITY_OPTIONS,
  Q4_EVENTS_OPTIONS,
  Q6_ASPECTS,
  Q7_FAVOURITE_OPTIONS,
  Q8_ENJOY_OPTIONS,
  Q11_DISAPPOINTING_OPTIONS,
  Q13_2027_OPTIONS,
  Q16_COMMUNITY_OPTIONS,
  SURVEY_LOCAL_COMPLETED_KEY,
} from '@/data/survey2026';

const SURVEY_SHARE_URL = 'https://sounditent.com/survey';

const Survey = () => {
  const { t, language } = useAppDefaults();
  const { session, user } = useAuthStore();
  const [searchParams] = useSearchParams();
  const sourceParam = searchParams.get('src') || (Capacitor.isNativePlatform() ? 'app' : 'page');

  const [configLoading, setConfigLoading] = useState(true);
  const [surveyEnabled, setSurveyEnabled] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Form state (Sections 1–5)
  const [q1Discovery, setQ1Discovery] = useState('');
  const [q2Attendance, setQ2Attendance] = useState('');
  const [q3City, setQ3City] = useState('');
  const [q3CityOther, setQ3CityOther] = useState('');

  const [q4Events, setQ4Events] = useState<string[]>([]);
  const [q5Rating, setQ5Rating] = useState<number>(0);
  const [q6Aspects, setQ6Aspects] = useState<Record<string, number>>({});
  const [q7Favourite, setQ7Favourite] = useState('');
  const [q7Reason, setQ7Reason] = useState('');
  const [q8EnjoyMost, setQ8EnjoyMost] = useState<string[]>([]);

  const [q9DoesWell, setQ9DoesWell] = useState('');
  const [q10Improvement, setQ10Improvement] = useState('');
  const [q11Disappointing, setQ11Disappointing] = useState('');
  const [q11Details, setQ11Details] = useState('');
  const [q12Nps, setQ12Nps] = useState<number | null>(null);

  const [q13More2027, setQ13More2027] = useState<string[]>([]);
  const [q14Artists, setQ14Artists] = useState('');
  const [q15MoreOften, setQ15MoreOften] = useState('');
  const [q16Community, setQ16Community] = useState('');
  const [respondentEmail, setRespondentEmail] = useState(user?.email || '');

  const [q17OneChange, setQ17OneChange] = useState('');
  const [q18Comments, setQ18Comments] = useState('');

  useEffect(() => {
    if (user?.email && !respondentEmail) {
      setRespondentEmail(user.email);
    }
  }, [user?.email, respondentEmail]);

  useEffect(() => {
    let active = true;
    const headers: Record<string, string> = {};
    if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
    fetch(`${API_BASE_URL}/survey/2026/config`, { headers, credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data && typeof data.enabled === 'boolean') {
          setSurveyEnabled(data.enabled);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setConfigLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session?.access_token]);

  const toggleMulti = (list: string[], value: string, setter: (v: string[]) => void, exclusiveValue?: string) => {
    if (exclusiveValue && value === exclusiveValue) {
      setter(list.includes(value) ? [] : [value]);
      return;
    }
    const cleaned = exclusiveValue ? list.filter((x) => x !== exclusiveValue) : list;
    if (cleaned.includes(value)) {
      setter(cleaned.filter((x) => x !== value));
    } else {
      setter([...cleaned, value]);
    }
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(SURVEY_SHARE_URL);
      setCopiedLink(true);
      toast.success(t('survey.linkCopied', 'Survey link copied to clipboard'));
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      toast.error(t('survey.copyFailed', 'Could not copy link'));
    }
  };

  const handleShareSurvey = async () => {
    const ok = await triggerNativeShare({
      type: 'post',
      id: '2026-experience',
      title: t('survey.shareTitle', 'Sound It Events — The 2026 Experience Survey'),
      description: t('survey.shareText', 'Help shape Sound It 2027! Take our 3–5 minute survey on 2026 events.'),
      image: 'https://sounditent.com/android-chrome-512x512.png',
      url: SURVEY_SHARE_URL,
    });
    if (!ok) {
      await handleCopyShareLink();
    }
  };

  const answeredCount = [
    q1Discovery,
    q2Attendance,
    q3City,
    q4Events.length > 0 ? 'y' : '',
    q5Rating > 0 ? 'y' : '',
    Object.keys(q6Aspects).length > 0 ? 'y' : '',
    q7Favourite,
    q8EnjoyMost.length > 0 ? 'y' : '',
    q9DoesWell.trim(),
    q10Improvement.trim(),
    q11Disappointing,
    q12Nps !== null ? 'y' : '',
    q13More2027.length > 0 ? 'y' : '',
    q14Artists.trim(),
    q15MoreOften.trim(),
    q16Community,
    q17OneChange.trim(),
    q18Comments.trim(),
  ].filter(Boolean).length;
  const progressPct = Math.round((answeredCount / 18) * 100);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!q1Discovery && !q5Rating && q12Nps === null && !q9DoesWell.trim() && !q10Improvement.trim()) {
      toast.error(t('survey.validationEmpty', 'Please answer at least a few questions before submitting.'));
      return;
    }

    setSubmitting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch(`${API_BASE_URL}/survey/2026/submit`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          respondent_email: respondentEmail.trim() || undefined,
          source_channel: sourceParam,
          language,
          q1_discovery: q1Discovery || null,
          q2_attendance_count: q2Attendance || null,
          q3_primary_city: q3City || null,
          q3_city_other: q3City === 'Other' ? q3CityOther.trim() || null : null,
          q4_events_attended: q4Events,
          q5_overall_rating: q5Rating > 0 ? q5Rating : null,
          q6_aspect_ratings: q6Aspects,
          q7_favourite_event: q7Favourite || null,
          q7_favourite_reason: q7Reason.trim() || null,
          q8_enjoy_most: q8EnjoyMost,
          q9_does_well: q9DoesWell.trim() || null,
          q10_needs_improvement: q10Improvement.trim() || null,
          q11_had_disappointing: q11Disappointing || null,
          q11_disappointing_details: q11Disappointing === 'yes' ? q11Details.trim() || null : null,
          q12_nps_score: q12Nps,
          q13_more_in_2027: q13More2027,
          q14_desired_artists: q14Artists.trim() || null,
          q15_attend_more_often: q15MoreOften.trim() || null,
          q16_official_community: q16Community || null,
          q17_one_change: q17OneChange.trim() || null,
          q18_additional_comments: q18Comments.trim() || null,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.detail || err?.error?.message || 'Submission failed');
      }

      try {
        localStorage.setItem(SURVEY_LOCAL_COMPLETED_KEY, 'true');
      } catch {
        // ignore storage restrictions
      }
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      toast.success(t('survey.submitSuccessToast', 'Thank you! Your 2026 feedback has been saved.'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('survey.submitErrorToast', 'Failed to submit survey. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (configLoading) {
    return (
      <div className="min-h-[60dvh] flex items-center justify-center bg-[#F4F6F0] dark:bg-[#060D06]">
        <Loader2 className="w-8 h-8 animate-spin text-[#233818] dark:text-[#d3da0c]" />
      </div>
    );
  }

  if (!surveyEnabled) {
    return (
      <div className="min-h-[70dvh] bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full text-center rounded-3xl border border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-[#111111] p-8">
          <Sparkles className="w-10 h-10 text-[#233818] dark:text-[#d3da0c] mx-auto mb-4" />
          <h1 className="text-2xl font-bold mb-2">
            {t('survey.closedTitle', 'The 2026 Experience Survey is Closed')}
          </h1>
          <p className="text-gray-600 dark:text-gray-400 text-sm mb-6">
            {t('survey.closedDesc', 'Thank you for sharing your voice with Sound It Events. Stay tuned for our 2027 announcements!')}
          </p>
          <Link
            to="/events"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#d3da0c] text-black font-bold hover:bg-[#bbc10b] transition-colors"
          >
            {t('survey.exploreEvents', 'Explore Upcoming Events')}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-[75dvh] bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white py-12 px-4 sm:px-6">
        <div className="max-w-2xl mx-auto rounded-3xl border border-[#d3da0c]/40 bg-neutral-50 dark:bg-[#0D130D] p-8 sm:p-10 text-center shadow-lg dark:shadow-none">
          <div className="w-16 h-16 rounded-full bg-[#d3da0c]/20 flex items-center justify-center mx-auto mb-5">
            <CheckCircle2 className="w-9 h-9 text-[#233818] dark:text-[#d3da0c]" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#233818] dark:text-[#d3da0c] mb-2">
            {t('survey.brandHeader', 'SOUND IT EVENTS')}
          </p>
          <h1 className="text-3xl sm:text-4xl font-display font-bold mb-3">
            {t('survey.thankYouHeading', 'THANK YOU FOR BEING PART OF OUR JOURNEY!')}
          </h1>
          <p className="text-base font-medium text-[#020b00] dark:text-white mb-3">
            {t('survey.thankYouSub', 'Your feedback matters.')}
          </p>
          <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed mb-4">
            {t(
              'survey.thankYouBody1',
              'We don’t just want to organize events. We want to build experiences, create memories and grow a community that everyone feels proud to be part of.'
            )}
          </p>
          <p className="text-sm font-medium text-[#233818] dark:text-[#d3da0c] mb-6">
            {t('survey.thankYouBody2', 'Thank you for making 2026 special.')}
          </p>
          <p className="text-xs uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400 mb-8">
            {t('survey.tagline', 'Feel the Music. Experience the Culture. Be Part of the Moment.')}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/events"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#d3da0c] text-black font-bold hover:bg-[#bbc10b] transition-colors"
            >
              {t('survey.exploreEvents', 'Explore Upcoming Events')}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={handleShareSurvey}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-white/5 text-[#020b00] dark:text-white font-semibold hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              {t('survey.shareWithFriends', 'Share Survey Link')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh w-full max-w-full min-w-0 overflow-x-clip bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white py-8 sm:py-12 px-4 sm:px-6 transition-colors duration-200">
      <div className="max-w-3xl mx-auto w-full min-w-0">
        {/* Hero Intro Card */}
        <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-[#0D130D] p-6 sm:p-8 mb-6 shadow-sm dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#d3da0c]/20 text-[#233818] dark:text-[#d3da0c] text-xs font-bold uppercase tracking-widest">
              <Sparkles className="w-3.5 h-3.5" />
              {t('survey.brandHeader', 'SOUND IT EVENTS')}
            </span>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400">
                <Clock className="w-3.5 h-3.5" />
                {t('survey.durationBadge', '3–5 min')}
              </span>
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-white/5 text-xs font-medium text-[#020b00] dark:text-white hover:border-[#d3da0c]/60 transition-colors"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? t('common.copied', 'Copied') : t('survey.copyLink', 'Copy Link')}
              </button>
              <button
                type="button"
                onClick={handleShareSurvey}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#d3da0c]/20 text-[#233818] dark:text-[#d3da0c] text-xs font-semibold hover:bg-[#d3da0c]/30 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                {t('common.share', 'Share')}
              </button>
            </div>
          </div>

          <h1 className="text-2xl sm:text-4xl font-display font-bold tracking-tight text-[#020b00] dark:text-white mb-2">
            {t('survey.mainTitle', 'THE 2026 EXPERIENCE – YOUR VOICE, OUR FUTURE')}
          </h1>
          <p className="text-base font-semibold text-[#233818] dark:text-[#d3da0c] mb-4">
            {t('survey.subtitle', 'Help us make every experience better.')}
          </p>
          <div className="space-y-2.5 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
            <p>{t('survey.introP1', 'Thank you for being part of the Sound It community in 2026.')}</p>
            <p>
              {t(
                'survey.introP2',
                'From R&B & Slow Sessions to Beatz of Afrika and Sound It Party, we’ve shared incredible moments, music, culture and unforgettable experiences with you.'
              )}
            </p>
            <p className="font-medium text-[#020b00] dark:text-white">
              {t('survey.introP3', 'But we want to hear from YOU.')}
            </p>
            <p>
              {t(
                'survey.introP4',
                'Your feedback will help us understand what we’re doing right, what we can improve, and how we can make our events even better in 2027.'
              )}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-500">
              {t('survey.introP5', 'This survey takes approximately 3–5 minutes. Your honest feedback is appreciated.')}
            </p>
          </div>

          {/* Live Completion Bar */}
          <div className="mt-6 pt-4 border-t border-black/8 dark:border-white/10">
            <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-400 mb-1.5">
              <span>{t('survey.progressLabel', 'Survey Progress')}</span>
              <span className="tabular-nums font-medium">{answeredCount} / 18 ({progressPct}%)</span>
            </div>
            <div className="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#d3da0c] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Form Sections 1–5 */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* SECTION 1 – ABOUT YOU */}
          <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#111111] p-5 sm:p-7 space-y-6 shadow-xs dark:shadow-none">
            <div className="border-b border-black/8 dark:border-white/10 pb-3">
              <p className="text-xs font-bold uppercase tracking-widest text-[#233818] dark:text-[#d3da0c]">
                {t('survey.section1Tag', 'Section 1')}
              </p>
              <h2 className="text-xl font-bold text-[#020b00] dark:text-white">
                {t('survey.section1Title', 'ABOUT YOU')}
              </h2>
            </div>

            {/* Q1 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-3">
                1. {t('survey.q1.question', 'How did you discover Sound It Events?')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Q1_DISCOVERY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setQ1Discovery(opt.value)}
                    className={`text-left px-4 py-3 rounded-xl border text-sm transition-all ${
                      q1Discovery === opt.value
                        ? 'border-[#d3da0c] bg-[#d3da0c]/15 text-[#020b00] dark:text-white font-semibold'
                        : 'border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] text-gray-700 dark:text-gray-300 hover:border-black/25 dark:hover:border-white/25'
                    }`}
                  >
                    {t(opt.key, opt.defaultLabel)}
                  </button>
                ))}
              </div>
            </div>

            {/* Q2 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-3">
                2. {t('survey.q2.question', 'How many Sound It events have you attended in 2026?')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Q2_ATTENDANCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setQ2Attendance(opt.value)}
                    className={`text-left px-4 py-3 rounded-xl border text-sm transition-all ${
                      q2Attendance === opt.value
                        ? 'border-[#d3da0c] bg-[#d3da0c]/15 text-[#020b00] dark:text-white font-semibold'
                        : 'border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] text-gray-700 dark:text-gray-300 hover:border-black/25 dark:hover:border-white/25'
                    }`}
                  >
                    {t(opt.key, opt.defaultLabel)}
                  </button>
                ))}
              </div>
            </div>

            {/* Q3 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-3">
                3. {t('survey.q3.question', 'Which city do you primarily attend our events in?')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Q3_CITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setQ3City(opt.value)}
                    className={`text-left px-4 py-3 rounded-xl border text-sm transition-all ${
                      q3City === opt.value
                        ? 'border-[#d3da0c] bg-[#d3da0c]/15 text-[#020b00] dark:text-white font-semibold'
                        : 'border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] text-gray-700 dark:text-gray-300 hover:border-black/25 dark:hover:border-white/25'
                    }`}
                  >
                    {t(opt.key, opt.defaultLabel)}
                  </button>
                ))}
              </div>
              {q3City === 'Other' && (
                <input
                  type="text"
                  value={q3CityOther}
                  onChange={(e) => setQ3CityOther(e.target.value)}
                  placeholder={t('survey.q3.otherPlaceholder', 'Please specify your city (e.g. Hangzhou, Beijing, Guangzhou)...')}
                  className="mt-3 w-full px-4 py-3 rounded-xl bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-sm text-[#020b00] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#d3da0c]"
                />
              )}
            </div>
          </section>

          {/* SECTION 2 – OUR EVENTS */}
          <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#111111] p-5 sm:p-7 space-y-6 shadow-xs dark:shadow-none">
            <div className="border-b border-black/8 dark:border-white/10 pb-3">
              <p className="text-xs font-bold uppercase tracking-widest text-[#233818] dark:text-[#d3da0c]">
                {t('survey.section2Tag', 'Section 2')}
              </p>
              <h2 className="text-xl font-bold text-[#020b00] dark:text-white">
                {t('survey.section2Title', 'OUR EVENTS')}
              </h2>
            </div>

            {/* Q4 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-1">
                4. {t('survey.q4.question', 'Which of our events have you attended in 2026?')}
              </label>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                {t('survey.selectAllApply', 'Select all that apply.')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Q4_EVENTS_OPTIONS.map((opt) => {
                  const selected = q4Events.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleMulti(q4Events, opt.value, setQ4Events, 'None yet')}
                      className={`flex items-center justify-between px-4 py-3 rounded-xl border text-sm transition-all ${
                        selected
                          ? 'border-[#d3da0c] bg-[#d3da0c]/15 text-[#020b00] dark:text-white font-semibold'
                          : 'border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      <span>{t(opt.key, opt.defaultLabel)}</span>
                      {selected && <Check className="w-4 h-4 text-[#233818] dark:text-[#d3da0c] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Q5 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-1">
                5. {t('survey.q5.question', 'How would you rate your overall experience at the events you attended?')}
              </label>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                {t('survey.q5.scaleHint', 'Rating scale: 1–5 stars.')}
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setQ5Rating(star)}
                    aria-label={`${star} stars`}
                    className={`p-3 rounded-xl border transition-all flex items-center gap-1.5 ${
                      q5Rating >= star
                        ? 'border-[#d3da0c] bg-[#d3da0c]/20 text-[#233818] dark:text-[#d3da0c]'
                        : 'border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] text-gray-400 hover:border-[#d3da0c]/50'
                    }`}
                  >
                    <Star className={`w-6 h-6 ${q5Rating >= star ? 'fill-current' : ''}`} />
                    <span className="text-xs font-semibold tabular-nums">{star}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Q6 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-1">
                6. {t('survey.q6.question', 'How would you rate the following aspects of our events?')}
              </label>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                {t('survey.q6.scaleHint', 'Rate each from 1 (Poor) to 5 (Excellent).')}
              </p>
              <div className="space-y-3">
                {Q6_ASPECTS.map((aspect) => {
                  const current = q6Aspects[aspect.value] || 0;
                  return (
                    <div
                      key={aspect.value}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-neutral-50 dark:bg-white/[0.03] border border-black/8 dark:border-white/8"
                    >
                      <span className="text-sm font-medium text-[#020b00] dark:text-white min-w-0">
                        {t(aspect.key, aspect.defaultLabel)}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setQ6Aspects((prev) => ({ ...prev, [aspect.value]: n }))}
                            className={`w-9 h-9 rounded-lg text-xs font-bold border transition-all tabular-nums ${
                              current === n
                                ? 'bg-[#d3da0c] text-black border-[#d3da0c]'
                                : 'bg-white dark:bg-white/5 text-gray-700 dark:text-gray-300 border-black/10 dark:border-white/10 hover:border-[#d3da0c]/60'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Q7 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-3">
                7. {t('survey.q7.question', 'Which Sound It event has been your favourite in 2026, and why?')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
                {Q7_FAVOURITE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setQ7Favourite(opt.value)}
                    className={`text-left px-4 py-3 rounded-xl border text-sm transition-all ${
                      q7Favourite === opt.value
                        ? 'border-[#d3da0c] bg-[#d3da0c]/15 text-[#020b00] dark:text-white font-semibold'
                        : 'border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    {t(opt.key, opt.defaultLabel)}
                  </button>
                ))}
              </div>
              <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1.5">
                {t('survey.q7.whyLabel', 'Please tell us why:')}
              </label>
              <textarea
                rows={3}
                value={q7Reason}
                onChange={(e) => setQ7Reason(e.target.value)}
                placeholder={t('survey.openPlaceholder', 'Share your thoughts...')}
                className="w-full px-4 py-3 rounded-xl bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-sm text-[#020b00] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#d3da0c]"
              />
            </div>

            {/* Q8 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-1">
                8. {t('survey.q8.question', 'What do you enjoy most about Sound It events?')}
              </label>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                {t('survey.selectAllApply', 'Select all that apply.')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Q8_ENJOY_OPTIONS.map((opt) => {
                  const selected = q8EnjoyMost.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleMulti(q8EnjoyMost, opt.value, setQ8EnjoyMost)}
                      className={`flex items-center justify-between px-4 py-3 rounded-xl border text-sm transition-all ${
                        selected
                          ? 'border-[#d3da0c] bg-[#d3da0c]/15 text-[#020b00] dark:text-white font-semibold'
                          : 'border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      <span>{t(opt.key, opt.defaultLabel)}</span>
                      {selected && <Check className="w-4 h-4 text-[#233818] dark:text-[#d3da0c] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* SECTION 3 – YOUR HONEST OPINION */}
          <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#111111] p-5 sm:p-7 space-y-6 shadow-xs dark:shadow-none">
            <div className="border-b border-black/8 dark:border-white/10 pb-3">
              <p className="text-xs font-bold uppercase tracking-widest text-[#233818] dark:text-[#d3da0c]">
                {t('survey.section3Tag', 'Section 3')}
              </p>
              <h2 className="text-xl font-bold text-[#020b00] dark:text-white">
                {t('survey.section3Title', 'YOUR HONEST OPINION')}
              </h2>
            </div>

            {/* Q9 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-2">
                9. {t('survey.q9.question', 'What do you think Sound It does particularly well?')}
              </label>
              <textarea
                rows={3}
                value={q9DoesWell}
                onChange={(e) => setQ9DoesWell(e.target.value)}
                placeholder={t('survey.openPlaceholder', 'Share your thoughts...')}
                className="w-full px-4 py-3 rounded-xl bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-sm text-[#020b00] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#d3da0c]"
              />
            </div>

            {/* Q10 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-2">
                10. {t('survey.q10.question', 'What do you think we need to improve?')}
              </label>
              <textarea
                rows={3}
                value={q10Improvement}
                onChange={(e) => setQ10Improvement(e.target.value)}
                placeholder={t('survey.openPlaceholder', 'Share your thoughts...')}
                className="w-full px-4 py-3 rounded-xl bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-sm text-[#020b00] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#d3da0c]"
              />
            </div>

            {/* Q11 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-3">
                11. {t('survey.q11.question', 'Have you ever had a disappointing experience at one of our events?')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
                {Q11_DISAPPOINTING_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setQ11Disappointing(opt.value)}
                    className={`text-left px-4 py-3 rounded-xl border text-sm transition-all ${
                      q11Disappointing === opt.value
                        ? 'border-[#d3da0c] bg-[#d3da0c]/15 text-[#020b00] dark:text-white font-semibold'
                        : 'border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    {t(opt.key, opt.defaultLabel)}
                  </button>
                ))}
              </div>
              {q11Disappointing === 'yes' && (
                <div>
                  <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1.5">
                    {t('survey.q11.detailsLabel', 'If yes, please tell us what happened and how we could improve.')}
                  </label>
                  <textarea
                    rows={3}
                    value={q11Details}
                    onChange={(e) => setQ11Details(e.target.value)}
                    placeholder={t('survey.openPlaceholder', 'Share your thoughts...')}
                    className="w-full px-4 py-3 rounded-xl bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-sm text-[#020b00] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#d3da0c]"
                  />
                </div>
              )}
            </div>

            {/* Q12 NPS 0-10 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-1">
                12. {t('survey.q12.question', 'How likely are you to recommend Sound It Events to your friends?')}
              </label>
              <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-3">
                <span>0 = {t('survey.q12.notLikely', 'Not likely at all')}</span>
                <span>10 = {t('survey.q12.extremelyLikely', 'Extremely likely')}</span>
              </div>
              <div className="grid grid-cols-6 sm:grid-cols-11 gap-1.5">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => (
                  <button
                    key={score}
                    type="button"
                    onClick={() => setQ12Nps(score)}
                    className={`py-2.5 rounded-lg text-sm font-bold border transition-all tabular-nums ${
                      q12Nps === score
                        ? 'bg-[#d3da0c] text-black border-[#d3da0c]'
                        : 'bg-neutral-50 dark:bg-white/[0.03] text-gray-700 dark:text-gray-300 border-black/10 dark:border-white/10 hover:border-[#d3da0c]/60'
                    }`}
                  >
                    {score}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* SECTION 4 – LOOKING AHEAD TO 2027 */}
          <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#111111] p-5 sm:p-7 space-y-6 shadow-xs dark:shadow-none">
            <div className="border-b border-black/8 dark:border-white/10 pb-3">
              <p className="text-xs font-bold uppercase tracking-widest text-[#233818] dark:text-[#d3da0c]">
                {t('survey.section4Tag', 'Section 4')}
              </p>
              <h2 className="text-xl font-bold text-[#020b00] dark:text-white">
                {t('survey.section4Title', 'LOOKING AHEAD TO 2027')}
              </h2>
            </div>

            {/* Q13 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-1">
                13. {t('survey.q13.question', 'What would you love to see more of from Sound It in 2027?')}
              </label>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                {t('survey.selectAllApply', 'Select all that apply.')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Q13_2027_OPTIONS.map((opt) => {
                  const selected = q13More2027.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleMulti(q13More2027, opt.value, setQ13More2027)}
                      className={`flex items-center justify-between px-4 py-3 rounded-xl border text-sm transition-all text-left ${
                        selected
                          ? 'border-[#d3da0c] bg-[#d3da0c]/15 text-[#020b00] dark:text-white font-semibold'
                          : 'border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      <span className="min-w-0 pr-2">{t(opt.key, opt.defaultLabel)}</span>
                      {selected && <Check className="w-4 h-4 text-[#233818] dark:text-[#d3da0c] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Q14 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-2">
                14. {t('survey.q14.question', 'What kind of artists, DJs or performers would you like us to bring to China?')}
              </label>
              <textarea
                rows={3}
                value={q14Artists}
                onChange={(e) => setQ14Artists(e.target.value)}
                placeholder={t('survey.openPlaceholder', 'Share your thoughts...')}
                className="w-full px-4 py-3 rounded-xl bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-sm text-[#020b00] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#d3da0c]"
              />
            </div>

            {/* Q15 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-2">
                15. {t('survey.q15.question', 'What would make you attend Sound It events more often?')}
              </label>
              <textarea
                rows={3}
                value={q15MoreOften}
                onChange={(e) => setQ15MoreOften(e.target.value)}
                placeholder={t('survey.openPlaceholder', 'Share your thoughts...')}
                className="w-full px-4 py-3 rounded-xl bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-sm text-[#020b00] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#d3da0c]"
              />
            </div>

            {/* Q16 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-3">
                16.{' '}
                {t(
                  'survey.q16.question',
                  'Would you be interested in becoming part of the official Sound It community, receiving early access to tickets, event announcements and exclusive offers?'
                )}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {Q16_COMMUNITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setQ16Community(opt.value)}
                    className={`text-center px-4 py-3 rounded-xl border text-sm transition-all ${
                      q16Community === opt.value
                        ? 'border-[#d3da0c] bg-[#d3da0c]/15 text-[#020b00] dark:text-white font-semibold'
                        : 'border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    {t(opt.key, opt.defaultLabel)}
                  </button>
                ))}
              </div>
              {(q16Community === 'yes' || q16Community === 'maybe') && (
                <div className="mt-3">
                  <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1.5">
                    {t('survey.q16.emailLabel', 'Optional: Leave your email or WeChat contact for early-access invites')}
                  </label>
                  <input
                    type="text"
                    value={respondentEmail}
                    onChange={(e) => setRespondentEmail(e.target.value)}
                    placeholder={t('survey.q16.emailPlaceholder', 'you@example.com or WeChat ID')}
                    className="w-full px-4 py-3 rounded-xl bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-sm text-[#020b00] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#d3da0c]"
                  />
                </div>
              )}
            </div>
          </section>

          {/* SECTION 5 – ONE LAST THING */}
          <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#111111] p-5 sm:p-7 space-y-6 shadow-xs dark:shadow-none">
            <div className="border-b border-black/8 dark:border-white/10 pb-3">
              <p className="text-xs font-bold uppercase tracking-widest text-[#233818] dark:text-[#d3da0c]">
                {t('survey.section5Tag', 'Section 5')}
              </p>
              <h2 className="text-xl font-bold text-[#020b00] dark:text-white">
                {t('survey.section5Title', 'ONE LAST THING')}
              </h2>
            </div>

            {/* Q17 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-2">
                17. {t('survey.q17.question', 'If you could change ONE thing about Sound It Events, what would it be?')}
              </label>
              <textarea
                rows={3}
                value={q17OneChange}
                onChange={(e) => setQ17OneChange(e.target.value)}
                placeholder={t('survey.openPlaceholder', 'Share your thoughts...')}
                className="w-full px-4 py-3 rounded-xl bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-sm text-[#020b00] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#d3da0c]"
              />
            </div>

            {/* Q18 */}
            <div>
              <label className="block text-sm font-semibold text-[#020b00] dark:text-white mb-2">
                18. {t('survey.q18.question', 'Any additional comments, suggestions or messages for the Sound It team?')}
              </label>
              <textarea
                rows={4}
                value={q18Comments}
                onChange={(e) => setQ18Comments(e.target.value)}
                placeholder={t('survey.openPlaceholder', 'Share your thoughts...')}
                className="w-full px-4 py-3 rounded-xl bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-sm text-[#020b00] dark:text-white placeholder-gray-500 focus:outline-none focus:border-[#d3da0c]"
              />
            </div>
          </section>

          {/* Closing CTA */}
          <div className="rounded-2xl border border-[#233818]/25 dark:border-[#D4E600]/30 bg-neutral-50 dark:bg-[#0D130D] p-6 text-center space-y-4">
            <div className="inline-flex items-center gap-2 text-[#233818] dark:text-[#d3da0c] text-xs font-semibold uppercase tracking-widest">
              <HeartHandshake className="w-4 h-4" />
              {t('survey.thankYouSub', 'Your feedback matters.')}
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 max-w-xl mx-auto">
              {t('survey.tagline', 'Feel the Music. Experience the Culture. Be Part of the Moment.')}
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto min-w-[240px] inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-[#d3da0c] hover:bg-[#bbc10b] text-black font-bold text-sm transition-colors disabled:opacity-60 shadow-md"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('survey.submitting', 'Submitting...')}
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  {t('survey.submitButton', 'Submit 2026 Feedback')}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Survey;
