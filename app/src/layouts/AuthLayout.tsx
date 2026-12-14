import { useEffect } from 'react';
import { Outlet, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar';
import { applyTheme, useThemeStore } from '@/store/themeStore';

const AuthLayout = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      StatusBar.setOverlaysWebView({ overlay: true }).catch(() => undefined);
      StatusBar.setStyle({ style: StatusBarStyle.Dark }).catch(() => undefined);
      StatusBar.setBackgroundColor({ color: '#060D06' }).catch(() => undefined);
    }
    return () => {
      applyTheme(useThemeStore.getState().isDark);
    };
  }, []);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <div
      className="dark relative min-h-[100dvh] w-full bg-[#060D06] text-white overflow-x-hidden overflow-y-auto flex flex-col items-center justify-center px-4"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 44px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)',
      }}
    >
      {/* Text-free 3D chartreuse halftone dot-matrix wave + bottom-right radial glow */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden bg-[#060D06]">
        <img
          src="/auth-halftone-bg.png"
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover object-top"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 65% 40% at 50% 18%, rgba(212, 230, 0, 0.14) 0%, rgba(6, 13, 6, 0) 70%)',
          }}
        />
      </div>

      {/* Frosted Circular Safe-Area Back Button */}
      <button
        type="button"
        onClick={handleBack}
        aria-label={t('common.back', 'Back')}
        style={{
          top: 'calc(env(safe-area-inset-top, 0px) + 8px)',
          left: '16px',
          backgroundColor: 'rgba(13, 22, 13, 0.92)',
          borderColor: 'rgba(212, 230, 0, 0.14)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
        }}
        className="fixed z-30 w-9 h-9 rounded-full border flex items-center justify-center text-white hover:bg-[#142014] active:scale-95 transition-all"
      >
        <ArrowLeft className="w-[18px] h-[18px]" />
      </button>

      {/* Centered Logo + Frosted Floating Auth Card */}
      <div className="relative z-10 w-full max-w-[380px] flex flex-col items-center">
        <Link
          to="/"
          className="mb-4 inline-flex items-center justify-center focus:outline-none"
          aria-label="Sound It"
        >
          <img
            src="/logo.png"
            alt="SOUND It"
            className="h-[30px] w-auto object-contain drop-shadow-[0_0_18px_rgba(212,230,0,0.32)]"
          />
        </Link>

        <div
          className="w-full rounded-[20px] p-[18px] border shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
          style={{
            backgroundColor: 'rgba(13, 22, 13, 0.92)',
            borderColor: 'rgba(212, 230, 0, 0.14)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
          }}
        >
          <Outlet />
        </div>
      </div>
    </div>
  );
};

export default AuthLayout;
