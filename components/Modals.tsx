'use client';

import React, { useEffect, useRef, useState } from 'react';
import { extractYouTubeId, extractYouTubePlaylistId } from '@/data/courses';
import { formatDurationHuman } from '@/lib/focusEngine';
import { FriendSearchResult } from '@/lib/focuzzzBackend';
import { isValidYouTubeUrl, isValidHttpUrl } from '@/lib/validation';
import { THEMES, TXT } from '@/data/i18n';
import {
  CommunityCourse,
  FriendItem,
  LangKey,
  LiveSkill,
  SessionReceipt,
  StudyRoom,
  ThemeKey,
} from '@/types/focuzzz';
import { StandaloneCatMascot, UserAvatar } from './MascotAndAvatars';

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
  rooms,
  userName,
  userPhotoUrl,
  userAvatarIdx,
  myFriendCode,
  onCloseAll,
  onShareReceipt,
  onStartBreak,
  onPickTheme,
  onPublishCourse,
  onSearchFriends,
  onAddFriendByHandle,
  onRespondFriendRequest,
  onRemoveFriend,
  onCopyFriendCode,
  onJoinRoom,
  onJoinInvite,
  onCreateRoom,
  onStartSkill,
  onAddSkillTask,
}: {
  lang: LangKey;
  theme: ThemeKey;
  receipt: SessionReceipt | null;
  themeSheetOpen: boolean;
  uploadCourseOpen: boolean;
  friendsModalOpen: boolean;
  roomsModalOpen: boolean;
  openSkill: LiveSkill | null;
  friends: FriendItem[];
  rooms: StudyRoom[];
  userName: string;
  userPhotoUrl?: string | null;
  userAvatarIdx: number;
  myFriendCode: string;
  onCloseAll: () => void;
  onShareReceipt: () => void;
  onStartBreak: (minutes: 5 | 15) => void;
  onPickTheme: (t: ThemeKey) => void;
  onPublishCourse: (c: CommunityCourse) => Promise<boolean>;
  onSearchFriends: (query: string) => Promise<FriendSearchResult[]>;
  onAddFriendByHandle: (query: string, targetUserId?: string) => void;
  onRespondFriendRequest: (friendshipId: string, action: 'accept' | 'decline') => void;
  onRemoveFriend: (friendshipId: string) => void;
  onCopyFriendCode: () => void;
  onJoinRoom: (room: StudyRoom) => void;
  onJoinInvite: (rawInvite: string) => void;
  onCreateRoom: (name: string) => Promise<boolean>;
  onStartSkill: (skill: LiveSkill) => void;
  onAddSkillTask: (skill: LiveSkill) => void;
}) {
  const L = TXT[lang];
  const [ucTitle, setUcTitle] = useState('');
  const [ucDesc, setUcDesc] = useState('');
  const [ucCat, setUcCat] = useState('Data Eng');
  const [ucUrl, setUcUrl] = useState('');
  const [ucRes, setUcRes] = useState('');
  const [ucError, setUcError] = useState<string | null>(null);
  const [ucPublic, setUcPublic] = useState(true);
  const [roomSearch, setRoomSearch] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [friendSearch, setFriendSearch] = useState('');
  const [friendResults, setFriendResults] = useState<FriendSearchResult[]>([]);
  const [searchingFriends, setSearchingFriends] = useState(false);
  const [copied, setCopied] = useState(false);
  const onSearchFriendsRef = useRef(onSearchFriends);
  onSearchFriendsRef.current = onSearchFriends;

  useEffect(() => {
    if (!friendsModalOpen) {
      setFriendResults([]);
      return;
    }
    const q = friendSearch.trim();
    if (q.length < 2) {
      setFriendResults([]);
      setSearchingFriends(false);
      return;
    }
    let cancelled = false;
    setSearchingFriends(true);
    const id = setTimeout(() => {
      onSearchFriendsRef
        .current(q)
        .then((res) => {
          if (!cancelled) setFriendResults(res);
        })
        .catch(() => {
          if (!cancelled) setFriendResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingFriends(false);
        });
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [friendSearch, friendsModalOpen]);

  const [busy, setBusy] = useState(false);
  const anyOpen =
    !!receipt || themeSheetOpen || uploadCourseOpen || friendsModalOpen || roomsModalOpen || !!openSkill;
  if (!anyOpen) return null;


  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUcError(null);
    if (!ucTitle.trim()) {
      setUcError(lang === 'ar' ? 'يرجى إدخال عنوان الكورس.' : 'Please enter a course title.');
      return;
    }
    const rawUrl = ucUrl.trim();
    if (!rawUrl || !isValidYouTubeUrl(rawUrl)) {
      setUcError(
        lang === 'ar'
          ? 'يرجى إدخال رابط يوتيوب أو درس صحيح يبدأ بـ https://'
          : 'Please enter a valid YouTube/lesson URL starting with https://'
      );
      return;
    }
    if (ucRes.trim() && !isValidHttpUrl(ucRes.trim())) {
      setUcError(
        lang === 'ar'
          ? 'رابط الملفات المساعدة غير صحيح.'
          : 'Starter resources URL must be a valid https:// link.'
      );
      return;
    }
    if (busy) return;
    setBusy(true);
    const ok = await onPublishCourse({
      id: crypto.randomUUID(),
      title: ucTitle.trim(),
      desc: ucDesc.trim(),
      cat: ucCat,
      author: userName || L.you,
      isPublic: ucPublic,
      enrolled: true,
      dur: 'YouTube',
      url: rawUrl,
      videoId: extractYouTubeId(rawUrl) || (extractYouTubePlaylistId(rawUrl) ? `list:${extractYouTubePlaylistId(rawUrl)}` : ''),
      res: ucRes.trim() || undefined,
    });
    setBusy(false);
    if (!ok) {
      setUcError(lang === 'ar' ? 'تعذّر نشر الكورس. راجع الاتصال وحاول تاني.' : 'Could not publish. Check your connection and try again.');
      return;
    }
    setUcTitle('');
    setUcDesc('');
    setUcUrl('');
    setUcRes('');
    setUcError(null);
  };

  return (
    <div className="absolute inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        onClick={onCloseAll}
        aria-label="Close modal"
        className="absolute inset-0 bg-black/70 backdrop-blur-sm border-0 cursor-pointer"
      />

      {/* 1. Perforated Café/Cinema Ticket Session Receipt */}
      {receipt && (
        <div
          id="session-receipt-modal"
          role="dialog"
          aria-modal="true"
          className="ticket-receipt anim-up relative z-10 w-[calc(100%-32px)] max-w-[350px] rounded-3xl p-5 m-auto"
        >
          <div className="text-center">
            <div className="w-12 h-12 rounded-full mx-auto mb-2 overflow-hidden" style={{ border: '2px solid var(--a1)', boxShadow: '0 0 18px var(--halo)' }}>
              <UserAvatar photoUrl={userPhotoUrl} name={userName || L.you} avatarIdx={userAvatarIdx} size={48} mood="focus" />
            </div>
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
                {formatDurationHuman(receipt.durationSec ?? receipt.min * 60, lang)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span style={{ color: 'var(--muted)' }}>{L.ticketStreak}</span>
              <span className="font-bold">
                🔥 {receipt.streak} {L.nights}
              </span>
            </div>
          </div>
          <div className="ticket-divider" />
          <div className="flex flex-col gap-2">
            {/* Pomodoro Break Transition Prompts */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onStartBreak(5)}
                className="card-panel press h-9 rounded-xl text-[11px] font-bold cursor-pointer"
                style={{ color: 'var(--a2)', borderColor: 'var(--line-strong)' }}
              >
                ☕ {lang === 'ar' ? 'استراحة 5 د' : '5m Short Break'}
              </button>
              <button
                type="button"
                onClick={() => onStartBreak(15)}
                className="card-panel press h-9 rounded-xl text-[11px] font-bold cursor-pointer"
                style={{ color: 'var(--a2)', borderColor: 'var(--line-strong)' }}
              >
                🌙 {lang === 'ar' ? 'استراحة 15 د' : '15m Long Break'}
              </button>
            </div>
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

      {/* 2. 9-Theme Studio Bottom Sheet (8 Dark Palettes + Study Violet Light) */}
      {themeSheetOpen && (
        <div
          id="theme-studio-sheet"
          role="dialog"
          aria-modal="true"
          className="relative z-10 w-full rounded-t-3xl p-5 pb-safe max-h-[82%] overflow-y-auto no-scrollbar"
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
              const isLight = th.k === 'lavender';
              return (
                <button
                  key={th.k}
                  type="button"
                  data-theme-pick={th.k}
                  onClick={() => onPickTheme(th.k)}
                  className={`press p-3 rounded-2xl text-start cursor-pointer ${isLight ? 'col-span-2' : ''}`}
                  style={{
                    background: th.bg,
                    border: `2px solid ${on ? th.sw : isLight ? '#D8CCFF' : 'rgba(255,255,255,0.12)'}`,
                    boxShadow: on ? `0 0 18px ${th.sw}44` : 'none',
                    color: isLight ? '#0F0A1E' : '#FAFAFA',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="w-5 h-5 rounded-full block"
                      style={{ background: th.fill, border: `1px solid ${th.sw}` }}
                    />
                    {on && (
                      <span className="text-xs font-bold" style={{ color: th.sw }}>
                        ✓
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-bold mt-2.5">{L.th[idx]}</div>
                  <div className="text-[10px] mt-0.5" style={{ opacity: isLight ? 0.78 : 0.7 }}>
                    {L.thDesc[idx]}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Upload Course Modal */}
      {uploadCourseOpen && (
        <div
          id="upload-course-sheet"
          role="dialog"
          aria-modal="true"
          className="relative z-10 w-full rounded-t-3xl p-5 pb-7 max-h-[85%] overflow-y-auto"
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
          <form onSubmit={handleUploadSubmit} noValidate className="mt-4 flex flex-col gap-2.5">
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
            {ucError && (
              <div className="text-[11.5px] px-3 py-2 rounded-xl" style={{ background: 'rgba(244,63,94,0.14)', color: '#FDA4AF' }}>
                {ucError}
              </div>
            )}
            <button disabled={busy} type="submit" className="primary-btn h-11 rounded-xl text-xs font-bold cursor-pointer mt-1">
              {L.ucSubmit}
            </button>
          </form>
        </div>
      )}

      {/* 4. Add Friend Modal (100% Real Pathly `friendships` & `profiles`) */}
      {friendsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="relative z-10 w-full rounded-t-3xl p-5 pb-7 max-h-[85%] overflow-y-auto"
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
                {myFriendCode}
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
              onAddFriendByHandle(friendSearch.trim());
              setFriendSearch('');
              setFriendResults([]);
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

          {/* Live Search Matches by Email or Username */}
          {friendSearch.trim().length >= 2 && (
            <div className="mt-2.5 flex flex-col gap-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>
                {searchingFriends ? (lang === 'ar' ? 'جارٍ البحث…' : 'Searching…') : L.suggestedPeers}
              </div>
              {!searchingFriends && friendResults.length === 0 ? (
                <div className="text-[11px] px-2 py-1" style={{ color: 'var(--muted)' }}>
                  {L.noResults}
                </div>
              ) : (
                friendResults.map((u) => {
                  const existing = friends.find((f) => f.userId === u.userId);
                  return (
                    <div
                      key={u.userId}
                      className="p-2 rounded-xl flex items-center justify-between gap-2"
                      style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-7 h-7 rounded-full overflow-hidden shrink-0">
                          <UserAvatar photoUrl={u.avatarUrl} name={u.name} avatarIdx={u.avatarIdx} size={28} mood="focus" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{u.name}</div>
                          <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
                            {u.email || u.handle}
                          </div>
                        </div>
                      </div>
                      {existing ? (
                        <span className="text-[10px] font-semibold px-2 py-1 rounded-lg" style={{ color: 'var(--a2)' }}>
                          {existing.friendshipStatus === 'accepted' ? '✓' : L.reqSentBtn}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onAddFriendByHandle(u.email || u.handle || u.name, u.userId);
                            setFriendSearch('');
                            setFriendResults([]);
                          }}
                          className="primary-btn h-7 px-2.5 rounded-lg text-[10.5px] font-bold shrink-0 cursor-pointer"
                        >
                          {L.addPeerBtn}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          <div className="mt-4 flex flex-col gap-3">
            {friends.length === 0 ? (
              <div className="p-4 rounded-2xl text-center" style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}>
                <StandaloneCatMascot mode="sleep" compact />
                <div className="text-xs font-bold mt-2">{L.emptyFriendsTitle}</div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
                  {L.emptyFriendsSub}
                </div>
              </div>
            ) : (
              (() => {
                const incoming = friends.filter((f) => f.friendshipStatus === 'pending_incoming');
                const accepted = friends.filter((f) => f.friendshipStatus === 'accepted');
                const outgoing = friends.filter((f) => f.friendshipStatus === 'pending_outgoing');
                return (
                  <>
                    {incoming.length > 0 && (
                      <div className="flex flex-col gap-2">
                        <div className="text-[10.5px] font-bold" style={{ color: 'var(--a2)' }}>
                          {L.incomingRequests} ({incoming.length})
                        </div>
                        {incoming.map((f) => (
                          <div
                            key={f.id}
                            className="p-2.5 rounded-2xl flex items-center justify-between gap-2"
                            style={{ background: 'var(--bg)', border: '1px solid var(--a1)' }}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-8 h-8 rounded-full overflow-hidden shrink-0">
                                <UserAvatar photoUrl={f.avatarUrl} name={f.name} avatarIdx={f.avatarIdx} size={32} mood="focus" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate">{f.name}</div>
                                <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
                                  {f.email || f.handle}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => f.friendshipId && onRespondFriendRequest(f.friendshipId, 'accept')}
                                className="primary-btn h-7 px-2.5 rounded-lg text-[10.5px] font-bold cursor-pointer"
                              >
                                {L.acceptFriend}
                              </button>
                              <button
                                type="button"
                                onClick={() => f.friendshipId && onRespondFriendRequest(f.friendshipId, 'decline')}
                                className="press h-7 px-2 rounded-lg text-[10.5px] font-semibold cursor-pointer"
                                style={{ background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--muted)' }}
                              >
                                {L.declineFriend}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {accepted.length > 0 && (
                      <div className="flex flex-col gap-2">
                        <div className="text-[10.5px] font-bold" style={{ color: 'var(--a2)' }}>
                          {L.myFriendsLive} ({accepted.length})
                        </div>
                        {accepted.map((f) => {
                          const isStudying = f.status === 'studying';
                          const isOnline = f.status === 'online';
                          const statusText = isStudying
                            ? L.friendFocusingNow
                            : isOnline
                              ? L.friendOnline
                              : f.status === 'break'
                                ? L.onBreak
                                : L.friendOffline;
                          return (
                            <div
                              key={f.id}
                              className="p-2.5 rounded-2xl flex items-center justify-between gap-2"
                              style={{
                                background: isStudying ? 'var(--soft)' : 'var(--bg)',
                                border: `1px solid ${isStudying ? 'var(--a1)' : 'var(--line)'}`,
                              }}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-8 h-8 rounded-full overflow-hidden shrink-0">
                                  <UserAvatar
                                    photoUrl={f.avatarUrl}
                                    name={f.name}
                                    avatarIdx={f.avatarIdx}
                                    size={32}
                                    mood={isStudying ? 'focus' : 'break'}
                                  />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-bold truncate">{f.name}</div>
                                  <div
                                    className="text-[10px] truncate"
                                    style={{ color: isStudying ? 'var(--a2)' : 'var(--muted)' }}
                                  >
                                    {isStudying ? '🕯️ ' : ''}
                                    {statusText}
                                    {f.roomName ? ` · ${f.roomName}` : ''}
                                  </div>
                                </div>
                              </div>
                              {f.friendshipId && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveFriend(f.friendshipId!)}
                                  className="press h-7 px-2 rounded-lg text-[10px] font-semibold shrink-0 cursor-pointer"
                                  style={{ background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--muted)' }}
                                >
                                  {L.removeFriend}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {outgoing.length > 0 && (
                      <div className="flex flex-col gap-2">
                        <div className="text-[10.5px] font-semibold" style={{ color: 'var(--muted)' }}>
                          {L.pendingSent} ({outgoing.length})
                        </div>
                        {outgoing.map((f) => (
                          <div
                            key={f.id}
                            className="p-2.5 rounded-2xl flex items-center justify-between gap-2"
                            style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-8 h-8 rounded-full overflow-hidden shrink-0">
                                <UserAvatar photoUrl={f.avatarUrl} name={f.name} avatarIdx={f.avatarIdx} size={32} mood="break" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate">{f.name}</div>
                                <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
                                  {L.reqSentBtn}
                                </div>
                              </div>
                            </div>
                            {f.friendshipId && (
                              <button
                                type="button"
                                onClick={() => onRemoveFriend(f.friendshipId!)}
                                className="press h-7 px-2 rounded-lg text-[10px] font-semibold shrink-0 cursor-pointer"
                                style={{ background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--muted)' }}
                              >
                                {L.cancelReq}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* 5. All Rooms Modal (Create Room + Join by ?invite=... + Real Pathly `study_rooms`) */}
      {roomsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="relative z-10 w-full rounded-t-3xl p-5 pb-7 max-h-[85%] overflow-y-auto"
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

          {/* Join by Invite Code / Link */}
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
                onJoinInvite(inviteCode.trim());

              }}
              className="primary-btn h-10 px-3.5 rounded-xl text-xs font-bold cursor-pointer"
            >
              {L.join}
            </button>
          </div>

          {/* Create New Study Room */}
          <div className="flex gap-2 mt-2.5">
            <input
              type="text"
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder={L.roomNamePh}
              className="flex-1 h-10 rounded-xl px-3 text-xs"
              style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            />
            <button
              type="button"
              disabled={busy || !newRoomName.trim()}
              onClick={async () => {
                setBusy(true);
                if (await onCreateRoom(newRoomName.trim())) setNewRoomName('');
                setBusy(false);
              }}
              className="card-panel press h-10 px-3 rounded-xl text-[11px] font-bold cursor-pointer"
              style={{ color: 'var(--a2)', borderColor: 'var(--a1)' }}
            >
              {L.createRoomBtn}
            </button>
          </div>

          {rooms.length > 0 && (
            <>
              <input
                type="search"
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                placeholder={L.searchRooms}
                className="w-full h-9 rounded-xl px-3 text-xs mt-3"
                style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
              />
              <div className="mt-3 flex flex-col gap-2">
                {rooms
                  .filter((r) => !roomSearch.trim() || r.name.toLowerCase().includes(roomSearch.toLowerCase()))
                  .map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-2xl flex items-center justify-between gap-2"
                      style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{r.name}</div>
                        <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--muted)' }}>
                          {r.cat || 'Study'} · {r.memberCount}/{r.maxMembers}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJoinRoom(r)}
                        className="primary-btn h-8 px-3 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        {L.join}
                      </button>
                    </div>
                  ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* 6. Live Pathly Skill Detail Sheet */}
      {openSkill && (
        <div
          role="dialog"
          aria-modal="true"
          className="relative z-10 w-full rounded-t-3xl p-5 pb-7 max-h-[85%] overflow-y-auto"
          style={{ background: 'var(--surface)', border: '1px solid var(--line-strong)', animation: 'sheetUp .28s ease both' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-ed text-xl font-bold m-0">{openSkill.title}</h2>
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
            {openSkill.description && (
              <div className="p-3 rounded-2xl" style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}>
                <div className="font-bold" style={{ color: 'var(--a2)' }}>
                  {L.outcome}
                </div>
                <div className="mt-1">{openSkill.description}</div>
              </div>
            )}
            {openSkill.exercise && (
              <div className="p-3 rounded-2xl" style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}>
                <div className="font-bold" style={{ color: 'var(--a2)' }}>
                  {L.exercise}
                </div>
                <div className="mt-1">{openSkill.exercise}</div>
              </div>
            )}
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
