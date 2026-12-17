'use client';

import React, { useEffect, useState } from 'react';
import { STRUCTURED_COURSES, SUBJECTS } from '@/data/courses';
import { TXT } from '@/data/i18n';
import { loadStore, saveStore } from '@/lib/storage';
import { CommunityCourse, LangKey, YouTubeLesson } from '@/types/focuzzz';
import { StandaloneCatMascot } from './MascotAndAvatars';
import { MiniPlayerLesson } from './YouTubeMiniPlayer';

export function CoursesTab({
  lang,
  isGuest,
  communityCourses,
  onSignInNow,
  onOpenUpload,
  onToggleEnroll,
  onAddCourseToTasks,
  onAddLessonToTasks,
  onWatchLesson,
  onOpenWebsite,
}: {
  lang: LangKey;
  isGuest: boolean;
  communityCourses: CommunityCourse[];
  onSignInNow: () => void;
  onOpenUpload: () => void;
  onToggleEnroll: (id: string) => void;
  onAddCourseToTasks: (c: CommunityCourse) => void;
  onAddLessonToTasks: (ls: YouTubeLesson) => void;
  onWatchLesson: (lesson: MiniPlayerLesson) => void;
  onOpenWebsite: () => void;
}) {
  const L = TXT[lang];
  const ar = lang === 'ar';
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState<string>('all');
  const [doneLessons, setDoneLessons] = useState<string[]>([]);
  const q = search.trim().toLowerCase();

  useEffect(() => {
    setDoneLessons(loadStore<string[]>('completed_lessons', []));
  }, []);

  const toggleLessonDone = (lessonId: string) => {
    setDoneLessons((prev) => {
      const next = prev.includes(lessonId) ? prev.filter((id) => id !== lessonId) : [...prev, lessonId];
      saveStore('completed_lessons', next);
      return next;
    });
  };

  const filteredStructured = STRUCTURED_COURSES.filter((c) => {
    const matchSub = subject === 'all' || c.subjectKey === subject;
    const matchQ =
      !q ||
      c.title.ar.toLowerCase().includes(q) ||
      c.title.en.toLowerCase().includes(q) ||
      c.instructor.toLowerCase().includes(q) ||
      c.lessons.some((l) => l.title.ar.toLowerCase().includes(q) || l.title.en.toLowerCase().includes(q));
    return matchSub && matchQ;
  });

  const filteredCommunity = communityCourses.filter(
    (c) => !q || c.title.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q) || c.cat.toLowerCase().includes(q)
  );

  return (
    <div>
      <div className="flex items-center justify-between gap-2 pb-3" style={{ borderBottom: '1px solid var(--line)' }}>
        <span className="font-mono-ed text-[10.5px] uppercase" style={{ color: 'var(--muted)' }}>
          {L.coursesOnlyScreen}
        </span>
        <div className="flex items-center gap-1.5">
          {isGuest && (
            <button
              type="button"
              onClick={onSignInNow}
              className="primary-btn h-7 px-3 rounded-full text-[11px] font-bold cursor-pointer"
            >
              {L.signInNow}
            </button>
          )}
          <button
            type="button"
            id="upload-course-btn"
            onClick={onOpenUpload}
            className="card-panel press h-7 px-2.5 rounded-full text-[11px] font-bold cursor-pointer"
            style={{ color: 'var(--a2)', borderColor: 'var(--a1)' }}
          >
            {L.uploadCourseBtn}
          </button>
        </div>
      </div>

      <h1 className="font-ed text-[25px] font-semibold leading-tight mt-3 mb-0">{L.coursesOnlyTitle}</h1>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={L.searchPh}
        className="w-full h-10 rounded-xl px-3.5 text-xs mt-3"
        style={{ background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--ink)' }}
      />

      {/* Subject Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mt-3 pb-1">
        {SUBJECTS.map((s) => {
          const on = subject === s.key;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => setSubject(s.key)}
              className="press shrink-0 h-7 px-3 rounded-full text-[11px] font-semibold cursor-pointer"
              style={{
                background: on ? 'var(--soft)' : 'var(--surface)',
                border: `1px solid ${on ? 'var(--a1)' : 'var(--line)'}`,
                color: on ? 'var(--ink)' : 'var(--muted)',
              }}
            >
              {s[lang]}
            </button>
          );
        })}
      </div>

      {/* Individual Courses & Video Lessons */}
      <div className="mt-4">
        <div className="flex items-baseline justify-between mb-2">
          <h2 className="font-ed text-[19px] font-semibold m-0">{L.subjectsHeading}</h2>
          <span className="font-sans tabular-nums text-[11px] font-semibold" style={{ color: 'var(--a2)' }}>
            {filteredStructured.length}
          </span>
        </div>

        {filteredStructured.length === 0 && (
          <div className="card-panel p-5 rounded-2xl text-center">
            <div className="text-xs font-bold">{L.noResults}</div>
            <p className="text-[11px] mt-1 mb-0" style={{ color: 'var(--muted)' }}>
              {ar ? 'جرّبي كلمة بحث مختلفة أو غيّري التصنيف.' : 'Try a different search or category.'}
            </p>
          </div>
        )}
        <div className="flex flex-col gap-3">
          {filteredStructured.map((course) => (
            <article key={course.id} className="card-panel p-3.5 rounded-2xl">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold" style={{ background: 'var(--soft)', color: 'var(--a2)' }}>
                  {course.level[lang]}
                </span>
                <span className="font-sans tabular-nums text-[10px]" style={{ color: 'var(--muted)' }}>
                  {course.totalDuration}
                </span>
              </div>
              <h3 className="text-[14px] font-bold mt-1.5 mb-0">{course.title[lang]}</h3>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
                {course.instructor}
              </div>

              <div className="mt-3 flex flex-col gap-1.5">
                {course.lessons.map((ls) => {
                  const isDone = doneLessons.includes(ls.id);
                  return (
                  <div
                    key={ls.id}
                    className="p-2 rounded-xl flex items-center justify-between gap-2"
                    style={{ background: 'var(--bg)', border: `1px solid ${isDone ? 'var(--line-strong)' : 'var(--line)'}`, opacity: isDone ? 0.8 : 1 }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleLessonDone(ls.id)}
                      aria-label={isDone ? 'Mark lesson incomplete' : 'Mark lesson complete'}
                      className="press w-5 h-5 rounded-md grid place-items-center text-[10px] shrink-0 cursor-pointer"
                      style={{
                        background: isDone ? 'var(--a1)' : 'transparent',
                        border: `1.5px solid ${isDone ? 'var(--a1)' : 'var(--line-strong)'}`,
                        color: isDone ? 'var(--on-a1)' : 'transparent',
                      }}
                    >
                      ✓
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onWatchLesson({
                          videoId: ls.videoId,
                          title: ls.title[lang],
                          channel: ls.channel,
                          url: ls.url,
                        })
                      }
                      className="flex items-center gap-2 min-w-0 flex-1 text-start bg-transparent border-0 p-0 cursor-pointer"
                    >
                      <span
                        className="w-6 h-6 rounded-lg grid place-items-center text-[10px] shrink-0"
                        style={{ background: 'rgba(244,63,94,0.22)', color: '#FDA4AF' }}
                      >
                        ▶
                      </span>
                      <div className="min-w-0">
                        <div className={`text-[11.5px] font-semibold truncate ${isDone ? 'line-through' : ''}`} style={{ color: 'var(--ink)' }}>
                          {ls.title[lang]}
                        </div>
                        <div className="font-sans tabular-nums text-[10px]" style={{ color: 'var(--muted)' }}>
                          {ls.duration}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddLessonToTasks(ls)}
                      className="press h-7 px-2.5 rounded-lg text-[10.5px] font-bold shrink-0 cursor-pointer"
                      style={{ background: 'var(--soft)', border: '1px solid var(--line-strong)', color: 'var(--ink)' }}
                    >
                      {L.linkToTask}
                    </button>
                  </div>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Community / User-Uploaded Courses */}
      <div className="mt-6">
        <div className="flex items-baseline justify-between mb-2">
          <h2 className="font-ed text-[19px] font-semibold m-0">{L.communityCourses}</h2>
          <span className="font-sans tabular-nums text-[11px] font-semibold" style={{ color: 'var(--a2)' }}>
            {filteredCommunity.length}
          </span>
        </div>

        {filteredCommunity.length === 0 ? (
          <div className="card-panel p-5 rounded-2xl text-center">
            <StandaloneCatMascot mode="sleep" compact />
            <div className="text-xs font-bold mt-2">{q ? L.noResults : L.emptyCoursesTitle}</div>
            <p className="text-[11px] mt-1 mb-0" style={{ color: 'var(--muted)' }}>
              {q
                ? ar
                  ? 'مفيش كورسات مجتمع مطابقة لبحثك.'
                  : 'No community courses match your search.'
                : L.emptyCoursesSub}
            </p>
            <button
              type="button"
              onClick={onOpenUpload}
              className="primary-btn mt-3 h-8 px-4 rounded-full text-[11px] font-bold cursor-pointer"
            >
              {L.uploadCourseBtn}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {filteredCommunity.map((c) => (
              <article key={c.id} className="card-panel p-3.5 rounded-2xl">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold" style={{ background: 'var(--soft)', color: 'var(--a2)' }}>
                      {c.cat}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold" style={{ background: 'var(--surface-2)', color: 'var(--ink)' }}>
                      {c.isPublic ? L.publicBadge : L.privateBadge}
                    </span>
                  </div>
                  <span className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
                    {c.author}
                  </span>
                </div>
                <h3 className="text-[14px] font-bold mt-2 mb-0">{c.title}</h3>
                {c.desc && (
                  <p className="text-xs mt-1 mb-0" style={{ color: 'var(--muted)' }}>
                    {c.desc}
                  </p>
                )}
                <div className="flex items-center gap-2 mt-3">
                  <button
                    type="button"
                    onClick={() => onToggleEnroll(c.id)}
                    className="press h-8 px-3 rounded-xl text-[11px] font-bold cursor-pointer"
                    style={{
                      background: c.enrolled ? 'var(--soft)' : 'var(--bg)',
                      border: `1px solid ${c.enrolled ? 'var(--a1)' : 'var(--line)'}`,
                      color: c.enrolled ? 'var(--a2)' : 'var(--ink)',
                    }}
                  >
                    {c.enrolled ? L.enrolledBtn : L.enrollBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddCourseToTasks(c)}
                    className="primary-btn h-8 px-3 rounded-xl text-[11px] font-bold cursor-pointer"
                  >
                    {L.linkToTask}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onWatchLesson({
                        videoId: c.videoId,
                        title: c.title,
                        channel: c.author,
                        url: c.url,
                      })
                    }
                    className="card-panel press ms-auto h-8 px-2.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                    style={{ color: 'var(--ink)' }}
                  >
                    ▶
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Subtle Non-Intrusive Pathly Web Roadmaps Footer Note */}
      <div className="mt-6 text-center">
        <button
          type="button"
          onClick={onOpenWebsite}
          className="bg-transparent border-0 text-[11px] leading-relaxed cursor-pointer underline-offset-4 hover:underline"
          style={{ color: 'var(--muted)' }}
        >
          {L.roadmapFooterNote}
        </button>
      </div>
    </div>
  );
}
