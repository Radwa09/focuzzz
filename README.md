**Mobile 1.1.1** — Follow [MOBILE_RELEASE.md](MOBILE_RELEASE.md) for the shared web database, Android build and verification. The original standalone SQL setup below is for legacy installations only.

<div align="center">

<img src="./public/icon.svg" alt="Focuzzz Mascot" width="92" height="92" />

# Focuzzz

**Your cozy midnight sanctuary for distraction-free solo focus & YPT-style live co-study rooms.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-focuzzz--web.vercel.app-8B5CF6?style=for-the-badge&logo=vercel&logoColor=white)](https://focuzzz-web.vercel.app)
[![PWA Ready](https://img.shields.io/badge/PWA-Installable-38BDF8?style=for-the-badge&logo=pwa&logoColor=white)](https://focuzzz-web.vercel.app/manifest.json)
[![Android APK](https://img.shields.io/badge/Android-APK%20CI%20Build-FB923C?style=for-the-badge&logo=android&logoColor=white)](https://github.com/Radwa09/focuzzz/actions)
[![Next.js 15](https://img.shields.io/badge/Next.js-15%20App%20Router-09090B?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![Supabase](https://img.shields.io/badge/Supabase-Auth%20%26%20Realtime-6366F1?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)

</div>

---

## Overview

Most productivity timers feel sterile and isolating, while social study apps often overwhelm learners with clutter. **Focuzzz** bridges the gap: it pairs a serene, tactile **midnight study sanctuary** (complete with a state-aware sleeping/studying cat mascot and 4 dark/cozy themes) with **Yeolpumta (YPT)-style live co-study rooms**, embedded Arabic YouTube courses, and real-time streak & session persistence backed by **Supabase**.

- **Adaptive Mobile-First Experience:** Renders edge-to-edge (`100dvh`) as an installable standalone PWA / native Android app on mobile devices, and floats inside a centered `393×852px` mobile shell on desktop screens.
- **Full Bilingual Support:** Live **Arabic (RTL)** and **English (LTR)** switching with crisp **Cairo**, **IBM Plex Sans Arabic**, and geometric `tabular-nums` typography.
- **4 Selectable Dark & Cozy Themes:** **Obsidian Minimal**, **Cosmic Orbit**, **Midnight Café**, and **Midnight Abyss** via the interactive **Theme Studio**.

---

## Core Features

### 1. Focus Timer & State-Aware Cat Mascot
- **Count-Up & Pomodoro Modes:** Open-ended count-up stopwatch (`00:00 → ∞`) alongside `25m`, `50m`, `60m`, and `90m` Pomodoro presets with automatic session completion at `00:00`.
- **4-Hour Daily Focus Goal Ring & Streak:** Real-time header progress ring (`today_minutes / daily_goal_minutes`) and consecutive-day streak badge (`🔥`) calculated directly from completed study sessions.
- **Living Mascot (`zZz` ↔ Studying):** The standalone theme-adaptive cat mascot naps peacefully with floating `z Z z` particles while idle or on break, wakes up on login input focus, and puts on cozy headphones with an open book as soon as your focus timer starts.
- **Ambient Sound Pills:** Balanced `2×2` ambient atmosphere selector (*Late Night Rain*, *Deep Orbit*, *Quiet Library*, *Warm Café*).

### 2. Guest Mode vs. Authenticated Account Sync
- **First-Launch Welcome Screen:** Clean choice between **Sign In / Sign Up** and **Continue as Guest (Solo Focus)**, plus a prominent one-tap **`Sign In`** button in the header of every tab while in Guest Mode.
- **Guest Mode (Solo Study — No Account Required):** Full access to the solo Focus Timer, local daily Tasks (`localStorage`), local daily/weekly stats & streak, and browsing Courses.
- **Authenticated Sync (Supabase Auth):** Unlocks Live Study Rooms (`Lounge`), Friends (`+ Add Friend`), permanent compressed `320×320` profile photo uploads to **Supabase Storage** (`avatars` bucket + `profiles.avatar_url` + Auth metadata with `referrerPolicy="no-referrer"`), cross-device streak & task syncing, and automatic one-time Guest-to-Account task migration on login.

### 3. Live Co-Study Lounge (YPT-Style Study Rooms)
- **Real-Time Desk Lamps & Ticking Timers:** Powered by **Supabase Realtime Presence & Broadcast** (`focuzzz-room:<roomId>`), displaying live `studying` vs. `break` desk-lamp states, real user avatars, live ticking timers, and dynamic ranking (up to **50 members** per room).
- **Invite Links (`?invite=...`):** Parse room invite codes from URLs or pasted invite links and join rooms immediately after authentication.
- **180-Day Room Chat & Session Receipts:** Persistent room chat filtered to the last 180 days, live **Send Warmth (`✦`)** sparks, and perforated **Café/Cinema Ticket Session Receipts** shareable to room chat with one tap.
- **Friendly Guest Lock State:** Guests opening the **Lounge** tab see a clear sleeping-cat lock card inviting them to sign in to study alongside friends.

### 4. Tasks & Embedded YouTube Courses
- **Per-User Task Workspace:** Strict `eq('user_id', user.id)` Supabase CRUD with inline editing (title, tag, target minutes, linked YouTube lesson or custom URL). Tapping **Start ▶** collapses the task into a sleek active banner above the timer.
- **Collapsible YouTube Mini-Player:** Tapping **Watch Lesson 🎬** opens an in-app `youtube-nocookie.com/embed/...` mini-player right above the ticking timer so you can study and watch simultaneously.
- **Courses & Community Uploads:** Curated Arabic YouTube courses (*Data Engineering*, *SQL & Databases*, *Python for Data*, *ETL & Pipelines*, *ML Basics*) plus **`+ Upload Course`** with automatic YouTube video ID extraction and **Public 🌐 / Private 🔒** visibility toggle. *(Full structured learning roadmaps live on the companion **Pathly** web platform.)*

### 5. Focus Pulse, Privacy Controls & Private Admin Monitor
- **Analytics (`tabular-nums`):** Crisp geometric counters for `Today`, `Tasks done`, `Streak`, and a 7-day (`Sat`–`Fri`) vertical pill bar chart.
- **Granular Privacy Controls:** Live toggles for **Broadcast Live Studying**, **Hide My Rank**, **Study Buddy Matching** (OFF by default), and **Auto-Mute Room Chat While Focusing**.
- **Role-Gated Admin Activity Monitor:** Visible only to admin accounts (`profiles.is_admin = true`), displaying registered users, `last_seen_at` active heartbeats, total focus hours, and a live chronological co-study feed (*who logged in, which room they joined, and who else was studying alongside them*).

---

## Tech Stack & Architecture

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js 15 (App Router), React 19, TypeScript 5 |
| **Styling** | Tailwind CSS 3, CSS custom properties (4 dark/cozy themes), Cairo & Inter fonts |
| **Backend & Auth** | Supabase (`@supabase/supabase-js`) — PostgreSQL, Email/Password & Magic Link Auth, Row Level Security (RLS) |
| **Realtime & Storage** | Supabase Realtime (Presence, Broadcast, `postgres_changes`), Supabase Storage (`avatars` bucket) |
| **PWA** | Web App Manifest (`public/manifest.json`), Service Worker (`public/sw.js`), 192px & 512px PNG + SVG icons |
| **Android Native** | Capacitor (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `app.focuzzz.mobile`) |
| **CI / Deployment** | Vercel (Web/PWA auto-deploy on `main`), GitHub Actions (`.github/workflows/android-apk.yml` automated APK builds) |

### Folder Structure

```text
focuzzz-app/
├── .github/workflows/
│   └── android-apk.yml          # Automated GitHub Actions CI pipeline for Focuzzz.apk
├── android/                     # Native Capacitor Android project (Gradle)
├── app/
│   ├── globals.css              # 4 themes, adaptive mobile shell, animations
│   ├── layout.tsx               # PWA metadata, Google Fonts, ServiceWorkerRegister
│   └── page.tsx                 # App entry point
├── components/
│   ├── AdminMonitor.tsx         # Role-gated Admin Activity Monitor (users + co-study feed)
│   ├── AuthScreen.tsx           # Welcome screen, Supabase Auth form & Sleeping-Cat Auth Gate
│   ├── CoursesTab.tsx           # Structured YouTube courses, community uploads & Pathly footer
│   ├── FocusTab.tsx             # Giant timer, Goal Ring, mascot, 2x2 mood pills & room strip
│   ├── FocuzzzApp.tsx           # Main client orchestrator, Realtime engine & state sync
│   ├── LoungeTab.tsx            # YPT-style ranked pods, 180d chat, friends & Guest lock card
│   ├── MascotAndAvatars.tsx     # State-aware Cat Mascot, UserAvatar (no-referrer) & Café window
│   ├── Modals.tsx               # Ticket Receipt, Theme Studio, Upload Course, Rooms & Friends
│   ├── PulseTab.tsx             # Stats, 7-day bar chart, photo upload/picker & privacy toggles
│   ├── ServiceWorkerRegister.tsx# Registers /sw.js for standalone PWA support
│   ├── TasksTab.tsx             # Per-user task CRUD, inline editor & YouTube lesson linking
│   └── YouTubeMiniPlayer.tsx    # Collapsible youtube-nocookie.com mini-player
├── data/
│   ├── courses.ts               # Curated Arabic YouTube courses & extractYouTubeId()
│   ├── i18n.ts                  # Complete Arabic (RTL) & English (LTR) dictionaries
│   └── rooms.ts                 # Illustrated character avatar presets
├── lib/
│   ├── focuzzzBackend.ts        # Supabase Auth, profiles, tasks, sessions, rooms & admin APIs
│   ├── storage.ts               # Offline-first localStorage helper
│   └── supabase.ts              # Supabase client initialization & public config
├── public/
│   ├── icon.svg                 # Vector sleeping-cat mascot icon
│   ├── icon-192.png             # 192x192 PWA & Android icon
│   ├── icon-512.png             # 512x512 PWA & Android icon
│   ├── manifest.json            # Standalone PWA manifest
│   └── sw.js                    # Network-first PWA Service Worker
├── supabase/
│   ├── admin_activity_migration.sql # Profiles trigger, activity_logs table & admin RLS policies
│   └── schema.sql               # Core optional Focuzzz tables & RLS
├── types/
│   └── focuzzz.ts               # Shared TypeScript interfaces
└── capacitor.config.json        # Capacitor Android config pointing to live Vercel URL
```

---

## Local Setup & Database Configuration

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Radwa09/focuzzz.git
cd focuzzz
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your Supabase project details (never commit `.env.local` or real secrets):

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_or_anon_key
NEXT_PUBLIC_FOCUZZZ_WEB_ORIGIN=https://focuzzz-study.vercel.app
```

> `NEXT_PUBLIC_SUPABASE_ANON_KEY` is also supported automatically as a fallback if `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is not set.

### 3. Apply Supabase SQL Migrations

For the mobile release, first read [MOBILE_RELEASE.md](MOBILE_RELEASE.md) for the required schema, authentication callbacks and rollout checks. The optional tables alone do not provide the full application schema.

Open your **Supabase Dashboard → SQL Editor** and run:
1. [`supabase/admin_activity_migration.sql`](./supabase/admin_activity_migration.sql) — ensures `profiles` tracking columns (`email`, `display_name`, `avatar_url`, `is_admin`, `last_seen_at`), installs the `on_auth_user_created_focuzzz` trigger, creates `public.activity_logs`, enables Realtime, and applies strict RLS policies.
2. *(Optional)* [`supabase/schema.sql`](./supabase/schema.sql) — creates auxiliary tables if starting from a blank Supabase project.

Ensure a public Storage bucket named `avatars` exists in **Supabase Storage** for permanent profile photo uploads.

### 4. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Deployment & Android APK Pipeline

### Web & PWA (Vercel)
- Connected directly to the `main` branch of `Radwa09/focuzzz`.
- Every push to `main` triggers an automatic Next.js production build and deploys to **https://focuzzz-web.vercel.app**.
- Mobile browsers can install **Focuzzz** directly via **Add to Home Screen** using `public/manifest.json` and `public/sw.js`.

### Native Android APK (Capacitor + GitHub Actions)
- `capacitor.config.json` configures `appId: "app.focuzzz.mobile"` with `server.url: "https://focuzzz-web.vercel.app"`, so every Vercel deployment automatically reflects inside the installed Android app without requiring a manual reinstall.
- Every push to `main` triggers [`.github/workflows/android-apk.yml`](./.github/workflows/android-apk.yml), which:
  1. Installs dependencies on Node 22 and sets up JDK 21 + Android SDK.
  2. Runs `npx cap copy android` and verifies `https://focuzzz-web.vercel.app` is bundled in `android/app/src/main/assets/capacitor.config.json`.
  3. Compiles `android/app/build/outputs/apk/debug/app-debug.apk` via `./gradlew assembleDebug`.
  4. Uploads **`Focuzzz.apk`** as the **`Focuzzz-Android-APK`** artifact in the **GitHub Actions** tab (downloadable for 90 days).

To build locally with Android Studio / JDK 21 installed:

```bash
npx cap sync android
cd android
./gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```

---

<div align="center">
  Built with focus, warmth, and zero green. 🌙
</div>
