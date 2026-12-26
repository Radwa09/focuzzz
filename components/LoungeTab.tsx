'use client';

import React, { useState } from 'react';
import { TXT } from '@/data/i18n';
import { ChatMessage, FriendItem, LangKey, PrivacySettings, RoomJoinRequest, RoomMember, StudyRoom } from '@/types/focuzzz';
import { StandaloneCatMascot, UserAvatar } from './MascotAndAvatars';

function fmtHMS(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function LoungeTab({
  lang,
  isGuest,
  currentUserId,
  rooms,
  activeRoom,
  incomingRequests,
  outgoingRequests,
  members,
  chatMsgs,
  friends,
  privacy,
  hideAllRanks,
  loungeSeg,
  onSignInNow,
  onSignUp,
  onChangeSeg,
  onToggleRanks,
  onOpenRooms,
  onOpenFriends,
  onEnterRoom,
  onRequestJoinRoom,
  onRespondJoinRequest,
  onWarmMember,
  onSendChat,
  onJoinFriendRoom,
  onRespondFriendRequest,
}: {
  lang: LangKey;
  isGuest: boolean;
  currentUserId: string | null;
  rooms: StudyRoom[];
  activeRoom: StudyRoom | null;
  incomingRequests: RoomJoinRequest[];
  outgoingRequests: RoomJoinRequest[];
  members: RoomMember[];
  chatMsgs: ChatMessage[];
  friends: FriendItem[];
  privacy: PrivacySettings;
  hideAllRanks: boolean;
  loungeSeg: 'members' | 'prod' | 'chat';
  onSignInNow: () => void;
  onSignUp: () => void;
  onChangeSeg: (s: 'members' | 'prod' | 'chat') => void;
  onToggleRanks: () => void;
  onOpenRooms: () => void;
  onOpenFriends: () => void;
  onEnterRoom: (room: StudyRoom) => void;
  onRequestJoinRoom: (room: StudyRoom) => void;
  onRespondJoinRequest: (req: RoomJoinRequest, decision: 'accepted' | 'rejected') => void;
  onWarmMember: (name: string) => void;
  onSendChat: (text: string) => Promise<boolean>;
  onJoinFriendRoom: (roomId: string, roomName: string) => void;
  onRespondFriendRequest: (friendshipId: string, action: 'accept' | 'decline') => void;
}) {
  const L = TXT[lang];
  const [chatInput, setChatInput] = useState('');
  const [showDirectory, setShowDirectory] = useState(false);
  const sorted = [...members].sort((a, b) => b.sec - a.sec);
  const activeCount = members.filter((m) => m.active).length;

  const renderDirectoryList = () => (
    <div className="mt-4 flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <span className="font-mono-ed text-[10.5px] uppercase font-semibold" style={{ color: 'var(--muted)' }}>
          {lang === 'ar' ? 'الغرف المتاحة الآن' : 'Available Study Rooms'}
        </span>
        <button
          type="button"
          onClick={onOpenRooms}
          className="text-[11px] font-semibold bg-transparent border-0 cursor-pointer"
          style={{ color: 'var(--a2)' }}
        >
          {L.createRoomBtn}
        </button>
      </div>
      {rooms.length === 0 ? (
        <div className="card-panel p-5 rounded-3xl text-center">
          <StandaloneCatMascot mode="sleep" compact />
          <h2 className="font-ed text-lg font-bold mt-2 mb-0">{L.emptyRoomsTitle}</h2>
          <p className="text-xs mt-1 mb-0" style={{ color: 'var(--muted)' }}>
            {L.emptyRoomsSub}
          </p>
          <button
            type="button"
            onClick={onOpenRooms}
            className="primary-btn mt-4 h-9 px-4 rounded-full text-xs font-bold cursor-pointer"
          >
            {L.createRoomBtn}
          </button>
        </div>
      ) : (
        rooms.map((rm) => {
          const isJoined = activeRoom?.id === rm.id;
          const isHost = Boolean(currentUserId && rm.hostId === currentUserId);
          const req = outgoingRequests.find((r) => r.roomId === rm.id);
          const needsApproval = Boolean(rm.requiresApproval) && !isHost && req?.status !== 'accepted';
          const statusLabel = isJoined
            ? lang === 'ar'
              ? 'منضم ✓'
              : 'Joined'
            : needsApproval
              ? lang === 'ar'
                ? 'يتطلب موافقة'
                : 'Approval Required'
              : lang === 'ar'
                ? 'مفتوحة'
                : 'Open';

          return (
            <div
              key={rm.id}
              className="card-panel p-3.5 rounded-2xl flex items-center justify-between gap-2.5"
              style={{ borderColor: isJoined ? 'var(--line-strong)' : 'var(--line)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full overflow-hidden shrink-0" style={{ border: '1px solid var(--line-strong)' }}>
                  <UserAvatar
                    photoUrl={rm.hostAvatarUrl}
                    name={rm.hostName || rm.name}
                    avatarIdx={0}
                    size={36}
                    mood="focus"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-bold truncate">{rm.name}</span>
                    <span
                      className="text-[9.5px] px-1.5 py-0.5 rounded-full font-semibold shrink-0"
                      style={{
                        background: needsApproval ? 'var(--surface-2)' : 'var(--soft)',
                        color: needsApproval ? 'var(--muted)' : 'var(--ink)',
                      }}
                    >
                      {statusLabel}
                    </span>
                  </div>
                  <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--muted)' }}>
                    {rm.hostName ? `${rm.hostName} · ` : ''}
                    {rm.memberCount} {lang === 'ar' ? 'على مكاتبهم' : 'at their desks'}
                  </div>
                </div>
              </div>

              {isJoined ? (
                <button
                  type="button"
                  onClick={() => setShowDirectory(false)}
                  className="card-panel press h-8 px-3 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer"
                  style={{ color: 'var(--ink)', borderColor: 'var(--line-strong)' }}
                >
                  {lang === 'ar' ? 'فتح' : 'Open'}
                </button>
              ) : needsApproval ? (
                req?.status === 'pending' ? (
                  <span
                    className="h-8 px-2.5 rounded-xl text-[10.5px] font-semibold inline-flex items-center shrink-0"
                    style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}
                  >
                    {lang === 'ar' ? 'قيد الانتظار…' : 'Pending…'}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRequestJoinRoom(rm)}
                    className="primary-btn h-8 px-3 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    {lang === 'ar' ? 'طلب انضمام' : 'Request to Join'}
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onEnterRoom(rm);
                    setShowDirectory(false);
                  }}
                  className="primary-btn h-8 px-3 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  {lang === 'ar' ? 'دخول' : 'Join'}
                </button>
              )}
            </div>
          );
        })
      )}
    </div>
  );

  const [sending, setSending] = useState(false);
  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || sending) return;
    setSending(true);
    try {
      if (await onSendChat(chatInput.trim())) setChatInput('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 pb-3" style={{ borderBottom: '1px solid var(--line)' }}>
        <span className="font-mono-ed text-[10.5px] uppercase" style={{ color: 'var(--muted)' }}>
          {L.studyRoom}
        </span>
        <div className="flex items-center gap-1.5">
          {!isGuest && (
            <>
              <button
                type="button"
                onClick={onOpenFriends}
                className="card-panel press h-7 px-2.5 rounded-full text-[11px] font-semibold cursor-pointer"
                style={{ color: 'var(--a2)', borderColor: 'var(--a1)' }}
              >
                + {L.addFriend}
              </button>
              <button
                type="button"
                onClick={() => setShowDirectory((v) => !v)}
                className="card-panel press h-7 px-2.5 rounded-full text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                style={{
                  color: showDirectory ? 'var(--on-a1)' : 'var(--ink)',
                  background: showDirectory ? 'var(--a1)' : 'var(--surface)',
                }}
              >
                <span>{showDirectory ? (lang === 'ar' ? 'غرفتي' : 'My Room') : L.allRooms}</span>
                {incomingRequests.length > 0 && (
                  <span
                    className="w-4 h-4 rounded-full text-[9.5px] font-bold grid place-items-center"
                    style={{ background: '#7C3AED', color: '#FFFFFF' }}
                  >
                    {incomingRequests.length}
                  </span>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Host Incoming Join Requests Approval Banner */}
      {!isGuest && incomingRequests.length > 0 && (
        <div
          className="card-panel anim-up mt-3 p-3.5 rounded-2xl flex flex-col gap-2.5"
          style={{ borderColor: 'var(--line-strong)', boxShadow: '0 0 24px var(--halo)' }}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono-ed text-[10.5px] font-bold uppercase" style={{ color: 'var(--a2)' }}>
              🔔 {lang === 'ar' ? 'طلبات انضمام بانتظار موافقتك' : 'Pending Join Requests'} ({incomingRequests.length})
            </span>
          </div>
          {incomingRequests.map((req) => (
            <div key={req.id} className="flex items-center justify-between gap-2 pt-2" style={{ borderTop: '1px solid var(--line)' }}>
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-full overflow-hidden shrink-0">
                  <UserAvatar
                    photoUrl={req.requesterAvatarUrl}
                    name={req.requesterName || 'Student'}
                    avatarIdx={0}
                    size={32}
                    mood="focus"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{req.requesterName}</div>
                  <div className="text-[10.5px] truncate" style={{ color: 'var(--muted)' }}>
                    {req.roomName}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onRespondJoinRequest(req, 'accepted')}
                  className="primary-btn h-7 px-2.5 rounded-lg text-[10.5px] font-bold cursor-pointer"
                >
                  {lang === 'ar' ? 'قبول' : 'Accept'}
                </button>
                <button
                  type="button"
                  onClick={() => onRespondJoinRequest(req, 'rejected')}
                  className="card-panel press h-7 px-2.5 rounded-lg text-[10.5px] font-semibold cursor-pointer"
                  style={{ color: 'var(--muted)' }}
                >
                  {lang === 'ar' ? 'رفض' : 'Decline'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {isGuest ? (
        <div
          id="lounge-guest-lock"
          className="card-panel p-6 rounded-3xl text-center mt-6"
          style={{ borderColor: 'var(--line-strong)', boxShadow: '0 0 30px var(--halo)' }}
        >
          <StandaloneCatMascot mode="sleep" compact />
          <h1 className="font-ed text-xl font-bold mt-2 mb-0">{L.loungeLockTitle}</h1>
          <p className="text-xs mt-2 mb-0 leading-relaxed" style={{ color: 'var(--muted)' }}>
            {L.loungeLockSub}
          </p>
          <button type="button" id="room-create-account" onClick={onSignUp}
            className="primary-btn mt-5 w-full min-h-11 rounded-2xl text-sm font-bold cursor-pointer">
            {L.signupBtn}
          </button>
          <button type="button" id="room-sign-in" onClick={onSignInNow}
            className="card-panel press mt-2 w-full min-h-11 rounded-2xl text-sm font-semibold cursor-pointer"
            style={{ color: 'var(--ink)' }}>
            {L.loginBtn}
          </button>
        </div>
      ) : !activeRoom || showDirectory ? (
        renderDirectoryList()
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 mt-3">
            <div className="min-w-0">
              <h1 className="font-ed text-[23px] font-semibold leading-tight m-0 truncate">{activeRoom.name}</h1>
              <div className="text-[11.5px] mt-0.5" style={{ color: 'var(--muted)' }}>
                <span dir="ltr" className="tabular-nums">{activeCount}</span>{' '}{L.studyingNow} · {members.length}/{activeRoom.maxMembers}
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleRanks}
              className="card-panel press h-8 px-2.5 rounded-xl text-[11px] font-semibold shrink-0 cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              {hideAllRanks ? L.showRanks : L.hideRanks}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 mt-3.5 p-1 rounded-2xl" style={{ background: 'var(--surface)' }}>
            {(['members', 'prod', 'chat'] as const).map((k, idx) => (
              <button
                key={k}
                type="button"
                onClick={() => onChangeSeg(k)}
                className="press h-8 rounded-xl text-xs font-semibold border-0 cursor-pointer"
                style={{
                  background: loungeSeg === k ? 'var(--soft)' : 'transparent',
                  color: loungeSeg === k ? 'var(--ink)' : 'var(--muted)',
                }}
              >
                {L.segs[idx]}
              </button>
            ))}
          </div>

          {loungeSeg === 'members' && (
            <div className="grid grid-cols-3 gap-2 mt-3.5">
              {sorted.map((m, idx) => {
                const isMe = !!m.me;
                const lit = isMe ? privacy.broadcastLive && m.active : m.active;
                const hiddenRank = hideAllRanks || (isMe && privacy.hideRank) || m.hideRank;
                const rankText = hiddenRank
                  ? L.rankHidden
                  : idx === 0
                  ? '1st 🥇'
                  : idx === 1
                  ? '2nd 🥈'
                  : idx === 2
                  ? '3rd 🥉'
                  : `#${idx + 1}`;
                return (
                  <div
                    key={m.id}
                    className="card-panel p-2.5 rounded-2xl text-center relative overflow-hidden"
                    style={{
                      borderColor: lit ? 'var(--line-strong)' : 'var(--line)',
                      boxShadow: lit ? '0 0 18px var(--halo)' : 'none',
                      opacity: lit ? 1 : 0.72,
                    }}
                  >
                    <div className="flex items-center justify-between text-[9.5px] font-mono-ed mb-1.5">
                      <span style={{ color: 'var(--a2)' }}>{rankText}</span>
                      <span>{lit ? '🕯️' : '🌙'}</span>
                    </div>
                    <div
                      className="w-12 h-12 rounded-full mx-auto overflow-hidden"
                      style={{ border: `2px solid ${lit ? 'var(--a1)' : 'var(--line)'}` }}
                    >
                      <UserAvatar
                        photoUrl={m.avatarUrl}
                        name={m.name}
                        avatarIdx={m.avatarIdx}
                        size={48}
                        mood={lit ? m.mood : 'break'}
                      />
                    </div>
                    <div className="text-[11.5px] font-bold truncate mt-1.5">{isMe ? L.you : m.name}</div>
                    <div dir="ltr" className="font-mono-ed tabular text-[10.5px] mt-0.5" style={{ color: lit ? 'var(--a2)' : 'var(--muted)' }}>
                      {hiddenRank ? '••:••:••' : fmtHMS(m.sec)}
                    </div>
                    <button
                      type="button"
                      onClick={() => onWarmMember(isMe ? L.you : m.name)}
                      className="press mt-2 w-full h-6 rounded-lg text-[10px] font-semibold cursor-pointer"
                      style={{ background: 'var(--soft)', border: 'none', color: 'var(--ink)' }}
                    >
                      ✦
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {loungeSeg === 'prod' && (
            <div className="card-panel mt-3.5 p-4 rounded-2xl">
              <div className="text-sm font-bold">{L.prodTitle}</div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
                <span dir="ltr" className="tabular-nums">{activeCount}</span>{' '}{L.studyingNow}
              </div>
              <div className="mt-3.5 flex flex-col gap-2.5">
                {sorted.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold truncate">{m.me ? L.you : m.name}</span>
                    <span className="truncate flex-1 mx-2" style={{ color: 'var(--muted)' }}>
                      {m.task || '—'}
                    </span>
                    <span dir="ltr" className="font-mono-ed shrink-0" style={{ color: 'var(--a2)' }}>
                      {fmtHMS(m.sec)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {loungeSeg === 'chat' && (
            <div className="mt-3.5 flex flex-col gap-2.5">
              <div className="text-center font-mono-ed text-[10px] py-1" style={{ color: 'var(--muted)' }}>
                · {L.retention} ·
              </div>

              {chatMsgs.length === 0 && (
                <div className="card-panel p-5 rounded-2xl text-center">
                  <div className="text-xs font-bold">{L.emptyChatTitle}</div>
                  <div className="text-[11px] mt-1" style={{ color: 'var(--muted)' }}>
                    {L.emptyChatSub}
                  </div>
                </div>
              )}

              {chatMsgs.map((msg) => (
                <div key={msg.id} className="card-panel p-3 rounded-2xl flex items-start gap-2.5">
                  <span className="w-8 h-8 rounded-full overflow-hidden shrink-0">
                    <UserAvatar
                      photoUrl={msg.senderAvatarUrl}
                      name={msg.senderName}
                      avatarIdx={msg.senderAvatarIdx}
                      size={32}
                      mood="focus"
                    />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{msg.senderName}</span>
                      <span className="font-mono-ed text-[10px]" style={{ color: 'var(--muted)' }}>
                        {msg.time}
                      </span>
                    </div>
                    {msg.ticket ? (
                      <div className="mt-1.5 p-2.5 rounded-xl" style={{ background: 'var(--soft)', border: '1px dashed var(--a1)' }}>
                        <div className="text-[10px] font-bold" style={{ color: 'var(--a2)' }}>
                          🎟️ {L.ticketStamp}
                        </div>
                        <div className="text-xs font-semibold mt-0.5">{msg.ticket.title}</div>
                        <div className="font-mono-ed text-[10.5px] mt-0.5" style={{ color: 'var(--muted)' }}>
                          {msg.ticket.min} {L.min} {typeof msg.ticket.streak === 'number' ? `· 🔥 ${msg.ticket.streak}` : ''}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs mt-1 mb-0 leading-relaxed" style={{ color: 'var(--ink)' }}>
                        {msg.text}
                      </p>
                    )}
                  </div>
                </div>
              ))}

              <form onSubmit={handleChatSubmit} className="flex gap-2 mt-1">
                <input
                  type="text"
                  disabled={sending} maxLength={1000} aria-label={L.chatPh} value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={L.chatPh}
                  className="flex-1 h-10 rounded-xl px-3 text-xs"
                  style={{ background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--ink)' }}
                />
                <button type="submit" disabled={sending || !chatInput.trim()} className="primary-btn h-10 px-4 rounded-xl text-xs font-bold cursor-pointer">
                  {L.send}
                </button>
              </form>
            </div>
          )}
        </>
      )}

      {/* Real Friends & Requests Strip (Always visible in Lounge for signed-in users) */}
      {!isGuest && (() => {
        const incomingFriendReqs = friends.filter((f) => f.friendshipStatus === 'pending_incoming');
        const acceptedFriends = friends.filter((f) => f.friendshipStatus === 'accepted');
        return (
          <div className="card-panel mt-4 p-3.5 rounded-2xl">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-[11.5px] font-bold" style={{ color: 'var(--a2)' }}>
                  {L.myFriendsLive}
                </span>
                {incomingFriendReqs.length > 0 && (
                  <span
                    className="font-mono-ed text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                    style={{ background: 'var(--a1)', color: 'var(--on-a1)' }}
                  >
                    {incomingFriendReqs.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onOpenFriends}
                className="press text-[10.5px] font-bold px-2.5 h-6 rounded-full cursor-pointer"
                style={{ background: 'var(--soft)', border: '1px solid var(--a1)', color: 'var(--a2)' }}
              >
                + {L.addFriend}
              </button>
            </div>

            {incomingFriendReqs.length > 0 && (
              <div className="mb-3 flex flex-col gap-2">
                <div className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>
                  {L.incomingRequests}
                </div>
                {incomingFriendReqs.map((f) => (
                  <div
                    key={f.id}
                    className="p-2.5 rounded-xl flex items-center justify-between gap-2"
                    style={{ background: 'var(--bg)', border: '1px solid var(--a1)' }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-full overflow-hidden shrink-0">
                        <UserAvatar photoUrl={f.avatarUrl} name={f.name} avatarIdx={f.avatarIdx} size={28} mood="focus" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{f.name}</div>
                        {f.handle && (
                          <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
                            {f.handle}
                          </div>
                        )}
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

            {acceptedFriends.length === 0 ? (
              <div className="text-[11px] py-1" style={{ color: 'var(--muted)' }}>
                {L.emptyFriendsSub}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {acceptedFriends.map((f) => {
                  const isStudying = f.status === 'studying';
                  const isOnline = f.status === 'online';
                  const isBreak = f.status === 'break';
                  const dotColor = isStudying
                    ? 'var(--a1)'
                    : isOnline
                      ? 'var(--a2)'
                      : isBreak
                        ? 'var(--muted)'
                        : 'var(--line-strong)';
                  const statusLabel = isStudying
                    ? f.roomName
                      ? `${L.friendFocusingNow} · ${f.roomName}`
                      : L.friendFocusingNow
                    : isOnline
                      ? L.friendOnline
                      : isBreak
                        ? L.onBreak
                        : L.friendOffline;
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl"
                      style={{
                        background: isStudying ? 'var(--soft)' : 'var(--bg)',
                        border: `1px solid ${isStudying ? 'var(--a1)' : 'var(--line)'}`,
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative w-8 h-8 shrink-0">
                          <span className="w-8 h-8 rounded-full overflow-hidden block">
                            <UserAvatar
                              photoUrl={f.avatarUrl}
                              name={f.name}
                              avatarIdx={f.avatarIdx}
                              size={32}
                              mood={isStudying ? 'focus' : 'break'}
                            />
                          </span>
                          <span
                            className="absolute -bottom-0.5 -end-0.5 w-2.5 h-2.5 rounded-full"
                            style={{
                              background: dotColor,
                              border: '2px solid var(--surface)',
                              boxShadow: isStudying ? '0 0 8px var(--a1)' : 'none',
                            }}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{f.name}</div>
                          <div
                            className="text-[10.5px] truncate font-medium"
                            style={{ color: isStudying ? 'var(--a2)' : isOnline ? 'var(--ink)' : 'var(--muted)' }}
                          >
                            {isStudying ? '🕯️ ' : ''}
                            {statusLabel}
                          </div>
                        </div>
                      </div>
                      {f.roomId && f.roomName && (
                        <button
                          type="button"
                          onClick={() => onJoinFriendRoom(f.roomId!, f.roomName!)}
                          className="press h-7 px-2.5 rounded-lg text-[10.5px] font-bold shrink-0 cursor-pointer"
                          style={{ background: 'var(--surface)', border: '1px solid var(--a1)', color: 'var(--a2)' }}
                        >
                          {L.joinRoomBtn}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
