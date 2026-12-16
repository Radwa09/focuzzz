'use client';

import React, { useState } from 'react';

export interface MiniPlayerLesson {
  videoId: string;
  title: string;
  channel: string;
  url: string;
}

export function YouTubeMiniPlayer({
  lesson,
  labels,
  onClose,
}: {
  lesson: MiniPlayerLesson;
  labels: {
    miniPlayerTitle: string;
    collapsePlayer: string;
    expandPlayer: string;
    openYt: string;
  };
  onClose: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const embedSrc = lesson.videoId.startsWith('list:')
    ? `https://www.youtube-nocookie.com/embed/videoseries?list=${lesson.videoId.slice(5)}&rel=0`
    : `https://www.youtube-nocookie.com/embed/${lesson.videoId}?rel=0&modestbranding=1`;

  return (
    <div
      id="yt-mini-player"
      className="card-panel anim-up mt-3 rounded-2xl overflow-hidden"
      style={{ borderColor: 'var(--a1)', boxShadow: '0 0 26px var(--halo)' }}
    >
      <div
        className="flex items-center justify-between gap-2 px-3 py-2"
        style={{ background: 'var(--surface-2)', borderBottom: collapsed ? 'none' : '1px solid var(--line)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-5 h-5 rounded-md grid place-items-center text-[9px] shrink-0"
            style={{ background: 'rgba(244,63,94,0.22)', color: '#FDA4AF' }}
          >
            ▶
          </span>
          <div className="min-w-0">
            <div className="text-[11.5px] font-bold truncate" style={{ color: 'var(--ink)' }}>
              {lesson.title}
            </div>
            <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
              {lesson.channel} · {labels.miniPlayerTitle}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="press h-7 px-2 rounded-lg text-[10.5px] font-semibold cursor-pointer"
            style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--muted)' }}
          >
            {collapsed ? labels.expandPlayer : labels.collapsePlayer}
          </button>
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
