import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageContainer } from '@/components/ui/PageContainer';

export default function NotFound() {
  const location = useLocation();
  const { t } = useTranslation();

  useEffect(() => {
    // Log the missing route for debugging (not exposed to UI)
    console.error(`404 Error: User attempted to access non-existent route: ${location.pathname}`);

    // Ensure search engines do not index 404 pages (prevents "Crawled - currently not indexed" soft-404 penalties)
    let meta = document.querySelector('meta[name="robots"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    const prevContent = meta.getAttribute('content');
    meta.setAttribute('content', 'noindex, nofollow');

    return () => {
      if (created) {
        meta?.remove();
      } else if (prevContent) {
        meta?.setAttribute('content', prevContent);
      }
    };
  }, [location.pathname]);

  return (
    <PageContainer className="flex items-center justify-center p-6">
      <div className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-white/10 shadow-sm dark:shadow-none rounded-2xl p-8 md:p-12 max-w-lg w-full text-center">
        <h1 className="text-6xl font-bold text-[#233818] dark:text-[#d3da0c] mb-4">404</h1>
        <h2 className="text-2xl font-bold text-[#020b00] dark:text-white mb-3">
          {t('notFound.title', 'Page Not Found')}
        </h2>
        <p className="text-gray-600 dark:text-gray-400 mb-8">
          {t('notFound.description', "The page you are looking for doesn't exist or has been moved.")}
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            to="/"
            className="px-6 py-3 bg-[#d3da0c] text-black font-bold rounded-lg hover:bg-[#bbc10b] transition-colors"
          >
            {t('notFound.goHome', 'Go Home')}
          </Link>
          <button
            onClick={() => window.history.back()}
            className="px-6 py-3 border border-black/15 dark:border-white/20 text-[#020b00] dark:text-white font-bold rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            {t('notFound.goBack', 'Go Back')}
          </button>
        </div>
      </div>
    </PageContainer>
  );
}
