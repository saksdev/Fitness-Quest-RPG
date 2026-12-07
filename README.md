# Fitness Quest RPG

Fitness Quest RPG is a full-stack MERN + AI fitness companion that turns real-world fitness activity into an RPG adventure. Sync workouts and daily metrics from connected health platforms (or manage historical activity logs), earn server-calculated XP and coins with idempotent reward protection, level up your hero, complete daily and weekly quests, battle weekly raid bosses, track 12-week consistency charts, and review grounded AI Companion insights.

---

## Tech Stack

### Frontend (`Client/`)
- **Framework & Build**: React 18, Vite 7 (route-level `React.lazy` code splitting, `manualChunks` vendor bundles, WebP assets, custom SVG emblem & favicon)
- **Routing & State**: React Router DOM (v6), `RouteErrorBoundary`, `Suspense`
- **Charts & Visualizations**: Chart.js (`react-chartjs-2`) — Weekly Duration Bar, Activity Distribution Doughnut, Hero Attributes Radar, plus a 12-week Consistency Calendar Heatmap
- **Forms, Media & UI**: Formik + Yup, Axios, React Hot Toast, Cropper.js, React Icons
- **Testing**: Vitest + React Testing Library (`jsdom`)

### Backend (`Server/`)
- **Framework**: Node.js + Express (`helmet`, `express-rate-limit`, `cookie-parser`, `cors`)
- **Database**: MongoDB + Mongoose (`User`, `ActivityLog`, `ImportedActivity`, `DailyHealthMetric`, `Integration`, `ActivitySync`, `RewardTransaction`, `QuestProgress`, `BossProgress`, `SupportTicket`)
- **Authentication & Security**: `bcrypt` password hashing, JWT in `httpOnly` cookies with `tokenVersion` revocation, AES-256-GCM OAuth token encryption at rest (`TOKEN_ENCRYPTION_KEY`), ownership & role checks, OAuth HMAC state verification
- **Integrations**:
  - **Google Health API**: OAuth 2.0 flow, token refresh, partial-scope handling, webhook receiver, workout/metric normalization, deduplication, and daily XP ceiling enforcement
  - **Legacy Fitbit Web API**: Deprecated connection cleanup/disconnection path
  - **AI Companion**: Optional Gemini REST API (`GEMINI_API_KEY`) with grounded deterministic server-side fallback & caching
  - **Media & Email**: Cloudinary (profile avatar upload), Gmail OAuth2 via `nodemailer` (optional password-reset emails)
- **Testing**: Node built-in test runner (`node --test`) + Supertest

---

## Core Features

1. **Command Center (`Home`)**: Hero level & XP progress, coins, today's goal progress, connected health integration status, daily quests preview, weekly duration bar chart, activity distribution doughnut chart, 12-week consistency calendar heatmap, recent unified workout history, and weekly raid boss status.
2. **Activities**: Tracked workout history with type/date filters, dynamic forms (Walking, Running, Cycling, Strength Training, Yoga, HIIT, Other), optional live workout timer, reward completion modal, and edit/delete with server-side XP/quest/boss rollback.
3. **Quests & Weekly Boss**: Daily and weekly quests with single-claim server enforcement, plus a weekly raid boss damaged by eligible activity XP.
4. **Hero Profile**: Hero rank & title progression, 4 core RPG attributes (`Strength`, `Agility`, `Endurance`, `Vitality`) rendered on a Radar chart, achievement unlocks, and shareable public hero profile (`/u/:username`).
5. **AI Companion**: Weekly summary, comparisons, and grounded suggestions computed from actual user activity history, with safe empty-state handling and cache/cooldown controls.
6. **Health Integrations & Settings**: Profile editing with cropped avatar upload, password change with session invalidation, Google Health OAuth connect/sync/disconnect & sync history, upcoming provider previews, and legacy Fitbit cleanup.
7. **Support Chat**: Authenticated user-to-admin support conversations with unread badges, status updates (`open` / `answered` / `closed`), and admin moderation.

---

## Project Structure

```text
Fitness-Quest-RPG/
├── Client/                 # React + Vite frontend
│   ├── public/             # Favicon, robots.txt, SPA _redirects
│   └── src/
│       ├── Component/      # Pages, Auth, Dashboard, CSS, Tools
│       ├── img/            # Optimized WebP artwork & SVG crest logo
│       └── tests/          # Vitest integration/component tests
└── Server/                 # Express + MongoDB backend
    ├── config/             # DB & CORS configuration
    ├── controller/         # Auth, Profile, Settings controllers
    ├── middlewares/        # JWT auth, admin role, rate limiters
    ├── models/             # Mongoose schemas & compound indexes
    ├── Route/              # REST API & integration routes
    ├── services/           # Progression, sync, AI, stats, quests, boss, providers
    ├── tests/              # Node --test + Supertest suites
    └── utils/              # AES-256-GCM encryption, date keys, lean helper, email
```

---

## Setup Instructions

### 1. Backend Setup (`Server/`)
```bash
cd Server
npm install
```

Copy `Server/.env.example` to `Server/.env` and configure:
- **Required**:
  - `NODE_ENV` (`development` or `production`)
  - `PORT` (default `5000`)
  - `TRUST_PROXY` (`1` recommended behind reverse proxies)
  - `JWT_SECRET`
  - `MONGO_URI`
  - `FRONTEND_URL` (default `http://localhost:5173`)
- **Health Integrations & Encryption**:
  - `TOKEN_ENCRYPTION_KEY` (64-character hex / 32-byte key for AES-256-GCM token encryption)
  - `GOOGLE_HEALTH_CLIENT_ID`, `GOOGLE_HEALTH_CLIENT_SECRET`, `GOOGLE_HEALTH_REDIRECT_URI`, `GOOGLE_HEALTH_WEBHOOK_TOKEN`
- **Optional Services**:
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (avatar upload)
  - `GEMINI_API_KEY`, `GEMINI_MODEL` (optional AI summaries; falls back locally when unset)
  - `GMAIL_USER`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` (password-reset email delivery)

Run the backend dev server:
```bash
npm run dev
```

### 2. Frontend Setup (`Client/`)
```bash
cd Client
npm install
```

Copy `Client/.env.example` to `Client/.env` if deploying cross-origin and needing an explicit `VITE_BACKEND_API_URL`. Locally, Vite proxies `/api`, `/signup`, `/login`, `/auth`, `/dashboard`, `/logout`, `/forgot-password`, and `/reset-password` to `http://localhost:5000` (while serving HTML direct-route refreshes via SPA fallback).

Run the frontend dev server:
```bash
npm run dev
```

---

## Testing & Production Build

### Backend Tests (`29` tests across `7` suites)
```bash
cd Server
npm test
```

### Frontend Tests & Production Build (`17` tests across `2` files)
```bash
cd Client
npm test
npm run build
```

Production static output is generated in `Client/dist`. Remember to configure an SPA `index.html` fallback rewrite on your static hosting/reverse proxy for direct client-side routes.

---

## Default Local URLs
- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:5000` (`GET /health` returns `{ status, database }`)
