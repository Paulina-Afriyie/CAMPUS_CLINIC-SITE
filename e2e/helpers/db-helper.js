import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { accraParts, accraTodayIso } from '../../backend/src/lib/accraTime.js';

const DB_PATH = process.env.E2E_SQLITE_DB_PATH;

export const FIXTURE_TAG = 'e2eFixture';

export const dbSkipReason = DB_PATH
  ? null
  : 'set E2E_SQLITE_DB_PATH to a seeded e2e SQLite file (its name must contain "e2e" or "test")';

export function newRecordId() {
  return randomBytes(12).toString('hex');
}

const CLINIC_SITE = 'students-clinic';
const CLINICIAN_NAME = 'Dr. Ama Serwaa';
const ROOM_NAME = 'Room 2';
const STUDENT_INDEX = '2061550000';

const CATALOG_TIMES = new Set([
  '08:30', '09:00', '09:30', '10:00', '10:30',
  '11:00', '11:30', '14:00', '14:30',
]);

const ACTIVE_SLOT_STATUSES = ['BOOKED', 'CHECKED_IN', 'WAITING', 'CALLED', 'COMPLETED'];

let sqliteDb = null;
const created = { appointmentIds: [], slotIds: [], counterRestores: [] };

function normalizeValue(v) {
  if (v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v;
}

function tableColumns(db, tableName) {
  return db.prepare(`PRAGMA table_info(${tableName})`).all().map((c) => c.name);
}

function buildWhere(filter, params) {
  if (!filter || Object.keys(filter).length === 0) return '1 = 1';
  const clauses = [];
  for (const [k, v] of Object.entries(filter)) {
    if (k === FIXTURE_TAG) continue;
    if (k === '$or' && Array.isArray(v)) {
      const sub = v.map((part) => `(${buildWhere(part, params)})`);
      clauses.push(`(${sub.join(' OR ')})`);
      continue;
    }
    if (v === null) {
      clauses.push(`${k} IS NULL`);
    } else if (typeof v === 'object' && v.$in) {
      if (v.$in.length === 0) {
        clauses.push('1 = 0');
      } else {
        clauses.push(`${k} IN (${v.$in.map(() => '?').join(', ')})`);
        for (const item of v.$in) params.push(normalizeValue(item));
      }
    } else {
      clauses.push(`${k} = ?`);
      params.push(normalizeValue(v));
    }
  }
  return clauses.length > 0 ? clauses.join(' AND ') : '1 = 1';
}

function hydrate(row, tableName) {
  if (!row) return null;
  const out = { ...row };
  if (tableName === 'time_slots' && out.isBooked !== undefined) out.isBooked = Boolean(out.isBooked);
  if (tableName === 'clinicians' && out.available !== undefined) out.available = Boolean(out.available);
  if (tableName === 'staff_users' && out.active !== undefined) out.active = Boolean(out.active);
  if (tableName === 'appointment_otps' && out.consumed !== undefined) out.consumed = Boolean(out.consumed);
  return out;
}

function makeTableHandle(db, tableName) {
  return {
    async findOne(filter = {}) {
      const params = [];
      const where = buildWhere(filter, params);
      const row = db.prepare(`SELECT * FROM ${tableName} WHERE ${where} LIMIT 1`).get(...params);
      return hydrate(row, tableName);
    },
    async countDocuments(filter = {}) {
      const params = [];
      const where = buildWhere(filter, params);
      const row = db.prepare(`SELECT COUNT(*) AS cnt FROM ${tableName} WHERE ${where}`).get(...params);
      return Number(row?.cnt || 0);
    },
    async insertOne(doc) {
      const cols = new Set(tableColumns(db, tableName));
      const nowIso = new Date().toISOString();
      const record = {
        _id: doc._id || newRecordId(),
        createdAt: doc.createdAt ? normalizeValue(doc.createdAt) : nowIso,
        updatedAt: doc.updatedAt ? normalizeValue(doc.updatedAt) : nowIso,
        ...doc,
      };
      const entries = Object.entries(record).filter(([k]) => cols.has(k));
      const names = entries.map(([k]) => k);
      const vals = entries.map(([, v]) => normalizeValue(v));
      db.prepare(`INSERT INTO ${tableName} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`).run(...vals);
      if (doc[FIXTURE_TAG]) {
        db.prepare('INSERT OR IGNORE INTO e2e_fixtures (tableName, recordId) VALUES (?, ?)').run(tableName, String(record._id));
      }
      return { insertedId: record._id };
    },
    async updateOne(filter, update, opts = {}) {
      const existing = await this.findOne(filter);
      if (!existing && opts.upsert) {
        const merged = { ...filter, ...(update.$setOnInsert || {}), ...(update.$set || {}) };
        await this.insertOne(merged);
        return { matchedCount: 0, modifiedCount: 1 };
      }
      if (!existing) return { matchedCount: 0, modifiedCount: 0 };
      const cols = new Set(tableColumns(db, tableName));
      const $set = update.$set || update;
      const updates = Object.entries($set).filter(([k]) => cols.has(k) && k !== '_id');
      if (updates.length === 0) return { matchedCount: 1, modifiedCount: 0 };
      const sql = `UPDATE ${tableName} SET ${updates.map(([k]) => `${k} = ?`).join(', ')} WHERE _id = ?`;
      const vals = [...updates.map(([, v]) => normalizeValue(v)), existing._id];
      const info = db.prepare(sql).run(...vals);
      return { matchedCount: 1, modifiedCount: Number(info.changes || 0) };
    },
    async replaceOne(filter, doc) {
      await this.deleteOne(filter);
      await this.insertOne(doc);
      return { matchedCount: 1, modifiedCount: 1 };
    },
    async deleteOne(filter = {}) {
      const existing = await this.findOne(filter);
      if (!existing) return { deletedCount: 0 };
      const info = db.prepare(`DELETE FROM ${tableName} WHERE _id = ?`).run(existing._id);
      db.prepare('DELETE FROM e2e_fixtures WHERE tableName = ? AND recordId = ?').run(tableName, String(existing._id));
      return { deletedCount: Number(info.changes || 0) };
    },
    async deleteMany(filter = {}) {
      const params = [];
      let where = buildWhere(filter, params);
      if (filter[FIXTURE_TAG]) {
        where = `${where} AND _id IN (SELECT recordId FROM e2e_fixtures WHERE tableName = ?)`;
        params.push(tableName);
      }
      const info = db.prepare(`DELETE FROM ${tableName} WHERE ${where}`).run(...params);
      if (filter._id?.$in?.length) {
        const ph = filter._id.$in.map(() => '?').join(', ');
        db.prepare(`DELETE FROM e2e_fixtures WHERE tableName = ? AND recordId IN (${ph})`).run(tableName, ...filter._id.$in);
      }
      return { deletedCount: Number(info.changes || 0) };
    },
    find(filter = {}) {
      let sortCol = null;
      let sortDir = 'ASC';
      let lim = null;
      return {
        sort(obj) {
          const [k, dir] = Object.entries(obj)[0] || [];
          sortCol = k;
          sortDir = dir < 0 ? 'DESC' : 'ASC';
          return this;
        },
        limit(n) {
          lim = n;
          return this;
        },
        async toArray() {
          const params = [];
          const where = buildWhere(filter, params);
          const orderSql = sortCol ? ` ORDER BY ${sortCol} ${sortDir}` : '';
          const limitSql = lim != null ? ` LIMIT ${Number(lim)}` : '';
          return db
            .prepare(`SELECT * FROM ${tableName} WHERE ${where}${orderSql}${limitSql}`)
            .all(...params)
            .map((r) => hydrate(r, tableName));
        },
      };
    },
  };
}

export async function getDb() {
  if (!DB_PATH) {
    throw new Error('E2E_SQLITE_DB_PATH is not set');
  }
  const resolved = path.resolve(DB_PATH);
  if (!/e2e|test/i.test(resolved)) {
    throw new Error(
      `Refusing to seed fixtures into "${resolved}": filename must contain "e2e" or "test"`,
    );
  }
  if (!sqliteDb) {
    sqliteDb = new DatabaseSync(resolved);
    sqliteDb.exec('PRAGMA busy_timeout = 5000;');
    sqliteDb.exec('CREATE TABLE IF NOT EXISTS e2e_fixtures (tableName TEXT, recordId TEXT, PRIMARY KEY (tableName, recordId));');
  }
  return {
    collection(name) {
      return makeTableHandle(sqliteDb, name);
    },
  };
}

export async function supportsTransactions() {
  return true;
}

export async function closeDb() {
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
}

const pad = (n) => String(n).padStart(2, '0');

export function accraTimeFromNow(offsetMinutes, now = new Date()) {
  const { hour, minute } = accraParts(now);
  const total = hour * 60 + minute + offsetMinutes;
  if (total < 0 || total >= 24 * 60) {
    throw new Error(
      `offset ${offsetMinutes}m crosses the Accra day boundary — run this suite away from midnight`,
    );
  }
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

export function accraDateFromToday(dayOffset = 0, now = new Date()) {
  const [y, m, d] = accraTodayIso(now).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + dayOffset)).toISOString().slice(0, 10);
}

