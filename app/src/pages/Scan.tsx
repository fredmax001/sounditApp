/**
 * Ticket Scanner Page
 * Mobile-optimized ticket scanning using html5-qrcode
 * Works across all user roles (Admin, Business, Artist, Vendor)
 */
import { useState, useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ScanLine,
  Flashlight,
  Keyboard,
  X,
  CheckCircle,
  AlertCircle,
  Ticket,
  User,
  Calendar,
  Loader2,
  Camera,
  RefreshCcw,
  ChevronDown,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { useStaffAuthStore } from '@/store/staffAuthStore';
import { useStaffStore } from '@/store/staffStore';
import { API_BASE_URL } from '@/config/api';
import { Html5Qrcode } from 'html5-qrcode';
import { PageContainer } from '@/components/ui/PageContainer';

interface ScanResult {
  success: boolean;
  ticket?: {
    id: string;
    ticket_number: string;
    event_title: string;
    event_date: string;
    user_name: string;
    status: string;
    tier_name?: string;
    event_id?: number;
  };
  message: string;
}

const ScanPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { session } = useAuthStore();

  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [showManualEntry, setShowManualEntry] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [hasCamera, setHasCamera] = useState<boolean | null>(null);
  const [flashlightOn, setFlashlightOn] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);

  const { memberships, events: staffEvents, fetchMemberships, fetchEvents, isStaff } = useStaffStore();
  const isStaffUser = isStaff();

  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const videoContainerRef = useRef<HTMLDivElement>(null);

  // Fetch staff info on mount
  useEffect(() => {
    if (session?.access_token) {
      fetchMemberships().then(() => {
        if (isStaff()) {
          fetchEvents();
        }
      });
    }
  }, [session, fetchMemberships, fetchEvents, isStaff]);

  // Start camera scanner
  const startScanner = useCallback(async () => {
    setIsScanning(false);
    if (html5QrCodeRef.current) {
      try {
        await html5QrCodeRef.current.stop();
      } catch {
        // ignore
      }
      try {
        await html5QrCodeRef.current.clear();
      } catch {
        // ignore
      }
      html5QrCodeRef.current = null;
    }

    const containerEl = document.getElementById('scan-video-container');
    if (containerEl) {
      containerEl.innerHTML = '';
    }

    setCameraError(null);
    setScanResult(null);

    try {
      const scanner = new Html5Qrcode('scan-video-container');
      html5QrCodeRef.current = scanner;

      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 15,
          aspectRatio: 1.0,
        },
        (decodedText) => {
          // QR code successfully decoded
          handleScan(decodedText);
        },
        () => {
          // No QR found in frame - ignore
        }
      );

      // Ensure video stream is actively playing before showing scan frame
      const videoEl = document.querySelector('#scan-video-container video') as HTMLVideoElement | null;
      if (videoEl && videoEl.readyState < 2) {
        await new Promise<void>((resolve) => {
          const onReady = () => {
            videoEl.removeEventListener('loadeddata', onReady);
            videoEl.removeEventListener('playing', onReady);
            resolve();
          };
          videoEl.addEventListener('loadeddata', onReady, { once: true });
          videoEl.addEventListener('playing', onReady, { once: true });
          setTimeout(onReady, 300);
        });
      }

      setIsScanning(true);
      setHasCamera(true);
    } catch (err) {
      console.error('Camera start failed:', err);
      setIsScanning(false);
      setHasCamera(false);
      setCameraError(
        t('scan.cameraDenied') || 'Unable to access camera. Please check permissions or use manual entry.'
      );
    }
  }, [t]);

  // Stop camera scanner
  const stopScanner = useCallback(async () => {
    if (html5QrCodeRef.current) {
      try {
        await html5QrCodeRef.current.stop();
      } catch {
        // ignore
      }
      html5QrCodeRef.current = null;
    }
    setIsScanning(false);
  }, []);

  // Initialize camera on mount
  useEffect(() => {
    startScanner();

    return () => {
      stopScanner();
    };
  }, [startScanner, stopScanner]);

  // Validate ticket via API
  const handleScan = async (code: string) => {
    if (!code.trim() || isValidating) return;

    setIsValidating(true);
    setScanResult(null);

    // Pause scanner while validating
    await stopScanner();

    try {
      const staffToken = useStaffAuthStore.getState().token;
      const token = session?.access_token || staffToken || localStorage.getItem('auth-token') || '';
      if (!token) {
        setScanResult({
          success: false,
          message: t('scan.authRequired') || 'Please log in to validate tickets',
        });
        toast.error(t('scan.authRequired') || 'Please log in to validate tickets');
        setIsValidating(false);
        return;
      }

      const response = await fetch(`${API_BASE_URL}/ticketing/organizer/validate-ticket`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ ticket_code: code.trim() }),
      });

      const data = await response.json();

      if (response.ok && data.valid) {
        setScanResult({
          success: true,
          ticket: {
            id: String(data.ticket_id || ''),
            ticket_number: data.ticket_code || code,
            event_title: data.event || t('scan.unknownEvent'),
            event_date: data.event_start_date
              ? new Date(data.event_start_date).toLocaleString()
              : '',
            user_name: data.user || t('scan.unknownUser'),
            status: data.status || 'validated',
            tier_name: data.tier_name,
            event_id: data.event_id,
          },
          message: data.message || t('scan.ticketValidatedSuccess'),
        });
        toast.success(data.message || t('scan.ticketValidated'));
      } else {
        setScanResult({
          success: false,
          message: data.detail || data.message || t('scan.invalidTicket'),
        });
        toast.error(data.detail || data.message || t('scan.invalidTicket'));
      }
    } catch {
      setScanResult({
        success: false,
        message: t('scan.networkError') || 'Network error. Please try again.',
      });
      toast.error(t('scan.validationFailed') || 'Validation failed');
    } finally {
      setIsValidating(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) {
      handleScan(manualCode.trim());
    }
  };

  const resetScan = () => {
    setScanResult(null);
    setManualCode('');
    setShowManualEntry(false);
    startScanner();
  };

  const toggleFlashlight = async () => {
    try {
      const scanner = html5QrCodeRef.current as any;
      if (scanner && typeof scanner.applyVideoConstraints === 'function') {
        await scanner.applyVideoConstraints({
          advanced: [{ torch: !flashlightOn }],
        });
        setFlashlightOn(!flashlightOn);
        return;
      }
      const videoEl = document.querySelector('#scan-video-container video') as HTMLVideoElement | null;
      const mediaStream = videoEl?.srcObject as MediaStream | null;
      const track = mediaStream?.getVideoTracks?.()?.[0];
      if (track) {
        const capabilities = (track.getCapabilities?.() || {}) as { torch?: boolean };
        if (capabilities.torch) {
          await track.applyConstraints({ advanced: [{ torch: !flashlightOn }] } as any);
          setFlashlightOn(!flashlightOn);
          return;
        }
      }
      toast.error(t('scan.flashlightNotAvailable') || 'Flashlight not available');
    } catch {
      toast.error(t('scan.flashlightNotAvailable') || 'Flashlight not available');
    }
  };

  return (
    <PageContainer className="bg-neutral-50 dark:bg-black flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 bg-[#F4F6F0] dark:bg-[#060D06] border-b border-black/10 dark:border-white/10 z-10">
        <button
          onClick={() => {
            if (window.history.length > 1) navigate(-1);
            else navigate('/');
          }}
          className="p-2 text-[#020b00] dark:text-white hover:bg-black/5 dark:hover:bg-white/10 rounded-full"
        >
          <X className="w-6 h-6" />
        </button>
        <h1 className="text-[#020b00] dark:text-white font-semibold">{t('scan.title') || 'Ticket Scanner'}</h1>
        <div className="w-10" />
      </div>

      {/* Scan Result Overlay */}
      <AnimatePresence>
        {scanResult && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 dark:bg-black/90 p-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-white dark:bg-[#111111] rounded-2xl p-6 w-full max-w-sm border border-black/10 dark:border-white/5 shadow-xl dark:shadow-none"
            >
              {scanResult.success ? (
                <>
                  <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="w-8 h-8 text-green-600 dark:text-green-500" />
                  </div>
                  <h2 className="text-[#020b00] dark:text-white text-xl font-bold text-center mb-2">
                    {t('scan.validTicket') || 'Valid Ticket'}
                  </h2>

                  {selectedEventId && scanResult.ticket?.event_id && scanResult.ticket.event_id !== selectedEventId && (
                    <div className="mb-4 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
                      <p className="text-yellow-700 dark:text-yellow-400 text-sm text-center font-medium">
                        {t('scan.wrongEventWarning') || 'This ticket is for a different event'}
                      </p>
                    </div>
                  )}

                  {scanResult.ticket && (
                    <div className="space-y-3 mb-6">
                      <div className="bg-black/[0.03] dark:bg-white/5 rounded-xl p-4 space-y-3">
                        <div className="flex items-center gap-3">
                          <Ticket className="w-5 h-5 text-[#233818] dark:text-[#d3da0c]" />
                          <div>
                            <p className="text-gray-500 text-xs">{t('scan.ticketNumber') || 'Ticket'}</p>
                            <p className="text-[#020b00] dark:text-white text-sm font-mono">{scanResult.ticket.ticket_number}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <Calendar className="w-5 h-5 text-[#233818] dark:text-[#d3da0c]" />
                          <div>
                            <p className="text-gray-500 text-xs">{t('scan.event') || 'Event'}</p>
                            <p className="text-[#020b00] dark:text-white text-sm">{scanResult.ticket.event_title}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <User className="w-5 h-5 text-[#233818] dark:text-[#d3da0c]" />
                          <div>
                            <p className="text-gray-500 text-xs">{t('scan.attendee') || 'Attendee'}</p>
                            <p className="text-[#020b00] dark:text-white text-sm">{scanResult.ticket.user_name}</p>
                          </div>
                        </div>
                        {scanResult.ticket.tier_name && (
                          <div className="flex items-center gap-3">
                            <Ticket className="w-5 h-5 text-[#233818] dark:text-[#d3da0c]" />
                            <div>
                              <p className="text-gray-500 text-xs">{t('scan.tier') || 'Tier'}</p>
                              <p className="text-[#020b00] dark:text-white text-sm">{scanResult.ticket.tier_name}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                    <AlertCircle className="w-8 h-8 text-red-600 dark:text-red-500" />
                  </div>
                  <h2 className="text-[#020b00] dark:text-white text-xl font-bold text-center mb-2">
                    {t('scan.invalidTicketTitle') || 'Invalid Ticket'}
                  </h2>
                  <p className="text-gray-600 dark:text-gray-400 text-center mb-6">{scanResult.message}</p>
                </>
              )}

              <div className="flex gap-3">
                <button
                  onClick={resetScan}
                  className="flex-1 py-3 bg-black/5 dark:bg-white/10 text-[#020b00] dark:text-white rounded-xl font-medium flex items-center justify-center gap-2 hover:bg-black/10 dark:hover:bg-white/15 transition-colors"
                >
                  <RefreshCcw className="w-4 h-4" />
                  {t('scan.scanAnother') || 'Scan Another'}
                </button>
                <button
                  onClick={() => {
                    if (window.history.length > 1) navigate(-1);
                    else navigate('/');
                  }}
                  className="flex-1 py-3 bg-[#d3da0c] text-black rounded-xl font-medium"
                >
                  {t('scan.done') || 'Done'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Validating overlay */}
      {isValidating && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70">
          <div className="text-center">
            <Loader2 className="w-12 h-12 text-[#d3da0c] animate-spin mx-auto mb-3" />
            <p className="text-white">{t('scan.validating') || 'Validating...'}</p>
          </div>
        </div>
      )}

      {/* Camera / Manual Entry */}
      {!scanResult && !showManualEntry && (
        <div className="flex-1 relative flex flex-col">
          {hasCamera !== false ? (
            <>
              {/* Event Selector for Staff */}
              {isStaffUser && staffEvents.length > 0 && (
                <div className="bg-white dark:bg-[#111111] border-b border-black/10 dark:border-white/10 px-4 py-3">
                  <label className="block text-gray-500 text-xs mb-1.5">{t('scan.selectEvent') || 'Select Event'}</label>
                  <div className="relative">
                    <select
                      value={selectedEventId || ''}
                      onChange={(e) => setSelectedEventId(e.target.value ? Number(e.target.value) : null)}
                      className="w-full pl-3 pr-10 py-2.5 bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white text-sm appearance-none focus:border-[#d3da0c] focus:outline-none"
                    >
                      <option value="" className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">{t('scan.allEvents') || 'All Events'}</option>
                      {staffEvents.map(event => (
                        <option key={event.id} value={event.id} className="bg-white dark:bg-[#111111] text-[#020b00] dark:text-white">
                          {event.title}, {event.city || ''}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
                  </div>
                </div>
              )}

              {/* Scanner Viewport — Single Centered Square Box */}
              <div className="flex-1 flex flex-col items-center justify-center bg-neutral-100 dark:bg-black px-6 py-4">
                <p className="text-gray-700 dark:text-white/80 text-sm font-medium mb-5 text-center">
                  {t('scan.positionQR') === 'Position Q R'
                    ? 'Point camera at ticket QR code'
                    : t('scan.positionQR') || 'Point camera at ticket QR code'}
                </p>

                <div className="relative w-72 h-72 sm:w-80 sm:h-80 aspect-square rounded-2xl overflow-hidden bg-[#0a0a0a] shadow-2xl">
                  <div
                    ref={videoContainerRef}
                    id="scan-video-container"
                    className="w-full h-full [&_video]:!w-full [&_video]:!h-full [&_video]:!object-cover [&_#qr-shaded-region]:!hidden"
                  />

                  {/* Camera initializing state before stream is ready */}
                  {!isScanning && !cameraError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0a0a0a] z-10">
                      <Loader2 className="w-10 h-10 text-[#d3da0c] animate-spin mb-3" />
                      <span className="text-xs text-gray-400 font-medium">
                        {t('organizer.scanner.startingCamera') || 'Starting camera...'}
                      </span>
                    </div>
                  )}

                  {/* Single aligned scan frame overlay */}
                  <div className="absolute inset-0 pointer-events-none z-20">
                    <div className="absolute top-0 left-0 w-9 h-9 border-l-4 border-t-4 border-[#d3da0c] rounded-tl-2xl" />
                    <div className="absolute top-0 right-0 w-9 h-9 border-r-4 border-t-4 border-[#d3da0c] rounded-tr-2xl" />
                    <div className="absolute bottom-0 left-0 w-9 h-9 border-l-4 border-b-4 border-[#d3da0c] rounded-bl-2xl" />
                    <div className="absolute bottom-0 right-0 w-9 h-9 border-r-4 border-b-4 border-[#d3da0c] rounded-br-2xl" />

                    {/* Scan line animation — only active once camera stream is playing */}
                    {isScanning && (
                      <motion.div
                        animate={{ top: ['4%', '96%', '4%'] }}
                        transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                        className="absolute left-3 right-3 h-0.5 bg-[#d3da0c] shadow-[0_0_12px_#d3da0c]"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Controls */}
              <div className="bg-[#F4F6F0] dark:bg-[#060D06] border-t border-black/10 dark:border-white/10 p-4 pb-safe">
                {cameraError && (
                  <div className="mb-3 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
                    <p className="text-yellow-700 dark:text-yellow-400 text-sm text-center">{cameraError}</p>
                  </div>
                )}

                <div className="flex items-center justify-center gap-6">
                  <button
                    onClick={toggleFlashlight}
                    className={`p-4 rounded-full transition-colors ${
                      flashlightOn ? 'bg-[#d3da0c] text-black' : 'bg-black/5 dark:bg-white/10 text-[#020b00] dark:text-white'
                    }`}
                  >
                    <Flashlight className="w-6 h-6" />
                  </button>

                  <button
                    onClick={() => {
                      stopScanner();
                      setShowManualEntry(true);
                    }}
                    className="p-4 rounded-full bg-black/5 dark:bg-white/10 text-[#020b00] dark:text-white"
                  >
                    <Keyboard className="w-6 h-6" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-4">
              <Camera className="w-16 h-16 text-gray-400 dark:text-gray-600 mb-4" />
              <p className="text-gray-600 dark:text-gray-400 text-center mb-4">
                {cameraError || t('scan.cameraNotAvailable') || 'Camera not available'}
              </p>
              <button
                onClick={() => {
                  setCameraError(null);
                  startScanner();
                }}
                className="px-6 py-3 bg-[#d3da0c] text-black rounded-xl font-medium mb-4"
              >
                {t('scan.retryCamera') || 'Retry Camera'}
              </button>
              <button
                onClick={() => setShowManualEntry(true)}
                className="px-6 py-3 bg-black/5 dark:bg-white/10 text-[#020b00] dark:text-white rounded-xl font-medium"
              >
                {t('scan.enterCodeManually') || 'Enter Code Manually'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Manual Entry */}
      {showManualEntry && !scanResult && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex-1 p-4 flex flex-col"
        >
          <form onSubmit={handleManualSubmit} className="flex-1 flex flex-col">
            <div className="flex-1 flex flex-col items-center justify-center">
              <label className="text-[#020b00] dark:text-white text-lg font-medium mb-4">
                {t('scan.enterTicketCode') || 'Enter Ticket Code'}
              </label>
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={t('scan.codePlaceholder') || 'TKT-XXX-XXX-XXXXXXX-X'}
                className="w-full max-w-xs px-4 py-4 bg-white dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl text-[#020b00] dark:text-white text-center text-xl tracking-wider focus:border-[#d3da0c] focus:outline-none font-mono"
                autoFocus
              />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowManualEntry(false);
                  startScanner();
                }}
                className="flex-1 py-4 bg-black/5 dark:bg-white/10 text-[#020b00] dark:text-white rounded-xl font-medium"
              >
                {t('scan.back') || 'Back'}
              </button>
              <button
                type="submit"
                disabled={!manualCode.trim() || isValidating}
                className="flex-1 py-4 bg-[#d3da0c] text-black rounded-xl font-medium disabled:opacity-50"
              >
                {isValidating ? (
                  <Loader2 className="w-5 h-5 animate-spin mx-auto" />
                ) : (
                  t('scan.validate') || 'Validate'
                )}
              </button>
            </div>
          </form>
        </motion.div>
      )}
    </PageContainer>
  );
};

export default ScanPage;
