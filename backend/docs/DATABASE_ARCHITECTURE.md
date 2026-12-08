# YɛnCare database architecture

SQLite (`node:sqlite`) database for USTED Campus Health Services (Kumasi Students' Clinic and Mampong Clinic). This is the source of truth for patients, clinicians, rooms, bookable time slots, and appointments. The React prototype's in-memory `ClinicContext` is **not** this store.

Relational integrity is enforced natively in SQLite with:

- SQLite `FOREIGN KEY` constraints (`PRAGMA foreign_keys = ON`) + `sqliteModel.js` `populate()` helpers
- Pre-save existence checks (when connected)
- Unique composite and partial indexes preventing clinician or room double-booking
- `CHECK` constraints and DDL definitions applied by `npm run db:migrate`

---

## Entity relationship

```mermaid
erDiagram
  Patient ||--o{ Appointment : books
  Clinician ||--o{ Appointment : attends
  Room ||--o{ Appointment : hosts
  TimeSlot |o--o| Appointment : reserves
  Room ||--o{ Clinician : assigned
  Clinician ||--o{ TimeSlot : offers
  Room ||--o{ TimeSlot : scheduled

  Patient {
    ObjectId _id
    string fullName
    string phone
    string studentIndex
    string nhisNumber
  }

  Clinician {
    ObjectId _id
    string name
    ObjectId roomId
    string clinicSite
    bool available
  }

  Room {
    ObjectId _id
    string name
    string clinicSite
    string status
  }

  TimeSlot {
    ObjectId _id
    ObjectId clinicianId
    ObjectId roomId
    string date
    string startTime
    bool isBooked
    ObjectId appointmentId
  }

  Appointment {
    ObjectId _id
    string referenceCode
    ObjectId patientId
    ObjectId clinicianId
    ObjectId roomId
    ObjectId timeSlotId
    string status
  }
```

| Table | Model | Role |
|---|---|---|
| `patients` | `Patient` | Name, Ghana phone (E.164), optional 10-digit student index, optional NHIS |
| `rooms` | `Room` | Room 1 / Room 2 / OPD rooms, partitioned by `clinicSite` |
| `clinicians` | `Clinician` | Dr. Kwame Boateng, Dr. Ama Serwaa; `roomId` → `Room` |
| `time_slots` | `TimeSlot` | 30-minute offer of a clinician + room on a date |
| `appointments` | `Appointment` | Speakable `YC-XXXX`, status machine, queue fields (`queueToken`, `queueDate`, `queueSequence`) |
| `queue_counters` | `QueueCounter` | Room daily sequence counter (`nextSequence`, `activeAppointmentId`), reset at 00:00 Accra |

---

## Foreign-key modelling

Every relationship references a 24-hex record `_id` string (`TEXT PRIMARY KEY`). Routes should use the statics rather than ad-hoc joins:

```js
import { Appointment } from '../src/models/index.js';

const appointment = await Appointment.findByReference('YC-4821');
const queue = await Appointment.populateQueue({
  appointmentDate: '2026-09-15',
  clinicSite: 'students-clinic',
  status: { $in: ['WAITING', 'CALLED'] },
});
```

| Field | Ref | Required | Notes |
|---|---|---|---|
| `Clinician.roomId` | `Room` | Yes | Home consultation room |
| `TimeSlot.clinicianId` | `Clinician` | Yes | Who owns the slot |
| `TimeSlot.roomId` | `Room` | Yes | Where the slot happens |
| `TimeSlot.appointmentId` | `Appointment` | No | Set when booked; cleared on cancel / no-show / delete |
| `Appointment.patientId` | `Patient` | Yes | |
| `Appointment.clinicianId` | `Clinician` | Yes | |
| `Appointment.roomId` | `Room` | Yes | |
| `Appointment.timeSlotId` | `TimeSlot` | No | `null` for emergency walk-ins |
| `QueueCounter.roomId` | `Room` | Yes | Counter scope |
| `QueueCounter.activeAppointmentId` | `Appointment` | No | Currently `CALLED` patient in room |

When SQLite is connected, `Appointment` pre-save verifies that those IDs exist alongside SQLite foreign keys. Document `deleteOne` and `findOneAndDelete` release the linked time slot.

---

## Double-booking guards

`time_slots` unique compound indexes:

| Index | Prevents |
|---|---|
| `{ clinicianId, date, startTime }` | The same doctor at the same clock time |
| `{ roomId, date, startTime }` | Two consultations in the same room at the same clock time |

A second insert that collides throws `UNIQUE constraint failed` (normalized with `code: 11000`). Booking routes map that to the P08 “slot taken” response.

Walk-ins (`bookingType: WALK_IN`) may omit `timeSlotId` so they do not consume a reserved slot.

---

## Appointment status

```
BOOKED → CHECKED_IN → WAITING → CALLED → COMPLETED
    │          │          │         │
    ▼          ▼          ▼         ▼
CANCELLED   CANCELLED   CANCELLED  NO_SHOW
    │                     │
    ▼                     ▼
 NO_SHOW               NO_SHOW
```

New documents may be inserted in any status (seed / import). Updates must follow `STATUS_TRANSITIONS` in `src/db/constants.js`. Audit stamps:

| Status | Timestamp set if empty |
|---|---|
| `CHECKED_IN` / `WAITING` | `checkInTime` |
| `CALLED` | `calledTime` (and `checkInTime` if missing) |
| `COMPLETED` | `completedTime` |
| `CANCELLED` / `NO_SHOW` | `cancelledTime` |

Cancel and no-show also clear `TimeSlot.appointmentId` / `isBooked`.

---

## Speakable reference codes (`YC-XXXX`)

Implemented in `src/utils/referenceCode.js`.

- Default format: `YC-` + 4 digits (`YC-4821`, `YC-7913`).
- Optional speakable alphabet (no `0 1 I O L`) via `charset: 'speakable'`.
- `generateUniqueReferenceCode(existsFn)` retries on collision.
- `allocateReferenceCode(Appointment)` checks the table when SQLite is connected.
- Appointment `pre('validate')` allocates a code if missing.
- Unique index `appointments_reference_unique` is the last line of defence.

Lookup is by `referenceCode`, not by `_id`, so reception can confirm a code read aloud from SMS.

---

## Index strategy

| Table | Index | Unique | Why |
|---|---|---|---|
| patients | `phone` | Yes | Identity / SMS destination |
| patients | `studentIndex` | Yes, sparse | Optional KNUST index |
| rooms | `clinicSite + name` | Yes | One “Room 1” per site |
| clinicians | `clinicSite + available` | No | Staff roster filters |
| time_slots | `clinicianId + date + startTime` | Yes | No double-booked doctor |
| time_slots | `roomId + date + startTime` | Yes | No double-booked room |
| time_slots | `date + clinicSite + isBooked` | No | Open-slot queries |
| appointments | `referenceCode` | Yes | SMS / reception lookup |
| appointments | `appointmentDate + clinicSite + status` | No | Daily queue board |
| appointments | `patientId + appointmentDate` | No | “Find my appointment” |
| appointments | `clinicianId + appointmentDate` | No | Clinician day list |
| appointments | `roomId + queueDate + queueSequence` | Yes, sparse | Non-colliding daily tokens per room |
| appointments | `roomId + appointmentDate + status` | No | Fast FIFO queue board per room |
| queue_counters | `roomId + queueDate` | Yes | Atomic daily room sequence reset at 00:00 UTC |

---

## Setup

```bash
cd backend
copy .env.example .env
# SQLITE_DB_PATH defaults to ./data/yencare.sqlite
npm install
npm run db:migrate:dry      # print planned tables/indexes (no DB write)
npm run db:migrate          # idempotent tables + CHECK constraints + indexes
npm run db:seed             # USTED rooms, doctors, demo schedule
npm test
```

`db:migrate` and `db:seed` are safe to re-run. Seed upserts by phone, room name + site, clinician name, slot (clinician + date + start), and `referenceCode`.

### Environment

| Variable | Default | Purpose |
|---|---|---|
| `SQLITE_DB_PATH` | `./data/yencare.sqlite` | SQLite file path or `:memory:` |

---

## HTTP: patient registration (`POST` / `GET /api/patients`)

Implemented in `src/http/` + `src/patients/`. This is the Gate 2 registration/verification API that booking (Able) and the web client call **before** inserting an appointment.

| Method | Path | Result |
|---|---|---|
| `POST /api/patients` | Find-or-create by `studentIndex` and/or Ghana `phoneNumber` | Public: **200** `{ id }` whether found or created, rate-limited to 10 per 15 minutes per IP (`PATIENT_REGISTER_RATE_MAX`). Receptionist/admin: **200** existing, **201** created, full record |
| `GET /api/patients/:identifier` | Lookup by 10-digit index or Ghana phone — receptionist/admin only | **200**, **401**/**403**, or **404** |

SQLite / `Appointment.populate()` use **`phone`** and **`nhisNumber`**. The full HTTP record repeats aliases (`phoneNumber`, `nhis`) with the same values so SMS never reads `undefined`. Catalog: `GET /api/rooms`, `GET /api/clinicians`, `GET /api/time-slots`. Full contract: [`README.md`](../README.md#patient-registration--verification).

---

## Booking write path (Able / Emmanuella)

1. Upsert `Patient` via `POST /api/patients` (normalised `+233…` phone).
2. Find a free `TimeSlot` (`isBooked: false`).
3. Insert `Appointment` (code allocated if omitted). Unique slot indexes reject races.
4. Time-slot post-save sets `isBooked` + `appointmentId`.
5. Return HTTP 201 + `referenceCode` to the web client.
6. Call `sendSms()` — booking stays valid if SMS fails.

---

## Source map

| Path | Responsibility |
|---|---|
| `src/server.js` | Express entry: connect SQLite, migrate, listen on `PORT` |
| `src/http/` | App, CORS, JSON, `/health`, `/api/patients`, `/api/rooms`, `/api/clinicians`, `/api/time-slots` |
| `src/patients/` | Validation, find-or-create, SQLite store adapter, `phone`/`phoneNumber` aliases |
| `src/db/connection.js` | `node:sqlite` connection, pragmas, serialized `BEGIN IMMEDIATE` transactions, shutdown |
| `src/db/constants.js` | Enums, date/time/code regexes, status transitions |
| `src/db/tables.js` | SQLite DDL, CHECK constraints, foreign keys, and partial/unique index specs |
| `src/db/sqliteModel.js` | Active-record SQLite query builder, hooks, validation & `.populate()` engine |
| `src/models/*.js` | SQLite models and hooks |
| `src/utils/referenceCode.js` | `YC-XXXX` generator |
| `scripts/migrate.js` | `npm run db:migrate` |
| `scripts/seed.js` | `npm run db:seed` |
