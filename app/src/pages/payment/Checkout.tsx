import { Navigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export default function Checkout() {
  const { t } = useTranslation();
  const { eventId } = useParams<{ eventId: string }>();

  return (
    <div className="bg-[#F4F6F0] dark:bg-[#060D06] text-[#060D06] dark:text-white">
      <span className="sr-only">{t('common.loading', 'Redirecting...')}</span>
      <Navigate to={eventId ? `/events/${eventId}` : '/events'} replace />
    </div>
  );
}
