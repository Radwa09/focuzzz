'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { loadAdminMonitorData, subscribeAdminActivityRealtime } from '@/lib/focuzzzBackend';
import { ActivityLogEntry, AdminUserSummary, LangKey } from '@/types/focuzzz';
import { UserAvatar } from './MascotAndAvatars';

function formatRelativeTime(iso: string | undefined, lang: LangKey): string {
  if (!iso) return lang === 'ar' ? 'غير معروف' : 'Unknown';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 90) return lang === 'ar' ? 'نشط الآن' : 'Active now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return lang === 'ar' ? `منذ ${min} د` : `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return lang === 'ar' ? `منذ ${hr} س` : `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return lang === 'ar' ? `منذ ${days} ي` : `${days}d ago`;
}

function isRecentlyActive(iso?: string): boolean {
  if (!iso) return false;
  return Date.now() - new Date(iso).getTime() < 5 * 60 * 1000;
}

export function AdminMonitor({ lang }: { lang: LangKey }) {
  const ar = lang === 'ar';
  const [open, setOpen] = useState(false);
  const [subTab, setSubTab] = useState<'feed' | 'users'>('feed');
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    const res = await loadAdminMonitorData();
    setUsers(res.users);
    setLogs(res.logs);
    setErrMsg(res.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    refresh();
    const unsub = subscribeAdminActivityRealtime(() => {
      refresh();
    });
    return unsub;
  }, [open, refresh]);

  const activeNowCount = users.filter((u) => isRecentlyActive(u.lastSeenAt)).length;

  const renderEventSentence = (ev: ActivityLogEntry) => {
    const others = ev.coPresentNames.filter((n) => n && n !== ev.userName);
    if (ev.eventType === 'room_joined') {
      const room = ev.roomName || (ar ? 'غرفة مذاكرة' : 'a study room');
      if (others.length > 0) {
        return ar
          ? `${ev.userName} انضم إلى «${room}» مع ${others.join(' و ')}`
          : `${ev.userName} joined “${room}” alongside ${others.join(' & ')}`;
      }
      return ar ? `${ev.userName} انضم إلى «${room}»` : `${ev.userName} joined “${room}”`;
    }
    if (ev.eventType === 'focus_session_completed') {
      const mins = ev.durationMinutes || 1;
      return ar
        ? `${ev.userName} أنهى جلسة تركيز لمدة ${mins} د${ev.roomName ? ` في «${ev.roomName}»` : ''}`
        : `${ev.userName} finished a ${mins}m focus session${ev.roomName ? ` in “${ev.roomName}”` : ''}`;
    }
    if (ev.eventType === 'user_signed_up') {
      return ar ? `${ev.userName} أنشأ حسابًا جديدًا في Focuzzz ✨` : `${ev.userName} signed up to Focuzzz ✨`;
    }
    return ar ? `${ev.userName} سجّل الدخول إلى Focuzzz` : `${ev.userName} logged in to Focuzzz`;
  };

  const badgeStyle = (type: ActivityLogEntry['eventType']) => {
    if (type === 'room_joined') return { bg: 'rgba(56,189,248,0.16)', col: '#7DD3FC', label: ar ? 'انضمام غرفة' : 'Room Join' };
    if (type === 'focus_session_completed') return { bg: 'rgba(251,146,60,0.16)', col: '#FDBA74', label: ar ? 'جلسة تركيز' : 'Focus Done' };
    if (type === 'user_signed_up') return { bg: 'rgba(139,92,246,0.18)', col: '#C084FC', label: ar ? 'تسجيل جديد' : 'Sign Up' };
    return { bg: 'var(--soft)', col: 'var(--a2)', label: ar ? 'دخول' : 'Login' };
  };

  return (
    <section
      id="admin-activity-monitor"
      className="card-panel mt-4 rounded-2xl overflow-hidden"
      style={{ borderColor: 'var(--a1)', boxShadow: '0 0 24px var(--halo)' }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full p-4 flex items-center justify-between gap-2 bg-transparent border-0 text-start cursor-pointer"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase"
              style={{ background: 'var(--a1)', color: 'var(--on-a1)' }}
            >
              ADMIN
            </span>
            <h2 className="font-ed text-lg font-bold m-0 truncate" style={{ color: 'var(--ink)' }}>
              {ar ? 'مراقب النشاط المباشر' : 'Admin Activity Monitor'}
            </h2>
          </div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
            {ar
              ? 'المستخدمون المسجّلون وسجل التواجد المشترك في الغرف'
              : 'Registered users & real-time room co-study timeline'}
          </div>
        </div>
        <span className="text-xs font-bold shrink-0" style={{ color: 'var(--a2)' }}>
          {open ? '▲' : '▼'}
        </span>
      </button>

      {open && (
        <div className="px-4 pb-4 pt-1" style={{ borderTop: '1px solid var(--line)' }}>
          {/* Summary Counters + Refresh */}
          <div className="flex items-center justify-between gap-2 mt-2.5">
            <div className="flex items-center gap-2 font-sans tabular-nums text-[11px]">
              <span className="px-2.5 py-1 rounded-full font-bold" style={{ background: 'var(--soft)', color: 'var(--ink)' }}>
                {users.length} {ar ? 'مستخدم' : 'users'}
              </span>
              <span
                className="px-2.5 py-1 rounded-full font-bold"
                style={{ background: 'rgba(56,189,248,0.16)', color: '#7DD3FC' }}
              >
                ● {activeNowCount} {ar ? 'نشط الآن' : 'active'}
              </span>
            </div>
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              className="card-panel press h-7 px-2.5 rounded-lg text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
              style={{ color: 'var(--a2)' }}
            >
              {loading ? '…' : ar ? 'تحديث ↻' : 'Refresh ↻'}
            </button>
          </div>

          {/* Sub-Tabs: Co-Study Feed vs Registered Users */}
          <div className="grid grid-cols-2 gap-1.5 mt-3 p-1 rounded-xl" style={{ background: 'var(--bg)' }}>
            <button
              type="button"
              onClick={() => setSubTab('feed')}
              className="press h-8 rounded-lg text-[11px] font-bold border-0 cursor-pointer"
              style={{
                background: subTab === 'feed' ? 'var(--soft)' : 'transparent',
                color: subTab === 'feed' ? 'var(--ink)' : 'var(--muted)',
              }}
            >
              {ar ? 'سجل الغرف والنشاط' : 'Co-Study Feed'} ({logs.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('users')}
              className="press h-8 rounded-lg text-[11px] font-bold border-0 cursor-pointer"
              style={{
                background: subTab === 'users' ? 'var(--soft)' : 'transparent',
                color: subTab === 'users' ? 'var(--ink)' : 'var(--muted)',
              }}
            >
              {ar ? 'المستخدمون المسجّلون' : 'Registered Users'} ({users.length})
            </button>
          </div>

          {errMsg && (
            <div className="mt-2.5 p-2.5 rounded-xl text-[11px]" style={{ background: 'rgba(244,63,94,0.12)', color: '#FDA4AF' }}>
              {errMsg}
            </div>
          )}

          {subTab === 'feed' ? (
            <div className="mt-3 flex flex-col gap-2 max-h-[300px] overflow-y-auto no-scrollbar">
              {logs.length === 0 ? (
                <div className="text-center text-xs py-5" style={{ color: 'var(--muted)' }}>
                  {ar ? 'لا توجد أحداث مسجّلة بعد.' : 'No activity events recorded yet.'}
                </div>
              ) : (
                logs.map((ev) => {
                  const badge = badgeStyle(ev.eventType);
                  return (
                    <div
                      key={ev.id}
                      className="p-2.5 rounded-xl flex items-start gap-2.5"
                      style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                    >
                      <span className="w-8 h-8 rounded-full overflow-hidden shrink-0">
                        <UserAvatar photoUrl={ev.userAvatarUrl} name={ev.userName} avatarIdx={0} size={32} mood="focus" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className="px-1.5 py-0.5 rounded text-[9.5px] font-bold"
                            style={{ background: badge.bg, color: badge.col }}
                          >
                            {badge.label}
                          </span>
                          <span className="font-sans tabular-nums text-[10px]" style={{ color: 'var(--muted)' }}>
                            {formatRelativeTime(ev.createdAt, lang)}
                          </span>
                        </div>
                        <p className="text-[11.5px] leading-snug mt-1 mb-0" style={{ color: 'var(--ink)' }}>
                          {renderEventSentence(ev)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="mt-3 flex flex-col gap-2 max-h-[300px] overflow-y-auto no-scrollbar">
              {users.length === 0 ? (
                <div className="text-center text-xs py-5" style={{ color: 'var(--muted)' }}>
                  {ar ? 'لا يوجد مستخدمون مسجّلون بعد.' : 'No registered users found yet.'}
                </div>
              ) : (
                users.map((u) => {
                  const online = isRecentlyActive(u.lastSeenAt);
                  const hrs = (u.totalFocusMinutes / 60).toFixed(1);
                  const joined = u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—';
                  return (
                    <div
                      key={u.id}
                      className="p-2.5 rounded-xl flex items-center justify-between gap-2.5"
                      style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-full overflow-hidden shrink-0" style={{ border: `1.5px solid ${online ? '#38BDF8' : 'var(--line)'}` }}>
                          <UserAvatar photoUrl={u.avatarUrl} name={u.displayName} avatarIdx={u.avatarIdx} size={36} mood="focus" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate" style={{ color: 'var(--ink)' }}>
                            {u.displayName}
                          </div>
                          <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
                            {u.email || joined}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[9.5px] font-sans tabular-nums">
                            <span style={{ color: online ? '#7DD3FC' : 'var(--muted)' }}>
                              {online ? '● ' : ''}
                              {formatRelativeTime(u.lastSeenAt, lang)}
                            </span>
                            <span style={{ color: 'var(--muted)' }}>·</span>
                            <span style={{ color: 'var(--muted)' }}>{joined}</span>
                          </div>
                        </div>
                      </div>
                      <div className="text-end shrink-0 font-sans tabular-nums">
                        <div className="text-xs font-bold" style={{ color: 'var(--a2)' }}>
                          {hrs}h
                        </div>
                        <div className="text-[9.5px]" style={{ color: 'var(--muted)' }}>
                          {ar ? 'إجمالي' : 'total'}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
