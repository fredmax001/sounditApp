import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle, XCircle, Loader2, User, Search, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useStaffAuthStore } from '@/store/staffAuthStore';
import { PageContainer } from '@/components/ui/PageContainer';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';

interface CheckedInGuest {
  id: string;
  ticket_number: string;
  user_name: string;
  tier_name: string;
  checked_in_at: string;
  status: 'checked_in' | 'not_checked_in';
}

export default function CheckedInGuests() {
  const { t, i18n } = useTranslation();
  const { token, event, canViewCheckedIn } = useStaffAuthStore();
  const [guests, setGuests] = useState<CheckedInGuest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!token || !event) return;
    if (!canViewCheckedIn()) {
      toast.error(t('onSite.guests.noPermission', 'You do not have permission to view checked-in guests'));
      return;
    }

    const fetchGuests = async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE_URL}/tickets/business/tickets?event_id=${event.id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Failed to load guests');
        const data = await res.json();
        // Map to our format
        const mapped: CheckedInGuest[] = (data.tickets || []).map((item: any) => ({
          id: String(item.id),
          ticket_number: item.ticket_number || item.code || ', ',
          user_name: item.user_name || item.holder_name || t('onSite.guests.guestFallback', 'Guest'),
          tier_name: item.tier_name || item.tier || t('onSite.guests.tierFallback', 'General'),
          checked_in_at: item.checked_in_at,
          status: item.checked_in_at ? 'checked_in' : 'not_checked_in',
        }));
        setGuests(mapped);
      } catch {
        toast.error(t('onSite.guests.loadFailed', 'Failed to load guest list'));
      } finally {
        setLoading(false);
      }
    };

    fetchGuests();
  }, [token, event, canViewCheckedIn, t]);

  const filtered = guests.filter(
    (g) =>
      g.ticket_number.toLowerCase().includes(search.toLowerCase()) ||
      g.user_name.toLowerCase().includes(search.toLowerCase())
  );

  const checkedInCount = guests.filter((g) => g.status === 'checked_in').length;

  if (!token || !event) {
    return (
      <PageContainer className="flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-gray-600 dark:text-gray-400">{t('onSite.guests.loginPrompt', 'Please log in from On Site Tools')}</p>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="bg-neutral-50 dark:bg-[#020b00]">
      {/* Header */}
      <div className="bg-white dark:bg-[#111111] border-b border-black/10 dark:border-white/5 px-4 py-4">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <button
            onClick={() => window.history.back()}
            className="p-2 text-gray-600 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-[#020b00] dark:text-white font-bold text-lg">{t('onSite.guests.title', 'Checked-in Guests')}</h1>
            <p className="text-gray-500 text-xs">
              {t('onSite.guests.checkedInCount', '{{checkedIn}} / {{total}} checked in', { checkedIn: checkedInCount, total: guests.length })}
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-4">
        {/* Search */}
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('onSite.guests.searchPlaceholder', 'Search by name or ticket number...')}
            className="w-full pl-10 pr-4 py-3 bg-white dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl text-[#020b00] dark:text-white placeholder-gray-500 focus:border-[#d3da0c] focus:outline-none transition-colors"
          />
        </div>

        {/* List */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 text-[#233818] dark:text-[#d3da0c] animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12">
            <User className="w-12 h-12 text-gray-400 dark:text-gray-600 mx-auto mb-3" />
            <p className="text-gray-600 dark:text-gray-400">{t('onSite.guests.noGuestsFound', 'No guests found')}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((guest) => (
              <motion.div
                key={guest.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex items-center gap-3 p-3 bg-white dark:bg-[#111111] border border-black/10 dark:border-white/5 shadow-sm dark:shadow-none rounded-xl"
              >
                {guest.status === 'checked_in' ? (
                  <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400 shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-gray-400 dark:text-gray-600 shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-[#020b00] dark:text-white font-medium text-sm truncate">{guest.user_name}</p>
                  <p className="text-gray-500 text-xs truncate">{guest.ticket_number} • {guest.tier_name}</p>
                </div>
                {guest.status === 'checked_in' && guest.checked_in_at && (
                  <span className="text-green-600 dark:text-green-400 text-xs shrink-0">
                    {new Date(guest.checked_in_at).toLocaleTimeString(i18n.language || undefined, { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
