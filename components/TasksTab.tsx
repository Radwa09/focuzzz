'use client';

import React, { useState } from 'react';
import { ALL_LESSONS, extractYouTubeId } from '@/data/courses';
import { TAGS, TXT } from '@/data/i18n';
import { CommunityCourse, LangKey, LiveSkill, TaskItem, TaskTagKey, VideoWatchProgress } from '@/types/focuzzz';
import { StandaloneCatMascot } from './MascotAndAvatars';
import { isValidYouTubeUrl } from '@/lib/validation';
import { MiniPlayerLesson, fmtVideoTime } from './YouTubeMiniPlayer';

export function TasksTab({
  lang,
  isGuest,
  tasks,
  courses,
  skills,
  activeTaskId,
  videoProgressMap,
  onSignInNow,
  onToggleDone,
  onVideoLockedHint,
  onDeleteTask,
  onSaveTask,
  onStartTask,
  onWatchLesson,
}: {
  lang: LangKey;
  isGuest: boolean;
  tasks: TaskItem[];
  courses: CommunityCourse[];
  skills: LiveSkill[];
  activeTaskId: string | null;
  videoProgressMap: Record<string, VideoWatchProgress>;
  onSignInNow: () => void;
  onToggleDone: (id: string) => void;
  onVideoLockedHint: (percent: number) => void;
  onDeleteTask: (id: string) => void;
  onSaveTask: (task: TaskItem) => void;
  onStartTask: (task: TaskItem) => void;
  onWatchLesson: (lesson: MiniPlayerLesson) => void;
}) {
  const L = TXT[lang];
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftTag, setDraftTag] = useState<TaskTagKey>('study');
  const [draftMin, setDraftMin] = useState(25);
  const [draftSkill, setDraftSkill] = useState('');
  const [draftLessonId, setDraftLessonId] = useState('');
  const [draftYtUrl, setDraftYtUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const doneCount = tasks.filter((t) => t.done).length;

  const resolveLesson = (t: TaskItem): MiniPlayerLesson | null => {
    if (t.lessonId) {
      const builtIn = ALL_LESSONS.find((l) => l.id === t.lessonId);
      if (builtIn) {
        return {
          videoId: builtIn.videoId,
          title: builtIn.title[lang],
          channel: builtIn.channel,
          url: builtIn.url,
        };
      }
      const cc = courses.find((c) => c.id === t.lessonId);
      if (cc) {
        return {
          videoId: cc.videoId,
          title: cc.title,
          channel: cc.author,
          url: cc.url,
        };
      }
    }
    if (t.ytUrl?.trim()) {
      return {
        videoId: extractYouTubeId(t.ytUrl),
        title: L.customYt,
        channel: 'YouTube',
        url: t.ytUrl.trim(),
      };
    }
    return null;
  };

  const openEdit = (t: TaskItem) => {
    setEditingId(t.id);
    setDraftTitle(t.title);
    setDraftTag(t.tag);
    setDraftMin(t.min);
    setDraftSkill(t.skill || '');
    setDraftLessonId(t.lessonId || '');
    setDraftYtUrl(t.ytUrl || '');
    setFormError(null);
  };

  const handleAddNew = () => {
    const nid = crypto.randomUUID();
    setEditingId(nid);
    setDraftTitle('');
    setDraftTag('study');
    setDraftMin(25);
    setDraftSkill('');
    setDraftLessonId('');
    setDraftYtUrl('');
    setFormError(null);
  };

  const commitEdit = () => {
    if (!editingId) return;
    if (!draftTitle.trim()) {
      setFormError(L.errTitleEmpty);
      return;
    }
    const ytRaw = draftYtUrl.trim();
    if (ytRaw && !isValidYouTubeUrl(ytRaw)) {
      setFormError(L.errInvalidYt);
      return;
    }
    if (draftLessonId && tasks.some((t) => t.id !== editingId && !t.done && t.lessonId === draftLessonId)) {
      setFormError(L.errDuplicateLesson);
      return;
    }
    setFormError(null);
    const existing = tasks.find((t) => t.id === editingId);
    onSaveTask({
      id: editingId,
      title: draftTitle.trim(),
      tag: draftTag,
      min: Math.max(5, Math.min(240, draftMin || 25)),
      done: existing ? existing.done : false,
      skill: draftSkill || undefined,
      lessonId: draftLessonId || undefined,
      ytUrl: draftYtUrl.trim() || undefined,
    });
    setEditingId(null);
  };

  const renderEditCard = () => (
    <div className="card-panel p-3.5 rounded-2xl flex flex-col gap-2.5" style={{ borderColor: 'var(--a1)' }}>
      <input
        type="text"
        autoFocus
        maxLength={160}
        aria-label={L.fTitle}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) commitEdit(); }}
        value={draftTitle}
        onChange={(e) => setDraftTitle(e.target.value)}
        placeholder={L.fTitle}
        className="h-10 rounded-xl px-3 text-sm font-medium"
        style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
      />
      <div className="flex items-center gap-1.5">
        {TAGS.map((g) => (
          <button
            key={g.k}
            type="button"
            onClick={() => setDraftTag(g.k)}
            className="press flex-1 h-8 rounded-xl text-[11px] font-semibold cursor-pointer"
            style={{
              background: draftTag === g.k ? 'var(--soft)' : 'var(--bg)',
              border: `1px solid ${draftTag === g.k ? 'var(--a1)' : 'var(--line)'}`,
              color: draftTag === g.k ? 'var(--ink)' : 'var(--muted)',
            }}
          >
            {g[lang]}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input
          aria-label={L.fMin} inputMode="numeric" type="number"
          min={5}
          max={240}
          value={draftMin || ''}
          onChange={(e) => setDraftMin(Number(e.target.value))}
          placeholder={L.fMin}
          className="h-9 rounded-xl px-3 text-xs"
          style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
        />
        <select
          value={draftSkill}
          onChange={(e) => setDraftSkill(e.target.value)}
          className="h-9 rounded-xl px-2.5 text-xs"
          style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
        >
          <option value="">{L.noSkill}</option>
          {skills.map((s) => (
            <option key={s.id} value={s.title}>
              {s.title}
            </option>
          ))}
        </select>
      </div>
      <select
        value={draftLessonId}
        onChange={(e) => setDraftLessonId(e.target.value)}
        className="h-9 rounded-xl px-2.5 text-xs"
        style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
      >
        <option value="">{L.ytNone}</option>
        {ALL_LESSONS.map((ls) => (
          <option key={ls.id} value={ls.id}>
            🎬 {ls.title[lang]} ({ls.duration})
          </option>
        ))}
        {courses.map((cc) => (
          <option key={cc.id} value={cc.id}>
            🌐 {cc.title}
          </option>
        ))}
      </select>
      <input
        type="url"
        dir="ltr" aria-label={L.fYtUrl} value={draftYtUrl}
        onChange={(e) => setDraftYtUrl(e.target.value)}
        placeholder={L.fYtUrl}
        className="h-9 rounded-xl px-3 text-xs"
        style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
      />
      {formError && (
        <div className="text-[11.5px] font-medium px-3 py-2 rounded-xl" style={{ background: 'rgba(244,63,94,0.14)', color: '#FDA4AF' }}>
          {formError}
        </div>
      )}
      <div className="flex items-center gap-2 pt-1">
        <button type="button" onClick={commitEdit} className="primary-btn flex-1 h-9 rounded-xl text-xs font-bold cursor-pointer">
          {L.save}
        </button>
        <button
          type="button"
          onClick={() => setEditingId(null)}
          className="card-panel press h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
          style={{ color: 'var(--muted)' }}
        >
          {L.cancel}
        </button>
      </div>
    </div>
  );

  const isEditingNew = editingId !== null && !tasks.some((t) => t.id === editingId);

  return (
    <div>
      <div className="flex items-center justify-between gap-2 pb-3" style={{ borderBottom: '1px solid var(--line)' }}>
        <span className="font-mono-ed text-[10.5px] uppercase" style={{ color: 'var(--muted)' }}>
          {L.tasksScreen}
        </span>
        <div className="flex items-center gap-2">
          <span className="font-sans tabular-nums text-xs font-bold" style={{ color: 'var(--a2)' }}>
            {doneCount}/{tasks.length}
          </span>
          {isGuest && (
            <button
              type="button"
              onClick={onSignInNow}
              className="primary-btn h-7 px-3 rounded-full text-[11px] font-bold cursor-pointer"
            >
              {L.signInNow}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 mt-3.5">
        <h1 className="font-ed text-[25px] font-semibold leading-tight m-0">{L.tasks}</h1>
        <button
          type="button"
          onClick={handleAddNew}
          className="primary-btn h-9 px-3.5 rounded-full text-xs font-bold cursor-pointer"
        >
          + {L.add}
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-2.5">
        {isEditingNew && renderEditCard()}

        {tasks.length === 0 && !isEditingNew && (
          <div className="card-panel p-6 rounded-3xl text-center mt-2">
            <StandaloneCatMascot mode="sleep" compact />
            <div className="text-sm font-bold mt-2">{L.emptyTasksTitle}</div>
            <p className="text-xs mt-1 mb-0" style={{ color: 'var(--muted)' }}>
              {L.emptyTasksSub}
            </p>
            <button
              type="button"
              onClick={handleAddNew}
              className="primary-btn mt-4 h-9 px-4 rounded-full text-xs font-bold cursor-pointer"
            >
              + {L.add}
            </button>
          </div>
        )}

        {tasks.map((t) => {
          if (editingId === t.id) return <React.Fragment key={t.id}>{renderEditCard()}</React.Fragment>;
          const tg = TAGS.find((g) => g.k === t.tag) || TAGS[0];
          const resolved = resolveLesson(t);
          const lesson = resolved && resolved.videoId ? resolved : null;
          const vProg = lesson ? videoProgressMap[lesson.videoId] : undefined;
          const watchedSec = vProg?.watchedSec ?? t.watchedSec ?? 0;
          const durationSec = vProg?.durationSec ?? t.durationSec ?? 0;
          const watchPct =
            vProg?.percent ??
            (durationSec > 0 ? Math.min(100, Math.round((watchedSec / durationSec) * 100)) : 0);
          const videoDone = Boolean(vProg?.completed || t.videoCompleted || watchPct >= 90);
          const isLockedByVideo = Boolean(lesson && !t.done && !videoDone);
          const isActive = activeTaskId === t.id;
          return (
            <article
              key={t.id}
              className="card-panel p-3.5 rounded-2xl"
              style={{ borderColor: isActive ? 'var(--a1)' : 'var(--line)', opacity: t.done ? 0.66 : 1 }}
            >
              <div className="flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isLockedByVideo) {
                      onVideoLockedHint(watchPct);
                      return;
                    }
                    onToggleDone(t.id);
                  }}
                  aria-label={isLockedByVideo ? (lang === 'ar' ? 'أكمل الفيديو أولاً' : 'Finish video to complete') : (lang === 'ar' ? 'تغيير حالة المهمة' : 'Toggle done')}
                  aria-pressed={t.done}
                  aria-disabled={isLockedByVideo}
                  className="press task-toggle mt-0.5 w-6 h-6 rounded-full shrink-0 grid place-items-center text-[10px] font-bold cursor-pointer"
                  style={{
                    background: t.done ? 'var(--a1)' : isLockedByVideo ? 'var(--surface-2)' : 'transparent',
                    border: `1.5px solid ${t.done ? 'var(--a1)' : isLockedByVideo ? 'var(--line)' : 'var(--line-strong)'}`,
                    color: t.done ? 'var(--on-a1)' : 'var(--muted)',
                    opacity: isLockedByVideo ? 0.72 : 1,
                  }}
                >
                  {t.done ? '✓' : isLockedByVideo ? '🔒' : ''}
                </button>
                <div className="flex-1 min-w-0">
                  <div className={`break-words text-[14px] font-semibold leading-snug ${t.done ? 'line-through' : ''}`}>{t.title}</div>
                  <div className="flex items-center flex-wrap gap-1.5 mt-1.5">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold" style={{ background: 'var(--surface-2)', color: tg.col }}>
                      {tg[lang]}
                    </span>
                    <span className="font-mono-ed text-[10.5px]" style={{ color: 'var(--muted)' }}>
                      {t.min} {L.min}
                    </span>
                    {t.skill && (
                      <span className="px-2 py-0.5 rounded-md text-[10px]" style={{ background: 'var(--soft)', color: 'var(--a2)' }}>
                        ✦ {t.skill}
                      </span>
                    )}
                  </div>
                </div>
                {!t.done && (
                  <button
                    type="button"
                    onClick={() => onStartTask(t)}
                    className="primary-btn h-8 px-3 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    ▶ {L.startTask}
                  </button>
                )}
              </div>

              {lesson && (
                <div className="mt-2.5 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => onWatchLesson(lesson)}
                    className="press w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-start cursor-pointer"
                    style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-md grid place-items-center text-[9px] shrink-0" style={{ background: 'rgba(244,63,94,0.20)', color: '#FDA4AF' }}>
                        ▶
                      </span>
                      <span className="text-[11px] font-medium truncate" style={{ color: 'var(--ink)' }}>
                        {lesson.title}
                      </span>
                    </span>
                    <span className="text-[10px] font-bold shrink-0" style={{ color: 'var(--a2)' }}>
                      {L.watchLesson}
                    </span>
                  </button>

                  {/* Video Watch Progress Bar + Completion Lock Hint */}
                  <div className="px-2.5 py-1.5 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                    <div className="flex items-center justify-between gap-2 text-[10px] font-semibold">
                      <span style={{ color: isLockedByVideo ? 'var(--muted)' : 'var(--a2)' }}>
                        {isLockedByVideo
                          ? lang === 'ar'
                            ? `🔒 أكمل الفيديو لإنهاء المهمة (${watchPct}%)`
                            : `🔒 Finish video to complete (${watchPct}%)`
                          : lang === 'ar'
                            ? '✓ اكتمل الفيديو — جاهز للإنهاء'
                            : '✓ Video completed — ready to finish'}
                      </span>
                      <span dir="ltr" className="font-sans tabular-nums shrink-0" style={{ color: 'var(--a2)' }}>
                        {durationSec > 0
                          ? `${fmtVideoTime(watchedSec)} / ${fmtVideoTime(durationSec)} (${watchPct}%)`
                          : `${watchPct}%`}
                      </span>
                    </div>
                    <div className="mt-1.5 w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg)' }}>
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${watchPct}%`,
                          background: 'linear-gradient(90deg, var(--a1), var(--a2))',
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 mt-2.5 pt-2" style={{ borderTop: '1px solid var(--line)' }}>
                <button
                  type="button"
                  onClick={() => openEdit(t)}
                  className="bg-transparent min-h-10 px-2 border-0 text-xs font-semibold cursor-pointer"
                  style={{ color: 'var(--muted)' }}
                >
                  {L.edit}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteTask(t.id)}
                  className="bg-transparent min-h-10 px-2 border-0 text-xs font-semibold cursor-pointer"
                  style={{ color: '#FDA4AF' }}
                >
                  {L.del}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
