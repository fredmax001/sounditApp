import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, SkipForward, X, Music } from 'lucide-react';
import { usePlayerStore } from '@/store/playerStore';

const GlobalAudioPlayer = () => {
  const { t } = useTranslation();
  const { 
    currentTrack, 
    isPlaying, 
    progress, 
    playTrack, 
    pause, 
    resume, 
    nextTrack, 
    clearPlayer,
    setProgress,
    setDuration 
  } = usePlayerStore();
  
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Sync audio element with store state
  useEffect(() => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.play().catch(e => console.error('Audio play error:', e));
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying, currentTrack]);

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      const current = audioRef.current.currentTime;
      const total = audioRef.current.duration || 1;
      setProgress((current / total) * 100, current);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
    }
  };

  const handleEnded = () => {
    nextTrack();
  };

  return (
    <>
      {/* Hidden Audio Element */}
      {currentTrack && currentTrack.audio_url && (
        <audio
          ref={audioRef}
          src={currentTrack.audio_url}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={handleEnded}
        />
      )}

      {/* Floating Mini Player UI */}
      <AnimatePresence>
        {currentTrack && (
          <motion.div
            initial={{ opacity: 0, y: 100 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 100 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            style={{
              bottom: 'calc(var(--bottom-nav-height, 0px) + env(safe-area-inset-bottom, 0px) + 0.75rem)',
            }}
            className="fixed left-2 right-2 md:left-auto md:right-4 md:w-80 bg-white/95 dark:bg-[#1A1A1A]/95 backdrop-blur-md border border-black/10 dark:border-white/10 rounded-2xl p-2.5 shadow-2xl z-[38] flex items-center gap-3 touch-none hide-on-keyboard"
          >
            {/* Album Art */}
            <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-neutral-100 dark:bg-black/50 border border-black/10 dark:border-white/5 flex items-center justify-center">
              {currentTrack.cover_image ? (
                <img src={currentTrack.cover_image} alt={currentTrack.title} className="w-full h-full object-cover" />
              ) : (
                <Music className="w-5 h-5 text-gray-500" />
              )}
            </div>

            {/* Track Info */}
            <div className="flex-1 min-w-0 flex flex-col justify-center">
              <p className="text-[#020b00] dark:text-white text-sm font-semibold truncate leading-tight">
                {currentTrack.title}
              </p>
              <p className="text-[#233818] dark:text-[#d3da0c] text-[0.625rem] truncate leading-tight">
                {currentTrack.artist}
              </p>
            </div>

            {/* Controls */}
            <div className="flex items-center gap-1 shrink-0">
              <button 
                onClick={isPlaying ? pause : resume}
                aria-label={isPlaying ? t('audio.pause', 'Pause') : t('audio.play', 'Play')}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 active:scale-95 transition-all"
              >
                {isPlaying ? <Pause className="w-4 h-4 text-[#020b00] dark:text-white" /> : <Play className="w-4 h-4 text-[#020b00] dark:text-white ml-0.5" />}
              </button>
              <button 
                onClick={nextTrack}
                aria-label={t('audio.nextTrack', 'Next track')}
                className="w-8 h-8 flex items-center justify-center rounded-full text-gray-600 dark:text-white/70 hover:text-[#020b00] dark:hover:text-white active:scale-95 transition-all"
              >
                <SkipForward className="w-4 h-4" />
              </button>
              <button 
                onClick={clearPlayer}
                aria-label={t('common.close', 'Close')}
                className="w-8 h-8 flex items-center justify-center rounded-full text-gray-500 dark:text-white/50 hover:text-red-500 dark:hover:text-red-400 active:scale-95 transition-all ml-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Progress Bar (Absolute bottom) */}
            <div className="absolute bottom-0 left-3 right-3 h-[2px] bg-black/10 dark:bg-white/10 rounded-full overflow-hidden">
              <div 
                className="h-full bg-[#d3da0c] transition-all duration-300 ease-linear"
                style={{ width: `${progress}%` }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default GlobalAudioPlayer;
