import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Smartphone, Download } from 'lucide-react';
import { Capacitor } from '@capacitor/core';

const STORAGE_KEY = 'soundit_android_prompt_dismissed_v1';

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function isAndroid() {
  return /android/i.test(navigator.userAgent);
}

export default function AndroidAppPrompt() {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Never show on native iOS / Android apps (Capacitor)
    if (
      Capacitor.isNativePlatform() ||
      (window as any).__capacitor?.isNativePlatform?.() === true ||
      (window as any).Capacitor?.isNativePlatform?.() === true ||
      (window as any).Capacitor?.getPlatform?.() === 'ios' ||
      (window as any).Capacitor?.getPlatform?.() === 'android'
    ) {
      return;
    }

    // Only show on mobile layout (< 768px)
    if (window.innerWidth >= 768) return;

    // Only show on Android browsers, not inside the installed app, and if not dismissed
    const dismissed = localStorage.getItem(STORAGE_KEY);
    if (!dismissed && isAndroid() && !isStandalone()) {
      const timer = setTimeout(() => setVisible(true), 2500);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleDismiss = () => {
    setVisible(false);
    localStorage.setItem(STORAGE_KEY, 'true');
  };

  return (
    <AnimatePresence>
      {visible && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm"
            onClick={handleDismiss}
            aria-hidden="true"
          />

          <motion.div
            data-modal-open="true"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="fixed inset-x-0 bottom-0 z-[85] bg-white dark:bg-[#0f0f0f] text-[#020b00] dark:text-white rounded-t-2xl border-t border-black/10 dark:border-white/10 shadow-[0_-20px_60px_rgba(0,0,0,0.2)] dark:shadow-[0_-20px_60px_rgba(0,0,0,0.6)] max-h-[88dvh] overflow-y-auto"
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1.5 bg-black/15 dark:bg-white/20 rounded-full mx-auto mt-3" />

            <div className="px-6 pt-5 pb-9 max-w-md mx-auto text-center">
              <div className="w-16 h-16 rounded-2xl bg-[#d3da0c] flex items-center justify-center mx-auto mb-4">
                <Smartphone className="w-8 h-8 text-black" />
              </div>

              <h2 className="text-xl font-bold text-[#020b00] dark:text-white mb-1.5">
                {t('androidPrompt.title') || 'Get the Sound It Android App'}
              </h2>
              <p className="text-gray-600 dark:text-gray-400 text-sm mb-6">
                {t('androidPrompt.subtitle') || 'Faster experience with push notifications and instant checkout.'}
              </p>

              <div className="space-y-3">
                <motion.a
                  whileTap={{ scale: 0.97 }}
                  href="/download/android"
                  download
                  onClick={handleDismiss}
                  className="w-full py-4 bg-[#d3da0c] text-black font-semibold rounded-2xl hover:bg-[#bbc10b] transition-colors shadow-lg shadow-[#d3da0c]/10 flex items-center justify-center gap-2"
                >
                  <Download className="w-5 h-5" />
                  {t('androidPrompt.download') || 'Download the App (APK)'}
                </motion.a>

                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={handleDismiss}
                  className="w-full py-4 bg-black/5 dark:bg-white/5 text-[#020b00] dark:text-white font-medium rounded-2xl hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                >
                  {t('androidPrompt.maybeLater') || 'Maybe Later'}
                </motion.button>
              </div>
            </div>

            <button
              onClick={handleDismiss}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-gray-500 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white transition-colors"
              aria-label={t('androidPrompt.close') || 'Close'}
            >
              <X className="w-5 h-5" />
            </button>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