function plusMinutes(hhmm, minutes) {
  const [h, m] = hhmm.split(':').map(Number);
  const total = h * 60 + m + minutes;
  return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`;
}

async function catalogRefs(db) {
  const [clinician, room, patient] = await Promise.all([
    db.collection('clinicians').findOne({ name: CLINICIAN_NAME, clinicSite: CLINIC_SITE }),
    db.collection('rooms').findOne({ name: ROOM_NAME, clinicSite: CLINIC_SITE }),
    db.collection('patients').findOne({ studentIndex: STUDENT_INDEX }),
  ]);
  if (!clinician || !room || !patient) {
    throw new Error('Seed data missing — run the migrate + seed scripts against E2E_SQLITE_DB_PATH');
  }
  return { clinician, room, patient };
}

export async function patientPhone() {
  const db = await getDb();
  const { patient } = await catalogRefs(db);
  return patient.phone;
}

async function freeTime(db, { clinicianId, roomId, date, desired }) {
  let time = desired;

  for (let attempt = 0; attempt < 15; attempt += 1) {
    if (!CATALOG_TIMES.has(time)) {
      const [slotTaken, apptTaken] = await Promise.all([
        db.collection('time_slots').findOne({
          date,
          startTime: time,
          $or: [{ clinicianId }, { roomId }],
        }),
        db.collection('appointments').findOne({
          clinicianId,
          appointmentDate: date,
          appointmentTime: time,
          status: { $in: ACTIVE_SLOT_STATUSES },
        }),
      ]);
      if (!slotTaken && !apptTaken) return time;
    }
    time = plusMinutes(time, 1);
  }

  throw new Error(`no free time found near ${desired} on ${date}`);
}

async function assertReferenceUnused(db, referenceCode) {
  const existing = await db.collection('appointments').findOne({ referenceCode });
  if (existing) {
    throw new Error(
      `reference ${referenceCode} is already in use — pick another fixture code`,
    );
  }
}

async function nextQueueSequence(db, roomId, queueDate) {
  const [highest] = await db.collection('appointments')
    .find({ roomId, queueDate })
    .sort({ queueSequence: -1 })
    .limit(1)
    .toArray();
  const counter = await db.collection('queue_counters').findOne({ roomId, queueDate });

  return Math.max(highest?.queueSequence || 0, counter?.nextSequence || 0) + 1;
}

export async function createAppointmentFixture({
  referenceCode,
  date,
  time: desiredTime,
  status = 'BOOKED',
  withSlot = true,
  queued = false,
  activeInRoom = false,
}) {
  const db = await getDb();
  const { clinician, room, patient } = await catalogRefs(db);
  await assertReferenceUnused(db, referenceCode);

  const time = await freeTime(db, {
    clinicianId: clinician._id,
    roomId: room._id,
    date,
    desired: desiredTime,
  });

  const now = new Date();
  const _id = newRecordId();
  let timeSlotId = null;

  if (withSlot) {
    timeSlotId = newRecordId();
    await db.collection('time_slots').insertOne({
      _id: timeSlotId,
      clinicianId: clinician._id,
      roomId: room._id,
      clinicSite: CLINIC_SITE,
      date,
      startTime: time,
      endTime: plusMinutes(time, 30),
      durationMinutes: 30,
      isBooked: true,
      appointmentId: _id,
      [FIXTURE_TAG]: true,
      createdAt: now,
      updatedAt: now,
    });
    created.slotIds.push(timeSlotId);
  }

  const sequence = queued ? await nextQueueSequence(db, room._id, date) : null;
  const queue = queued
    ? { queueToken: `B-${pad(sequence)}`, queueDate: date, queueSequence: sequence }
    : {};

  await db.collection('appointments').insertOne({
    _id,
    referenceCode,
    patientId: patient._id,
    clinicianId: clinician._id,
    roomId: room._id,
    timeSlotId,
    clinicSite: CLINIC_SITE,
    visitType: 'general-opd',
    bookingType: 'BOOKED',
    status,
    appointmentDate: date,
    appointmentTime: time,
    estimatedWaitMinutes: 0,
    checkInTime: status === 'BOOKED' ? null : now,
    calledTime: status === 'CALLED' ? now : null,
    completedTime: null,
    cancelledTime: null,
    ...queue,
    [FIXTURE_TAG]: true,
    createdAt: now,
    updatedAt: now,
  });
  created.appointmentIds.push(_id);

  if (activeInRoom) {
    const previous = await db.collection('queue_counters').findOne({
      roomId: room._id,
      queueDate: date,
    });
    created.counterRestores.push({
      roomId: room._id,
      queueDate: date,
      existed: Boolean(previous),
      activeAppointmentId: previous?.activeAppointmentId ?? null,
    });

    await db.collection('queue_counters').updateOne(
      { roomId: room._id, queueDate: date },
      {
        $set: { activeAppointmentId: _id, updatedAt: now },
        $setOnInsert: { nextSequence: queue.queueSequence ?? 1, createdAt: now },
      },
      { upsert: true },
    );
  }

  return {
    _id,
    referenceCode,
    timeSlotId,
    roomId: room._id,
    clinicianId: clinician._id,
    date,
    time,
    queueToken: queue.queueToken ?? null,
  };
}

export async function createFreeSlotFixture({ date, time: desiredTime }) {
  const db = await getDb();
  const { clinician, room } = await catalogRefs(db);

  const time = await freeTime(db, {
    clinicianId: clinician._id,
    roomId: room._id,
    date,
    desired: desiredTime,
  });

  const now = new Date();
  const _id = newRecordId();

  await db.collection('time_slots').insertOne({
    _id,
    clinicianId: clinician._id,
    roomId: room._id,
    clinicSite: CLINIC_SITE,
    date,
    startTime: time,
    endTime: plusMinutes(time, 30),
    durationMinutes: 30,
    isBooked: false,
    appointmentId: null,
    [FIXTURE_TAG]: true,
    createdAt: now,
    updatedAt: now,
  });
  created.slotIds.push(_id);

  return { _id, date, time };
}

export async function getAppointment(referenceCode) {
  const db = await getDb();
  return db.collection('appointments').findOne({ referenceCode });
}

export async function getSlot(slotId) {
  const db = await getDb();
  return db.collection('time_slots').findOne({ _id: String(slotId) });
}

export async function getQueueCounter(roomId, queueDate) {
  const db = await getDb();
  return db.collection('queue_counters').findOne({ roomId, queueDate });
}

export async function cleanupCreatedFixtures() {
  if (!DB_PATH) return;
  const db = await getDb();

  for (const restore of created.counterRestores) {
    if (restore.existed) {
      await db.collection('queue_counters').updateOne(
        { roomId: restore.roomId, queueDate: restore.queueDate },
        { $set: { activeAppointmentId: restore.activeAppointmentId } },
      );
    } else {
      await db.collection('queue_counters').deleteOne({
        roomId: restore.roomId,
        queueDate: restore.queueDate,
      });
    }
  }

  if (created.appointmentIds.length > 0) {
    await db.collection('appointments').deleteMany({
      _id: { $in: created.appointmentIds },
      [FIXTURE_TAG]: true,
    });
  }
  if (created.slotIds.length > 0) {
    await db.collection('time_slots').deleteMany({
      _id: { $in: created.slotIds },
      [FIXTURE_TAG]: true,
    });
  }

  created.appointmentIds = [];
  created.slotIds = [];
  created.counterRestores = [];
}

export async function staffToken(request, credentials) {
  const response = await request.post('http://localhost:4000/api/auth/staff-login', {
    data: { identifier: credentials.staffId, password: credentials.password },
  });
  if (!response.ok()) {
    throw new Error(`staff login failed: ${response.status()}`);
  }
  return (await response.json()).token;
}
