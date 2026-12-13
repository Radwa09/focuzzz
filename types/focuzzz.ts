export type ThemeKey = 'obsidian' | 'cosmic' | 'cafe' | 'abyss';
export type LangKey = 'ar' | 'en';
export type TabKey = 'focus' | 'tasks' | 'lounge' | 'path' | 'pulse';
export type TimerMode = 'up' | 25 | 50 | 60 | 90;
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

export interface TaskItem {
  id: number;
  title: BilingualText;
  tag: TaskTagKey;
  min: number;
  done: boolean;
  skill?: string;
  lessonId?: string;
  ytUrl?: string;
  isNew?: boolean;
}

export interface RoomMember {
  id: string;
  name: BilingualText;
  sec: number;
  active: boolean;
  mood: 'focus' | 'sleepy' | 'break';
  me?: boolean;
  look: AvatarLook;
  task: BilingualText;
}

export interface ChatMessage {
  id: string;
  memberIdx: number;
  time: string;
  text?: string;
  ticket?: {
    title: string;
    min: number;
  };
}

export interface StudyRoom {
  id: string;
  name: BilingualText;
  cat: string;
  now: number;
  max: number;
  priv?: boolean;
}

export interface FriendItem {
  id: string;
  name: BilingualText;
  handle: string;
  status: 'studying' | 'break' | 'offline';
  room?: BilingualText;
  sec: number;
  look: AvatarLook;
}

export interface PrivacySettings {
  broadcastLive: boolean;
  hideRank: boolean;
  studyBuddy: boolean;
  autoMuteChat: boolean;
}

export interface SessionReceipt {
  title: string;
  min: number;
  time: string;
  shared: boolean;
}

export interface TopBannerAlert {
  type: 'task' | 'friend';
  text: string;
  roomName?: string;
}

export interface SkillNode {
  name: string;
  moduleIdx: number;
  done: boolean;
  min: number;
  lessonVideoId: string;
  lessonTitle: BilingualText;
  prereq: BilingualText;
  outcome: BilingualText;
  exercise: BilingualText;
}
