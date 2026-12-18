'use client';

import React, { useEffect, useRef, useState } from 'react';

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
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        PLAYING: number;
        PAUSED: number;
        ENDED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  playVideo?: () => void;
  pauseVideo?: () => void;
  getPlayerState?: () => number;
  destroy?: () => void;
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

    // Safety fallback if YT already finished loading before callback attached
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

export function YouTubeMiniPlayer({
  lesson,
  prominent = false,
  compact = false,
  timerRunning = false,
  labels,
  modeToggleLabel,
  onToggleViewMode,
  onVideoPlay,
  onClose,
}: {
  lesson: MiniPlayerLesson;
  prominent?: boolean;
  compact?: boolean;
  timerRunning?: boolean;
  labels: {
    miniPlayerTitle: string;
    collapsePlayer: string;
    expandPlayer: string;
    openYt: string;
  };
  modeToggleLabel?: string;
  onToggleViewMode?: () => void;
  onVideoPlay?: (lesson: MiniPlayerLesson) => void;
  onClose: () => void;
}) {
  const isPlaylist = lesson.videoId.startsWith('list:');
  const [activated, setActivated] = useState(isPlaylist);
  const [apiFailed, setApiFailed] = useState(false);
  const hostElRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const lastPlayerStateRef = useRef<number>(-1);
  const onVideoPlayRef = useRef(onVideoPlay);
  onVideoPlayRef.current = onVideoPlay;
  const lessonRef = useRef(lesson);
  lessonRef.current = lesson;

  // Reset facade when switching to a different lesson video
  useEffect(() => {
    setActivated(lesson.videoId.startsWith('list:'));
    setApiFailed(false);
    lastPlayerStateRef.current = -1;
  }, [lesson.videoId]);

  // Mount official YouTube IFrame Player API (`YT.Player`) once activated
  useEffect(() => {
    if (!activated || apiFailed) return;
    let cancelled = false;
    let pollId: ReturnType<typeof setInterval> | null = null;

    loadYouTubeIframeAPI().then(() => {
      if (cancelled) return;
      const host = hostElRef.current;
      if (!host) return;
      if (!window.YT || typeof window.YT.Player !== 'function') {
        setApiFailed(true);
        return;
      }

      // Create a fresh mount node inside host so React never conflicts with YT replacing the element
      host.innerHTML = '';
      const mountNode = document.createElement('div');
      mountNode.style.width = '100%';
      mountNode.style.height = '100%';
      host.appendChild(mountNode);

      const playerVars: Record<string, string | number> = {
        autoplay: isPlaylist ? 0 : 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        enablejsapi: 1,
      };
      // Only pass `origin` on real remote HTTPS hosts; omit on Capacitor `https://localhost` / `capacitor://`
      // so Android WebView never rejects YouTube postMessage events due to origin mismatch.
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
            onStateChange: (e) => {
              const prev = lastPlayerStateRef.current;
              lastPlayerStateRef.current = e.data;
              // YT.PlayerState.PLAYING === 1
              if (e.data === 1 && prev !== 1) {
                onVideoPlayRef.current?.(lessonRef.current);
              }
            },
          },
        });

        // Backup state-transition watcher for Android WebView in case onStateChange is throttled
        pollId = setInterval(() => {
          try {
            const st = playerRef.current?.getPlayerState?.();
            if (typeof st === 'number') {
              const prev = lastPlayerStateRef.current;
              lastPlayerStateRef.current = st;
              if (st === 1 && prev !== 1) {
                onVideoPlayRef.current?.(lessonRef.current);
              }
            }
          } catch {
            // ignore
          }
        }, 1000);
      } catch {
        setApiFailed(true);
      }
    });

    return () => {
      cancelled = true;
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

  const handleFacadePlay = () => {
    // 1. Immediately start/resume the Focus timer on the user's Play tap (100% reliable on Web + Android WebView)
    onVideoPlayRef.current?.(lessonRef.current);
    // 2. Mount YT.Player with autoplay=1 inside the user gesture
    setActivated(true);
  };

  const fallbackSrc = isPlaylist
    ? `https://www.youtube-nocookie.com/embed/videoseries?list=${lesson.videoId.slice(5)}&rel=0&playsinline=1&autoplay=1`
    : `https://www.youtube-nocookie.com/embed/${lesson.videoId}?rel=0&modestbranding=1&playsinline=1&autoplay=1`;

  const thumbUrl = !isPlaylist ? `https://i.ytimg.com/vi/${lesson.videoId}/hqdefault.jpg` : '';

  // NOTE: Intentionally avoid `backdrop-filter` and CSS `transform` on this wrapper
  // so Android WebView NEVER drops the hardware-accelerated video surface.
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
              background: timerRunning ? 'var(--soft)' : 'rgba(244,63,94,0.20)',
              color: timerRunning ? 'var(--a2)' : '#FDA4AF',
              border: timerRunning ? '1px solid var(--a1)' : 'none',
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
            onClick={() => {
              try {
                playerRef.current?.pauseVideo?.();
                playerRef.current?.destroy?.();
              } catch {
                // ignore
              }
              onClose();
            }}
            aria-label="Close mini-player"
            className="press w-7 h-7 rounded-lg text-xs cursor-pointer"
            style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--muted)' }}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Video surface stays visible in BOTH Video-First and compact Clock Dial modes (never hidden while playing) */}
      <div
        className={`relative w-full bg-black ${compact && !prominent ? 'h-[168px]' : 'aspect-video'}`}
      >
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
                ▶ Play &amp; Auto-Start Focus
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
    </div>
  );
}
