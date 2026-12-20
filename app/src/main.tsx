/* eslint-disable react-refresh/only-export-components */
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar'
import './index.css'
import { preloadInitialLocale } from './i18n'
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

    // Defer service worker registration & push sync briefly after mount so cold boot
    // keeps network/CPU bandwidth dedicated to the visible page data first.
    const timer = window.setTimeout(() => {
      navigator.serviceWorker
        .register('/service-worker.js')
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
      pushManager.init().catch(() => {});
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [])
  return null
}

function Root() {
  return (
    <StrictMode>
      <CapacitorInit />
      <ServiceWorkerInit />
      <App />
    </StrictMode>
  )
}

const renderApp = () => {
  if (typeof window !== 'undefined' && typeof (window as any).__sounditClearLoaderTimer === 'function') {
    (window as any).__sounditClearLoaderTimer()
  }
  createRoot(document.getElementById('root')!).render(<Root />)
}

// Preload non-English active locale chunk with a strict 900ms cap so slow
// WeChat/mobile WebViews never hang on #static-loader ("Loading Sound It...")
const localeWait = preloadInitialLocale()
if (localeWait) {
  let rendered = false
  const renderOnce = () => {
    if (rendered) return
    rendered = true
    renderApp()
  }
  const guardTimer = window.setTimeout(renderOnce, 900)
  localeWait
    .catch(() => undefined)
    .finally(() => {
      window.clearTimeout(guardTimer)
      renderOnce()
    })
} else {
  renderApp()
}
/* build: 1778355000 */
