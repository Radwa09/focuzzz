'use client';

import React, { useEffect, useRef, useState } from 'react';
import { LangKey, VideoWatchProgress } from '@/types/focuzzz';

export interface MiniPlayerLesson {
  videoId: string;
  title: string;
  channel: string;
  url: string;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          host?: string;
          videoId?: string;
          width?: string | number;
          height?: string | number;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
            onError?: (e: { data: number; target: YTPlayerInstance }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  playVideo?: () => void;
  pauseVideo?: () => void;
  getPlayerState?: () => number;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  destroy?: () => void;
}

export function fmtVideoTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeAPI(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve();
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {
        // ignore
      }
      resolve();
    };

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }

    const poll = setInterval(() => {
      if (window.YT && typeof window.YT.Player === 'function') {
        clearInterval(poll);
        resolve();
      }
    }, 150);
    setTimeout(() => {
      clearInterval(poll);
      resolve();
    }, 8000);
  });

  return ytApiPromise;
}

const HOLD_EXIT_MS = 3000;

export function YouTubeMiniPlayer({
  lang = 'en',
  lesson,
  prominent = false,
  compact = false,
  timerRunning = false,
  progress,
  labels,
  modeToggleLabel,
  onToggleViewMode,
  onVideoPlay,
  onVideoPause,
  onVideoEnd,
  onVideoProgress,
  onWarnUnfinishedExit,
  onClose,
}: {
  lang?: LangKey;
  lesson: MiniPlayerLesson;
  prominent?: boolean;
  compact?: boolean;
  timerRunning?: boolean;
  progress?: VideoWatchProgress;
  labels: {
    miniPlayerTitle: string;
    collapsePlayer: string;
    expandPlayer: string;
    openYt: string;
  };
  modeToggleLabel?: string;
  onToggleViewMode?: () => void;
  onVideoPlay?: (lesson: MiniPlayerLesson) => void;
  onVideoPause?: (lesson: MiniPlayerLesson) => void;
  onVideoEnd?: (lesson: MiniPlayerLesson) => void;
  onVideoProgress?: (lesson: MiniPlayerLesson, watchedSec: number, durationSec: number, completed: boolean) => void;
  onWarnUnfinishedExit?: (lesson: MiniPlayerLesson, percent: number) => void;
  onClose: () => void;
}) {
  const isPlaylist = lesson.videoId.startsWith('list:');
  const [activated, setActivated] = useState(isPlaylist);
  const [apiFailed, setApiFailed] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [showHoldGuard, setShowHoldGuard] = useState(false);
  const [holdPct, setHoldPct] = useState(0);

  const hostElRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playerReadyRef = useRef(false);
  const lastPlayerStateRef = useRef<number>(-1);
  const syncLockUntilRef = useRef<number>(0);
  const prevTimerRunningRef = useRef<boolean>(timerRunning);
  const timerRunningRef = useRef<boolean>(timerRunning);
  timerRunningRef.current = timerRunning;
  const bufferingPausedRef = useRef<boolean>(false);
  const manualPauseRef = useRef<boolean>(false);
  const lastObservedTimeRef = useRef<number>(-1);
  const lastAdvanceAtRef = useRef<number>(0);
  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const holdStartRef = useRef<number>(0);

  const onVideoPlayRef = useRef(onVideoPlay);
  onVideoPlayRef.current = onVideoPlay;
  const onVideoPauseRef = useRef(onVideoPause);
  onVideoPauseRef.current = onVideoPause;
  const onVideoEndRef = useRef(onVideoEnd);
  onVideoEndRef.current = onVideoEnd;
  const onVideoProgressRef = useRef(onVideoProgress);
  onVideoProgressRef.current = onVideoProgress;
  const lessonRef = useRef(lesson);
  lessonRef.current = lesson;
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const isCompleted = Boolean(progress?.completed || (progress?.percent ?? 0) >= 90);
  const watchPct = Math.min(100, Math.max(0, progress?.percent ?? 0));

  // Reset facade, buffering state & hold guard when switching to a different lesson video
  useEffect(() => {
    setActivated(lesson.videoId.startsWith('list:'));
    setApiFailed(false);
    setIsBuffering(false);
    setShowHoldGuard(false);
    setHoldPct(0);
    lastPlayerStateRef.current = -1;
    playerReadyRef.current = false;
    bufferingPausedRef.current = false;
    manualPauseRef.current = false;
    lastObservedTimeRef.current = -1;
    lastAdvanceAtRef.current = 0;
  }, [lesson.videoId]);

  // Clear hold guard automatically once the video reaches completion
  useEffect(() => {
    if (isCompleted) {
      setShowHoldGuard(false);
      setHoldPct(0);
    }
  }, [isCompleted]);

  // Timer -> Video sync (with loop-prevention lock; never pauses video when pause was caused by buffering/stall)
  useEffect(() => {
    const prev = prevTimerRunningRef.current;
    prevTimerRunningRef.current = timerRunning;
    if (prev === timerRunning) return;
    if (Date.now() < syncLockUntilRef.current) return;

    if (timerRunning) {
      manualPauseRef.current = false;
      if (!activated) {
        syncLockUntilRef.current = Date.now() + 900;
        setActivated(true);
        return;
      }
      if (playerReadyRef.current && playerRef.current) {
        try {
          const st = playerRef.current.getPlayerState?.();
          if (st !== 1) {
            syncLockUntilRef.current = Date.now() + 800;
            lastPlayerStateRef.current = 1;
            playerRef.current.playVideo?.();
          }
        } catch {
          // ignore
        }
      }
    } else {
      // If timer paused because of buffering/stall, leave YouTube running so it can finish buffering!
      if (bufferingPausedRef.current) return;
      manualPauseRef.current = true;
      if (activated && playerReadyRef.current && playerRef.current) {
        try {
          const st = playerRef.current.getPlayerState?.();
          if (st === 1 || st === 3) {
            syncLockUntilRef.current = Date.now() + 800;
            lastPlayerStateRef.current = 2;
            playerRef.current.pauseVideo?.();
          }
        } catch {
          // ignore
        }
      }
    }
  }, [timerRunning, activated]);

  // Mount official YouTube IFrame Player API (`YT.Player`) once activated
  useEffect(() => {
    if (!activated || apiFailed) return;
    let cancelled = false;
    let pollId: ReturnType<typeof setInterval> | null = null;
    let lastReportedSec = -1;

    const pauseForBufferingOrStall = () => {
      bufferingPausedRef.current = true;
      setIsBuffering(true);
      if (timerRunningRef.current) {
        syncLockUntilRef.current = Date.now() + 750;
        onVideoPauseRef.current?.(lessonRef.current);
      }
    };

    const resumeFromPlayback = () => {
      if (manualPauseRef.current) return;
      bufferingPausedRef.current = false;
      setIsBuffering(false);
      if (!timerRunningRef.current) {
        syncLockUntilRef.current = Date.now() + 750;
        onVideoPlayRef.current?.(lessonRef.current);
      }
    };

    const handlePlayerStateTransition = (st: number) => {
      const prev = lastPlayerStateRef.current;
      lastPlayerStateRef.current = st;

      // Always pause timer on BUFFERING (3), UNSTARTED (-1), CUED (5)
      if (st === 3) {
        pauseForBufferingOrStall();
        return;
      }
      if (st === -1 || st === 5) {
        if (timerRunningRef.current) {
          syncLockUntilRef.current = Date.now() + 750;
          onVideoPauseRef.current?.(lessonRef.current);
        }
        return;
      }

      if (Date.now() < syncLockUntilRef.current) return;

      if (st === 1 && prev !== 1) {
        manualPauseRef.current = false;
        const cur = playerRef.current?.getCurrentTime?.() || 0;
        lastObservedTimeRef.current = cur;
        lastAdvanceAtRef.current = Date.now();
        resumeFromPlayback();
      } else if (st === 2 && prev !== 2) {
        manualPauseRef.current = true;
        bufferingPausedRef.current = false;
        setIsBuffering(false);
        if (timerRunningRef.current) {
          syncLockUntilRef.current = Date.now() + 750;
          onVideoPauseRef.current?.(lessonRef.current);
        }
      } else if (st === 0 && prev !== 0) {
        manualPauseRef.current = false;
        bufferingPausedRef.current = false;
        setIsBuffering(false);
        syncLockUntilRef.current = Date.now() + 750;
        const dur = playerRef.current?.getDuration?.() || progressRef.current?.durationSec || 0;
        if (dur > 0) {
          onVideoProgressRef.current?.(lessonRef.current, dur, dur, true);
        } else {
          onVideoProgressRef.current?.(lessonRef.current, 1, 1, true);
        }
        onVideoEndRef.current?.(lessonRef.current);
      }
    };

    const handleOffline = () => {
      if (timerRunningRef.current || lastPlayerStateRef.current === 1) {
        pauseForBufferingOrStall();
      }
    };
    window.addEventListener('offline', handleOffline);

    loadYouTubeIframeAPI().then(() => {
      if (cancelled) return;
      const host = hostElRef.current;
      if (!host) return;
      if (!window.YT || typeof window.YT.Player !== 'function') {
        setApiFailed(true);
        return;
      }

      host.innerHTML = '';
      const mountNode = document.createElement('div');
      mountNode.style.width = '100%';
      mountNode.style.height = '100%';
      host.appendChild(mountNode);

      const savedStart = progressRef.current?.watchedSec || 0;
      const savedDur = progressRef.current?.durationSec || 0;
      const resumeStartSec =
        savedStart > 5 && (savedDur <= 0 || savedStart < savedDur - 8) ? Math.floor(savedStart) : 0;

      const playerVars: Record<string, string | number> = {
        autoplay: isPlaylist ? 0 : 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        enablejsapi: 1,
        ...(resumeStartSec > 0 ? { start: resumeStartSec } : {}),
      };
      // Omit `origin` on localhost/Capacitor so Android WebView never rejects postMessage
      if (
        typeof window !== 'undefined' &&
        window.location?.origin?.startsWith('https://') &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1'
      ) {
        playerVars.origin = window.location.origin;
      }
      if (isPlaylist) {
        playerVars.listType = 'playlist';
        playerVars.list = lesson.videoId.slice(5);
      }

      try {
        playerRef.current = new window.YT.Player(mountNode, {
          host: 'https://www.youtube.com',
          videoId: isPlaylist ? undefined : lesson.videoId,
          width: '100%',
          height: '100%',
          playerVars,
          events: {
            onReady: (e) => {
              playerReadyRef.current = true;
              const dur = e.target.getDuration?.() || 0;
              const cur = e.target.getCurrentTime?.() || resumeStartSec || 0;
              lastObservedTimeRef.current = cur;
              lastAdvanceAtRef.current = Date.now();
              if (dur > 0) {
                const pct = Math.min(100, Math.round((cur / dur) * 100));
                onVideoProgressRef.current?.(lessonRef.current, cur, dur, pct >= 90);
              }
            },
            onStateChange: (e) => {
              handlePlayerStateTransition(e.data);
            },
            onError: () => {
              pauseForBufferingOrStall();
            },
          },
        });

        // 500ms poller: tracks real watch progress + detects playback stalls (>1.5s without advancing)
        pollId = setInterval(() => {
          try {
            const p = playerRef.current;
            if (!p) return;
            const now = Date.now();
            const st = p.getPlayerState?.();
            if (typeof st === 'number' && st !== lastPlayerStateRef.current) {
              handlePlayerStateTransition(st);
            }
            const dur = p.getDuration?.() || 0;
            const cur = p.getCurrentTime?.() || 0;

            if (st === 1) {
              if (cur > lastObservedTimeRef.current + 0.08) {
                lastObservedTimeRef.current = cur;
                lastAdvanceAtRef.current = now;
                // Playback genuinely advancing again -> recover from stall/buffering automatically
                if (bufferingPausedRef.current && !manualPauseRef.current) {
                  resumeFromPlayback();
                }
              } else if (lastAdvanceAtRef.current > 0 && now - lastAdvanceAtRef.current > 1500) {
                // YouTube reports PLAYING but currentTime has not advanced for >1.5s (stalled on slow/dropped network)
                if (!bufferingPausedRef.current) {
                  pauseForBufferingOrStall();
                }
              }
            }

            if (dur > 0 && Math.floor(cur) !== lastReportedSec) {
              lastReportedSec = Math.floor(cur);
              const pct = Math.min(100, Math.round((cur / dur) * 100));
              onVideoProgressRef.current?.(lessonRef.current, cur, dur, pct >= 90 || st === 0);
            }
          } catch {
            // ignore
          }
        }, 500);
      } catch {
        setApiFailed(true);
      }
    });

    return () => {
      cancelled = true;
      playerReadyRef.current = false;
      window.removeEventListener('offline', handleOffline);
      if (pollId) clearInterval(pollId);
      try {
        playerRef.current?.pauseVideo?.();
        playerRef.current?.destroy?.();
      } catch {
        // ignore
      }
      playerRef.current = null;
    };
  }, [activated, apiFailed, isPlaylist, lesson.videoId]);

  const stopHoldExit = () => {
    if (holdTimerRef.current) {
      clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldPct(0);
  };

  useEffect(() => {
    return () => stopHoldExit();
  }, []);

  const performClose = () => {
    stopHoldExit();
    try {
      playerRef.current?.pauseVideo?.();
      playerRef.current?.destroy?.();
    } catch {
      // ignore
    }
    onClose();
  };

  const handleCloseTap = () => {
    if (isCompleted) {
      performClose();
      return;
    }
    setShowHoldGuard(true);
    onWarnUnfinishedExit?.(lesson, watchPct);
  };

  const startHoldExit = () => {
    stopHoldExit();
    holdStartRef.current = Date.now();
    holdTimerRef.current = setInterval(() => {
      const elapsed = Date.now() - holdStartRef.current;
      const pct = Math.min(100, Math.round((elapsed / HOLD_EXIT_MS) * 100));
      setHoldPct(pct);
      if (elapsed >= HOLD_EXIT_MS) {
        performClose();
      }
    }, 50);
  };

  const handleFacadePlay = () => {
    manualPauseRef.current = false;
    bufferingPausedRef.current = true;
    setIsBuffering(true);
    setActivated(true);
  };

  const fallbackSrc = isPlaylist
    ? `https://www.youtube.com/embed/videoseries?list=${lesson.videoId.slice(5)}&rel=0&playsinline=1&autoplay=1`
    : `https://www.youtube.com/embed/${lesson.videoId}?rel=0&modestbranding=1&playsinline=1&autoplay=1`;

  const thumbUrl = !isPlaylist ? `https://i.ytimg.com/vi/${lesson.videoId}/hqdefault.jpg` : '';

  return (
    <div
      id="yt-mini-player"
      className="mt-2.5 rounded-2xl overflow-hidden"
      style={{
        background: 'var(--surface)',
        border: `1px solid ${timerRunning ? 'var(--a1)' : 'var(--line-strong)'}`,
        boxShadow: timerRunning ? '0 0 24px var(--halo)' : '0 8px 24px rgba(0,0,0,0.32)',
      }}
    >
      <div
        className="flex items-center justify-between gap-2 px-3 py-2"
        style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--line)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded-lg grid place-items-center text-[10px] shrink-0"
            style={{
              background: 'var(--soft)',
              color: 'var(--a2)',
              border: `1px solid ${timerRunning ? 'var(--a1)' : 'var(--line-strong)'}`,
            }}
          >
            ▶
          </span>
          <div className="min-w-0">
            <div className="text-[12px] font-bold truncate" style={{ color: 'var(--ink)' }}>
              {lesson.title}
            </div>
            <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
              {lesson.channel} · {labels.miniPlayerTitle}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onToggleViewMode && modeToggleLabel && (
            <button
              type="button"
              id="toggle-video-dial-btn"
              onClick={onToggleViewMode}
              className="press h-7 px-2 rounded-lg text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
              style={{ background: 'var(--soft)', border: '1px solid var(--a1)', color: 'var(--a2)' }}
            >
              {modeToggleLabel}
            </button>
          )}
          <a
            href={lesson.url}
            target="_blank"
            rel="noopener noreferrer"
            className="press h-7 px-2 rounded-lg text-[10.5px] font-semibold inline-flex items-center no-underline"
            style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--muted)' }}
            title={labels.openYt}
          >
            ↗
          </a>
          <button
            type="button"
            id="yt-close-btn"
            onClick={handleCloseTap}
            aria-label="Close mini-player"
            className="press w-7 h-7 rounded-lg text-xs cursor-pointer"
            style={{
              background: showHoldGuard ? 'var(--alert-bg)' : 'var(--bg)',
              border: `1px solid ${showHoldGuard ? 'var(--alert-border)' : 'var(--line)'}`,
              color: showHoldGuard ? 'var(--alert-ink)' : 'var(--muted)',
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Unfinished Video Hold-for-3-Seconds Exit Guard (100% theme-coordinated) */}
      {showHoldGuard && !isCompleted && (
        <div
          id="yt-unfinished-exit-guard"
          className="px-3 py-2 flex items-center justify-between gap-2"
          style={{ background: 'var(--alert-bg)', borderBottom: '1px solid var(--alert-border)' }}
        >
          <div className="text-[10.5px] font-semibold leading-snug min-w-0" style={{ color: 'var(--alert-ink)' }}>
            {lang === 'ar'
              ? `الفيديو لسه مخلصش (${watchPct}%)! اضغط مطوّلاً 3 ثواني للخروج`
              : `Video isn't finished yet (${watchPct}%)! Hold 3s to exit`}
          </div>
          <button
            type="button"
            id="yt-hold-exit-btn"
            onPointerDown={startHoldExit}
            onPointerUp={stopHoldExit}
            onPointerLeave={stopHoldExit}
            onPointerCancel={stopHoldExit}
            className="relative overflow-hidden h-7 px-2.5 rounded-lg text-[10.5px] font-bold shrink-0 cursor-pointer select-none"
            style={{
              background: 'var(--bg)',
              border: '1px solid var(--alert-border)',
              color: 'var(--alert-ink)',
              touchAction: 'none',
            }}
          >
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 pointer-events-none"
              style={{
                width: `${holdPct}%`,
                background: 'var(--soft)',
                transition: 'width 50ms linear',
              }}
            />
            <span className="relative z-10">
              {holdPct > 0
                ? `${Math.ceil(((100 - holdPct) / 100) * 3)}s…`
                : lang === 'ar'
                  ? 'اضغط مطوّلاً 3ث'
                  : 'Hold 3s to Exit'}
            </span>
          </button>
        </div>
      )}

      {/* Video surface stays visible in BOTH Video-First and compact Clock Dial modes */}
      <div className={`relative w-full bg-black ${compact && !prominent ? 'h-[168px]' : 'aspect-video'}`}>
        {!activated ? (
          <button
            type="button"
            id="yt-play-facade-btn"
            onClick={handleFacadePlay}
            className="group relative w-full h-full p-0 border-0 bg-black cursor-pointer block overflow-hidden"
            aria-label={`Play ${lesson.title}`}
          >
            {thumbUrl && (
              <img
                src={thumbUrl}
                alt={lesson.title}
                className="w-full h-full object-cover opacity-85 group-hover:opacity-95 transition-opacity"
              />
            )}
            <div
              className="absolute inset-0 flex flex-col items-center justify-center gap-2"
              style={{ background: 'linear-gradient(180deg, rgba(10,10,12,0.18) 0%, rgba(10,10,12,0.62) 100%)' }}
            >
              <span
                className="w-14 h-14 rounded-full grid place-items-center text-xl shadow-lg"
                style={{
                  background: 'linear-gradient(135deg, var(--a1), var(--a2))',
                  color: 'var(--on-a1)',
                  boxShadow: '0 0 28px var(--halo)',
                }}
              >
                ▶
              </span>
              <span
                className="px-3 py-1 rounded-full text-[11px] font-bold"
                style={{ background: 'rgba(10,10,12,0.78)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.18)' }}
              >
                {lang === 'ar' ? '▶ شغّل الفيديو وابدأ التركيز' : '▶ Play & Auto-Start Focus'}
              </span>
            </div>
          </button>
        ) : apiFailed ? (
          <iframe
            className="absolute inset-0 w-full h-full border-0"
            src={fallbackSrc}
            title={lesson.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          />
        ) : (
          <div ref={hostElRef} className="absolute inset-0 w-full h-full" />
        )}
      </div>

      {/* Subtle Theme-Coordinated Buffering / Slow-Network Status Bar */}
      {isBuffering && activated && (
        <div
          id="yt-buffering-banner"
          className="px-3 py-1.5 flex items-center justify-between gap-2 text-[10.5px] font-semibold"
          style={{
            background: 'var(--alert-bg)',
            borderTop: '1px solid var(--alert-border)',
            color: 'var(--alert-ink)',
          }}
        >
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ background: 'var(--a1)', animation: 'dotBlink 1s infinite' }}
            />
            <span>
              {lang === 'ar'
                ? 'جارٍ التحميل — تم إيقاف المؤقت مؤقتًا'
                : 'Buffering — timer paused'}
            </span>
          </span>
        </div>
      )}

      {/* Live Video Watch Progress Strip */}
      <div
        id="yt-watch-progress-strip"
        className="px-3 py-1.5 flex items-center gap-2.5"
        style={{ background: 'var(--surface-2)', borderTop: '1px solid var(--line)' }}
      >
        <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg)' }}>
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${watchPct}%`,
              background: 'linear-gradient(90deg, var(--a1), var(--a2))',
            }}
          />
        </div>
        <span
          dir="ltr"
          className="font-sans tabular-nums text-[10px] font-semibold shrink-0"
          style={{ color: isCompleted ? 'var(--a2)' : 'var(--muted)' }}
        >
          {progress && progress.durationSec > 0
            ? `${fmtVideoTime(progress.watchedSec)} / ${fmtVideoTime(progress.durationSec)} (${watchPct}%)`
            : `${watchPct}%`}
          {isCompleted ? ' ✓' : ''}
        </span>
      </div>
    </div>
  );
}
