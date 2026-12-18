'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface MiniPlayerLesson {
  videoId: string;
  title: string;
  channel: string;
  url: string;
}

export function YouTubeMiniPlayer({
  lesson,
  prominent = false,
  timerRunning = false,
  labels,
  onVideoPlay,
  onClose,
}: {
  lesson: MiniPlayerLesson;
  prominent?: boolean;
  timerRunning?: boolean;
  labels: {
    miniPlayerTitle: string;
    collapsePlayer: string;
    expandPlayer: string;
    openYt: string;
  };
  onVideoPlay?: (lesson: MiniPlayerLesson) => void;
  onClose: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onVideoPlayRef = useRef(onVideoPlay);
  onVideoPlayRef.current = onVideoPlay;
  const lessonRef = useRef(lesson);
  lessonRef.current = lesson;

  // Reset collapse state whenever a new lesson video is loaded
  useEffect(() => {
    setCollapsed(false);
  }, [lesson.videoId]);

  const originParam =
    typeof window !== 'undefined' && window.location?.origin && window.location.origin.startsWith('http')
      ? `&origin=${encodeURIComponent(window.location.origin)}`
      : '';

  const embedSrc = lesson.videoId.startsWith('list:')
    ? `https://www.youtube-nocookie.com/embed/videoseries?list=${lesson.videoId.slice(5)}&rel=0&enablejsapi=1&playsinline=1${originParam}`
    : `https://www.youtube-nocookie.com/embed/${lesson.videoId}?rel=0&modestbranding=1&enablejsapi=1&playsinline=1${originParam}`;

  // Listen for YouTube IFrame API playerState === 1 (PLAYING) postMessages
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (
        typeof event.origin === 'string' &&
        !event.origin.includes('youtube.com') &&
        !event.origin.includes('youtube-nocookie.com')
      ) {
        return;
      }
      let payload: any = event.data;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }
      if (!payload || typeof payload !== 'object') return;

      const isPlaying =
        (payload.event === 'onStateChange' && payload.info === 1) ||
        (payload.event === 'infoDelivery' && payload.info && payload.info.playerState === 1);

      if (isPlaying) {
        onVideoPlayRef.current?.(lessonRef.current);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const registerYouTubeListeners = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(JSON.stringify({ event: 'listening' }), '*');
      win.postMessage(
        JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }),
        '*'
      );
    } catch {
      // Ignore cross-origin postMessage errors
    }
  };

  return (
    <div
      id="yt-mini-player"
      className={`card-panel anim-up mt-2.5 rounded-2xl overflow-hidden ${prominent ? 'shadow-xl' : ''}`}
      style={{
        borderColor: timerRunning ? 'var(--a1)' : 'var(--line-strong)',
        boxShadow: timerRunning ? '0 0 28px var(--halo)' : '0 10px 28px rgba(0,0,0,0.35)',
      }}
    >
      <div
        className="flex items-center justify-between gap-2 px-3 py-2"
        style={{ background: 'var(--surface-2)', borderBottom: collapsed ? 'none' : '1px solid var(--line)' }}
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
          {!prominent && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="press h-7 px-2 rounded-lg text-[10.5px] font-semibold cursor-pointer"
              style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--muted)' }}
            >
              {collapsed ? labels.expandPlayer : labels.collapsePlayer}
            </button>
          )}
          <a
            href={lesson.url}
            target="_blank"
            rel="noopener noreferrer"
            className="press h-7 px-2 rounded-lg text-[10.5px] font-semibold inline-flex items-center no-underline"
            style={{ background: 'var(--soft)', border: '1px solid var(--line-strong)', color: 'var(--a2)' }}
            title={labels.openYt}
          >
            ↗
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mini-player"
            className="press w-7 h-7 rounded-lg text-xs cursor-pointer"
            style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--muted)' }}
          >
            ✕
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="relative w-full aspect-video bg-black">
          <iframe
            ref={iframeRef}
            onLoad={registerYouTubeListeners}
            className="absolute inset-0 w-full h-full border-0"
            src={embedSrc}
            title={lesson.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}
    </div>
  );
}
