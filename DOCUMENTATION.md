# 🛡️ SafeGuard — Women's Safety SOS Application

> A full-stack women's safety mobile application built with **Expo React Native** (frontend) and **Express 5** (backend API), featuring AI-powered distress detection via **Google Gemini**, real-time audio streaming over **WebSockets**, and a **PostgreSQL** database.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture](#2-architecture)
3. [Tech Stack](#3-tech-stack)
4. [Monorepo Structure](#4-monorepo-structure)
5. [Frontend — Mobile App](#5-frontend--mobile-app)
6. [Backend — API Server](#6-backend--api-server)
7. [Database Schema](#7-database-schema)
8. [API Reference](#8-api-reference)
9. [AI & Audio Classification](#9-ai--audio-classification)
10. [Real-Time Audio Streaming](#10-real-time-audio-streaming)
11. [State Management](#11-state-management)
12. [Environment Variables](#12-environment-variables)
13. [Getting Started](#13-getting-started)
14. [Scripts Reference](#14-scripts-reference)

---

## 1. Project Overview

**SafeGuard** is a women's safety application designed to provide immediate emergency assistance through multiple channels:

- **One-tap SOS** — A single press triggers a verification countdown, then activates a full emergency mode
- **AI-Powered Audio Monitoring** — Continuously listens for distress signals (screams, keywords like "help", "bachao", "socorro") using Google Gemini AI
- **Real-time GPS Tracking** — Streams live location to the backend during emergencies
- **Voice Trigger Keywords** — Users set a custom spoken keyword that auto-triggers SOS when detected
- **Emergency Contact Notifications** — Alerts designated contacts with location data
- **Evidence Collection** — Records audio and video, uploads to Cloudinary for evidence preservation
- **Medical Profile** — Stores blood group and medical notes sent alongside alerts

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    MOBILE APP (Expo RN)                      │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────┐  │
│  │ Guardian  │ │ Contacts │ │ Settings │ │    Profile     │  │
│  │ (SOS Btn) │ │  CRUD    │ │ Monitor  │ │ Medical Info   │  │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └──────┬────────┘  │
│       │             │            │               │           │
│  ┌────▼─────────────▼────────────▼───────────────▼────────┐ │
│  │           SafeGuardContext (Global State)                │ │
│  └──────────────┬──────────────────┬───────────────────────┘ │
│                 │ REST             │ WebSocket                │
└─────────────────┼──────────────────┼─────────────────────────┘
                  │                  │
    ┌─────────────▼──────────────────▼─────────────────┐
    │              EXPRESS 5 API SERVER                  │
    │  ┌─────────┐ ┌──────────┐ ┌───────────────────┐  │
    │  │ /alerts │ │/contacts │ │ /classify/audio   │  │
    │  │ /profile│ │ /health  │ │ /classify/text    │  │
    │  └────┬────┘ └────┬─────┘ └────────┬──────────┘  │
    │       │           │                │              │
    │  ┌────▼───────────▼────┐    ┌──────▼───────────┐  │
    │  │   PostgreSQL + ORM  │    │  Gemini AI SDK   │  │
    │  │   (Drizzle ORM)     │    │  (Audio Analysis)│  │
    │  └─────────────────────┘    └──────────────────┘  │
    └───────────────────────────────────────────────────┘
```

---

## 3. Tech Stack

| Layer            | Technology                                     |
| ---------------- | ---------------------------------------------- |
| **Mobile App**   | Expo SDK 54, React Native 0.81, TypeScript 5.9 |
| **Navigation**   | Expo Router 6 (file-based routing)             |
| **Animations**   | React Native Reanimated 4                      |
| **Fonts**        | Inter (Google Fonts via `@expo-google-fonts`)   |
| **Backend**      | Express 5, Node.js 24                          |
| **Database**     | PostgreSQL + Drizzle ORM                       |
| **Validation**   | Zod v4, drizzle-zod                            |
| **AI**           | Google Gemini 2.5 Flash (`@google/genai`)      |
| **API Spec**     | OpenAPI 3.1 + Orval (codegen)                  |
| **Media Upload** | Cloudinary (unsigned upload preset)            |
| **Monorepo**     | pnpm workspaces                                |
| **Logging**      | Pino + pino-http                               |

---

## 4. Monorepo Structure

```
safeguard/
├── artifacts/                     # Deployable applications
│   ├── api-server/                # Express 5 REST API
│   │   ├── src/
│   │   │   ├── index.ts           # Entry point (reads PORT env)
│   │   │   ├── app.ts             # Express app (CORS, JSON, routes)
│   │   │   ├── routes/
│   │   │   │   ├── index.ts       # Route aggregator
│   │   │   │   ├── health.ts      # GET /api/health
│   │   │   │   ├── profile.ts     # GET/POST /api/profile
│   │   │   │   ├── contacts.ts    # CRUD /api/contacts
│   │   │   │   ├── alerts.ts      # CRUD /api/alerts + location push
│   │   │   │   └── classify.ts    # POST /api/classify/audio & /text
│   │   │   ├── lib/
│   │   │   │   └── logger.ts      # Pino logger instance
│   │   │   └── middlewares/       # (placeholder)
│   │   ├── build.mjs              # esbuild production bundler
│   │   └── package.json
│   │
│   ├── safe-guard/                # Expo React Native mobile app
│   │   ├── app/
│   │   │   ├── _layout.tsx        # Root layout (providers stack)
│   │   │   ├── (tabs)/
│   │   │   │   ├── _layout.tsx    # Tab navigator (5 tabs)
│   │   │   │   ├── index.tsx      # Guardian dashboard + SOS button
│   │   │   │   ├── contacts.tsx   # Emergency contacts management
│   │   │   │   ├── history.tsx    # Alert history viewer
│   │   │   │   ├── settings.tsx   # Monitoring configuration
│   │   │   │   └── profile.tsx    # User profile & medical info
│   │   │   ├── sos-active.tsx     # Full-screen emergency mode
│   │   │   ├── permissions.tsx    # Permission request screen
│   │   │   └── video-recorder.tsx # Evidence video recording
│   │   ├── components/
│   │   │   ├── SOSButton.tsx      # Animated pulsing SOS button
│   │   │   ├── VerificationModal.tsx # 8-second countdown modal
│   │   │   ├── ErrorBoundary.tsx  # React error boundary
│   │   │   └── ErrorFallback.tsx  # Error fallback UI
│   │   ├── context/
│   │   │   └── SafeGuardContext.tsx # Global state provider
│   │   ├── lib/
│   │   │   ├── api.ts             # REST API client (fetch wrapper)
│   │   │   ├── notification-service.ts # WebSocket audio streamer
│   │   │   └── cloudinary.ts      # Media upload to Cloudinary
│   │   ├── constants/
│   │   │   ├── colors.ts          # Design tokens (dark theme)
│   │   │   └── config.ts          # Backend URL configuration
│   │   └── server/
│   │       └── serve.js           # Static file server for web build
│   │
│   └── mockup-sandbox/            # Vite-based UI mockup environment
│
├── lib/                           # Shared libraries
│   ├── db/                        # Database layer
│   │   ├── src/
│   │   │   ├── index.ts           # Pool + Drizzle client export
│   │   │   └── schema/
│   │   │       ├── index.ts       # Barrel re-export
│   │   │       ├── safeguard.ts   # profiles, contacts, alerts, alert_locations
│   │   │       ├── conversations.ts
│   │   │       └── messages.ts
│   │   └── drizzle.config.ts      # Drizzle Kit config
│   │
│   ├── api-spec/                  # OpenAPI 3.1 specification
│   │   ├── openapi.yaml           # Full API spec (469 lines)
│   │   └── orval.config.ts        # Code generation config
│   │
│   ├── api-client-react/          # Generated React Query hooks
│   ├── api-zod/                   # Generated Zod schemas
│   │
│   ├── integrations/              # Generic integrations
│   └── integrations-gemini-ai/    # Gemini AI client
│       └── src/
│           ├── client.ts          # GoogleGenAI instance
│           └── index.ts           # Barrel export
│
├── scripts/                       # Utility scripts
├── package.json                   # Root workspace config
├── pnpm-workspace.yaml            # Workspace definition
├── tsconfig.base.json             # Shared TS options (composite)
└── tsconfig.json                  # Root project references
```

---

## 5. Frontend — Mobile App

### 5.1 Screens & Navigation

The app uses **Expo Router** file-based routing with a tab navigator:

| Tab         | File                      | Description                                          |
| ----------- | ------------------------- | ---------------------------------------------------- |
| **Guardian**| `(tabs)/index.tsx`        | Main dashboard with pulsing SOS button, monitoring toggle, stats, quick actions |
| **Contacts**| `(tabs)/contacts.tsx`     | Add/edit/remove emergency contacts, mark primary     |
| **History** | `(tabs)/history.tsx`      | View past SOS alerts with timestamps and statuses    |
| **Monitor** | `(tabs)/settings.tsx`     | Configure keyword spotting, motion detection, scheduled hours, sensitivity |
| **Profile** | `(tabs)/profile.tsx`      | Personal info (name, phone, blood group, medical notes) |

**Modal Screens:**

| Screen           | File                | Description                                     |
| ---------------- | ------------------- | ----------------------------------------------- |
| **SOS Active**   | `sos-active.tsx`    | Full-screen emergency view with live GPS, timer, voice keyword, contact status |
| **Permissions**  | `permissions.tsx`   | Explains and requests required device permissions |
| **Video Recorder** | `video-recorder.tsx` | Camera-based evidence recording                |

### 5.2 Provider Stack (Root Layout)

```
SafeAreaProvider
  └── ErrorBoundary
        └── QueryClientProvider (React Query)
              └── SafeGuardProvider (Global State)
                    └── GestureHandlerRootView
                          └── KeyboardProvider
                                └── Stack Navigator
```

### 5.3 Design System

The app uses a **dark theme** with these design tokens (`constants/colors.ts`):

| Token          | Value     | Usage                   |
| -------------- | --------- | ----------------------- |
| `primary`      | `#C8394A` | SOS button, accents     |
| `primaryDark`  | `#A02535` | Pressed states          |
| `primaryLight` | `#E8566A` | Highlights              |
| `bg`           | `#0D0D0D` | Main background         |
| `bgCard`       | `#1A1A1A` | Card backgrounds        |
| `text`         | `#F5F3EF` | Primary text            |
| `textSub`      | `#A09D98` | Secondary text          |
| `success`      | `#4CAF50` | Active/connected states |
| `warning`      | `#FF9800` | Pending/setup alerts    |
| `danger`       | `#C8394A` | Error states            |

**Typography:** Inter font family (400 Regular, 500 Medium, 600 SemiBold, 700 Bold)

### 5.4 Key Components

- **`SOSButton`** — Large animated button with pulse animation (Reanimated). Size configurable. Triggers haptic feedback on press.
- **`VerificationModal`** — 8-second countdown overlay. User can "Send Now" to confirm immediately or "Cancel" to abort. Auto-confirms after countdown.
- **`SoundBar`** — Animated audio visualization bars shown on the SOS Active screen when the app is listening for voice keywords.

---

## 6. Backend — API Server

### 6.1 Server Setup

- **Entry:** `src/index.ts` — Reads `PORT` env var, starts Express
- **App:** `src/app.ts` — Configures middleware stack:
  1. `pino-http` — Structured request logging
  2. `cors()` — Open CORS (all origins)
  3. `express.json()` — JSON body parsing
  4. `express.urlencoded()` — URL-encoded body parsing
  5. Routes mounted at `/api`

### 6.2 Route Modules

All routes are prefixed with `/api`:

| Module       | Base Path           | Description                         |
| ------------ | ------------------- | ----------------------------------- |
| `health.ts`  | `/api/health`       | Health check endpoint               |
| `profile.ts` | `/api/profile`      | User profile CRUD (upsert pattern)  |
| `contacts.ts`| `/api/contacts`     | Emergency contacts CRUD             |
| `alerts.ts`  | `/api/alerts`       | SOS alerts + location tracking      |
| `classify.ts`| `/api/classify`     | AI distress classification (audio & text) |

---

## 7. Database Schema

Defined in `lib/db/src/schema/safeguard.ts` using Drizzle ORM:

### `profiles` table

| Column        | Type                    | Notes                      |
| ------------- | ----------------------- | -------------------------- |
| `id`          | `text` (PK)             | Default: `"default"`       |
| `name`        | `text` NOT NULL          | Default: `""`              |
| `phone`       | `text` NOT NULL          | Default: `""`              |
| `blood_group` | `text` NOT NULL          | Default: `""`              |
| `medical_notes`| `text` NOT NULL         | Default: `""`              |
| `created_at`  | `timestamp with tz`      | Auto: `now()`              |
| `updated_at`  | `timestamp with tz`      | Auto: `now()`              |

### `emergency_contacts` table

| Column         | Type                   | Notes                      |
| -------------- | ---------------------- | -------------------------- |
| `id`           | `text` (PK)            | UUID generated on create   |
| `name`         | `text` NOT NULL         |                            |
| `phone`        | `text` NOT NULL         |                            |
| `relationship` | `text` NOT NULL         | Default: `"Other"`         |
| `is_primary`   | `boolean` NOT NULL      | Default: `false`           |
| `created_at`   | `timestamp with tz`     | Auto: `now()`              |

### `sos_alerts` table

| Column              | Type                         | Notes                           |
| ------------------- | ---------------------------- | ------------------------------- |
| `id`                | `text` (PK)                  | UUID generated on create        |
| `status`            | `text` enum                  | `active`, `resolved`, `cancelled` |
| `trigger_type`      | `text` enum                  | `manual`, `auto`, `keyword`, `motion` |
| `latitude`          | `real`                       | Nullable                        |
| `longitude`         | `real`                       | Nullable                        |
| `accuracy`          | `real`                       | Nullable (meters)               |
| `contacts_notified` | `integer` NOT NULL           | Default: `0`                    |
| `audio_recorded`    | `boolean` NOT NULL           | Default: `false`                |
| `notes`             | `text`                       | Nullable                        |
| `created_at`        | `timestamp with tz`          | Auto: `now()`                   |
| `resolved_at`       | `timestamp with tz`          | Nullable                        |

### `alert_locations` table

| Column      | Type                    | Notes                                |
| ----------- | ----------------------- | ------------------------------------ |
| `id`        | `text` (PK)             | UUID                                 |
| `alert_id`  | `text` NOT NULL (FK)    | References `sos_alerts.id` (CASCADE) |
| `latitude`  | `real` NOT NULL          |                                      |
| `longitude` | `real` NOT NULL          |                                      |
| `accuracy`  | `real`                  | Nullable                             |
| `timestamp` | `timestamp with tz`      | Auto: `now()`                        |

---

## 8. API Reference

Base URL: `http://<host>:<port>/api`

### Health

| Method | Endpoint   | Description   | Response          |
| ------ | ---------- | ------------- | ----------------- |
| GET    | `/health`  | Health check  | `{ status: "ok" }` |

### Profile

| Method | Endpoint    | Description             | Request Body                                    | Response       |
| ------ | ----------- | ----------------------- | ----------------------------------------------- | -------------- |
| GET    | `/profile`  | Get user profile        | —                                               | `UserProfile`  |
| POST   | `/profile`  | Create/update profile   | `{ name, phone, bloodGroup?, medicalNotes? }`   | `UserProfile`  |

> Profile uses **upsert** (INSERT ... ON CONFLICT DO UPDATE) with a fixed `id = "default"`.

### Contacts

| Method | Endpoint         | Description       | Request Body                                    | Response    |
| ------ | ---------------- | ----------------- | ----------------------------------------------- | ----------- |
| GET    | `/contacts`      | List all contacts | —                                               | `Contact[]` |
| POST   | `/contacts`      | Create contact    | `{ name, phone, relationship, isPrimary }`      | `Contact`   |
| PUT    | `/contacts/:id`  | Update contact    | `{ name, phone, relationship, isPrimary }`      | `Contact`   |
| DELETE | `/contacts/:id`  | Delete contact    | —                                               | `{ success }` |

### Alerts

| Method | Endpoint               | Description           | Request Body                                              | Response    |
| ------ | ---------------------- | --------------------- | --------------------------------------------------------- | ----------- |
| GET    | `/alerts`              | List alerts (last 50) | —                                                         | `Alert[]`   |
| POST   | `/alerts`              | Create SOS alert      | `{ triggerType, latitude?, longitude?, contactsNotified, audioRecorded, notes? }` | `Alert` |
| PATCH  | `/alerts/:id`          | Update alert status   | `{ status?, notes? }`                                    | `Alert`     |
| POST   | `/alerts/:id/location` | Push GPS location     | `{ latitude, longitude, accuracy? }`                     | `{ success }` |

### Classify (AI)

| Method | Endpoint           | Description                    | Request Body                                        | Response                           |
| ------ | ------------------ | ------------------------------ | --------------------------------------------------- | ---------------------------------- |
| POST   | `/classify/audio`  | AI audio distress analysis     | `{ audioBase64, mimeType, durationSeconds? }`       | `{ isDistress, confidence, detectedKeywords, reasoning, triggerSOS }` |
| POST   | `/classify/text`   | Keyword-based text analysis    | `{ text }`                                          | `{ isDistress, confidence, detectedKeywords }` |

---

## 9. AI & Audio Classification

### Audio Classification (`/classify/audio`)

Uses **Google Gemini 2.5 Flash** to analyze audio recordings for distress signals:

1. Client sends base64-encoded audio (max ~7MB)
2. Server builds a prompt instructing Gemini to listen for:
   - **Distress keywords** (multi-language): `help`, `bachao`, `socorro`, `au secours`, `hilfe`, etc.
   - Screaming, crying, elevated fear
   - Sounds of struggle or violence
   - Urgent/panicked speech patterns
3. Gemini returns structured JSON with `isDistress`, `confidence` (0-1), `detectedKeywords`, `reasoning`, and `triggerSOS`
4. Includes **retry logic** (3 attempts with 1s backoff)

### Text Classification (`/classify/text`)

Simple keyword matching against a predefined list of distress terms. Confidence increases with each detected keyword (0.25 per keyword, max 1.0).

---

## 10. Real-Time Audio Streaming

The `AudioStreamService` class (`lib/notification-service.ts`) provides continuous background audio monitoring:

### Flow

1. **Start** → Request mic permission → Set audio mode → Open WebSocket to backend
2. **On connect** → Send `SET_CONTACT:<phone>` message with guardian's phone number
3. **Recording loop** → Records 4.5-second WAV chunks every 5 seconds using `expo-av`
4. **Send chunks** → Converts recording to ArrayBuffer → Sends over WebSocket as binary
5. **Receive alerts** → Listens for `EMERGENCY:<threatLevel>:<reason>` messages from backend
6. **GPS updates** → Sends location to `/api/gps` every 30 seconds via HTTP POST
7. **Auto-reconnect** → Reconnects WebSocket after 3 seconds on disconnect

### Audio Configuration

| Setting            | Android              | iOS                    |
| ------------------ | -------------------- | ---------------------- |
| Format             | WAV (DEFAULT)        | WAV (LINEAR PCM)       |
| Sample Rate        | 16,000 Hz            | 16,000 Hz              |
| Channels           | 1 (Mono)             | 1 (Mono)               |
| Bit Rate           | 256,000 bps          | 256,000 bps            |
| Bit Depth           | —                    | 16-bit                 |

---

## 11. State Management

Global state is managed via React Context (`SafeGuardContext.tsx`):

### State Shape

| State              | Type                  | Description                                   |
| ------------------ | --------------------- | --------------------------------------------- |
| `contacts`         | `Contact[]`           | Emergency contacts from backend               |
| `userProfile`      | `UserProfile`         | Name, phone, blood group, medical notes       |
| `monitoring`       | `MonitoringSchedule`  | Keyword spotting, motion detection, schedule   |
| `sosState`         | `SOSState`            | `idle` → `verifying` → `active` → `idle`     |
| `isMonitoringActive`| `boolean`            | Whether background monitoring is on           |
| `activeAlertId`    | `string \| null`      | Current active SOS alert ID                   |
| `backendConnected` | `boolean`             | WebSocket connection status                   |
| `backendStatus`    | `string`              | Human-readable backend status                 |

### SOS Flow

```
idle ──[press SOS]──► verifying ──[8s countdown or confirm]──► active
  ▲                       │                                        │
  └──────[cancel]─────────┘                                        │
  └──────────────────────[deactivate]───────────────────────────────┘
```

### Data Loading

- **On mount:** Loads monitoring settings from `AsyncStorage` (local) and contacts + profile from REST API (remote)
- **Contacts/Profile:** All CRUD operations go through the REST API, then state is updated locally
- **Monitoring settings:** Stored locally in AsyncStorage only

---

## 12. Environment Variables

### Backend (`api-server`)

| Variable                           | Required | Description                        |
| ---------------------------------- | -------- | ---------------------------------- |
| `PORT`                             | ✅       | Server port (default: 9090)        |
| `DATABASE_URL`                     | ✅       | PostgreSQL connection string       |
| `AI_INTEGRATIONS_GEMINI_API_KEY`   | ✅       | Google Gemini API key              |
| `AI_INTEGRATIONS_GEMINI_BASE_URL`  | ✅       | Gemini API base URL                |

### Frontend (`safe-guard`)

Configuration is in `constants/config.ts`:

| Constant          | Default Value                          | Description                   |
| ----------------- | -------------------------------------- | ----------------------------- |
| `BACKEND_IP`      | `localhost`                            | Backend server IP address     |
| `BACKEND_PORT`    | `9090`                                 | Backend server port           |
| `BACKEND_WS_URL`  | `ws://localhost:9090/audio`            | WebSocket endpoint            |
| `BACKEND_HTTP_URL`| `http://localhost:9090/api`            | REST API base URL             |

> **Note:** When testing on a physical device, change `BACKEND_IP` to your PC's WiFi IP (find via `ipconfig` on Windows).

---

## 13. Getting Started

### Prerequisites

- Node.js 24+
- pnpm (package manager)
- PostgreSQL instance
- Google Gemini API key
- Expo Go app (for mobile testing)

### Installation

```bash
# Clone and enter the project
cd safeguard

# Install all dependencies
pnpm install
```

### Database Setup

```bash
# Push schema to database (development)
pnpm --filter @workspace/db run push

# Force push if needed
pnpm --filter @workspace/db run push-force
```

### Start Backend

```bash
# Set environment variables
export PORT=9090
export DATABASE_URL="postgresql://user:pass@localhost:5432/safeguard"
export AI_INTEGRATIONS_GEMINI_API_KEY="your-key"
export AI_INTEGRATIONS_GEMINI_BASE_URL="https://generativelanguage.googleapis.com"

# Start dev server
pnpm --filter @workspace/api-server run dev
```

### Start Frontend

```bash
# Start Expo dev server (mobile)
pnpm --filter @workspace/safe-guard run dev

# Start Expo dev server (web)
pnpm --filter @workspace/safe-guard run dev:web

# Start with tunnel (for remote devices)
pnpm --filter @workspace/safe-guard run dev:tunnel
```

### Typecheck

```bash
# Typecheck entire monorepo
pnpm run typecheck
```

### Production Build

```bash
# Build all packages
pnpm run build

# Build API server only (outputs dist/index.cjs)
pnpm --filter @workspace/api-server run build
```

---

## 14. Scripts Reference

### Root Workspace

| Script       | Command                          | Description                         |
| ------------ | -------------------------------- | ----------------------------------- |
| `build`      | `pnpm run build`                 | Typecheck + build all packages      |
| `typecheck`  | `pnpm run typecheck`             | TypeScript project references build |

### API Server (`@workspace/api-server`)

| Script  | Description                              |
| ------- | ---------------------------------------- |
| `dev`   | Start dev server with hot reload         |
| `build` | Production esbuild bundle → `dist/index.cjs` |

### Safe-Guard App (`@workspace/safe-guard`)

| Script       | Description                              |
| ------------ | ---------------------------------------- |
| `dev`        | Expo start on port 8081                  |
| `dev:web`    | Expo start with web flag                 |
| `dev:tunnel` | Expo start with ngrok tunnel             |
| `build`      | Production web build                     |
| `serve`      | Serve production web build               |

### Database (`@workspace/db`)

| Script       | Description                              |
| ------------ | ---------------------------------------- |
| `push`       | Push schema to database                  |
| `push-force` | Force push schema                        |

### API Spec (`@workspace/api-spec`)

| Script    | Description                                          |
| --------- | ---------------------------------------------------- |
| `codegen` | Generate React Query hooks + Zod schemas from OpenAPI |

---

## Third-Party Integrations

| Service        | Purpose                          | Config Location              |
| -------------- | -------------------------------- | ---------------------------- |
| **Cloudinary** | Video/photo evidence upload      | `lib/cloudinary.ts` (cloud name: `dfficsnj4`) |
| **Google Gemini** | Audio distress AI classification | `lib/integrations-gemini-ai/` |
| **Firebase**   | Listed as dependency (not yet fully integrated) | `package.json` |

---

## License

MIT
