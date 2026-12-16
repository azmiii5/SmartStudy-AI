# SmartStudy AI

Platform belajar personal berbasis kecerdasan buatan (AI) untuk membantu siswa memahami materi pelajaran, merangkum teks maupun dokumen PDF, berlatih soal kuis adaptif, menyusun jadwal belajar, hingga memantau perkembangan belajar secara nyata.

---

## Arsitektur & Teknologi

| Lapisan | Teknologi |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, React Router, Lucide React, Recharts, KaTeX, PDF.js |
| **Backend** | Node.js, Express.js (ES Modules + TypeScript), Zod, Multer, Express Rate Limit, Helmet, PDF.js |
| **Database & Auth** | Supabase Auth, Supabase PostgreSQL (13 tabel + Row Level Security), Supabase Storage |
| **AI Engine** | OpenRouter Chat Completions API (`OPENROUTER_API_KEY` hanya di backend) |

---

## Struktur Direktori

```text
smartstudy-ai/
├── client/
│   ├── src/
│   │   ├── components/       # UI primitives, ProtectedRoute, MarkdownRenderer (KaTeX)
│   │   ├── contexts/         # AuthContext, ThemeContext
│   │   ├── layouts/          # AppLayout (sidebar, dark/light toggle), AuthLayout
│   │   ├── pages/            # Dashboard, AI Tutor, Smart Summary, Quiz, Adaptive, Flashcards, Learning Path, Planner, Progress, Daily Challenge, Auth, Profile
│   │   ├── services/         # supabaseClient, apiClient
│   │   ├── types/            # TypeScript interfaces
│   │   └── utils/            # Konstanta jenjang, kelas, mata pelajaran, gaya penjelasan
│   ├── .env.example
│   └── package.json
├── server/
│   ├── src/
│   │   ├── config/           # env loader & aiConfig (konfigurasi model terpusat)
│   │   ├── middleware/       # requireAuth (verifikasi JWT + user-scoped RLS client), errorHandler
│   │   ├── routes/           # aiRoutes, tutorRoutes, summaryRoutes, quizRoutes, studyRoutes, flashcardRoutes, learningPathRoutes, dailyChallengeRoutes, progressRoutes, profileRoutes
│   │   ├── services/         # aiService (OpenRouter), supabaseService, activityService
│   │   └── utils/            # pdfExtractor (validasi magic byte & PDF.js)
│   ├── .env.example
│   └── package.json
├── database/
│   └── schema.sql            # 13 tabel, indeks FK, RLS policies, & storage bucket
└── README.md
```

---

## 1. Setup Supabase Database & Storage

