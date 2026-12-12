# EventPass — Event Ticket Booking System

A full-stack **Event Ticket Booking System** built with strict **Red → Green → Refactor** Test-Driven Development, constructor-injected TypeScript architecture, concurrency-safe atomic ticket reservations, and an Apple-inspired light/dark interface.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Design Decisions](#design-decisions)
- [Local Setup (4 Commands)](#local-setup-4-commands)
- [Environment Variables](#environment-variables)
- [API Reference](#api-reference)
- [Screenshots](#screenshots)
- [My AI Usage](#my-ai-usage)
- [Test Report](#test-report)
- [Deployment Notes (Optional)](#deployment-notes-optional)

---

## Architecture Overview

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         Frontend (React + Vite)                      │
│  React Router · TanStack Query · RHF + Zod · Tailwind · Framer Motion│
└──────────────────────────────────┬───────────────────────────────────┘
                                   │ HTTPS / JSON + JWT Bearer
┌──────────────────────────────────▼───────────────────────────────────┐
│                      Backend (Express + TypeScript)                  │
│                                                                      │
│   Routes ──▶ Controllers (Zod) ──▶ Services (DI) ──▶ Repositories    │
│                                        │                    │        │
│                                   Clock / Crypto     Prisma ORM      │
│                                                      (SQLite WAL)    │
└──────────────────────────────────────────────────────────────────────┘
```

### Monorepo Structure

```text
├── .github/workflows/ci.yml        # Backend + Frontend lint, typecheck, test, build
├── docker-compose.yml              # Containerized backend (persisted DB volume) + frontend
├── package.json                    # Monorepo convenience scripts
├── prompts/README.md               # Reserved for unedited exported session prompt history
├── scripts/capture-screenshots.mjs # Playwright E2E verifier & responsive screenshot runner
├── docs/screenshots/               # Captured desktop, tablet, mobile, light/dark screenshots
├── backend/
│   ├── prisma/                     # schema.prisma, migrations/, idempotent seed.ts
│   ├── src/
│   │   ├── config/                 # Zod-validated environment configuration
│   │   ├── domain/                 # Entities, AppError hierarchy, Clock, repository ports
│   │   ├── repositories/           # Prisma/SQLite repositories, mappers, retry utilities
│   │   ├── services/               # AuthService, EventService, BookingService, seedService
│   │   ├── controllers/            # Request validation (Zod) and HTTP response mapping
│   │   ├── middleware/             # JWT auth, role guard, rate limiter, JSON error handler
│   │   └── routes/                 # Express routers (/api/auth, /api/events, /api/bookings)
│   └── tests/
│       ├── unit/                   # Pure service tests with in-memory fakes & FakeClock
│       ├── integration/            # Supertest HTTP suites against isolated test.db
│       └── concurrency/            # Parallel Promise.all booking & cancellation race tests
└── frontend/
    └── src/
        ├── api/                    # Typed fetch client with 401 session-expiry hook
        ├── context/                # AuthContext, ThemeContext, ToastContext
        ├── components/             # UI primitives, WalletTicketCard, BookingSheet, Admin dialogs
        ├── pages/                  # AuthPage, DiscoverPage, BookingsPage, AdminPage, NotFoundPage
        └── tests/                  # Vitest + React Testing Library component & flow tests
```

---

## Design Decisions

1. **On-Disk SQLite via Prisma ORM (`dev.db` / `test.db`)**
   - **Rationale:** Docker and local PostgreSQL are not assumed on reviewer machines. Using real on-disk SQLite with Prisma ORM guarantees zero external daemon setup so the entire stack runs in 4 commands while preserving real ACID transactions, unique indexes, foreign keys, and atomic conditional SQL updates.
   - **Concurrency hardening:** `configureSqlitePragmas()` enables `WAL` journaling and foreign keys; `normalizeSqliteUrl()` sets `connection_limit=1` on `file:` URLs to prevent Prisma SQLite pool `P1008` lock storms under burst traffic, and `withSqliteRetry()` retries transient lock contention without swallowing domain errors.
   - **Switching to PostgreSQL:** Change `provider = "postgresql"` in `backend/prisma/schema.prisma`, point `DATABASE_URL` to a PostgreSQL connection string, and regenerate migrations (`npx prisma migrate dev`).
2. **Atomic Reservations & Price Snapshotting**
   - `bookTicketsAtomic` runs `tx.event.updateMany` (`WHERE id = ? AND seats_available >= ? AND starts_at > now`) as the **first statement** inside `prisma.$transaction`, avoiding SQLite read-upgrade deadlocks and eliminating overselling under parallel load.
   - `totalPriceCents` is computed and persisted at booking time (`event.ticketPriceCents * tickets`), so subsequent admin price updates never alter historical booking receipts.
   - All monetary fields (`ticketPriceCents`, `totalPriceCents`) are strictly validated integer cents—never floating-point numbers.
3. **Cancellation Authorization (`403` vs `404`)**
   - Cancelling a non-existent booking returns `404 Not Found`. Cancelling another user's existing booking returns `403 Forbidden` (explicit ownership check inside `cancelBookingAtomic`) so legitimate permission failures are clearly distinguishable in client error states and tests.
4. **Update Event Capacity Floor (`409 Conflict`)**
   - `Event` stores both `totalSeats` and `seatsAvailable`. When `PUT /api/events/:id` updates `totalSeats`, the service computes `soldSeats` from `CONFIRMED` bookings (`SUM(tickets)`). Lowering `totalSeats` below `soldSeats` is rejected with `409 Conflict`; valid increases/decreases recompute `seatsAvailable = totalSeats - soldSeats`.
5. **Delete Event Guard (`409 Conflict`)**
   - `DELETE /api/events/:id` checks for confirmed bookings inside a transaction and rejects with `409 Conflict` if any exist. If only `CANCELLED` historical bookings remain, they are cleaned up atomically inside the delete transaction before deleting the event.
6. **Role Assignment Safety**
   - `POST /api/auth/register` validates payloads with Zod `.strict()`, rejecting any extra fields (such as `role: "ADMIN"`) with `400 VALIDATION_ERROR`, and hardcodes `role: "USER"` in `AuthService.register()`. Admin accounts are provisioned solely through the idempotent seed script driven by env vars.
7. **Deterministic Time via Injected `Clock`**
   - Services depend on a `Clock` interface (`SystemClock` in production, `FakeClock` in unit and integration tests) so past-event booking and post-start cancellation cutoffs are tested deterministically without `sleep()`.
8. **Unified Error Envelope**
   - All API errors return `{ error: { code: string, message: string, details?: unknown } }` with standard HTTP status codes (`400`, `401`, `403`, `404`, `409`, `429`, `500`).

---

## Local Setup (4 Commands)

**Prerequisites:** Node.js 20+ and npm 10+.

```bash
# 1. Install root, backend, and frontend dependencies
npm install && npm run install:all

# 2. Configure backend environment variables (PowerShell: Copy-Item backend/.env.example backend/.env)
cp backend/.env.example backend/.env

# 3. Apply Prisma database migrations and seed demo data (16 events + demo user + admin)
npm --prefix backend run db:migrate && npm --prefix backend run db:seed

# 4. Start both API (http://localhost:4000) and Web App (http://localhost:5173)
npm run dev
```

### Seeded Demo Accounts

| Role  | Email                 | Password            |
| ----- | --------------------- | ------------------- |
| USER  | `demo@eventpass.dev`  | `Demo1234!`         |
| ADMIN | `admin@eventpass.dev` | `AdminPassword123!` |

### Optional: Run with Docker Compose

```bash
docker compose up --build
```

- Frontend: `http://localhost:5173` (Nginx reverse-proxies `/api/*` to the backend container)
- Backend API: `http://localhost:4000` (persists SQLite data in volume `backend_sqlite_data`)

---

## Environment Variables

### Backend (`backend/.env`)

| Variable         | Default / Example                               | Description                                      |
| ---------------- | ----------------------------------------------- | ------------------------------------------------ |
| `PORT`           | `4000`                                          | Express HTTP port                                |
| `NODE_ENV`       | `development`                                   | `development`, `test`, or `production`           |
| `DATABASE_URL`   | `file:./dev.db`                                 | Prisma SQLite connection string                  |
| `TEST_DATABASE_URL` | `file:./test.db`                             | Isolated SQLite database used by Vitest          |
| `JWT_SECRET`     | *(32+ char secret)*                             | HMAC signing secret for JWT access tokens        |
| `JWT_EXPIRES_IN` | `1d`                                            | Token expiration window                          |
| `CORS_ORIGIN`    | `http://localhost:5173`                         | Comma-separated allowed CORS origins             |
| `ADMIN_EMAIL`    | `admin@eventpass.dev`                           | Seeded admin account email                       |
| `ADMIN_PASSWORD` | `AdminPassword123!`                             | Seeded admin account password                    |
| `ADMIN_NAME`     | `System Admin`                                  | Seeded admin display name                        |

### Frontend (`frontend/.env`)

| Variable            | Default | Description                               |
| ------------------- | ------- | ----------------------------------------- |
| `VITE_API_BASE_URL` | `/api`  | API base URL (proxied in Vite dev server) |

---

## API Reference

All routes except `/api/health`, `/api/auth/register`, and `/api/auth/login` require `Authorization: Bearer <jwt>`.

| Method | Endpoint                  | Auth  | Request Body / Query Params                                                              | Success Response                                    | Error Codes           |
| ------ | ------------------------- | ----- | ---------------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------- |
| GET    | `/api/health`             | Public | —                                                                                       | `200 { status: "ok" }`                              | —                     |
| POST   | `/api/auth/register`      | Public + Rate Limit | `{ name, email, password }`                                                    | `201 { token, user }` (role always `USER`)          | `400`, `409`, `429`   |
| POST   | `/api/auth/login`         | Public + Rate Limit | `{ email, password }`                                                          | `200 { token, user }`                               | `400`, `401`, `429`   |
| GET    | `/api/auth/me`            | JWT   | —                                                                                        | `200 { user }`                                      | `401`                 |
| POST   | `/api/events`             | ADMIN | `{ code, name, venue, category, startsAt, ticketPriceCents, seatsAvailable }`            | `201 { event }`                                     | `400`, `401`, `403`, `409` |
| GET    | `/api/events`             | JWT   | `?page=1&limit=12` (upcoming only, sorted `startsAt ASC`)                                | `200 { events, meta }`                              | `400`, `401`          |
| GET    | `/api/events/search`      | JWT   | `?q=&category=&dateFrom=&dateTo=&priceMin=&priceMax=&page=1&limit=12`                    | `200 { events, meta }`                              | `400`, `401`          |
| PUT    | `/api/events/:id`         | ADMIN | Partial `{ code, name, venue, category, startsAt, ticketPriceCents, totalSeats }`        | `200 { event }`                                     | `400`, `401`, `403`, `404`, `409` |
| DELETE | `/api/events/:id`         | ADMIN | —                                                                                        | `200 { deleted: true, id }`                         | `401`, `403`, `404`, `409` |
| POST   | `/api/events/:id/book`    | JWT   | `{ tickets }` (whole integer `>= 1`)                                                     | `201 { booking }`                                   | `400`, `401`, `404`, `409` |
| POST   | `/api/events/:id/add-seats` | ADMIN | `{ seats }` (whole integer `>= 1`)                                                     | `200 { event }`                                     | `400`, `401`, `403`, `404` |
| GET    | `/api/bookings/me`        | JWT   | —                                                                                        | `200 { bookings }` (includes event summary)         | `401`                 |
| POST   | `/api/bookings/:id/cancel`| JWT   | —                                                                                        | `200 { booking }`                                   | `401`, `403`, `404`, `409` |

---

## Screenshots

Screenshots are generated automatically against live servers via Playwright (`scripts/capture-screenshots.mjs`), which also executes an end-to-end user/admin journey and asserts zero horizontal overflow across `1280px`, `768px`, and `375px` viewports:

```bash
# With backend and frontend running (npm run dev):
npm run screenshots
```

| Auth (Light) | Discover (Light) |
| --- | --- |
| ![Auth screen](docs/screenshots/01-auth-light.png) | ![Discover light](docs/screenshots/02-discover-light.png) |

| Discover (Dark) | Booking Sheet (Dark) |
| --- | --- |
| ![Discover dark](docs/screenshots/03-discover-dark.png) | ![Booking sheet dark](docs/screenshots/04-booking-sheet-dark.png) |

| My Tickets Wallet (Light) | Admin Console (Light) |
| --- | --- |
| ![My bookings](docs/screenshots/05-my-bookings-light.png) | ![Admin console](docs/screenshots/06-admin-console-light.png) |

| Tablet (`768px`) | Mobile (`375px`) |
| --- | --- |
| ![Tablet 768px](docs/screenshots/07-discover-tablet-768.png) | ![Mobile 375px](docs/screenshots/08-discover-mobile-375.png) |

---

## My AI Usage

> **[ACTION REQUIRED — Personalize before submission]**
> Replace or expand the reflection below with your own personal notes, observations, and review comments before submitting. Note that `prompts/README.md` explains where your unedited exported session history goes.

- **Tools Used:** Antigravity AI coding assistant (for phased planning, strict RED/GREEN/REFACTOR TDD execution, Prisma/SQLite concurrency diagnostics, React + Tailwind UI engineering, and Playwright E2E/Lighthouse auditing).
- **How AI Was Used:**
  - Designed the layered constructor-DI backend and Prisma schema before writing code.
  - Followed explicit per-feature `test:` (verified failing) → `feat:` (minimal pass) → `refactor:` commit sequences across every backend slice.
  - Diagnosed real SQLite `P1008` pool lock contention exposed by the 25-request concurrency test and fixed it via `connection_limit=1` + `withSqliteRetry()`.
  - Built the React/Tailwind/Framer Motion frontend, verified RTL component suites, ran headless Chrome Playwright E2E + Lighthouse accessibility checks, and fixed contrast (`#0071e3` / `#515154`) and target-size (`32×32px`) findings.
- **Personal Reflection *(personalize this paragraph)*:** *[Add your own reflection here on what worked well, what you reviewed or adjusted manually, and lessons learned from enforcing strict RED → GREEN → REFACTOR cycles.]*

---

## Test Report

- **Backend:** **12 test files passed, 49 tests passed** — **96.56%** Statements, **89.89%** Branches, **100%** Functions, **96.56%** Lines (exceeding the 90% coverage target).
- **Frontend:** **4 test files passed, 12 tests passed** — **74.94%** overall file coverage (**100%** on `BookingSheet.tsx`, `WalletTicketCard.tsx`, `NotFoundPage.tsx`, `format.ts`, and **99.31%** across `components/ui/*`).
- **Lighthouse Audit (`/auth` production preview):** Performance **96**, Accessibility **96**, Best Practices **96**, SEO **91**.

### Pasted Coverage Run Output (`npm --prefix backend run test:coverage && npm --prefix frontend run test:coverage`)

```text
> event-booking-backend@1.0.0 test:coverage
> vitest run --coverage


 RUN  v3.2.7 E:/Projects/tb 01/backend
      Coverage enabled with v8

 ✓ tests/concurrency/booking.concurrency.test.ts (2 tests) 290ms
 ✓ tests/integration/bookings.routes.test.ts (4 tests) 229ms
 ✓ tests/integration/events.crud.test.ts (4 tests) 189ms
 ✓ tests/integration/events.search.test.ts (3 tests) 109ms
 ✓ tests/integration/bookings.cancel.test.ts (2 tests) 133ms
 ✓ tests/integration/seed.test.ts (1 test) 59ms
 ✓ tests/integration/auth.routes.test.ts (6 tests) 140ms
 ✓ tests/unit/edgeCases.test.ts (6 tests) 72ms
 ✓ tests/unit/core.test.ts (5 tests) 70ms
 ✓ tests/unit/event.service.test.ts (7 tests) 7ms
 ✓ tests/unit/booking.service.test.ts (5 tests) 6ms
 ✓ tests/unit/auth.service.test.ts (4 tests) 5ms

 Test Files  12 passed (12)
      Tests  49 passed (49)
   Start at  14:47:23
   Duration  9.37s (transform 298ms, setup 137ms, collect 4.58s, tests 1.31s, environment 1ms, prepare 1.56s)

 % Coverage report from v8
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |   96.56 |    89.89 |     100 |   96.56 |
 src               |     100 |    85.71 |     100 |     100 |
  app.ts           |     100 |    85.71 |     100 |     100 | 53
 src/config        |     100 |      100 |     100 |     100 |
  env.ts           |     100 |      100 |     100 |     100 |
 src/controllers   |   94.17 |    84.44 |     100 |   94.17 |
  ...Controller.ts |   94.44 |     87.5 |     100 |   94.44 | 39-40
  ...Controller.ts |   89.28 |       75 |     100 |   89.28 | 30-31,51-52,59-60
  ...Controller.ts |   97.89 |       90 |     100 |   97.89 | 60-61
  validation.ts    |   89.47 |       80 |     100 |   89.47 | 26-27
 src/domain        |     100 |      100 |     100 |     100 |
  clock.ts         |     100 |      100 |     100 |     100 |
  errors.ts        |     100 |      100 |     100 |     100 |
  types.ts         |     100 |      100 |     100 |     100 |
 src/middleware    |   96.25 |    96.15 |     100 |   96.25 |
  ...Middleware.ts |   90.32 |    92.85 |     100 |   90.32 | 16-18
  errorHandler.ts  |     100 |      100 |     100 |     100 |
  rateLimiter.ts   |     100 |      100 |     100 |     100 |
 src/repositories  |   92.17 |       83 |     100 |   92.17 |
  mappers.ts       |     100 |      100 |     100 |     100 |
  ...Repository.ts |    98.5 |    96.87 |     100 |    98.5 | 120-121
  prismaClient.ts  |   90.56 |    83.33 |     100 |   90.56 | 25,43-44,48-49
  ...Repository.ts |   85.92 |    68.75 |     100 |   85.92 | ...80,91-92,98-99
  ...Repository.ts |   85.71 |       80 |     100 |   85.71 | 36-40
 src/routes        |     100 |      100 |     100 |     100 |
  authRoutes.ts    |     100 |      100 |     100 |     100 |
  bookingRoutes.ts |     100 |      100 |     100 |     100 |
  eventRoutes.ts   |     100 |      100 |     100 |     100 |
 src/services      |    99.8 |    96.03 |     100 |    99.8 |
  authService.ts   |     100 |      100 |     100 |     100 |
  ...ingService.ts |     100 |      100 |     100 |     100 |
  crypto.ts        |     100 |    94.44 |     100 |     100 | 10
  eventService.ts  |   99.28 |    94.82 |     100 |   99.28 | 121
  seedService.ts   |     100 |      100 |     100 |     100 |
-------------------|---------|----------|---------|---------|-------------------

> event-booking-frontend@1.0.0 test:coverage
> vitest run --coverage


 RUN  v3.2.7 E:/Projects/tb 01/frontend
      Coverage enabled with v8

 ✓ src/tests/App.test.tsx (2 tests) 119ms
 ✓ src/tests/BookingSheet.test.tsx (4 tests) 491ms
 ✓ src/tests/BookingsPage.test.tsx (1 test) 1042ms
 ✓ src/tests/DiscoverAndAuth.test.tsx (5 tests) 1912ms

 Test Files  4 passed (4)
      Tests  12 passed (12)
   Start at  14:47:35
   Duration  6.37s (transform 572ms, setup 1.39s, collect 6.81s, tests 3.56s, environment 6.53s, prepare 945ms)
```

---

## Deployment Notes (Optional)

- **Frontend (Vercel / Netlify):** Root directory `frontend`, build command `npm run build`, output directory `dist`, set `VITE_API_BASE_URL=https://<your-api-domain>/api`, and configure SPA rewrite `/* -> /index.html`.
- **Backend (Render / Railway):** Root directory `backend`, build command `npm ci && npx prisma generate && npm run build`, start command `npx prisma migrate deploy && npm start`. Attach a persistent disk for SQLite or switch Prisma to managed PostgreSQL via `DATABASE_URL`, set a 32+ char `JWT_SECRET`, and configure `CORS_ORIGIN` to the deployed frontend URL.
