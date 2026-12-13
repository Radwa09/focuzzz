'use client';

import React, { useState } from 'react';
import { TXT } from '@/data/i18n';
import { ChatMessage, FriendItem, LangKey, PrivacySettings, RoomMember } from '@/types/focuzzz';
import { AvatarSVG } from './MascotAndAvatars';

function fmtHMS(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function LoungeTab({
  lang,
  roomName,
  members,
  chatMsgs,
  friends,
  privacy,
  hideAllRanks,
  loungeSeg,
  onChangeSeg,
  onToggleRanks,
  onOpenRooms,
  onOpenFriends,
  onWarmMember,
  onSendChat,
  onJoinFriendRoom,
}: {
  lang: LangKey;
  roomName: string;
  members: RoomMember[];
  chatMsgs: ChatMessage[];
  friends: FriendItem[];
  privacy: PrivacySettings;
  hideAllRanks: boolean;
  loungeSeg: 'members' | 'prod' | 'chat';
  onChangeSeg: (s: 'members' | 'prod' | 'chat') => void;
  onToggleRanks: () => void;
  onOpenRooms: () => void;
  onOpenFriends: () => void;
  onWarmMember: (name: string) => void;
  onSendChat: (text: string) => void;
  onJoinFriendRoom: (room: string) => void;
}) {
  const L = TXT[lang];
  const [chatInput, setChatInput] = useState('');
  const sorted = [...members].sort((a, b) => b.sec - a.sec);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput.trim());
    setChatInput('');
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 pb-3" style={{ borderBottom: '1px solid var(--line)' }}>
        <span className="font-mono-ed text-[10.5px] uppercase" style={{ color: 'var(--muted)' }}>
          {L.studyRoom}
        </span>
        <div className="flex items-center gap-1.5">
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
            onClick={onOpenRooms}
            className="card-panel press h-7 px-2.5 rounded-full text-[11px] font-semibold cursor-pointer"
            style={{ color: 'var(--ink)' }}
          >
            {L.allRooms}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 mt-3">
        <div>
          <h1 className="font-ed text-[24px] font-semibold leading-tight m-0">{roomName}</h1>
          <div className="text-[11.5px] mt-0.5" style={{ color: 'var(--muted)' }}>
            14 {L.studyingNow} · 50 max
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleRanks}
          className="card-panel press h-8 px-2.5 rounded-xl text-[11px] font-semibold cursor-pointer"
          style={{ color: 'var(--muted)' }}
        >
          {hideAllRanks ? L.showRanks : L.hideRanks}
        </button>
      </div>

      {/* Sub-tabs */}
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
        <>
          <div className="grid grid-cols-3 gap-2 mt-3.5">
            {sorted.map((m, idx) => {
              const isMe = !!m.me;
              const lit = isMe ? privacy.broadcastLive : m.active;
              const hideMyRank = isMe && privacy.hideRank;
              const rankText = hideAllRanks || hideMyRank ? L.rankHidden : idx === 0 ? '1st 🥇' : idx === 1 ? '2nd 🥈' : idx === 2 ? '3rd 🥉' : `#${idx + 1}`;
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
                  <div className="w-12 h-12 rounded-full mx-auto overflow-hidden" style={{ border: `2px solid ${lit ? 'var(--a1)' : 'var(--line)'}` }}>
                    <AvatarSVG look={m.look} size={48} mood={lit ? m.mood : 'break'} />
                  </div>
                  <div className="text-[11.5px] font-bold truncate mt-1.5">
                    {isMe ? L.you : m.name[lang]}
                  </div>
                  <div dir="ltr" className="font-mono-ed tabular text-[10.5px] mt-0.5" style={{ color: lit ? 'var(--a2)' : 'var(--muted)' }}>
                    {hideMyRank ? '••:••:••' : fmtHMS(m.sec)}
                  </div>
                  <button
                    type="button"
                    onClick={() => onWarmMember(isMe ? L.you : m.name[lang])}
                    className="press mt-2 w-full h-6 rounded-lg text-[10px] font-semibold cursor-pointer"
                    style={{ background: 'var(--soft)', border: 'none', color: 'var(--ink)' }}
                  >
                    ✦
                  </button>
                </div>
              );
            })}
          </div>

          {/* Friends Live Strip */}
          {friends.length > 0 && (
            <div className="card-panel mt-4 p-3 rounded-2xl">
              <div className="text-[11px] font-bold mb-2" style={{ color: 'var(--a2)' }}>
                {L.myFriendsLive}
              </div>
              <div className="flex flex-col gap-2">
                {friends.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-full overflow-hidden shrink-0">
                        <AvatarSVG look={f.look} size={28} mood={f.status === 'studying' ? 'focus' : 'break'} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{f.name[lang]}</div>
                        <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
                          {f.status === 'studying' ? `${f.room?.[lang]} · ${fmtHMS(f.sec)}` : L.onBreak}
                        </div>
                      </div>
                    </div>
                    {f.status === 'studying' && f.room && (
                      <button
                        type="button"
                        onClick={() => onJoinFriendRoom(f.room![lang])}
                        className="press h-7 px-2.5 rounded-lg text-[10.5px] font-bold shrink-0 cursor-pointer"
                        style={{ background: 'var(--soft)', border: '1px solid var(--a1)', color: 'var(--ink)' }}
                      >
                        {L.joinRoomBtn}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {loungeSeg === 'prod' && (
        <div className="card-panel mt-3.5 p-4 rounded-2xl">
          <div className="text-sm font-bold">{L.prodTitle}</div>
          <div className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
            {L.prodSub}
          </div>
          <div className="mt-3.5 flex flex-col gap-2.5">
            {sorted.slice(0, 4).map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold truncate">{m.me ? L.you : m.name[lang]}</span>
                <span className="truncate flex-1 mx-2" style={{ color: 'var(--muted)' }}>
                  {m.task[lang]}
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
          {chatMsgs.map((msg) => {
            const sender = members[msg.memberIdx] || members[0];
            return (
              <div key={msg.id} className="card-panel p-3 rounded-2xl flex items-start gap-2.5">
                <span className="w-8 h-8 rounded-full overflow-hidden shrink-0">
                  <AvatarSVG look={sender.look} size={32} mood={sender.mood} />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{sender.me ? L.you : sender.name[lang]}</span>
                    <span className="font-mono-ed text-[10px]" style={{ color: 'var(--muted)' }}>
                      {msg.time}
                    </span>
                  </div>
                  {msg.ticket ? (
                    <div
                      className="mt-1.5 p-2.5 rounded-xl"
                      style={{ background: 'var(--soft)', border: '1px dashed var(--a1)' }}
                    >
                      <div className="text-[10px] font-bold" style={{ color: 'var(--a2)' }}>
                        🎟️ {L.ticketStamp}
                      </div>
                      <div className="text-xs font-semibold mt-0.5">{msg.ticket.title}</div>
                      <div className="font-mono-ed text-[10.5px] mt-0.5" style={{ color: 'var(--muted)' }}>
                        {msg.ticket.min} {L.min} · 🔥 12
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs mt-1 mb-0 leading-relaxed" style={{ color: 'var(--ink)' }}>
                      {msg.text}
                    </p>
                  )}
                </div>
              </div>
            );
          })}

          <form onSubmit={handleChatSubmit} className="flex gap-2 mt-1">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={L.chatPh}
              className="flex-1 h-10 rounded-xl px-3 text-xs"
              style={{ background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            />
            <button type="submit" className="primary-btn h-10 px-4 rounded-xl text-xs font-bold cursor-pointer">
              {L.send}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
