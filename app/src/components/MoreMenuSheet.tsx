import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { lockBodyScroll } from '@/lib/scrollLock';
import {
  X,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LayoutGrid,
  Headphones,
  Building2,
  Instagram,
  Twitter,
  Youtube,
} from 'lucide-react';
import { useHaptic } from '@/hooks/useHaptic';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar';
import { useThemeStore } from '@/store/themeStore';

interface MoreMenuSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const TikTokIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} xmlns="http://www.w3.org/2000/svg">
    <path d="M19.589 6.686a4.793 4.793 0 0 1-3.77-4.245V2h-3.445v13.672a2.896 2.896 0 0 1-5.201 1.743l-.002-.001.002.001a2.895 2.895 0 0 1 3.183-4.51v-3.5a6.329 6.329 0 0 0-5.394 10.692 6.33 6.33 0 0 0 10.857-4.424V8.687a8.182 8.182 0 0 0 4.773 1.526V6.79a4.831 4.831 0 0 1-1.003-.104z" />
  </svg>
);

const XTwitterIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} xmlns="http://www.w3.org/2000/svg">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

export const MoreMenuSheet: React.FC<MoreMenuSheetProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { trigger } = useHaptic();
  const { isDark } = useThemeStore();

  useEffect(() => {
    if (!isOpen) return;
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: isDark ? StatusBarStyle.Dark : StatusBarStyle.Light }).catch(() => undefined);
    }
    return lockBodyScroll();
  }, [isOpen, isDark]);

  // Collapsible state matching Image 2 reference: Company & Support open, Ecosystem collapsed
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    ecosystem: false,
    company: true,
    support: true,
  });

  const toggleSection = (section: string) => {
    trigger('light');
    setOpenSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const handleInternalNav = (path: string) => {
    trigger('light');
    onClose();
    navigate(path);
  };

  const handleExternalNav = (url: string) => {
    trigger('light');
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // 1. COMPANY (FIRST)
  const companyItems = [
    { label: t('nav.aboutUs', 'About Us'), path: '/about' },
    { label: t('nav.getApp', 'Get the App'), path: '/download' },
    { label: t('nav.careers', 'Careers'), path: '/careers' },
    { label: t('nav.press', 'Press'), path: '/press' },
    { label: t('nav.contact', 'Contact'), path: '/contact' },
  ];

  // 2. SUPPORT & LEGAL (SECOND)
  const supportLegalItems = [
    { label: t('nav.helpCenter', 'Help Center'), path: '/help' },
    { label: t('nav.termsOfService', 'Terms of Service'), path: '/terms' },
    { label: t('nav.privacyPolicy', 'Privacy Policy'), path: '/privacy' },
    { label: t('nav.refundPolicy', 'Refund Policy'), path: '/refund-policy' },
    { label: t('nav.userAgreement', 'User Agreement'), path: '/user-agreement' },
    { label: t('nav.organizerAgreement', 'Organizer Agreement'), path: '/organizer-agreement' },
  ];

  // 3. ECOSYSTEM (LAST - BELOW THE OTHER TWO)
  const ecosystemItems = [
    { label: 'Sound It DJ', url: 'https://sounditdj.cloud/' },
    { label: 'Sound It Tech', url: 'https://www.soundit.tech/#' },
    { label: 'BOA Festival', url: 'https://boa.sounditent.com/' },
    { label: 'RNB & Slow Sessions', url: 'https://rnbnslowsessions.com/' },
    { label: 'Deck Salone', url: 'https://www.decksalone.com/' },
    { label: 'Fred Max Hub', url: 'https://fredmax.sounditent.com/' },
  ];

  const socialLinks = [
    { label: 'Instagram', url: 'https://instagram.com/soundit_ent', icon: Instagram },
    { label: 'X (Twitter)', url: 'https://x.com/soundit_ent', icon: XTwitterIcon },
    { label: 'TikTok', url: 'https://www.tiktok.com/@soundit_ent', icon: TikTokIcon },
    { label: 'YouTube', url: 'https://www.youtube.com/@soundit_ent', icon: Youtube },
  ];

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop — semi-transparent light scrim in Light Mode so top StatusBar time/signal stays crisp */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="fixed inset-0 bg-[rgba(6,13,6,0.35)] dark:bg-black/80 backdrop-blur-md z-[90]"
          />

          {/* Bottom Sheet Drawer (layered cleanly above bottom tab bar) */}
          <motion.div
            data-modal-open="true"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="fixed inset-x-0 bottom-0 z-[95] max-h-[88dvh] sm:max-w-md sm:mx-auto rounded-t-[1.75rem] bg-[#F4F6F0] dark:bg-[#0D160D] border-t border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] shadow-[0_-10px_40px_rgba(6,13,6,0.18)] dark:shadow-[0_-10px_40px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden text-[#060D06] dark:text-white"
            style={{
              paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))',
            }}
          >
            {/* Grab Handle */}
            <div className="pt-3 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-[#060D06]/20 dark:bg-white/20" />
            </div>

            {/* Header: [SOUND IT Logo] | More [X] */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] shrink-0">
              <div className="flex items-center gap-2.5">
                <img
                  src="/logo-light.png"
                  alt="SOUND IT"
                  className="h-5 sm:h-6 w-auto object-contain block dark:hidden"
                />
                <img
                  src="/intro_sound.png"
                  alt="SOUND IT"
                  className="h-5 sm:h-6 w-auto object-contain hidden dark:block"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/logo-dark.png';
                  }}
                />
                <span className="text-[#060D06]/25 dark:text-white/30 text-lg font-light leading-none">|</span>
                <span className="text-[#060D06] dark:text-white font-extrabold text-[1.0625rem] tracking-tight">{t('nav.more', 'More')}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white dark:bg-[#142014] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] hover:bg-[#EBF0DC] dark:hover:bg-[#1A291A] active:scale-95 flex items-center justify-center text-[#233818] dark:text-[#D4DDD4] transition-all"
                aria-label={t('common.close', 'Close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* SECTION 1: ECOSYSTEM */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => toggleSection('ecosystem')}
                  className="w-full flex items-center justify-between py-1 text-left group"
                >
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#233818] dark:text-[#D4E600] shrink-0" />
                    <span className="text-xs font-black uppercase tracking-wider text-[#233818] dark:text-[#D4E600]">
                      {t('nav.ecosystem', 'ECOSYSTEM')}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[#233818] dark:text-[#D4E600] transition-transform duration-200 ${
                      openSections.ecosystem ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {openSections.ecosystem && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="rounded-2xl bg-[#F4F6F0] dark:bg-[#060D06] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] overflow-hidden divide-y divide-[rgba(6,13,6,0.08)] dark:divide-[#D4E600]/[0.10] shadow-xs dark:shadow-none">
                        {ecosystemItems.map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => handleExternalNav(item.url)}
                            className="w-full px-4 py-3 flex items-center justify-between text-left group hover:bg-[#EBF0DC] active:bg-[#EBF0DC] dark:hover:bg-[#142014] dark:active:bg-[#142014] transition-colors"
                          >
                            <span className="text-sm font-medium text-[#060D06] dark:text-white group-hover:font-bold group-active:font-bold transition-all">
                              {item.label}
                            </span>
                            <ChevronRight className="w-4 h-4 text-[#4A554A] dark:text-[#9AA89A] group-hover:text-[#233818] dark:group-hover:text-[#D4E600] transition-colors" />
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* SECTION 2: COMPANY */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => toggleSection('company')}
                  className="w-full flex items-center justify-between py-1 text-left group"
                >
                  <div className="flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4 text-[#233818] dark:text-[#D4E600] shrink-0" />
                    <span className="text-xs font-black uppercase tracking-wider text-[#233818] dark:text-[#D4E600]">
                      {t('footer.company.title', 'COMPANY')}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[#233818] dark:text-[#D4E600] transition-transform duration-200 ${
                      openSections.company ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {openSections.company && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="rounded-2xl bg-[#F4F6F0] dark:bg-[#060D06] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] overflow-hidden divide-y divide-[rgba(6,13,6,0.08)] dark:divide-[#D4E600]/[0.10] shadow-xs dark:shadow-none">
                        {companyItems.map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => handleInternalNav(item.path)}
                            className="w-full px-4 py-3 flex items-center justify-between text-left group hover:bg-[#EBF0DC] active:bg-[#EBF0DC] dark:hover:bg-[#142014] dark:active:bg-[#142014] transition-colors"
                          >
                            <span className="text-sm font-medium text-[#060D06] dark:text-white group-hover:font-bold group-active:font-bold transition-all">
                              {item.label}
                            </span>
                            <ChevronRight className="w-4 h-4 text-[#4A554A] dark:text-[#9AA89A] group-hover:text-[#233818] dark:group-hover:text-white transition-colors" />
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* SECTION 3: SUPPORT & LEGAL */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => toggleSection('support')}
                  className="w-full flex items-center justify-between py-1 text-left group"
                >
                  <div className="flex items-center gap-2">
                    <Headphones className="w-4 h-4 text-[#233818] dark:text-[#D4E600] shrink-0" />
                    <span className="text-xs font-black uppercase tracking-wider text-[#233818] dark:text-[#D4E600]">
                      {t('nav.supportAndLegal', 'SUPPORT & LEGAL')}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[#233818] dark:text-[#D4E600] transition-transform duration-200 ${
                      openSections.support ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {openSections.support && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="rounded-2xl bg-[#F4F6F0] dark:bg-[#060D06] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] overflow-hidden divide-y divide-[rgba(6,13,6,0.08)] dark:divide-[#D4E600]/[0.10] shadow-xs dark:shadow-none">
                        {supportLegalItems.map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => handleInternalNav(item.path)}
                            className="w-full px-4 py-3 flex items-center justify-between text-left group hover:bg-[#EBF0DC] active:bg-[#EBF0DC] dark:hover:bg-[#142014] dark:active:bg-[#142014] transition-colors"
                          >
                            <span className="text-sm font-medium text-[#060D06] dark:text-white group-hover:font-bold group-active:font-bold transition-all">
                              {item.label}
                            </span>
                            <ChevronRight className="w-4 h-4 text-[#4A554A] dark:text-[#9AA89A] group-hover:text-[#233818] dark:group-hover:text-white transition-colors" />
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* SOCIAL MEDIA FOOTER & COPYRIGHT */}
              <div className="pt-4 pb-2 flex flex-col items-center gap-3">
                <div className="flex items-center justify-center gap-3">
                  {socialLinks.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => handleExternalNav(item.url)}
                        className="w-12 h-12 rounded-2xl bg-white dark:bg-[#142014] border border-[rgba(6,13,6,0.12)] dark:border-[#D4E600]/40 hover:bg-[#EBF0DC] hover:border-[#233818] dark:hover:border-[#D4E600] active:scale-95 flex items-center justify-center text-[#233818] dark:text-[#D4E600] transition-all shadow-xs dark:shadow-md"
                        aria-label={item.label}
                        title={item.label}
                      >
                        <Icon className="w-5 h-5" />
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-[#4A554A] dark:text-[#9AA89A] font-medium text-center">
                  © 2026 Sound It Entertainment
                </p>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default MoreMenuSheet;
