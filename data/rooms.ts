import {
  AvatarLook,
  ChatMessage,
  FriendItem,
  RoomMember,
  StudyRoom,
  TaskItem,
} from '@/types/focuzzz';

export const MY_FRIEND_CODE = 'FOCUZZZ-LAYAN-26';

export const AVATAR_PRESETS: AvatarLook[] = [
  { bg: '#2C1F42', skin: '#F4C7A6', hair: '#271E35', shirt: '#FB923C', kind: 'bun' },
  { bg: '#1D3354', skin: '#EBC2A0', hair: '#1E2538', shirt: '#38BDF8', kind: 'beanie' },
  { bg: '#272047', skin: '#F2C9AC', hair: '#3B2C59', shirt: '#8B5CF6', kind: 'astro' },
  { bg: '#38223C', skin: '#FCE5D6', hair: '#4A2C4F', shirt: '#F472B6', kind: 'cat' },
];

export const DEFAULT_TASKS: TaskItem[] = [
  {
    id: 1,
    title: { ar: 'مراجعة SQL Joins و CTEs', en: 'Review SQL Joins & CTEs' },
    tag: 'study',
    min: 45,
    done: false,
    skill: 'SQL Essentials',
    lessonId: 'ls-sql-1',
  },
  {
    id: 2,
    title: { ar: 'تنظيف ملف مبيعات بـ Pandas', en: 'Clean sales CSV with Pandas' },
    tag: 'build',
    min: 60,
    done: false,
    skill: 'Python for Data',
    lessonId: 'ls-py-1',
  },
  {
    id: 3,
    title: { ar: 'بناء أول ETL Pipeline', en: 'Build first ETL Pipeline' },
    tag: 'review',
    min: 35,
    done: true,
    skill: 'ETL & Apache Airflow',
    lessonId: 'ls-etl-1',
  },
];

export const INITIAL_MEMBERS: RoomMember[] = [
  {
    id: 'm1',
    name: { ar: 'سارة', en: 'Sara' },
    sec: 15420,
    active: true,
    mood: 'focus',
    look: AVATAR_PRESETS[3],
    task: { ar: 'تطبيق SQL Window Functions', en: 'SQL Window Functions' },
  },
  {
    id: 'm2',
    name: { ar: 'عمر', en: 'Omar' },
    sec: 13210,
    active: true,
    mood: 'sleepy',
    look: AVATAR_PRESETS[1],
    task: { ar: 'تنظيف بيانات Pandas', en: 'Pandas Data Cleaning' },
  },
  {
    id: 'm3',
    name: { ar: 'يوسف', en: 'Youssef' },
    sec: 11890,
    active: true,
    mood: 'focus',
    look: AVATAR_PRESETS[2],
    task: { ar: 'تصميم Star Schema', en: 'Star Schema Design' },
  },
  {
    id: 'm4',
    name: { ar: 'نور', en: 'Nour' },
    sec: 10940,
    active: false,
    mood: 'break',
    look: AVATAR_PRESETS[0],
    task: { ar: 'استراحة قهوة سريعة', en: 'Quick tea break' },
  },
  {
    id: 'm5',
    name: { ar: 'أنتِ', en: 'You' },
    sec: 11100,
    active: true,
    mood: 'focus',
    me: true,
    look: AVATAR_PRESETS[0],
    task: { ar: 'مراجعة SQL Joins', en: 'Review SQL Joins' },
  },
  {
    id: 'm6',
    name: { ar: 'كريم', en: 'Karim' },
    sec: 8420,
    active: true,
    mood: 'sleepy',
    look: AVATAR_PRESETS[1],
    task: { ar: 'جدولة Airflow DAGs', en: 'Airflow DAGs' },
  },
];

export const INITIAL_CHAT: ChatMessage[] = [
  { id: 'c1', memberIdx: 0, time: '22:14', text: 'المصباح مضاء والقهوة دافئة — هيا ننجز جلسة SQL اليوم 🕯️' },
  { id: 'c2', memberIdx: 1, time: '22:28', text: 'خلصت أول 20 دقيقة في Pandas، مستمر!' },
  { id: 'c3', memberIdx: 2, time: '22:41', ticket: { title: 'تصميم Star Schema', min: 50 } },
];

export const STUDY_ROOMS: StudyRoom[] = [
  { id: 'r1', name: { ar: 'ليالي هندسة البيانات', en: 'Data Eng Late Nights' }, cat: 'Data Eng', now: 14, max: 50 },
  { id: 'r2', name: { ar: 'مقهى بايثون الهادئ', en: 'Quiet Python Café' }, cat: 'Python', now: 22, max: 50 },
  { id: 'r3', name: { ar: 'ماراثون SQL وقواعد البيانات', en: 'SQL & DB Marathon' }, cat: 'SQL', now: 9, max: 50 },
  { id: 'r4', name: { ar: 'غرفة سهر خاصة (دعوة)', en: 'Private Midnight Club' }, cat: 'Invite', now: 6, max: 50, priv: true },
];

export const INITIAL_FRIENDS: FriendItem[] = [
  {
    id: 'f1',
    name: { ar: 'سارة', en: 'Sara' },
    handle: '@sara.data',
    status: 'studying',
    room: { ar: 'ليالي هندسة البيانات', en: 'Data Eng Late Nights' },
    sec: 5050,
    look: AVATAR_PRESETS[3],
  },
  {
    id: 'f2',
    name: { ar: 'نور', en: 'Nour' },
    handle: '@nour.sql',
    status: 'break',
    room: { ar: 'مقهى بايثون الهادئ', en: 'Quiet Python Café' },
    sec: 2800,
    look: AVATAR_PRESETS[0],
  },
];

export const SUGGESTED_PEERS = [
  { id: 'p1', name: { ar: 'طارق', en: 'Tarek' }, handle: '@tarek.etl', track: 'ETL & Airflow', look: AVATAR_PRESETS[2] },
  { id: 'p2', name: { ar: 'مريم', en: 'Mariam' }, handle: '@mariam.ml', track: 'ML Basics', look: AVATAR_PRESETS[3] },
];
