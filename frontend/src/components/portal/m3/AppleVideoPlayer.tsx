'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface AppleVideoPlayerProps {
  src: string;
  title?: string;
  className?: string;
  compactMobile?: boolean;
}

const SPEED_STEPS = [1, 1.25, 1.5, 2, 0.75] as const;

function formatMediaTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function AppleVideoPlayer({
  src,
  title,
  className = '',
  compactMobile = false,
}: AppleVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const tapTimerRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [speedIndex, setSpeedIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isScrubbingBar, setIsScrubbingBar] = useState(false);

  // Gesture feedback state
  const [centerPulse, setCenterPulse] = useState<'play' | 'pause' | null>(null);
  const [seekBadge, setSeekBadge] = useState<{ dir: 'back' | 'fwd'; key: number } | null>(null);
  const [gestureScrubTime, setGestureScrubTime] = useState<number | null>(null);

  // Horizontal swipe-to-seek tracking
  const swipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    active: boolean;
  } | null>(null);

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setControlsVisible(true);
    if (isPlaying && !isScrubbingBar) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2400);
    }
  }, [isPlaying, isScrubbingBar]);

  useEffect(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (isPlaying && !isScrubbingBar) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2400);
    }
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    };
  }, [isPlaying, isScrubbingBar]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      void video.play();
      setCenterPulse('play');
    } else {
      video.pause();
      setCenterPulse('pause');
    }
    window.setTimeout(() => setCenterPulse(null), 420);
    scheduleHideControls();
  }, [scheduleHideControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video) return;
      const next = Math.max(0, Math.min(video.duration || 0, video.currentTime + delta));
      video.currentTime = next;
      setCurrentTime(next);
      setSeekBadge({ dir: delta < 0 ? 'back' : 'fwd', key: Date.now() });
      window.setTimeout(() => setSeekBadge(null), 550);
      scheduleHideControls();
    },
    [scheduleHideControls]
  );

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
    scheduleHideControls();
  }, [scheduleHideControls]);

  const handleVolumeChange = useCallback(
    (nextVol: number) => {
      const video = videoRef.current;
      if (!video) return;
      const clamped = Math.max(0, Math.min(1, nextVol));
      video.volume = clamped;
      video.muted = clamped === 0;
      setVolume(clamped);
      setIsMuted(clamped === 0);
      scheduleHideControls();
    },
    [scheduleHideControls]
  );

  const cycleSpeed = useCallback(() => {
    const video = videoRef.current;
    const nextIdx = (speedIndex + 1) % SPEED_STEPS.length;
    setSpeedIndex(nextIdx);
    if (video) {
      video.playbackRate = SPEED_STEPS[nextIdx];
    }
    scheduleHideControls();
  }, [speedIndex, scheduleHideControls]);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
    scheduleHideControls();
  }, [scheduleHideControls]);

  const togglePiP = useCallback(() => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    if (document.pictureInPictureElement) {
      void document.exitPictureInPicture();
    } else {
      void video.requestPictureInPicture();
    }
  }, []);

  // Keyboard shortcuts (Space, Arrows, M, F)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekBy(-5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekBy(5);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, seekBy, toggleMute, toggleFullscreen]);

  // Surface horizontal swipe-to-scrub & tap/double-tap
  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    swipeRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: videoRef.current?.currentTime ?? 0,
      active: false,
    };
    scheduleHideControls();
  };

  const handleSurfacePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    scheduleHideControls();
    const swipe = swipeRef.current;
    const video = videoRef.current;
    if (!swipe || swipe.pointerId !== e.pointerId || !video || !duration) return;

    const dx = e.clientX - swipe.startX;
    const dy = e.clientY - swipe.startY;
    if (!swipe.active) {
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        swipe.active = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      } else {
        return;
      }
    }

    const width = e.currentTarget.clientWidth || 320;
    const deltaSeconds = (dx / width) * Math.min(90, Math.max(20, duration * 0.6));
    const nextTime = Math.max(0, Math.min(duration, swipe.startTime + deltaSeconds));
    setGestureScrubTime(nextTime);
  };

  const handleSurfacePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const swipe = swipeRef.current;
    swipeRef.current = null;
    if (!swipe || swipe.pointerId !== e.pointerId) return;

    if (swipe.active && gestureScrubTime !== null && videoRef.current) {
      videoRef.current.currentTime = gestureScrubTime;
      setCurrentTime(gestureScrubTime);
      setGestureScrubTime(null);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }
    setGestureScrubTime(null);

    // Tap vs double-tap
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);

    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
      if (relX < 0.35) {
        seekBy(-10);
      } else if (relX > 0.65) {
        seekBy(10);
      } else {
        togglePlay();
      }
    } else {
      tapTimerRef.current = window.setTimeout(() => {
        tapTimerRef.current = null;
        togglePlay();
      }, 210);
    }
  };

  // Progress bar drag/scrub
  const updateTimeFromBar = (clientX: number) => {
    const bar = progressBarRef.current;
    const video = videoRef.current;
    if (!bar || !video || !duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const next = ratio * duration;
    video.currentTime = next;
    setCurrentTime(next);
  };

  const handleBarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsScrubbingBar(true);
    updateTimeFromBar(e.clientX);
  };

  const handleBarPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingBar) return;
    e.stopPropagation();
    updateTimeFromBar(e.clientX);
  };

  const handleBarPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingBar) return;
    e.stopPropagation();
    setIsScrubbingBar(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const displayTime = gestureScrubTime ?? currentTime;
  const progressPct = duration > 0 ? Math.min(100, (displayTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;
  const canPiP = typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled);

  return (
    <motion.div
      ref={containerRef}
      dir="ltr"
      initial={{ opacity: 0, scale: 0.99 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      onMouseMove={scheduleHideControls}
      onMouseLeave={() => {
        if (isPlaying && !isScrubbingBar) setControlsVisible(false);
      }}
      className={`group relative flex w-full items-center justify-center overflow-hidden bg-[#1D1D1F] shadow-sm select-none ${
        compactMobile
          ? 'rounded-none border-y border-[#E5E5EA] lg:rounded-3xl lg:border'
          : 'rounded-2xl border border-[#E5E5EA] sm:rounded-3xl'
      } ${className}`}
    >
      <video
        ref={videoRef}
        key={src}
        src={src}
        title={title}
        playsInline
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setControlsVisible(true);
        }}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setDuration(v.duration || 0);
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (!isScrubbingBar) setCurrentTime(v.currentTime || 0);
          if (v.buffered.length > 0) {
            setBufferedEnd(v.buffered.end(v.buffered.length - 1));
          }
        }}
        className={`w-full ${
          isFullscreen
            ? 'h-screen max-h-screen object-contain'
            : compactMobile
              ? 'h-[24vh] min-h-[175px] max-h-[24vh] object-cover lg:h-auto lg:max-h-[68vh] lg:min-h-[260px] lg:object-contain'
              : 'h-auto max-h-[68vh] object-cover'
        }`}
      />

      {/* Interactive Gesture Layer (Tap, Double-Tap ±10s, Horizontal Swipe-to-Seek) */}
      <div
        onPointerDown={handleSurfacePointerDown}
        onPointerMove={handleSurfacePointerMove}
        onPointerUp={handleSurfacePointerUp}
        onPointerCancel={() => {
          swipeRef.current = null;
          setGestureScrubTime(null);
        }}
        className="absolute inset-0 z-10 touch-pan-y cursor-pointer"
      />

      {/* Resting Play Orb when paused & not scrubbing */}
      <AnimatePresence>
        {!isPlaying && gestureScrubTime === null && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            aria-label="Play"
            className={`pointer-events-auto absolute z-20 flex items-center justify-center rounded-full border border-white/60 bg-white/85 text-[#1D1D1F] shadow-lg backdrop-blur-xl transition-transform hover:scale-105 active:scale-95 cursor-pointer ${
              compactMobile
                ? '-translate-y-4 h-10 w-10 sm:translate-y-0 sm:h-16 sm:w-16'
                : 'h-12 w-12 sm:h-16 sm:w-16'
            }`}
          >
            <Play className="ml-0.5 h-4 w-4 fill-[#1D1D1F] sm:h-6 sm:w-6" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Brief Tap Pulse */}
      <AnimatePresence>
        {centerPulse && (
          <motion.div
            key={centerPulse}
            initial={{ opacity: 0.9, scale: 0.8 }}
            animate={{ opacity: 0, scale: 1.3 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.38, ease: 'easeOut' }}
            className="pointer-events-none absolute z-20 flex h-14 w-14 items-center justify-center rounded-full bg-white/80 text-[#1D1D1F] backdrop-blur-md"
          >
            {centerPulse === 'play' ? (
              <Play className="ml-0.5 h-5 w-5 fill-[#1D1D1F]" />
            ) : (
              <Pause className="h-5 w-5 fill-[#1D1D1F]" />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Double-tap ±10s Feedback */}
      <AnimatePresence>
        {seekBadge && (
          <motion.div
            key={seekBadge.key}
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.18 }}
            className={`pointer-events-none absolute z-20 flex items-center gap-1.5 rounded-full border border-white/50 bg-white/85 px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] shadow-md backdrop-blur-xl ${
              seekBadge.dir === 'back' ? 'left-6 sm:left-12' : 'right-6 sm:right-12'
            }`}
          >
            {seekBadge.dir === 'back' ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="font-mono">-10s</span>
              </>
            ) : (
              <>
                <span className="font-mono">+10s</span>
                <RotateCw className="h-3.5 w-3.5" />
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Horizontal Swipe-to-Scrub Floating Pill */}
      <AnimatePresence>
        {gestureScrubTime !== null && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.12 }}
            className="pointer-events-none absolute top-4 z-20 rounded-full border border-white/50 bg-white/90 px-3.5 py-1.5 font-mono text-xs font-semibold tabular-nums text-[#1D1D1F] shadow-md backdrop-blur-xl"
          >
            {formatMediaTime(gestureScrubTime)} / {formatMediaTime(duration)}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Minimalist Floating Apple Glass Control Bar */}
      <AnimatePresence>
        {(controlsVisible || !isPlaying) && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-2 bottom-2 z-20 rounded-xl border border-white/60 bg-white/85 px-2.5 py-1.5 text-[#1D1D1F] shadow-lg backdrop-blur-xl sm:inset-x-4 sm:bottom-4 sm:rounded-2xl sm:px-3.5 sm:py-2.5"
          >
            {/* Interactive Scrubber */}
            <div
              ref={progressBarRef}
              onPointerDown={handleBarPointerDown}
              onPointerMove={handleBarPointerMove}
              onPointerUp={handleBarPointerUp}
              className="group/bar relative flex h-3 w-full items-center cursor-pointer touch-none sm:h-4"
            >
              <div className="relative h-1 w-full overflow-hidden rounded-full bg-[#E5E5EA] transition-all group-hover/bar:h-1.5">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-[#1D1D1F]/15"
                  style={{ width: `${bufferedPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-[#00752E]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div
                className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 rounded-full border-2 border-white bg-[#00752E] shadow-xs transition-transform group-hover/bar:scale-110 sm:h-3 sm:w-3"
                style={{ left: `${progressPct}%` }}
              />
            </div>

            {/* Icon Controls Row */}
            <div className="mt-0.5 flex items-center justify-between gap-1.5 sm:mt-1 sm:gap-2">
              <div className="flex items-center gap-0.5 sm:gap-1.5">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1D1D1F] text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer sm:h-8 sm:w-8"
                >
                  {isPlaying ? (
                    <Pause className="h-3 w-3 fill-white sm:h-3.5 sm:w-3.5" />
                  ) : (
                    <Play className="ml-0.5 h-3 w-3 fill-white sm:h-3.5 sm:w-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => seekBy(-10)}
                  aria-label="-10s"
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[#1D1D1F] transition-colors hover:bg-black/5 cursor-pointer sm:h-8 sm:w-8"
                >
                  <RotateCcw className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => seekBy(10)}
                  aria-label="+10s"
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[#1D1D1F] transition-colors hover:bg-black/5 cursor-pointer sm:h-8 sm:w-8"
                >
                  <RotateCw className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                </button>

                <span className="ml-1 whitespace-nowrap font-mono text-[10px] font-medium tabular-nums text-[#6E6E73] sm:text-[11px]">
                  {formatMediaTime(displayTime)} / {formatMediaTime(duration)}
                </span>
              </div>

              <div className="flex items-center gap-0.5 sm:gap-1.5">
                <button
                  type="button"
                  onClick={cycleSpeed}
                  aria-label="Playback speed"
                  className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-1.5 py-0 font-mono text-[9px] font-semibold text-[#1D1D1F] transition-colors hover:bg-white cursor-pointer sm:px-2 sm:py-0.5 sm:text-[10px]"
                >
                  {SPEED_STEPS[speedIndex]}x
                </button>

                <div className="group/vol flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[#1D1D1F] transition-colors hover:bg-black/5 cursor-pointer sm:h-8 sm:w-8"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                    ) : (
                      <Volume2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => handleVolumeChange(Number(e.target.value))}
                    aria-label="Volume"
                    className="hidden h-1 w-14 accent-[#00752E] cursor-pointer sm:group-hover/vol:block"
                  />
                </div>

                {canPiP && (
                  <button
                    type="button"
                    onClick={togglePiP}
                    aria-label="Picture in Picture"
                    className="hidden h-8 w-8 items-center justify-center rounded-full text-[#1D1D1F] transition-colors hover:bg-black/5 sm:flex cursor-pointer"
                  >
                    <PictureInPicture2 className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[#1D1D1F] transition-colors hover:bg-black/5 cursor-pointer sm:h-8 sm:w-8"
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  ) : (
                    <Maximize2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