1. Buat project baru di [Supabase](https://supabase.com).
2. Buka **SQL Editor** di dashboard Supabase, lalu salin dan jalankan seluruh isi file [`database/schema.sql`](database/schema.sql).
   - Script ini akan membuat 13 tabel (`profiles`, `conversations`, `messages`, `study_materials`, `summaries`, `quizzes`, `quiz_questions`, `quiz_attempts`, `flashcards`, `study_plans`, `study_sessions`, `learning_progress`, `achievements`).
   - Seluruh tabel dilindungi **Row Level Security (RLS)** sehingga pengguna hanya dapat mengakses datanya sendiri.
   - Bucket Storage privat `study-materials` (maks. 10 MB, khusus PDF) juga dibuat otomatis beserta kebijakannya.
3. Di menu **Project Settings → API**, catat:
   - `Project URL` (`SUPABASE_URL`)
   - `anon / public key` (`SUPABASE_ANON_KEY`)
4. *(Opsional)* Di **Authentication → Providers → Email**, kamu dapat menonaktifkan *Confirm email* selama pengujian lokal agar pendaftaran langsung masuk ke dashboard.

---

## 2. Setup OpenRouter AI

1. Daftar / masuk ke [OpenRouter](https://openrouter.ai) dan buat API key di halaman Keys.
2. Secara default `server/.env.example` menggunakan router gratis `openrouter/free` dan daftar fallback `OPENROUTER_FALLBACK_MODELS`.
3. Kamu dapat mengganti model kapan saja cukup lewat variabel environment `OPENROUTER_MODEL` di `server/.env` tanpa mengubah kode aplikasi.
4. **Penting:** Jangan pernah menaruh `OPENROUTER_API_KEY` di frontend (`client/.env`) atau melakukan commit file `.env` ke Git.

---

## 3. Konfigurasi Environment Variables

Salin file contoh environment di kedua folder:

### Backend (`server/.env`)
```env
PORT=5000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173

OPENROUTER_API_KEY=your_api_key
OPENROUTER_MODEL=openrouter/free
OPENROUTER_FALLBACK_MODELS=meta-llama/llama-3.3-70b-instruct:free,qwen/qwen-2.5-72b-instruct:free
OPENROUTER_APP_NAME=SmartStudy AI
OPENROUTER_SITE_URL=http://localhost:5173
AI_TIMEOUT_MS=45000

SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_supabase_anon_key
```

### Frontend (`client/.env`)
```env
VITE_API_URL=http://localhost:5000
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

---

## 4. Menjalankan Secara Lokal

### Instalasi dependensi
```bash
npm run install:all
```
Atau manual per folder:
```bash
cd server && npm install
cd ../client && npm install
```

### Menjalankan Development Server
Buka dua terminal terpisah:

Terminal 1 (Backend Express API di `http://localhost:5000`):
```bash
npm run dev:server
```

Terminal 2 (Frontend React Vite di `http://localhost:5173`):
```bash
npm run dev:client
```

---

## 5. Pengujian & Build Produksi

Jalankan pengecekan TypeScript, unit/integration tests, dan build produksi:

```bash
# Typecheck server & client
npm run typecheck

# Jalankan test suite (Vitest + Supertest + React Testing Library)
npm test

# Build produksi server & client
npm run build
```

---

## 6. Endpoint API Backend

Semua endpoint privat mewajibkan header `Authorization: Bearer <supabase_access_token>`.

- `GET /api/health` — Status layanan & kesiapan konfigurasi
- `GET /api/profile`, `PUT /api/profile` — Profil belajar siswa
- `POST /api/ai/chat` — AI Tutor (mendukung SSE streaming & riwayat percakapan)
- `POST /api/ai/summary` — Smart Summary dari teks atau PDF (maks. 10 MB via PDF.js)
- `POST /api/ai/quiz` — Quiz Generator terstruktur
- `POST /api/ai/explain` — Analisis AI untuk jawaban kuis yang salah
- `POST /api/ai/flashcards` — Pembuat kartu flashcard otomatis
- `POST /api/ai/learning-path` — Kurikulum personal bertahap (Dasar → Lanjutan)
- `POST /api/ai/analyze-progress` — Mesin Adaptive Learning berbasis performa nyata
- `GET/DELETE /api/conversations` — Riwayat sesi AI Tutor
- `GET/DELETE /api/summaries` — Arsip rangkuman
- `GET/POST/DELETE /api/quizzes`, `POST /api/quizzes/:id/submit`, `GET /api/quizzes/attempts/history`
- `GET /api/flashcards`, `PATCH /api/flashcards/:id`, `DELETE /api/flashcards/deck/:deckId`
- `GET/POST/PUT/DELETE /api/study/plans` — CRUD Study Planner
- `GET /api/progress`, `GET /api/progress/analytics`, `POST /api/progress/session`
- `GET /api/daily-challenge`, `POST /api/daily-challenge/start`, `POST /api/daily-challenge/submit`

---

## 7. Panduan Deploy ke Hosting

### Backend (`server/`)
Cocok untuk Render, Railway, Fly.io, atau VPS Node.js:
- **Build command:** `npm install && npm run build`
- **Start command:** `npm start`
- **Environment variables:** isi semua variabel `server/.env` (ubah `CLIENT_ORIGIN` ke URL domain frontend produksi, misalnya `https://smartstudy.example.com`).

### Frontend (`client/`)
Cocok untuk Vercel, Netlify, atau Cloudflare Pages:
- **Root directory:** `client`
- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Environment variables:** set `VITE_API_URL` ke URL backend produksi, serta `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
- Tambahkan rewrite SPA (`/* -> /index.html`) jika menggunakan hosting statis agar rute React Router bekerja saat di-refresh.
