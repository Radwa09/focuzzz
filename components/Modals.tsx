'use client';

import React, { useState } from 'react';
import { extractYouTubeId } from '@/data/courses';
import { THEMES, TXT } from '@/data/i18n';
import { MY_FRIEND_CODE, STUDY_ROOMS, SUGGESTED_PEERS } from '@/data/rooms';
import {
  CommunityCourse,
  FriendItem,
  LangKey,
  SessionReceipt,
  SkillNode,
  ThemeKey,
} from '@/types/focuzzz';
import { AvatarSVG } from './MascotAndAvatars';
import { MiniPlayerLesson } from './YouTubeMiniPlayer';

export function Modals({
  lang,
  theme,
  receipt,
  themeSheetOpen,
  uploadCourseOpen,
  friendsModalOpen,
  roomsModalOpen,
  openSkill,
  friends,
  userName,
  onCloseAll,
  onShareReceipt,
  onPickTheme,
  onPublishCourse,
  onAddFriendPeer,
  onCopyFriendCode,
  onJoinRoom,
  onStartSkill,
  onAddSkillTask,
  onWatchLesson,
}: {
  lang: LangKey;
  theme: ThemeKey;
  receipt: SessionReceipt | null;
  themeSheetOpen: boolean;
  uploadCourseOpen: boolean;
  friendsModalOpen: boolean;
  roomsModalOpen: boolean;
  openSkill: SkillNode | null;
  friends: FriendItem[];
  userName: string;
  onCloseAll: () => void;
  onShareReceipt: () => void;
  onPickTheme: (t: ThemeKey) => void;
  onPublishCourse: (c: CommunityCourse) => void;
  onAddFriendPeer: (peerId: string) => void;
  onCopyFriendCode: () => void;
  onJoinRoom: (roomName: string) => void;
  onStartSkill: (skill: SkillNode) => void;
  onAddSkillTask: (skill: SkillNode) => void;
  onWatchLesson: (lesson: MiniPlayerLesson) => void;
}) {
  const L = TXT[lang];
  const [ucTitle, setUcTitle] = useState('');
  const [ucDesc, setUcDesc] = useState('');
  const [ucCat, setUcCat] = useState('Data Eng');
  const [ucUrl, setUcUrl] = useState('');
  const [ucRes, setUcRes] = useState('');
  const [ucPublic, setUcPublic] = useState(true);
  const [roomSearch, setRoomSearch] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [friendSearch, setFriendSearch] = useState('');
  const [sentPeers, setSentPeers] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const anyOpen =
    !!receipt || themeSheetOpen || uploadCourseOpen || friendsModalOpen || roomsModalOpen || !!openSkill;
  if (!anyOpen) return null;

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ucTitle.trim()) return;
    const cleanUrl =
      ucUrl.trim() || `https://www.youtube.com/results?search_query=${encodeURIComponent(ucTitle.trim())}`;
    onPublishCourse({
      id: 'uc-' + Date.now(),
      title: ucTitle.trim(),
      desc: ucDesc.trim(),
      cat: ucCat,
      author: userName || L.you,
      isPublic: ucPublic,
      enrolled: true,
      dur: 'YouTube',
      url: cleanUrl,
      videoId: extractYouTubeId(cleanUrl),
      res: ucRes.trim() || undefined,
    });
    setUcTitle('');
    setUcDesc('');
    setUcUrl('');
    setUcRes('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <button
        type="button"
        onClick={onCloseAll}
        aria-label="Close modal"
        className="fixed inset-0 bg-black/70 backdrop-blur-sm border-0 cursor-pointer"
      />

      {/* 1. Perforated Café/Cinema Ticket Session Receipt */}
      {receipt && (
        <div
          id="session-receipt-modal"
          role="dialog"
          aria-modal="true"
          className="ticket-receipt anim-up relative z-10 w-[calc(100%-32px)] max-w-[360px] rounded-3xl p-5 m-auto"
        >
          <div className="text-center">
            <div className="font-mono-ed text-[10px] font-bold" style={{ color: 'var(--a2)' }}>
              🎟️ {L.ticketStamp}
            </div>
            <div className="font-fun text-[26px] font-bold mt-1" dir="ltr">
              Focuzzz
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
              {L.ticketSub} · {receipt.time}
            </div>
          </div>
          <div className="ticket-divider" />
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <span style={{ color: 'var(--muted)' }}>{L.ticketTask}</span>
              <span className="font-bold text-end">{receipt.title}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span style={{ color: 'var(--muted)' }}>{L.ticketDur}</span>
              <span className="font-mono-ed font-bold" style={{ color: 'var(--a2)' }}>
                {receipt.min} {L.min}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span style={{ color: 'var(--muted)' }}>{L.ticketStreak}</span>
              <span className="font-bold">
                🔥 12 {L.nights}
              </span>
            </div>
          </div>
          <div className="ticket-divider" />
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onShareReceipt}
              className="primary-btn w-full h-11 rounded-xl text-xs font-bold cursor-pointer"
            >
              {L.shareTicket}
            </button>
            <button
              type="button"
              onClick={onCloseAll}
              className="card-panel press w-full h-10 rounded-xl text-xs font-semibold cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              {L.ticketDone}
            </button>
          </div>
        </div>
      )}

      {/* 2. 4-Theme Gallery Bottom Sheet */}
      {themeSheetOpen && (
        <div
          id="theme-studio-sheet"
          role="dialog"
          aria-modal="true"
          className="relative z-10 w-full max-w-[448px] rounded-t-3xl sm:rounded-3xl p-5 pb-7"
          style={{ background: 'var(--surface)', border: '1px solid var(--line-strong)', animation: 'sheetUp .28s ease both' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-ed text-2xl font-bold m-0">{L.themeStudio}</h2>
              <p className="text-xs mt-0.5 mb-0" style={{ color: 'var(--muted)' }}>
                {L.themeStudioSub}
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseAll}
              className="card-panel press w-8 h-8 rounded-xl text-xs cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 mt-4">
            {THEMES.map((th, idx) => {
              const on = theme === th.k;
              return (
                <button
                  key={th.k}
                  type="button"
                  data-theme-pick={th.k}
                  onClick={() => onPickTheme(th.k)}
                  className="press p-3 rounded-2xl text-start cursor-pointer"
                  style={{
                    background: th.bg,
                    border: `2px solid ${on ? th.sw : 'rgba(255,255,255,0.12)'}`,
                    color: '#FAFAFA',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="w-5 h-5 rounded-full block" style={{ background: th.fill }} />
                    {on && (
                      <span className="text-xs font-bold" style={{ color: th.sw }}>
                        ✓
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-bold mt-2.5">{L.th[idx]}</div>
                  <div className="text-[10px] mt-0.5 opacity-70">{L.thDesc[idx]}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Upload Course Modal (YouTube URL + Make Public Toggle) */}
      {uploadCourseOpen && (
        <div
          id="upload-course-sheet"
          role="dialog"
          aria-modal="true"
          className="relative z-10 w-full max-w-[448px] rounded-t-3xl sm:rounded-3xl p-5 pb-7 max-h-[88dvh] overflow-y-auto"
          style={{ background: 'var(--surface)', border: '1px solid var(--line-strong)', animation: 'sheetUp .28s ease both' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-ed text-2xl font-bold m-0">{L.uploadTitle}</h2>
              <p className="text-xs mt-0.5 mb-0" style={{ color: 'var(--muted)' }}>
                {L.uploadSub}
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseAll}
              className="card-panel press w-8 h-8 rounded-xl text-xs cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              ✕
            </button>
          </div>
          <form onSubmit={handleUploadSubmit} className="mt-4 flex flex-col gap-2.5">
            <input
              type="text"
              required
              value={ucTitle}
              onChange={(e) => setUcTitle(e.target.value)}
              placeholder={L.ucTitle}
              className="h-10 rounded-xl px-3 text-xs"
              style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            />
            <input
              type="text"
              value={ucDesc}
              onChange={(e) => setUcDesc(e.target.value)}
              placeholder={L.ucDesc}
              className="h-10 rounded-xl px-3 text-xs"
              style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            />
            <select
              value={ucCat}
              onChange={(e) => setUcCat(e.target.value)}
              className="h-10 rounded-xl px-3 text-xs"
              style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            >
              <option value="Data Eng">Data Engineering</option>
              <option value="SQL">SQL & Databases</option>
              <option value="Python">Python for Data</option>
              <option value="ETL">ETL & Pipelines</option>
              <option value="ML">Machine Learning</option>
            </select>
            <input
              type="url"
              required
              value={ucUrl}
              onChange={(e) => setUcUrl(e.target.value)}
              placeholder={L.ucUrl}
              className="h-10 rounded-xl px-3 text-xs"
              style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            />
            <input
              type="url"
              value={ucRes}
              onChange={(e) => setUcRes(e.target.value)}
              placeholder={L.ucRes}
              className="h-10 rounded-xl px-3 text-xs"
              style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            />
            <div
              className="p-3 rounded-2xl flex items-center justify-between gap-3"
              style={{ background: 'var(--bg)', border: '1px solid var(--line-strong)' }}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold">{L.ucPublicLbl}</div>
                <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--muted)' }}>
                  {L.ucPublicDesc}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={ucPublic}
                onClick={() => setUcPublic((v) => !v)}
                className="press relative w-[44px] h-[26px] shrink-0 rounded-full p-0 cursor-pointer"
                style={{
                  border: `1px solid ${ucPublic ? 'var(--a1)' : 'var(--line-strong)'}`,
                  background: ucPublic ? 'var(--a1)' : 'var(--surface)',
                }}
              >
                <span
                  className="absolute top-[3px] w-[18px] h-[18px] rounded-full transition-all"
                  style={{ left: ucPublic ? '21px' : '3px', background: ucPublic ? 'var(--on-a1)' : 'var(--muted)' }}
                />
              </button>
            </div>
            <button type="submit" className="primary-btn h-11 rounded-xl text-xs font-bold cursor-pointer mt-1">
              {L.ucSubmit}
            </button>
          </form>
        </div>
      )}

      {/* 4. Add Friend Modal */}
      {friendsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="relative z-10 w-full max-w-[448px] rounded-t-3xl sm:rounded-3xl p-5 pb-7 max-h-[85dvh] overflow-y-auto"
          style={{ background: 'var(--surface)', border: '1px solid var(--line-strong)', animation: 'sheetUp .28s ease both' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-ed text-2xl font-bold m-0">{L.friendsTitle}</h2>
              <p className="text-xs mt-0.5 mb-0" style={{ color: 'var(--muted)' }}>
                {L.friendsSub}
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseAll}
              className="card-panel press w-8 h-8 rounded-xl text-xs cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              ✕
            </button>
          </div>
          <div
            className="mt-3 p-3 rounded-2xl flex items-center justify-between gap-2"
            style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
          >
            <div>
              <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
                {L.myCodeLbl}
              </div>
              <div dir="ltr" className="font-mono-ed text-xs font-bold mt-0.5" style={{ color: 'var(--a2)' }}>
                {MY_FRIEND_CODE}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setCopied(true);
                onCopyFriendCode();
                setTimeout(() => setCopied(false), 1800);
              }}
              className="primary-btn h-8 px-3 rounded-xl text-[11px] font-bold cursor-pointer"
            >
              {copied ? L.copied : L.copyCode}
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!friendSearch.trim()) return;
              setFriendSearch('');
              onAddFriendPeer('custom');
            }}
            className="flex gap-2 mt-3"
          >
            <input
              type="text"
              value={friendSearch}
              onChange={(e) => setFriendSearch(e.target.value)}
              placeholder={L.friendPh}
              className="flex-1 h-10 rounded-xl px-3 text-xs"
              style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            />
            <button type="submit" className="primary-btn h-10 px-3.5 rounded-xl text-xs font-bold cursor-pointer">
              +
            </button>
          </form>

          <div className="mt-4">
            <div className="text-xs font-bold mb-2" style={{ color: 'var(--a2)' }}>
              {L.suggestedPeers}
            </div>
            <div className="flex flex-col gap-2">
              {SUGGESTED_PEERS.map((p) => {
                const sent = sentPeers.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className="p-2.5 rounded-2xl flex items-center justify-between gap-2"
                    style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-8 h-8 rounded-full overflow-hidden shrink-0">
                        <AvatarSVG look={p.look} size={32} mood="focus" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{p.name[lang]}</div>
                        <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
                          {p.handle} · {p.track}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!sent) {
                          setSentPeers((prev) => [...prev, p.id]);
                          onAddFriendPeer(p.id);
                        }
                      }}
                      className="press h-7 px-2.5 rounded-lg text-[10.5px] font-bold shrink-0 cursor-pointer"
                      style={{
                        background: sent ? 'var(--soft)' : 'var(--a1)',
                        color: sent ? 'var(--a2)' : 'var(--on-a1)',
                        border: 'none',
                      }}
                    >
                      {sent ? L.reqSentBtn : L.addPeerBtn}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
          {friends.length > 0 && <span className="sr-only">Friends loaded</span>}
        </div>
      )}

      {/* 5. All Rooms Modal (Max 50) */}
      {roomsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="relative z-10 w-full max-w-[448px] rounded-t-3xl sm:rounded-3xl p-5 pb-7 max-h-[85dvh] overflow-y-auto"
          style={{ background: 'var(--surface)', border: '1px solid var(--line-strong)', animation: 'sheetUp .28s ease both' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-ed text-2xl font-bold m-0">{L.allRooms}</h2>
              <p className="text-xs mt-0.5 mb-0" style={{ color: 'var(--muted)' }}>
                {L.maxCap}
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseAll}
              className="card-panel press w-8 h-8 rounded-xl text-xs cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              ✕
            </button>
          </div>
          <div className="flex gap-2 mt-3">
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder={L.invitePh}
              className="flex-1 h-10 rounded-xl px-3 text-xs"
              style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            />
            <button
              type="button"
              onClick={() => {
                if (!inviteCode.trim()) return;
                onJoinRoom(inviteCode.trim());
                setInviteCode('');
              }}
              className="primary-btn h-10 px-3.5 rounded-xl text-xs font-bold cursor-pointer"
            >
              {L.join}
            </button>
          </div>
          <input
            type="search"
            value={roomSearch}
            onChange={(e) => setRoomSearch(e.target.value)}
            placeholder={L.searchRooms}
            className="w-full h-9 rounded-xl px-3 text-xs mt-3"
            style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
          />
          <div className="mt-3 flex flex-col gap-2">
            {STUDY_ROOMS.filter(
              (r) =>
                !roomSearch.trim() ||
                r.name.ar.toLowerCase().includes(roomSearch.toLowerCase()) ||
                r.name.en.toLowerCase().includes(roomSearch.toLowerCase())
            ).map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-2xl flex items-center justify-between gap-2"
                style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{r.name[lang]}</div>
                  <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--muted)' }}>
                    {r.cat} · {r.now}/{r.max}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onJoinRoom(r.name[lang])}
                  className="primary-btn h-8 px-3 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  {L.join}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Skill Detail Sheet */}
      {openSkill && (
        <div
          role="dialog"
          aria-modal="true"
          className="relative z-10 w-full max-w-[448px] rounded-t-3xl sm:rounded-3xl p-5 pb-7 max-h-[85dvh] overflow-y-auto"
          style={{ background: 'var(--surface)', border: '1px solid var(--line-strong)', animation: 'sheetUp .28s ease both' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-ed text-2xl font-bold m-0">{openSkill.name}</h2>
            <button
              type="button"
              onClick={onCloseAll}
              className="card-panel press w-8 h-8 rounded-xl text-xs cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              ✕
            </button>
          </div>
          <div className="mt-3 space-y-2.5 text-xs">
            <div className="p-3 rounded-2xl" style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}>
              <div className="font-bold" style={{ color: 'var(--a2)' }}>
                {L.outcome}
              </div>
              <div className="mt-1">{openSkill.outcome[lang]}</div>
            </div>
            <div className="p-3 rounded-2xl" style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}>
              <div className="font-bold" style={{ color: 'var(--a2)' }}>
                {L.exercise}
              </div>
              <div className="mt-1">{openSkill.exercise[lang]}</div>
            </div>
            <button
              type="button"
              onClick={() =>
                onWatchLesson({
                  videoId: openSkill.lessonVideoId,
                  title: openSkill.lessonTitle[lang],
                  channel: 'Focuzzz Arabic Course',
                  url: `https://www.youtube.com/watch?v=${openSkill.lessonVideoId}`,
                })
              }
              className="press w-full p-3 rounded-2xl flex items-center justify-between gap-2 text-start cursor-pointer"
              style={{ background: 'var(--soft)', border: '1px solid var(--a1)', color: 'var(--ink)' }}
            >
              <span className="font-semibold truncate">🎬 {openSkill.lessonTitle[lang]}</span>
              <span className="font-bold shrink-0">{L.watchLesson}</span>
            </button>
          </div>
          <div className="flex flex-col gap-2 mt-4">
            <button
              type="button"
              onClick={() => onStartSkill(openSkill)}
              className="primary-btn w-full h-11 rounded-xl text-xs font-bold cursor-pointer"
            >
              ▶ {L.startSkillBtn}
            </button>
            <button
              type="button"
              onClick={() => onAddSkillTask(openSkill)}
              className="card-panel press w-full h-10 rounded-xl text-xs font-semibold cursor-pointer"
              style={{ color: 'var(--ink)' }}
            >
              {L.addSkillTaskBtn}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
