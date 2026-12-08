# YɛnCare — Outpatient Healthcare & Virtual Queue Platform

> **Healthcare access, wherever you are. Ghana.**  
> Outpatient clinic appointment scheduling and live virtual queue management for **USTED Kumasi Campus Clinic (Tanoso Main Campus)** and **USTED-Mampong Campus Clinic**.

[![Node.js](https://img.shields.io/badge/Node.js-22.5%2B-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-blue.svg)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-4.21-lightgrey.svg)](https://expressjs.com/)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-blue.svg)](https://nodejs.org/api/sqlite.html)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4-38bdf8.svg)](https://tailwindcss.com/)
[![Tests](https://img.shields.io/badge/Tests-474%20passing-success.svg)](./backend/test/)

---

## 1. Project Overview

**YɛnCare** is an outpatient clinic management and virtual queue platform designed for campus healthcare clinics across Ghana, tailored for **USTED's two campus health facilities**: **USTED Kumasi Campus Clinic (Tanoso Main Campus)** and **USTED-Mampong Campus Clinic (Asante Mampong Campus)**.

### The Problem It Solves
University healthcare corridors frequently suffer from severe overcrowding, long physical waiting queues, and chaotic triage desks. Students waste hours sitting in waiting rooms during lectures, while clinic staff struggle to manage unscheduled walk-ins alongside pre-booked visits.

### Core Value Propositions
- **No Password Barrier**: Students book appointments using only their Full Name, 10-digit USTED Student Index Number (`5201010001`), and Ghana mobile number (`+233`). No password creation, password recovery, or account setup is required.
- **Speakable Reference Codes**: Every booking generates an oral, memorable 4-digit code (**`YC-4821`**) designed for quick verification at the reception desk and in SMS notifications.
- **Virtual Waiting & Campus Freedom**: Students track their live queue position (`#4`), estimated wait time (`~20 min`), and assigned consultation room (`Room 1` or `Room 2`) remotely from anywhere on campus.
- **Unified Clinical Operations**: Reception check-in, doctor room assignment, unscheduled walk-in registration (`W-024`), and no-show slot recovery in a single operational workstation.
- **USTED Editorial Design Identity**: High-contrast, structured minimalism aligned with USTED branding (`#8C003B` crimson primary, `#FFC712` gold accent, `#111111` neutral ink, `#F7F8F7` clean surfaces), Hanken Grotesk typography, and accessible 44px+ touch targets.

---

## 2. Key Implemented Features

### Patient Web Experience
- **6-Step Booking Funnel**: Details (name, index, phone, NHIS) &rarr; Clinic Site &rarr; Visit Type &rarr; Clinician &rarr; Date & Slot Time &rarr; Review & Confirm.
- **Emergency Safety Gate**: Automatic triage detector on visit selection that triggers immediate safety guidance and direct telephone routing to emergency services for acute symptoms.
- **Tabbed Appointment Lookup**: Self-service lookup using Student Index, `YC-` Reference, or Phone number.
- **Pre-Check-In Clinic Activity**: Real-time waiting intelligence, active doctor duty roster, and wait-time advisories before students leave their dormitories.
- **Self-Service Reschedule & Cancellation**: Instant 3-step date/time modification and slot release.
- **5-Stage Live Queue Tracker**: Live progress tracking (`Booked` &rarr; `Checked in` &rarr; `Waiting` &rarr; `Called` &rarr; `Completed`).
- **Resilience Recovery**: Offline network recovery screen (G01) displaying cached reference codes when cellular signal drops.

### Clinical Operations Workstation
- **Role-Based Demo Access**: Quick 1-click role switching for `Receptionist`, `Doctor`, and `Admin`.
- **Today Dashboard**: Real-time metrics tracking Total Patients, Waiting, In Consult, Completed, Walk-Ins, and No-Shows.
- **Appointments Roster**: Filterable and searchable daily schedule with physical Student ID verification and one-click queue check-in.
- **Doctor Consultation Workstation**: Consultation management with multi-site clinic switching, clinician-scoped rosters, turn calls, and visit completions.
- **Walk-In Registration**: Front-desk intake workflow allocating dedicated daily walk-in tokens (`W-024`).
- **Public Corridor Display Board**: Full-screen TV display board for waiting areas showing called tokens and room assignments.
- **Missed Slot Recovery**: Formal No-Show confirmation workflow to release unused consultation slots.

### Backend REST API & SMS Gateway
- **Idempotent Patient Registration**: `POST /api/patients` find-or-creates students without identity duplication. JSON returns both **`phone`** (SQLite / populate / SMS) and **`phoneNumber`**.
- **Fast Identifier Lookup**: `GET /api/patients/:identifier` by 10-digit student index or Ghana mobile number.
- **Clinic Catalog**: `GET /api/rooms`, `GET /api/clinicians`, `GET /api/time-slots` with dynamic slot generation.
- **Double-Booking Engine Guards**: SQLite engine-level unique partial/compound indexes preventing clinician or room clashes.
- **Multi-Provider SMS Gateway**: Unified `sendSms(to, message)` engine supporting real Ghana mobile delivery (mNotify), developer simulation (Africa's Talking Sandbox), and offline terminal logging (Mock).
- **Turn & Discharge Notifications**: Automated, GSM-7 safe SMS dispatch for patient turn calls and visit completions (directing patients to pharmacy or laboratory).

---

## 3. Technology Stack

| Layer | Technologies | Role |
|---|---|---|
| **Public Frontend** | React 19, React Router v7/v8, Axios, TailwindCSS v4, Vite | Lightweight public web client connected to Express API |
| **Interactive Prototype** | React 19, TypeScript, Vite, TailwindCSS v4, Custom Design Tokens | 30-screen clinical simulation hub & scenario tester |
| **Backend API** | Node.js 22.5+, Express 4, Built-in `node:sqlite` | REST API service, business logic, validation |
| **Persistence** | SQLite (`node:sqlite` file `./data/yencare.sqlite` or `:memory:`) | Relational tables, CHECK constraints, partial unique indexes, ACID transactions |
| **SMS Gateway** | mNotify API v2, Africa's Talking SDK, Local Mock Provider | Outbound SMS delivery to MTN, Telecel, and AT Ghana |
| **Testing** | Node.js Native Test Runner (`node:test`) | 474 automated unit and integration tests (113 test suites) |

### 3.1 Demo Staff Credentials

All demo accounts use the standard password: **`yencare`**

| Role | Staff Member | Email / Staff ID | Assigned Room | Key Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **Receptionist** | Abena Osei | `abena.osei@yencare.gh` / `stf_01` | Front Reception Desk | Roster lookup, desk check-in, Student ID card verification, walk-in triage |
| **Doctor** | Dr. Kwame Boateng | `kwame.boateng@yencare.gh` / `stf_02` | **Room 1** *(Clinic)* / **OPD Room 1** *(Hospital)* | Senior Medical Officer, calling next patient, completing visits |
| **Doctor** | Dr. Ama Serwaa | `ama.serwaa@yencare.gh` / `stf_04` | **Room 2** *(Clinic)* / **OPD Room 2** *(Hospital)* | Medical Officer, calling next patient, completing visits |
| **Admin** | Kojo Mensah | `kojo.mensah@yencare.gh` / `stf_03` | Operations Office | Full system oversight, emergency overrides, roster configuration |

---

## 4. Repository Structure

```text
yencare-platform/
├── docs/                     # Central documentation hub
│   ├── architecture/         # System architecture, database schema, state transitions
│   ├── api/                  # REST API specification, request/response models
│   ├── development/          # Local developer setup, environment variables, Git workflow
│   ├── testing/              # Test suites, runner commands, scenario simulation
│   ├── security/             # Data privacy, token security, secret isolation
│   ├── operations/           # SMS providers (mNotify/AT/Mock), DB migrations & seeds
│   ├── contributing/         # Contribution standards, branch conventions, PR checklist
│   └── README.md             # Documentation portal table of contents
│
├── backend/                  # Node.js + Express REST API + SQLite + SMS Gateway
│   ├── package.json          # Backend dependencies & npm scripts
│   ├── README.md             # Backend developer guide & curl examples
│   ├── docs/                 # Backend schema & database architecture reference
│   ├── scripts/              # In-memory runner (`dev-memory.js`), migration (`migrate.js`), seed (`seed.js`)
│   ├── src/                  # Express app, HTTP routes, models, services, SMS providers
│   └── test/                 # 66 automated unit and integration tests (node:test)
│
├── frontend/                 # Public web application (React 19 + TailwindCSS v4 + Vite)
│   ├── package.json          # Dependencies & scripts
│   ├── README.md             # Web client architecture & service integration guide
│   ├── src/pages/            # Home, Appointments, Queue, StaffPortal, NotFound
│   ├── src/services/         # Axios API clients for backend patient & appointment routes
│   └── src/components/       # Reusable UI sections and navigation elements
│
├── ui/                       # Design Hub, Reference Wireframes & Prototype Simulator
│   ├── README.md             # UI directory overview & navigation
│   ├── prototype/            # High-fidelity React 19 + TypeScript clinical simulator
│   ├── wireframe/            # Visual reference HTML & PNG export frames (Stitch UI)
│   └── docs/                 # UX architecture specifications, Figma prompts, design locks
│
├── package.json              # Root proxy scripts (npm run dev, npm run dev:api, etc.)
└── .gitignore                # Environment & build artifact exclusion rules
```

---

## 5. Prerequisites

- **Node.js**: `v22.5.0+` LTS (Recommended — includes built-in `node:sqlite`)
- **npm**: `v10.0.0+`
- **Database**: Built-in **SQLite** (`node:sqlite`, zero external database server or Docker required)

---

## 6. Quickstart & Installation

### Step 1: Clone Repository & Install Dependencies
```bash
git clone https://github.com/GeekKwame/yencare-platform.git
cd yencare-platform

# Install root dependencies
npm install

# Install backend dependencies
npm --prefix backend install

# Install frontend web client dependencies
npm --prefix frontend install

# Install interactive clinical prototype dependencies
npm --prefix ui/prototype install
```

### Step 2: Configure Environment Files
```bash
# Windows PowerShell
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env

# macOS / Linux / Git Bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

*For offline local development, the default `.env` files work immediately with zero configuration.*

### Step 3: Start Database & Backend API
- **Option A — Persistent Local SQLite File (Auto-migrates & auto-seeds on first boot):**
  ```bash
  npm run dev:api
  ```
- **Option B — Isolated In-Memory SQLite (`:memory:`):**
  ```bash
  npm run dev:api:memory
  ```
  Or run migrations and seed explicitly at any time:
  ```bash
  npm run db:migrate
  npm run db:seed
  ```

---

## 7. Running the Application

| Target | Command | URL | Description |
|---|---|---|---|
| **Interactive Prototype** | `npm run dev` | `http://localhost:5173/` | Complete 30-screen clinical simulation hub |
| **Backend Express API** | `npm run dev:api` | `http://localhost:4000/` | Express REST API (`/health`, `/api/patients`, `/api/rooms`, `/api/clinicians`, `/api/time-slots`) |
| **Public Frontend** | `npm run dev:frontend` | `http://localhost:5174/` | Public web client connected to Express API |

### Available Root Commands

```bash
# Development
npm run dev               # Launch interactive prototype (Vite)
npm run dev:api           # Launch Express API with file-watch (Node on :4000)
npm run dev:api:memory    # Launch Express API + in-memory SQLite (:memory:)
npm run dev:frontend      # Launch public frontend web client (Vite)

# Production Builds
npm run build             # Build interactive prototype bundle into ui/prototype/dist
npm run build:frontend    # Build public web client bundle into frontend/dist

# Database
npm run db:migrate        # Apply collection validators and unique indexes
npm run db:seed           # Populate sample demo clinicians, rooms, and schedule

# Testing
npm run test:backend      # Execute all 474 backend unit & integration tests
npm run sms:test          # Send a test SMS via configured provider (Mock / mNotify / AT)
```

---

## 8. Environment Variables

| Variable | Scope | Default | Description |
|---|---|---|---|
| `PORT` | `backend/.env` | `4000` | Express API HTTP listen port |
| `SQLITE_DB_PATH` | `backend/.env` | `./data/yencare.sqlite` | SQLite database file path (or `:memory:`, overridden automatically by `dev:api:memory`) |
| `SMS_PROVIDER` | `backend/.env` | `mock` | Outbound SMS provider: `mock`, `mnotify`, or `africastalking` |
| `MNOTIFY_API_KEY` | `backend/.env` | *Empty* | mNotify API v2 key for real Ghana phone delivery |
| `MNOTIFY_SENDER_ID` | `backend/.env` | `YenCare` | Approved alphanumeric SMS sender header (max 11 chars) |
| `AT_USERNAME` | `backend/.env` | `sandbox` | Africa's Talking sandbox username |
| `AT_API_KEY` | `backend/.env` | *Empty* | Africa's Talking sandbox API key |
| `VITE_API_BASE_URL` | `frontend/.env` | `http://localhost:4000/api` | Base URL used by Axios in the public frontend client |

*(Full details: [Environment Variables Reference](./docs/development/environment-variables.md))*.

---

## 9. Testing & Quality Assurance

### Automated Backend Tests
Run the automated test suite powered by Node's native test runner (`node:test`):

```bash
npm run test:backend
```

Tests validate:
- Patient find-or-create API (`POST /api/patients`) and identifier lookups (`GET /api/patients/:identifier`), including dual `phone` / `phoneNumber` JSON.
- Clinic catalog (`GET /api/rooms`, `/api/clinicians`, `/api/time-slots`).
- Ghana telephone normalization (E.164 conversion and local 0-prefix formatting).
- Speakable reference code generation (`YC-XXXX`).
- SQLite schema integrity, foreign keys, and double-booking unique index constraints.
- Multi-provider SMS fallback and delivery engine.

### Interactive Clinical Scenario Simulator (`ProtoToolbar`)
When running `npm run dev` at `http://localhost:5173/`:
- Use the floating control panel at the bottom right to step patient sessions through `BOOKED` &rarr; `CHECKED_IN` &rarr; `WAITING` &rarr; `CALLED` &rarr; `COMPLETED`.
- Inject live walk-ins (`W-024`), mark seeded appointments as `NO_SHOW`, test staff-initiated reschedules, toggle after-hours mode, and simulate cellular disconnections (`offline` &rarr; G01).

---

## 10. Staging Deployment & PR CI

### Vercel Staging (Public Frontend)
- Project root directory: `frontend`.
- SPA rewrites: `frontend/vercel.json`.
- Public staging URL: `https://yencare-platform.vercel.app`.
- Build-time env: `VITE_API_BASE_URL=https://yencare-api-staging.onrender.com/api`.

Keep Deployment Protection off on this production hostname so patients can open the site without a Vercel login. Preview URLs (`yencare-platform-*.vercel.app`) may stay protected.

### Render Staging (Backend API)
- Render blueprint file: `render.yaml` (repo root).
- Service root directory: `backend/`.
- Health endpoint: `GET /health` (HTTP **200** when SQLite responds to `SELECT 1`).

Set these environment variables in the Render dashboard (do not commit secrets):
- `SQLITE_DB_PATH` (e.g. `./data/yencare.sqlite` or persistent disk path)
- `MNOTIFY_API_KEY` (mNotify API v2 key)
- `MNOTIFY_SENDER_ID` (approved sender, e.g. `YenCare`)
- `JWT_SECRET`
- `CORS_ORIGIN=https://yencare-platform.vercel.app`

Recommended additional values:
- `NODE_ENV=production`
- `SMS_PROVIDER=mnotify`
- `PORT=4000`
- `SQLITE_BUSY_TIMEOUT_MS=5000`

After first deploy, verify:
1. Open `https://yencare-api-staging.onrender.com/health`.
2. Confirm a `200` response with `{ "ok": true, "service": "yencare-api", "db": "connected", "latencyMs": <number> }`.
3. From the Vercel site, book or look up a patient with no CORS error.

### Pull Request CI (`main`)
GitHub Actions workflow file: `.github/workflows/pr-ci.yml`.

On every pull request targeting `main`, every push to `main`, and on manual dispatch, CI runs:
1. Backend tests (`backend`: `npm ci`, `npm test`)
2. Frontend build (`frontend`: `npm ci`, `npm run build`)
3. Prototype build (`ui/prototype`: `npm ci`, `npm run build`)

Merges should proceed only after all checks are green.

---

## 11. Development Workflow & Contributing

The team follows a Git feature-branch workflow.

### Keeping Feature Branches Synchronized
```bash
git fetch origin
git checkout main
git pull origin main
git checkout feat/your-feature
git merge main
```

Before opening a pull request, confirm:
1. All backend tests pass (`npm run test:backend`).
2. Prototype and frontend build cleanly (`npm run build`, `npm run build:frontend`).
3. No secrets or private `.env` files are tracked by Git.

*(Read our complete [Contribution Guidelines](./docs/contributing/CONTRIBUTING.md) and [Git Workflow Guide](./docs/development/workflow.md))*.

---

## 12. Documentation Directory

For in-depth architectural, operational, and API specifications, consult our central documentation portal in [`docs/`](./docs/README.md):

- 📋 **[Week 8 Submission Package (SRS, UML, Test Plan, Sprint Plan, Risk Register, 10-Min Demo, Reflections)](./docs/submission/01_FINAL_SRS_AND_DESIGN.md)**
- 🏛️ **[System Architecture](./docs/architecture/overview.md)**
- 🗄️ **[Database Architecture & Schema](./docs/architecture/database.md)**
- 🔄 **[Queue & State Machines](./docs/architecture/state-machine.md)**
- 🔌 **[REST API Reference](./docs/api/reference.md)**
- 🚀 **[Developer Setup Guide](./docs/development/setup.md)**
- ⚙️ **[Environment Variables Reference](./docs/development/environment-variables.md)**
- 🌿 **[Git Workflow & Synchronization](./docs/development/workflow.md)**
- 🧪 **[Testing & Verification Guide](./docs/testing/testing-guide.md)**
- 🛡️ **[Security & Compliance](./docs/security/security-and-compliance.md)**
- 📱 **[SMS Provider Handbook](./docs/operations/sms-providers.md)**
- 🗃️ **[Database Operations & Maintenance](./docs/operations/database-ops.md)**
- 🤝 **[Contribution Guidelines](./docs/contributing/CONTRIBUTING.md)**