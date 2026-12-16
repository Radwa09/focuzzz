import { StructuredCourse, YouTubeLesson } from '@/types/focuzzz';

export const SUBJECTS = [
  { key: 'all', ar: 'الكل', en: 'All', col: '#A78BFA' },
  { key: 'data-eng', ar: 'هندسة البيانات', en: 'Data Engineering', col: '#38BDF8' },
  { key: 'sql', ar: 'SQL وقواعد البيانات', en: 'SQL & Databases', col: '#FDBA74' },
  { key: 'python', ar: 'بايثون للبيانات', en: 'Python for Data', col: '#C084FC' },
  { key: 'etl', ar: 'خطوط ETL', en: 'ETL & Pipelines', col: '#FB923C' },
  { key: 'ml', ar: 'تعلم الآلة', en: 'ML Basics', col: '#7DD3FC' },
] as const;

/**
 * Every video below was verified live via YouTube oEmbed (HTTP 200) and the durations
 * were read from the real video metadata. Course totals are the exact sum of their lessons.
 * Note: these are English-language videos; Arabic labels are translated titles.
 */
export const STRUCTURED_COURSES: StructuredCourse[] = [
  {
    id: 'sc-de',
    subjectKey: 'data-eng',
    title: {
      ar: 'أساسيات هندسة البيانات: خارطة الطريق والنمذجة',
      en: 'Data Engineering Foundations: Roadmap & Modeling',
    },
    instructor: 'techTFQ · Pragmatic Works',
    level: { ar: 'مبتدئ', en: 'Beginner' },
    totalDuration: '20m',
    playlistUrl: 'https://www.youtube.com/watch?v=f1biHhDyoS4',
    lessons: [
      {
        id: 'ls-de-1',
        videoId: 'f1biHhDyoS4',
        title: { ar: 'خارطة طريق مهندس البيانات 2026', en: 'Data Engineer Roadmap 2026' },
        channel: 'techTFQ',
        duration: '10:43',
        subjectKey: 'data-eng',
        url: 'https://www.youtube.com/watch?v=f1biHhDyoS4',
      },
      {
        id: 'ls-de-2',
        videoId: 'mPnnygpy2lY',
        title: { ar: 'مخطط النجمة Star Schema في 10 دقائق', en: 'Star Schema in 10 Minutes' },
        channel: 'Pragmatic Works',
        duration: '9:26',
        subjectKey: 'data-eng',
        url: 'https://www.youtube.com/watch?v=mPnnygpy2lY',
      },
    ],
  },
  {
    id: 'sc-sql',
    subjectKey: 'sql',
    title: {
      ar: 'SQL من الصفر ودوال النافذة',
      en: 'SQL Full Course & Window Functions',
    },
    instructor: 'freeCodeCamp.org · techTFQ',
    level: { ar: 'عملي تطبيقي', en: 'Hands-on' },
    totalDuration: '4h 45m',
    playlistUrl: 'https://www.youtube.com/watch?v=HXV3zeQKqGY',
    lessons: [
      {
        id: 'ls-sql-1',
        videoId: 'HXV3zeQKqGY',
        title: { ar: 'كورس SQL كامل لقواعد البيانات للمبتدئين', en: 'SQL Tutorial – Full Database Course for Beginners' },
        channel: 'freeCodeCamp.org',
        duration: '4:20:39',
        subjectKey: 'sql',
        url: 'https://www.youtube.com/watch?v=HXV3zeQKqGY',
      },
      {
        id: 'ls-sql-2',
        videoId: 'Ww71knvhQ-s',
        title: { ar: 'دوال النافذة RANK و DENSE_RANK و LEAD/LAG', en: 'SQL Window Functions: RANK, DENSE_RANK, LEAD/LAG' },
        channel: 'techTFQ',
        duration: '24:54',
        subjectKey: 'sql',
        url: 'https://www.youtube.com/watch?v=Ww71knvhQ-s',
      },
    ],
  },
  {
    id: 'sc-py',
    subjectKey: 'python',
    title: {
      ar: 'بايثون و Pandas لتحليل البيانات',
      en: 'Python & Pandas for Data Analysis',
    },
    instructor: 'Keith Galli · freeCodeCamp.org',
    level: { ar: 'مبتدئ', en: 'Beginner' },
    totalDuration: '5h 27m',
    playlistUrl: 'https://www.youtube.com/watch?v=vmEHCJofslg',
    lessons: [
      {
        id: 'ls-py-1',
        videoId: 'vmEHCJofslg',
        title: { ar: 'تحليل البيانات بـ Pandas: قراءة وفلترة وتجميع', en: 'Complete Pandas Data Science Tutorial' },
        channel: 'Keith Galli',
        duration: '1:00:26',
        subjectKey: 'python',
        url: 'https://www.youtube.com/watch?v=vmEHCJofslg',
      },
      {
        id: 'ls-py-2',
        videoId: 'rfscVS0vtbw',
        title: { ar: 'كورس بايثون كامل للمبتدئين', en: 'Learn Python – Full Course for Beginners' },
        channel: 'freeCodeCamp.org',
        duration: '4:26:52',
        subjectKey: 'python',
        url: 'https://www.youtube.com/watch?v=rfscVS0vtbw',
      },
    ],
  },
  {
    id: 'sc-etl',
    subjectKey: 'etl',
    title: {
      ar: 'خطوط ETL وجدولة Apache Airflow',
      en: 'ETL Pipelines & Apache Airflow',
    },
    instructor: 'Data Network · coder2j',
    level: { ar: 'متوسط', en: 'Intermediate' },
    totalDuration: '2h 33m',
    playlistUrl: 'https://www.youtube.com/watch?v=R0nctNQh-Kg',
    lessons: [
      {
        id: 'ls-etl-1',
        videoId: 'R0nctNQh-Kg',
        title: { ar: 'بناء ETL Pipeline كامل بـ Python و PostgreSQL', en: 'End-to-End ETL Pipeline with Python & PostgreSQL' },
        channel: 'Data Network',
        duration: '32:26',
        subjectKey: 'etl',
        url: 'https://www.youtube.com/watch?v=R0nctNQh-Kg',
      },
      {
        id: 'ls-etl-2',
        videoId: 'K9AnJ9_ZAXE',
        title: { ar: 'كورس Apache Airflow للمبتدئين', en: 'Airflow Tutorial for Beginners – Full Course' },
        channel: 'coder2j',
        duration: '2:01:12',
        subjectKey: 'etl',
        url: 'https://www.youtube.com/watch?v=K9AnJ9_ZAXE',
      },
    ],
  },
  {
    id: 'sc-ml',
    subjectKey: 'ml',
    title: {
      ar: 'أساسيات تعلم الآلة Machine Learning',
      en: 'Machine Learning Basics',
    },
    instructor: 'freeCodeCamp.org',
    level: { ar: 'مبتدئ', en: 'Beginner' },
    totalDuration: '3h 53m',
    playlistUrl: 'https://www.youtube.com/watch?v=i_LwzRVP7bg',
    lessons: [
      {
        id: 'ls-ml-1',
        videoId: 'i_LwzRVP7bg',
        title: { ar: 'تعلم الآلة للجميع: كورس كامل', en: 'Machine Learning for Everybody – Full Course' },
        channel: 'freeCodeCamp.org',
        duration: '3:53:53',
        subjectKey: 'ml',
        url: 'https://www.youtube.com/watch?v=i_LwzRVP7bg',
      },
    ],
  },
];

export const ALL_LESSONS: YouTubeLesson[] = STRUCTURED_COURSES.flatMap((c) => c.lessons);

/** Extracts an 11-char YouTube video ID from watch, youtu.be, shorts, live, or embed URLs. Returns '' if none. */
export function extractYouTubeId(rawUrl: string): string {
  const url = (rawUrl || '').trim();
  if (!url) return '';
  const patterns = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube(?:-nocookie)?\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/live\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = url.match(re);
    if (m?.[1]) return m[1];
  }
  if (/^[a-zA-Z0-9_-]{11}$/.test(url)) return url;
  return '';
}

/** Extracts a YouTube playlist id (`list=`) if present. Returns '' if none. */
export function extractYouTubePlaylistId(rawUrl: string): string {
  const m = (rawUrl || '').match(/[?&]list=([a-zA-Z0-9_-]{10,})/);
  return m?.[1] || '';
}
