import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loader2, Ticket, AlertCircle } from 'lucide-react';
import { PageContainer } from '@/components/ui/PageContainer';
import { API_BASE_URL } from '@/config/api';
import { isValidSegment } from '@/lib/deepLinkResolver';
import { useAuthStore } from '@/store/authStore';

/**
 * Resolves `/ticket/:id` deep links safely:
 * - Validates ticket/order identifier format.
 * - Requires authentication (never exposes private ticket details).
 * - Preserves destination across login (`state.from`).
 * - Matches either an order ID (`/tickets/receipt/:orderId`) or a ticket code (`/tickets?ticket=...`).
 */
export default function TicketDeepLink() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { isAuthenticated, isLoading } = useAuthStore();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading) return;

    if (!id || !isValidSegment(id)) {
      setError(t('deepLink.invalidTicketLink', 'This ticket link is invalid.'));
      return;
    }

    if (!isAuthenticated) {
      navigate('/login', {
        replace: true,
        state: { from: `/ticket/${encodeURIComponent(id)}` },
      });
      return;
    }

    const token = localStorage.getItem('auth-token') || localStorage.getItem('token');
    if (!token) {
      navigate('/login', {
        replace: true,
        state: { from: `/ticket/${encodeURIComponent(id)}` },
      });
      return;
    }

    let cancelled = false;
    fetch(`${API_BASE_URL}/tickets/my-orders`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : { orders: [] }))
      .then((data) => {
        if (cancelled) return;
        const orders = Array.isArray(data?.orders) ? data.orders : [];
        const needle = id.trim().toLowerCase();
        const matched = orders.find(
          (o: { id?: number | string; ticket_code?: string | null }) =>
            String(o.id) === id.trim() ||
            (o.ticket_code && o.ticket_code.toLowerCase() === needle)
        );
        if (matched?.id) {
          navigate(`/tickets/receipt/${matched.id}`, { replace: true });
          return;
        }
        // Fallback to My Tickets highlighted by query param
        navigate(`/tickets?ticket=${encodeURIComponent(id)}`, { replace: true });
      })
      .catch(() => {
        if (!cancelled) {
          navigate(`/tickets?ticket=${encodeURIComponent(id)}`, { replace: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id, isAuthenticated, isLoading, navigate, t]);

  return (
    <PageContainer className="flex items-center justify-center px-4 py-16">
      {error ? (
        <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0D160D] border border-black/10 dark:border-white/10 p-6 text-center">
          <div className="w-12 h-12 rounded-full bg-red-500/15 text-red-500 flex items-center justify-center mx-auto mb-3">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-[#020b00] dark:text-white mb-2">
            {t('deepLink.ticketUnavailable', 'Ticket Not Found')}
          </h1>
          <p className="text-sm text-gray-600 dark:text-[#9AA89A] mb-5">{error}</p>
          <Link
            to="/tickets"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#d3da0c] text-[#020b00] font-bold text-sm"
          >
            <Ticket className="w-4 h-4" />
            <span>{t('deepLink.goToMyTickets', 'View My Tickets')}</span>
          </Link>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#233818] dark:text-[#d3da0c]" />
          <p className="text-sm text-gray-600 dark:text-[#9AA89A]">
            {t('deepLink.openingTicket', 'Opening your ticket...')}
          </p>
        </div>
      )}
    </PageContainer>
  );
}
