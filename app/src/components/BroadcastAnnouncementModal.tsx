import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Check, X, Send, Users, Mail, Bell, AlertCircle, Loader2, MapPin, Clock, Info } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/authStore';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';

interface BroadcastEventItem {
  id: string | number;
  title: string;
  city?: string;
  start_date?: string;
}

interface BroadcastAnnouncementModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventId?: number | string | null;
  eventTitle?: string | null;
}

export default function BroadcastAnnouncementModal({
  isOpen,
  onClose,
  eventId,
  eventTitle
}: BroadcastAnnouncementModalProps) {
  const { t } = useTranslation();
  const { session } = useAuthStore();
  
  const [selectedEventId, setSelectedEventId] = useState<string>(
    eventId ? String(eventId) : ''
  );
  const [myEvents, setMyEvents] = useState<BroadcastEventItem[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);

  const [target, setTarget] = useState<'event_attendees' | 'followers' | 'both'>(
    eventId ? 'event_attendees' : 'followers'
  );
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [sendInApp, setSendInApp] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [recipientCount, setRecipientCount] = useState<number | null>(null);
  const [isLoadingCount, setIsLoadingCount] = useState(false);

  const token = session?.access_token;

  // Sync selectedEventId if eventId prop changes
  useEffect(() => {
    if (eventId) {
      setSelectedEventId(String(eventId));
      setTarget('event_attendees');
    }
  }, [eventId]);

  // Fetch organizer's events for dropdown selection
  useEffect(() => {
    if (!isOpen || !token) return;

    const fetchEventsList = async () => {
      setIsLoadingEvents(true);
      try {
        const res = await fetch(`${API_BASE_URL}/events/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : (data.events || []);
          setMyEvents(list);
          // If no eventId was passed but we have events, pre-select the first event
          if (!eventId && list.length > 0 && !selectedEventId) {
            setSelectedEventId(String(list[0].id));
            setTarget('event_attendees');
          }
        }
      } catch (err) {
        console.error('Failed to fetch organizer events', err);
      } finally {
        setIsLoadingEvents(false);
      }
    };

    fetchEventsList();
  }, [isOpen, token, eventId]);

  // Fetch recipient estimate count when target or selectedEventId changes
  useEffect(() => {
    if (!isOpen || !token) return;

    const fetchRecipientCount = async () => {
      setIsLoadingCount(true);
      try {
        const params = new URLSearchParams({
          target,
          ...(selectedEventId ? { event_id: selectedEventId } : {})
        });
        const res = await fetch(`${API_BASE_URL}/notifications/broadcast/recipient-count?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          setRecipientCount(data.total_estimated_recipients ?? 0);
        } else {
          setRecipientCount(0);
        }
      } catch (err) {
        console.error('Failed to fetch recipient count', err);
        setRecipientCount(null);
      } finally {
        setIsLoadingCount(false);
      }
    };

    fetchRecipientCount();
  }, [isOpen, target, selectedEventId, token]);

  if (!isOpen || typeof document === 'undefined') return null;

  // Active event object
  const activeEvent = myEvents.find((e) => String(e.id) === selectedEventId);
  const activeEventTitle = activeEvent?.title || eventTitle || 'Event';

  // Preset templates for quick filling
  const applyPreset = (type: 'venue' | 'time' | 'notice') => {
    if (type === 'venue') {
      setTitle(t('organizer.broadcast.presetVenueTitle', { event: activeEventTitle }) || `Venue Location Update, ${activeEventTitle}`);
      setMessage(t('organizer.broadcast.presetVenueMessage', 'Dear Attendees,\n\nPlease note that the venue location for our upcoming event has been updated.\n\nNew Venue: [Insert New Venue Name & Address]\nDate & Time: [Confirm Date/Time]\n\nWe look forward to seeing you there!') || '');
    } else if (type === 'time') {
      setTitle(t('organizer.broadcast.presetTimeTitle', { event: activeEventTitle }) || `Schedule Update, ${activeEventTitle}`);
      setMessage(t('organizer.broadcast.presetTimeMessage', 'Dear Attendees,\n\nPlease note an important schedule update for our event.\n\nNew Doors Open Time: [Insert Time]\nMain Performance: [Insert Time]\n\nPlease adjust your arrival plans accordingly.') || '');
    } else if (type === 'notice') {
      setTitle(t('organizer.broadcast.presetNoticeTitle', { event: activeEventTitle }) || `Important Notice, ${activeEventTitle}`);
      setMessage(t('organizer.broadcast.presetNoticeMessage', 'Dear Guests,\n\nWe have an important announcement regarding our upcoming experience.\n\n[Insert Announcement Details]\n\nThank you for your support!') || '');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!token) {
      toast.error('Authentication required');
      return;
    }
    if (target !== 'followers' && !selectedEventId) {
      toast.error(t('organizer.broadcast.errorSelectEvent', 'Please select an event to target ticket holders'));
      return;
    }
    if (!title.trim()) {
      toast.error(t('organizer.broadcast.errorMissingTitle', 'Please enter an announcement title'));
      return;
    }
    if (!message.trim()) {
      toast.error(t('organizer.broadcast.errorMissingMessage', 'Please enter message content'));
      return;
    }
    if (!sendEmail && !sendInApp) {
      toast.error(t('organizer.broadcast.errorMissingChannel', 'Please select at least one delivery channel (Email or In-App)'));
      return;
    }

    setIsSending(true);
    try {
      const payload = {
        event_id: selectedEventId ? Number(selectedEventId) : null,
        target,
        title: title.trim(),
        message: message.trim(),
        send_email: sendEmail,
        send_push: sendInApp,
        send_in_app: sendInApp
      };

      const res = await fetch(`${API_BASE_URL}/notifications/broadcast`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (res.ok && data.success) {
        toast.success(
          t('organizer.broadcast.successToast', {
            count: data.recipients_count || 0
          }) || `Broadcast sent successfully to ${data.recipients_count || 0} recipients!`
        );
        onClose();
        setTitle('');
        setMessage('');
      } else {
        toast.error(data.detail || data.message || t('organizer.broadcast.failedToast', 'Failed to send broadcast'));
      }
    } catch (err: any) {
      console.error('Broadcast error:', err);
      const errMsg = err.message || t('organizer.broadcast.failedToast', 'Failed to send broadcast');
      toast.error(errMsg);
    } finally {
      setIsSending(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      <div className="fixed inset-0 z-[130] flex sm:items-center sm:justify-center sm:p-4 bg-black/75 dark:bg-[rgba(6,13,6,0.84)] backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          className="relative flex flex-col w-full h-full sm:h-auto sm:max-h-[90dvh] sm:max-w-xl bg-[#F4F6F0] dark:bg-[#060D06] sm:border border-black/10 dark:border-[#D4E600]/[0.16] sm:rounded-2xl shadow-2xl overflow-hidden text-[#060D06] dark:text-white"
        >
          {/* Sticky Safe-Area Header */}
          <div className="sticky top-0 z-50 shrink-0 bg-[#F4F6F0] dark:bg-[#060D06] px-4 pt-[calc(env(safe-area-inset-top,0px)+8px)] sm:pt-4 pb-3 border-b border-black/10 dark:border-[#D4E600]/[0.14] flex items-start gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.back', 'Back')}
              className="w-9 h-9 rounded-full bg-white/90 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/25 flex items-center justify-center shrink-0 mt-0.5 text-[#060D06] dark:text-white hover:opacity-85 transition-opacity"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-bold text-[#060D06] dark:text-white leading-tight break-words">
                {t('organizer.broadcast.modalTitle', 'Broadcast Announcement')}
              </h3>
              <p className="text-[13px] text-[#4A554A] dark:text-[#9AA89A] leading-snug break-words mt-0.5">
                {selectedEventId && activeEvent
                  ? t('organizer.broadcast.notifyEventHolders', 'Notify ticket holders & attendees for {{title}}', { title: activeEvent.title })
                  : t('organizer.broadcast.modalSubtitleGeneral', 'Notify your attendees & followers via Email & App')}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close', 'Close')}
              className="hidden sm:flex w-8 h-8 rounded-full bg-black/5 dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 items-center justify-center shrink-0 text-[#4A554A] dark:text-[#9AA89A] hover:text-[#060D06] dark:hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSend} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 pb-[100px] sm:pb-6">
              {/* Event Selector Dropdown */}
              <div className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.16] rounded-2xl p-4 space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-[#233818] dark:text-[#9AA89A] flex items-center justify-between">
                  <span>{t('organizer.broadcast.selectEventLabel', 'Select Event to Target')}</span>
                  {isLoadingEvents && (
                    <span className="flex items-center gap-1 text-[#233818] dark:text-[#D4E600] text-[0.6875rem]">
                      <Loader2 className="w-3 h-3 animate-spin" /> {t('organizer.broadcast.loadingEvents', 'Loading events...')}
                    </span>
                  )}
                </label>
                <select
                  value={selectedEventId}
                  onChange={(e) => {
                    const newId = e.target.value;
                    setSelectedEventId(newId);
                    if (newId && target === 'followers') {
                      setTarget('event_attendees');
                    }
                  }}
                  className="w-full px-3.5 py-2.5 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.16] rounded-xl text-[#060D06] dark:text-white focus:outline-none focus:border-[#060D06] dark:focus:border-[#D4E600] transition-colors text-[16px]"
                >
                  <option value="" className="bg-white dark:bg-[#0D160D] text-[#4A554A] dark:text-[#9AA89A]">
                    {t('organizer.broadcast.generalBroadcastOption', 'General Broadcast (All Profile Followers)')}
                  </option>
                  {myEvents.map((ev) => (
                    <option key={ev.id} value={String(ev.id)} className="bg-white dark:bg-[#0D160D] text-[#060D06] dark:text-white">
                      {ev.title} {ev.city ? `(${ev.city})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Target Selection */}
              <div className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.16] rounded-2xl p-4 space-y-2.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#233818] dark:text-[#9AA89A]">
                  {t('organizer.broadcast.targetAudienceLabel', 'Target Audience')}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedEventId) {
                        toast.info(t('organizer.broadcast.selectEventPrompt', 'Please select an event above to target ticket holders'));
                        return;
                      }
                      setTarget('event_attendees');
                    }}
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-semibold transition-all ${
                      target === 'event_attendees'
                        ? 'bg-[#EBF0DC] dark:bg-[#D4E600]/15 border-[#060D06] dark:border-[#D4E600] text-[#060D06] dark:text-[#D4E600]'
                        : 'bg-[#F4F6F0] dark:bg-[#142014] border-black/10 dark:border-[#D4E600]/[0.16] text-[#4A554A] dark:text-[#D4DDD4]'
                    } ${!selectedEventId ? 'opacity-60 cursor-pointer' : ''}`}
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t('organizer.broadcast.targetAttendees', 'Ticket Holders')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTarget('followers')}
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-semibold transition-all ${
                      target === 'followers'
                        ? 'bg-[#EBF0DC] dark:bg-[#D4E600]/15 border-[#060D06] dark:border-[#D4E600] text-[#060D06] dark:text-[#D4E600]'
                        : 'bg-[#F4F6F0] dark:bg-[#142014] border-black/10 dark:border-[#D4E600]/[0.16] text-[#4A554A] dark:text-[#D4DDD4]'
                    }`}
                  >
                    <Bell className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t('organizer.broadcast.targetFollowers', 'Profile Followers')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedEventId) {
                        toast.info(t('organizer.broadcast.selectEventPrompt', 'Please select an event above to include ticket holders'));
                        return;
                      }
                      setTarget('both');
                    }}
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-semibold transition-all ${
                      target === 'both'
                        ? 'bg-[#EBF0DC] dark:bg-[#D4E600]/15 border-[#060D06] dark:border-[#D4E600] text-[#060D06] dark:text-[#D4E600]'
                        : 'bg-[#F4F6F0] dark:bg-[#142014] border-black/10 dark:border-[#D4E600]/[0.16] text-[#4A554A] dark:text-[#D4DDD4]'
                    } ${!selectedEventId ? 'opacity-60 cursor-pointer' : ''}`}
                  >
                    <span className="truncate">{t('organizer.broadcast.targetBoth', 'Holders & Followers')}</span>
                  </button>
                </div>

                {/* Recipient estimate badge */}
                <div className="flex items-center gap-2 text-xs text-[#4A554A] dark:text-[#D4DDD4] bg-[#F4F6F0] dark:bg-[#142014] border border-black/8 dark:border-[#D4E600]/[0.14] rounded-xl px-3 py-2">
                  <Info className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600] shrink-0" />
                  {isLoadingCount ? (
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin text-[#233818] dark:text-[#D4E600]" />
                      {t('organizer.broadcast.calculatingRecipients', 'Estimating recipients...')}
                    </span>
                  ) : (
                    <span>
                      {t('organizer.broadcast.estimatedRecipients', {
                        count: recipientCount !== null ? recipientCount : 0
                      }) || `Estimated Recipients: ${recipientCount !== null ? recipientCount : 0} users`}
                    </span>
                  )}
                </div>
              </div>

              {/* Quick Presets */}
              {selectedEventId && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#233818] dark:text-[#9AA89A] mb-2">
                    {t('organizer.broadcast.quickPresetsLabel', 'Quick Presets')}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => applyPreset('venue')}
                      className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.16] rounded-xl text-xs font-medium text-[#060D06] dark:text-[#D4DDD4] hover:border-[#D4E600] transition-colors"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600]" />
                      {t('organizer.broadcast.presetVenueBtn', 'Venue Change')}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('time')}
                      className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.16] rounded-xl text-xs font-medium text-[#060D06] dark:text-[#D4DDD4] hover:border-[#D4E600] transition-colors"
                    >
                      <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      {t('organizer.broadcast.presetTimeBtn', 'Time Update')}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('notice')}
                      className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.16] rounded-xl text-xs font-medium text-[#060D06] dark:text-[#D4DDD4] hover:border-[#D4E600] transition-colors"
                    >
                      <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                      {t('organizer.broadcast.presetNoticeBtn', 'General Notice')}
                    </button>
                  </div>
                </div>
              )}

              {/* Title & Message */}
              <div className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.16] rounded-2xl p-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#233818] dark:text-[#9AA89A] mb-1.5">
                    {t('organizer.broadcast.titleLabel', 'Announcement Title / Subject')} *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t('organizer.broadcast.titlePlaceholder', 'e.g. Venue Location Update for The Tour') || ''}
                    className="w-full px-3.5 py-2.5 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.16] rounded-xl text-[#060D06] dark:text-white placeholder:text-[#4A554A]/70 dark:placeholder:text-[#9AA89A]/70 focus:outline-none focus:border-[#060D06] dark:focus:border-[#D4E600] transition-colors text-[16px]"
                    maxLength={200}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#233818] dark:text-[#9AA89A] mb-1.5">
                    {t('organizer.broadcast.messageLabel', 'Message Content')} *
                  </label>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={5}
                    placeholder={t('organizer.broadcast.messagePlaceholder', 'Write your message here... Include all important details like new address, dates, or entrance instructions.') || ''}
                    className="w-full px-3.5 py-2.5 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.16] rounded-xl text-[#060D06] dark:text-white placeholder:text-[#4A554A]/70 dark:placeholder:text-[#9AA89A]/70 focus:outline-none focus:border-[#060D06] dark:focus:border-[#D4E600] transition-colors resize-none text-[16px]"
                    maxLength={5000}
                    required
                  />
                  <div className="text-right text-[0.6875rem] text-[#4A554A] dark:text-[#9AA89A] mt-1">
                    {message.length} / 5000
                  </div>
                </div>
              </div>

              {/* Delivery Channels with Custom Sound It Checkboxes (no OS blue checkbox) */}
              <div className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.16] rounded-2xl p-4">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#233818] dark:text-[#9AA89A] mb-3">
                  {t('organizer.broadcast.channelsLabel', 'Delivery Channels')}
                </label>
                <div className="flex flex-wrap items-center gap-5">
                  <label className="flex items-center gap-2.5 cursor-pointer select-none text-sm font-medium text-[#060D06] dark:text-white">
                    <input
                      type="checkbox"
                      checked={sendEmail}
                      onChange={(e) => setSendEmail(e.target.checked)}
                      className="sr-only"
                    />
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                        sendEmail
                          ? 'bg-[#D4E600] border-[#D4E600] text-[#060D06]'
                          : 'bg-[#F4F6F0] dark:bg-[#142014] border-black/25 dark:border-[#D4E600]/30 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                    <Mail className="w-4 h-4 text-[#233818] dark:text-[#D4E600] shrink-0" />
                    <span>{t('organizer.broadcast.channelEmail', 'Email Broadcast')}</span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer select-none text-sm font-medium text-[#060D06] dark:text-white">
                    <input
                      type="checkbox"
                      checked={sendInApp}
                      onChange={(e) => setSendInApp(e.target.checked)}
                      className="sr-only"
                    />
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                        sendInApp
                          ? 'bg-[#D4E600] border-[#D4E600] text-[#060D06]'
                          : 'bg-[#F4F6F0] dark:bg-[#142014] border-black/25 dark:border-[#D4E600]/30 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                    <Bell className="w-4 h-4 text-[#233818] dark:text-[#D4E600] shrink-0" />
                    <span>{t('organizer.broadcast.channelInApp', 'In-App & Push')}</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Sticky Bottom Footer with Safe-Area Clearance */}
            <div className="sticky bottom-0 z-50 shrink-0 bg-[#F4F6F0] dark:bg-[#060D06] border-t border-black/10 dark:border-[#D4E600]/[0.14] px-4 pt-3 pb-[max(env(safe-area-inset-bottom,0px),16px)] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isSending}
                className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-white dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 text-[#060D06] dark:text-[#D4DDD4] font-semibold text-sm hover:opacity-90 transition-opacity"
              >
                {t('common.cancel', 'Cancel')}
              </button>

              <button
                type="submit"
                disabled={isSending}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-50 shadow-md"
              >
                {isSending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t('organizer.broadcast.sendingBtn', 'Sending Broadcast...')}
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    {t('organizer.broadcast.sendBtn', 'Send Broadcast')}
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}
