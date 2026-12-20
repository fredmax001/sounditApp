import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { GoogleOAuthProvider, useGoogleLogin } from '@react-oauth/google';

const WEB_GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '247782235504-cn5jtjv983t1i1isied107dlrgf1vifs.apps.googleusercontent.com';

let nativeGoogleInitialization: Promise<void> | undefined;

const initializeNativeGoogle = () => {
  // Android Credential Manager ALWAYS requires the Web OAuth 2.0 Client ID (type 3) as webClientId
  const clientId = WEB_GOOGLE_CLIENT_ID;

  nativeGoogleInitialization ??= SocialLogin.initialize({
    google: { webClientId: clientId },
  }).catch((error: unknown) => {
    nativeGoogleInitialization = undefined;
    throw error;
  });

  return nativeGoogleInitialization;
};

const GoogleColorGIcon = () => (
  <svg
    aria-hidden="true"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    className="flex-shrink-0"
  >
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

interface GoogleAuthButtonProps {
  text?: 'signin_with' | 'signup_with';
  buttonLabel: string;
  onToken: (token: string) => void | Promise<void>;
  onError: (error?: unknown) => void;
  disabled?: boolean;
  className?: string;
}

const NativeAndroidGoogleButton = ({
  buttonLabel,
  onToken,
  onError,
  disabled = false,
  className = '',
}: GoogleAuthButtonProps) => {
  const [nativeReady, setNativeReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;
    initializeNativeGoogle()
      .then(() => {
        if (isMounted) setNativeReady(true);
      })
      .catch((error: unknown) => {
        console.error('Native Google sign-in initialization failed', error);
        if (isMounted) setNativeReady(true);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleNativeLogin = async () => {
    if (disabled || isLoading) return;
    setIsLoading(true);
    try {
      await initializeNativeGoogle();
      const { result } = await SocialLogin.login({
        provider: 'google',
        options: {
          filterByAuthorizedAccounts: false,
        },
      });
      const nativeResult = result as unknown as {
        idToken?: string;
        accessToken?: string | { token?: string };
      };
      const token =
        nativeResult?.idToken ||
        (typeof nativeResult?.accessToken === 'object' ? nativeResult.accessToken?.token : nativeResult?.accessToken) ||
        '';
      if (!token) {
        throw new Error('Google did not return an authentication token.');
      }
      await onToken(token);
    } catch (error) {
      console.error('Native Google sign-in failed:', error);
      onError(error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleNativeLogin()}
      disabled={disabled || isLoading || !nativeReady}
      style={{
        backgroundColor: '#142014',
        borderColor: 'rgba(212, 230, 0, 0.14)',
      }}
      className={`w-full h-[42px] px-4 rounded-full border text-white font-semibold text-[14px] flex items-center justify-center gap-2.5 transition-all hover:bg-[#1A291A] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      <GoogleColorGIcon />
      <span className="truncate">{isLoading ? '...' : buttonLabel}</span>
    </button>
  );
};

const WebGoogleAuthButtonInner = ({
  buttonLabel,
  onToken,
  onError,
  disabled = false,
  className = '',
}: GoogleAuthButtonProps) => {
  const [isLoading, setIsLoading] = useState(false);

  const startWebGoogleLogin = useGoogleLogin({
    scope: 'openid email profile',
    onSuccess: async (tokenResponse) => {
      if (!tokenResponse?.access_token) {
        setIsLoading(false);
        onError(new Error('Google did not return an access token.'));
        return;
      }
      try {
        await onToken(tokenResponse.access_token);
      } catch (err) {
        onError(err);
      } finally {
        setIsLoading(false);
      }
    },
    onError: (err) => {
      setIsLoading(false);
      onError(err);
    },
    onNonOAuthError: (err) => {
      setIsLoading(false);
      if (err?.type === 'popup_closed') {
        return;
      }
      onError(new Error(err?.type || 'Google authentication cancelled or blocked'));
    },
  });

  const handlePress = () => {
    if (disabled || isLoading) return;
    setIsLoading(true);
    try {
      startWebGoogleLogin();
    } catch (err) {
      setIsLoading(false);
      onError(err);
    }
  };

  return (
    <button
      type="button"
      onClick={handlePress}
      disabled={disabled || isLoading}
      style={{
        backgroundColor: '#142014',
        borderColor: 'rgba(212, 230, 0, 0.14)',
      }}
      className={`w-full h-[42px] px-4 rounded-full border text-white font-semibold text-[14px] flex items-center justify-center gap-2.5 transition-all hover:bg-[#1A291A] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      <GoogleColorGIcon />
      <span className="truncate">{isLoading ? '...' : buttonLabel}</span>
    </button>
  );
};

const GoogleAuthButton = (props: GoogleAuthButtonProps) => {
  const isAndroidNative = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  if (isAndroidNative) {
    return <NativeAndroidGoogleButton {...props} />;
  }

  return (
    <GoogleOAuthProvider clientId={WEB_GOOGLE_CLIENT_ID}>
      <WebGoogleAuthButtonInner {...props} />
    </GoogleOAuthProvider>
  );
};

export default GoogleAuthButton;
