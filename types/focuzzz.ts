export type ThemeKey =
  | 'obsidian'
  | 'amoled'
  | 'cosmic'
  | 'cafe'
  | 'abyss'
  | 'espresso'
  | 'slate'
  | 'crimson'
  | 'lavender';
export type LangKey = 'ar' | 'en';
export type TabKey = 'focus' | 'tasks' | 'lounge' | 'path' | 'pulse';
export type TimerMode = 'up' | number;
export type MoodKey = 'rain' | 'orbit' | 'library' | 'cafe';
export type TaskTagKey = 'study' | 'build' | 'review';
export type AuthMode = 'login' | 'signup' | 'app';

export interface BilingualText {
  ar: string;
  en: string;
}

export interface AvatarLook {
  bg: string;
  skin: string;
  hair: string;
  shirt: string;
  kind: 'bun' | 'beanie' | 'astro' | 'cat';
}

export interface UserProfile {
  id: string;
  email?: string;
  displayName: string;
  username?: string;
  avatarUrl?: string | null;
  avatarIdx: number;
  dailyGoalMinutes: number;
  isAdmin?: boolean;
  createdAt?: string;
  lastSeenAt?: string;
}

export type ActivityEventType =
  | 'user_signed_up'
  | 'user_logged_in'
  | 'room_joined'
  | 'focus_session_completed';

export interface ActivityLogEntry {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  userAvatarUrl?: string | null;
  eventType: ActivityEventType;
  roomId?: string | null;
  roomName?: string | null;
  coPresentUserIds: string[];
  coPresentNames: string[];
  durationMinutes?: number | null;
  createdAt: string;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  avatarIdx: number;
  createdAt?: string;
  lastSeenAt?: string;
  totalFocusMinutes: number;
  isAdmin?: boolean;
}

export interface YouTubeLesson {
  id: string;
  videoId: string;
  title: BilingualText;
  channel: string;
  duration: string;
  subjectKey: string;
  url: string;
}

export interface StructuredCourse {
  id: string;
  subjectKey: 'data-eng' | 'sql' | 'python' | 'etl' | 'ml';
  title: BilingualText;
  instructor: string;
  level: BilingualText;
  totalDuration: string;
  playlistUrl: string;
  lessons: YouTubeLesson[];
}

export interface CommunityCourse {
  id: string;
  title: string;
  desc: string;
  cat: string;
  author: string;
  isPublic: boolean;
  enrolled: boolean;
  dur: string;
  url: string;
  videoId: string;
  res?: string;
}

export interface VideoWatchProgress {
  watchedSec: number;
  durationSec: number;
  percent: number;
  completed: boolean;
  updatedAt?: string;
}

export interface TaskItem {
  id: string;
  title: string;
  tag: TaskTagKey;
  min: number;
  done: boolean;
  skill?: string;
  lessonId?: string;
  ytUrl?: string;
  watchedSec?: number;
  durationSec?: number;
  videoCompleted?: boolean;
}

export interface RoomMember {
  id: string;
  userId: string;
  name: string;
  sec: number;
  active: boolean;
  mood: 'focus' | 'sleepy' | 'break';
  me?: boolean;
  hideRank?: boolean;
  avatarUrl?: string | null;
  avatarIdx: number;
  task: string;
}

export interface ChatMessage {
  id: string;
  userId?: string;
  senderName: string;
  senderAvatarUrl?: string | null;
  senderAvatarIdx: number;
  time: string;
  text?: string;
  ticket?: {
    title: string;
    min: number;
    streak?: number;
  };
}

export interface StudyRoom {
  id: string;
  name: string;
  inviteCode?: string;
  cat?: string;
  memberCount: number;
  maxMembers: number;
  isPrivate?: boolean;
  requiresApproval?: boolean;
  rules?: string;
  rulesVersion?: number;
  hostId?: string;
  hostName?: string;
  hostAvatarUrl?: string | null;
}

export interface RoomJoinRequest {
  id: string;
  roomId: string;
  roomName?: string;
  requesterId: string;
  requesterName?: string;
  requesterAvatarUrl?: string | null;
  hostId: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface FriendItem {
  id: string;
  friendshipId?: string;
  userId: string;
  name: string;
  handle: string;
  email?: string;
  friendshipStatus: 'accepted' | 'pending_incoming' | 'pending_outgoing';
  status: 'studying' | 'online' | 'break' | 'offline';
  roomName?: string;
  roomId?: string;
  taskTitle?: string;
  sec: number;
  avatarUrl?: string | null;
  avatarIdx: number;
  lastSeenAt?: string;
}

export interface PrivacySettings {
  broadcastLive: boolean;
  hideRank: boolean;
  studyBuddy: boolean;
  autoMuteChat: boolean;
  strictFocusLock: boolean;
  muteFriendAlerts: boolean;
}

export interface SessionReceipt {
  title: string;
  min: number;
  durationSec?: number;
  streak: number;
  time: string;
  shared: boolean;
}

export interface TopBannerAlert {
  type: 'task' | 'friend';
  text: string;
  roomId?: string;
  roomName?: string;
}

export interface LiveTrack {
  id: string;
  slug: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
}

export interface LiveSkill {
  id: string;
  slug: string;
  title: string;
  description: string;
  exercise: string;
  done: boolean;
}
