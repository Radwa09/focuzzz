import { CommunityCourse, SkillNode, StructuredCourse, YouTubeLesson } from '@/types/focuzzz';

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

export const INITIAL_COMMUNITY_COURSES: CommunityCourse[] = [
  {
    id: 'cc-1',
    title: 'سلسلة SQL العملية لمهندسي البيانات',
    desc: '12 درسًا تطبيقيًا مع ملفات تمارين حقيقية في PostgreSQL.',
    cat: 'SQL',
    author: 'سارة',
    isPublic: true,
    enrolled: true,
    dur: '12 درس',
    url: 'https://www.youtube.com/watch?v=HXV3zeQKqGY',
    videoId: 'HXV3zeQKqGY',
  },
  {
    id: 'cc-2',
    title: 'مدخل سريع إلى Python & Pandas',
    desc: 'تنظيف وتحليل البيانات في 8 حلقات قصيرة وممتعة.',
    cat: 'Python',
    author: 'عمر',
    isPublic: true,
    enrolled: false,
    dur: '8 دروس',
    url: 'https://www.youtube.com/watch?v=vmEHCJofslg',
    videoId: 'vmEHCJofslg',
  },
];

export const PATH_MODULES = [
  { ar: 'الأساسيات', en: 'Foundations' },
  { ar: 'نمذجة البيانات', en: 'Data Modeling' },
  { ar: 'خطوط البيانات', en: 'Pipelines & ETL' },
  { ar: 'البيانات الضخمة', en: 'Big Data' },
  { ar: 'السحابة والتشغيل', en: 'Cloud & Ops' },
];

export const PATH_SKILLS: SkillNode[] = [
  {
    name: 'Python for Data',
    moduleIdx: 0,
    done: true,
    min: 310,
    lessonVideoId: 'vmEHCJofslg',
    lessonTitle: { ar: 'تنظيف البيانات باستخدام Python & Pandas', en: 'Python & Pandas Data Cleaning' },
    prereq: { ar: 'أساسيات البرمجة', en: 'Basic programming' },
    outcome: { ar: 'بناء سكربتات تنظيف وتحويل ملفات CSV و JSON.', en: 'Build clean Python scripts for CSV/JSON.' },
    exercise: { ar: 'تنظيف ملف مبيعات من 10,000 صف وحفظه بصيغة Parquet.', en: 'Clean a 10k-row sales dataset and export Parquet.' },
  },
  {
    name: 'SQL Essentials',
    moduleIdx: 0,
    done: true,
    min: 420,
    lessonVideoId: 'HXV3zeQKqGY',
    lessonTitle: { ar: 'إتقان SQL Joins و Window Functions', en: 'Mastering SQL Joins & Window Functions' },
    prereq: { ar: 'لا يوجد', en: 'None' },
    outcome: { ar: 'كتابة استعلامات تحليلية متقدمة باستخدام CTEs و Joins.', en: 'Write analytical queries with CTEs and Joins.' },
    exercise: { ar: 'حساب الاحتفاظ الشهري للمستخدمين باستخدام Window Functions.', en: 'Compute monthly user retention with Window Functions.' },
  },
  {
    name: 'Dimensional Modeling',
    moduleIdx: 1,
    done: false,
    min: 95,
    lessonVideoId: 'bWIZqtlpouA',
    lessonTitle: { ar: 'تصميم Star Schema وجداول الحقائق', en: 'Star Schema & Fact Table Design' },
    prereq: { ar: 'SQL Essentials', en: 'SQL Essentials' },
    outcome: { ar: 'تصميم مستودع بيانات سريع للتحليلات والتقارير.', en: 'Design fast analytical Star Schemas.' },
    exercise: { ar: 'تصميم جدول حقائق للمبيعات مع 4 جداول أبعاد.', en: 'Model a sales fact table with 4 dimensions.' },
  },
  {
    name: 'ETL & Apache Airflow',
    moduleIdx: 2,
    done: false,
    min: 60,
    lessonVideoId: 'K9AnJ9_ZAXE',
    lessonTitle: { ar: 'بناء وجدولة خطوط ETL عبر Airflow', en: 'Building & Scheduling ETL DAGs in Airflow' },
    prereq: { ar: 'Python + SQL', en: 'Python + SQL' },
    outcome: { ar: 'بناء خط بيانات يومي موثوق مع إعادة المحاولة التلقائية.', en: 'Build reliable daily ETL DAGs with retries.' },
    exercise: { ar: 'سحب بيانات يومية من API وحفظها في PostgreSQL.', en: 'Ingest daily API data into PostgreSQL.' },
  },
  {
    name: 'ML Data Pipelines',
    moduleIdx: 3,
    done: false,
    min: 0,
    lessonVideoId: 'i_LwzRVP7bg',
    lessonTitle: { ar: 'تجهيز البيانات لتعلم الآلة', en: 'Feature Engineering & ML Pipelines' },
    prereq: { ar: 'Python for Data', en: 'Python for Data' },
    outcome: { ar: 'تجهيز ميزات البيانات لتدريب نماذج تعلم الآلة.', en: 'Prepare clean feature sets for ML models.' },
    exercise: { ar: 'بناء Feature Pipeline متكامل لبيانات العملاء.', en: 'Build an end-to-end customer feature pipeline.' },
  },
];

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
