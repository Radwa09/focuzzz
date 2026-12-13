import { StructuredCourse, YouTubeLesson } from '@/types/focuzzz';

export const SUBJECTS = [
  { key: 'all', ar: 'الكل', en: 'All', col: '#A78BFA' },
  { key: 'data-eng', ar: 'هندسة البيانات', en: 'Data Engineering', col: '#38BDF8' },
  { key: 'sql', ar: 'SQL وقواعد البيانات', en: 'SQL & Databases', col: '#FDBA74' },
  { key: 'python', ar: 'بايثون للبيانات', en: 'Python for Data', col: '#C084FC' },
  { key: 'etl', ar: 'خطوط ETL', en: 'ETL & Pipelines', col: '#FB923C' },
  { key: 'ml', ar: 'تعلم الآلة', en: 'ML Basics', col: '#7DD3FC' },
] as const;

export const STRUCTURED_COURSES: StructuredCourse[] = [
  {
    id: 'sc-de',
    subjectKey: 'data-eng',
    title: {
      ar: 'مقدمة شاملة في هندسة البيانات',
      en: 'Complete Data Engineering Foundations',
    },
    instructor: 'أكاديمية البيانات العربية · Data Eng',
    level: { ar: 'مبتدئ ← متوسط', en: 'Beginner → Intermediate' },
    totalDuration: '4h 15m',
    playlistUrl: 'https://www.youtube.com/watch?v=qWNHsaszXRs',
    lessons: [
      {
        id: 'ls-de-1',
        videoId: 'qWNHsaszXRs',
        title: { ar: 'ما هي هندسة البيانات وخارطة الطريق؟', en: 'What is Data Engineering & Roadmap' },
        channel: 'Data Engineering Arabic',
        duration: '24:15',
        subjectKey: 'data-eng',
        url: 'https://www.youtube.com/watch?v=qWNHsaszXRs',
      },
      {
        id: 'ls-de-2',
        videoId: 'bWIZqtlpouA',
        title: { ar: 'تصميم مستودع البيانات Star Schema', en: 'Data Warehouse & Star Schema Design' },
        channel: 'Data Engineering Arabic',
        duration: '31:40',
        subjectKey: 'data-eng',
        url: 'https://www.youtube.com/watch?v=bWIZqtlpouA',
      },
    ],
  },
  {
    id: 'sc-sql',
    subjectKey: 'sql',
    title: {
      ar: 'إتقان SQL و Window Functions بالعربي',
      en: 'Mastering SQL Joins & Window Functions',
    },
    instructor: 'Elzero / SQL Mastery Arabic',
    level: { ar: 'عملي تطبيقي', en: 'Hands-on' },
    totalDuration: '3h 40m',
    playlistUrl: 'https://www.youtube.com/watch?v=HXV3zeQKqGY',
    lessons: [
      {
        id: 'ls-sql-1',
        videoId: 'HXV3zeQKqGY',
        title: { ar: 'شرح SQL Joins و CTEs بأمثلة عملية', en: 'SQL Joins & CTEs Explained Simply' },
        channel: 'SQL Mastery Arabic',
        duration: '28:10',
        subjectKey: 'sql',
        url: 'https://www.youtube.com/watch?v=HXV3zeQKqGY',
      },
      {
        id: 'ls-sql-2',
        videoId: 'Ww71knvhQ-s',
        title: { ar: 'شرح دوال النافذة ROW_NUMBER و RANK', en: 'Window Functions: ROW_NUMBER & RANK' },
        channel: 'SQL Mastery Arabic',
        duration: '22:45',
        subjectKey: 'sql',
        url: 'https://www.youtube.com/watch?v=Ww71knvhQ-s',
      },
    ],
  },
  {
    id: 'sc-py',
    subjectKey: 'python',
    title: {
      ar: 'بايثون و Pandas لتحليل وتنظيف البيانات',
      en: 'Python & Pandas for Data Analysis',
    },
    instructor: 'Codezilla / Python Data',
    level: { ar: 'مبتدئ', en: 'Beginner' },
    totalDuration: '5h 10m',
    playlistUrl: 'https://www.youtube.com/watch?v=vmEHCJofslg',
    lessons: [
      {
        id: 'ls-py-1',
        videoId: 'vmEHCJofslg',
        title: { ar: 'تنظيف البيانات ومعالجة القيم المفقودة بـ Pandas', en: 'Cleaning Data & Missing Values with Pandas' },
        channel: 'Python Arabic',
        duration: '36:20',
        subjectKey: 'python',
        url: 'https://www.youtube.com/watch?v=vmEHCJofslg',
      },
      {
        id: 'ls-py-2',
        videoId: 'rfscVS0vtbw',
        title: { ar: 'كتابة سكربتات Python سريعة لمعالجة CSV/JSON', en: 'Fast Python Scripts for CSV & JSON' },
        channel: 'Python Arabic',
        duration: '29:05',
        subjectKey: 'python',
        url: 'https://www.youtube.com/watch?v=rfscVS0vtbw',
      },
    ],
  },
  {
    id: 'sc-etl',
    subjectKey: 'etl',
    title: {
      ar: 'بناء خطوط ETL وجدولة Apache Airflow',
      en: 'Building ETL Pipelines & Apache Airflow',
    },
    instructor: 'Cloud & Pipelines Arabic',
    level: { ar: 'متوسط', en: 'Intermediate' },
    totalDuration: '3h 25m',
    playlistUrl: 'https://www.youtube.com/watch?v=K9AnJ9_ZAXE',
    lessons: [
      {
        id: 'ls-etl-1',
        videoId: 'K9AnJ9_ZAXE',
        title: { ar: 'بناء أول ETL Pipeline كامل من API إلى PostgreSQL', en: 'End-to-End ETL Pipeline: API to Postgres' },
        channel: 'Pipelines Arabic',
        duration: '34:50',
        subjectKey: 'etl',
        url: 'https://www.youtube.com/watch?v=K9AnJ9_ZAXE',
      },
      {
        id: 'ls-etl-2',
        videoId: '5peQZjNA_jo',
        title: { ar: 'جدولة المهام وبناء DAGs في Apache Airflow', en: 'Scheduling DAGs with Apache Airflow' },
        channel: 'Pipelines Arabic',
        duration: '27:30',
        subjectKey: 'etl',
        url: 'https://www.youtube.com/watch?v=5peQZjNA_jo',
      },
    ],
  },
  {
    id: 'sc-ml',
    subjectKey: 'ml',
    title: {
      ar: 'أساسيات تعلم الآلة Machine Learning',
      en: 'Machine Learning Basics & Workflows',
    },
    instructor: 'AI & ML Arabic',
    level: { ar: 'مبتدئ ← متوسط', en: 'Beginner → Intermediate' },
    totalDuration: '4h 00m',
    playlistUrl: 'https://www.youtube.com/watch?v=i_LwzRVP7bg',
    lessons: [
      {
        id: 'ls-ml-1',
        videoId: 'i_LwzRVP7bg',
        title: { ar: 'مفاهيم Supervised Learning و Feature Engineering', en: 'Supervised Learning & Feature Engineering' },
        channel: 'ML Arabic',
        duration: '32:10',
        subjectKey: 'ml',
        url: 'https://www.youtube.com/watch?v=i_LwzRVP7bg',
      },
    ],
  },
];

export const ALL_LESSONS: YouTubeLesson[] = STRUCTURED_COURSES.flatMap((c) => c.lessons);

/** Extracts an 11-char YouTube video ID from standard watch, youtu.be, shorts, or embed URLs. */
export function extractYouTubeId(rawUrl: string): string {
  const url = (rawUrl || '').trim();
  if (!url) return 'qWNHsaszXRs';
  const patterns = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube(?:-nocookie)?\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = url.match(re);
    if (m?.[1]) return m[1];
  }
  if (/^[a-zA-Z0-9_-]{11}$/.test(url)) return url;
  return 'qWNHsaszXRs';
}
