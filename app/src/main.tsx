/* eslint-disable react-refresh/only-export-components */
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { Capacitor } from '@capacitor/core'
import { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'
import './index.css'
import './i18n'
import App from './App.tsx'
import { pushManager } from './lib/pushNotifications'

// ── Chunk-load failure recovery ──
// After a deploy, an installed web PWA can hold a stale index.html referencing
// old hashed JS chunks. Never run this inside Capacitor native shells (where all
// assets are local) and enforce a sessionStorage cooldown so reload loops cannot happen.
const CHUNK_RELOAD_KEY = 'soundit_chunk_reload_at'
function reloadForFreshAssets() {
  if (Capacitor.isNativePlatform()) return
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0')
    if (last && Date.now() - last < 30000) return
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()))
    if ('caches' in window) {
      caches.keys().then((names) => names.forEach((n) => caches.delete(n)))
    }
  } catch { /* ignore */ }
  window.location.reload()
}
window.addEventListener('vite:preloadError', (e) => {
  e.preventDefault()
  reloadForFreshAssets()
})
window.addEventListener('error', (e) => {
  const msg = String(e?.message || '')
  if (/Loading chunk|Importing a module script failed|Failed to fetch dynamically imported module/i.test(msg)) {
    reloadForFreshAssets()
  }
})

const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '247782235504-cn5jtjv983t1i1isied107dlrgf1vifs.apps.googleusercontent.com'

function CapacitorInit() {
  useEffect(() => {
    // Initialize native plugins when running inside Capacitor (iOS & Android)
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: StatusBarStyle.Dark }).catch(() => {})
      StatusBar.setBackgroundColor({ color: '#060D06' }).catch(() => {})
      // Unified edge-to-edge on both iOS and Android; CSS env(safe-area-inset-*)
      // handles exact status bar & home indicator clearance with zero double-insets.
      StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {})
    }
  }, [])
  return null
}

function ServiceWorkerInit() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    // Never allow a leftover service worker inside the native Capacitor WebView shell.
    if (Capacitor.isNativePlatform()) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      return;
    }

    // Always register & refresh PWA service worker on web (even on iOS Safari tabs without PushManager).
    navigator.serviceWorker
      .register('/service-worker.js')
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
    pushManager.init().catch(() => {});
  }, [])
  return null
}

function Root() {
  return (
    <StrictMode>
      <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
        <CapacitorInit />
        <ServiceWorkerInit />
        <App />
      </GoogleOAuthProvider>
    </StrictMode>
  )
}

createRoot(document.getElementById('root')!).render(<Root />)
/* build: 1778355000 */
