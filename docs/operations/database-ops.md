# Database Operations & Maintenance Runbook

> **SQLite Lifecycle, Schema Migrations, WAL Pragmas & Startup Validation**

---

## 1. Local Database Management

### 1.1 Starting Local SQLite (`dev:api` & `dev:api:memory`)
By default, `npm run dev:api` uses a persistent local SQLite database at `backend/data/yencare.sqlite`, automatically applying migrations and seeding demo clinics when empty.

For an ephemeral in-memory database (`:memory:`), run `backend/scripts/dev-memory.js`:

```bash
npm run dev:api:memory
```

---

## 2. Startup Environment Validator (`config/env.js`)

The YenCare backend enforces fail-fast configuration verification on startup:

### 2.1 Critical Environment Variables
| Variable | Required | Description & Validation |
|---|---|---|
| `PORT` | Optional (default: 4000) | Valid integer between 1 and 65535. |
| `SQLITE_DB_PATH` / `DATABASE_URL` | **Required** | Local file path (e.g. `./data/yencare.sqlite`) or `:memory:`. |
| `JWT_SECRET` | **Required** | Secret for signing staff JWTs. In production, placeholder strings (`change-me-in-staging`, `yencare-dev-jwt-secret`) are strictly rejected. |
| `MNOTIFY_API_KEY` / `MNOTIFY_KEY` | Required in Prod | Valid mNotify Ghana SMS API v2 Key. Required when `SMS_PROVIDER=mnotify` or in production. |
| `SQLITE_BUSY_TIMEOUT_MS` | Optional (default: 5000) | SQLite `busy_timeout` pragma in milliseconds (>= 100ms). |

If critical settings are missing or malformed, the process halts immediately with a formatted ASCII diagnostic banner showing exact error details and required remediation actions.

---

## 3. SQLite Pragma & Transaction Architecture

To prevent lock contention under clinic peak traffic (such as morning check-in rushes):

```javascript
// backend/src/db/connection.js
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');
```

- **Atomic Writes**: `runInTransaction()` serializes async writes inside SQLite `BEGIN IMMEDIATE ... COMMIT` transactions.
- **Health Probe**: `GET /health` executes a lightweight `SELECT 1` query against the active SQLite handle, reporting latency in milliseconds (`latencyMs`).

---

## 4. Running Schema Migrations (`migrate.js`)

Database migrations create SQLite tables (`CREATE TABLE IF NOT EXISTS`) with `CHECK` constraints, `FOREIGN KEY` references, and partial/composite `UNIQUE INDEX` guards.

### 4.1 Dry-Run Verification
To inspect planned index changes without touching the database:

```bash
npm run db:migrate:dry
```

### 4.2 Applying Migrations
```bash
npm run db:migrate
```

The migration runner is **strictly idempotent**: running it multiple times will not duplicate indexes or disrupt existing data.

---

## 5. Managing Seed Data (`seed.js`)

The seed script loads realistic clinical demonstration data:

### Seed Content
- **Facilities & Rooms**: Room 1, Room 2 (USTED Kumasi Clinic); OPD Room 1, OPD Room 2 (USTED-Mampong Clinic).
- **Clinicians**: Dr. Kwame Boateng (Senior Medical Officer · Room 1 / OPD Room 1), Dr. Ama Serwaa (Medical Officer · Room 2 / OPD Room 2).
- **Demo Patients**: Akosua Boateng, Yaw Boateng, Kweku Mensah, Ama Agyei, Kojo Asante.
- **Time Slots**: 30-minute consultation slots across current and upcoming weekdays.

### Executing Seed
```bash
# Verify seed payloads
npm run db:seed:dry

# Apply seed data to SQLite
npm run db:seed
```
