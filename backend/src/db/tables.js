import {
  APPOINTMENT_STATUSES,
  BOOKING_TYPES,
  CLINIC_SITES,
  ROOM_STATUSES,
  STAFF_ROLES,
  VERIFICATION_METHODS,
  VERIFICATION_STATUSES,
  VISIT_TYPES,
} from './constants.js';

const sqlList = (values) => values.map((v) => `'${v}'`).join(', ');

/**
 * Core 6 domain tables with SQLite DDL, CHECK constraints, foreign keys, and indexes.
 */
export const TABLE_SPECS = [
  {
    name: 'patients',
    ddl: `
      CREATE TABLE IF NOT EXISTS patients (
        _id TEXT PRIMARY KEY,
        fullName TEXT NOT NULL CHECK(length(trim(fullName)) BETWEEN 2 AND 120),
        phone TEXT NOT NULL,
        studentIndex TEXT,
        nhisNumber TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `,
    indexes: [
      {
        keys: { phone: 1 },
        options: { unique: true, name: 'patients_phone_unique' },
        sql: 'CREATE UNIQUE INDEX IF NOT EXISTS patients_phone_unique ON patients(phone);',
      },
      {
        keys: { studentIndex: 1 },
        options: { unique: true, sparse: true, name: 'patients_studentIndex_unique' },
        sql: 'CREATE UNIQUE INDEX IF NOT EXISTS patients_studentIndex_unique ON patients(studentIndex) WHERE studentIndex IS NOT NULL;',
      },
    ],
  },
  {
    name: 'rooms',
    ddl: `
      CREATE TABLE IF NOT EXISTS rooms (
        _id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK(length(trim(name)) >= 1),
        clinicSite TEXT NOT NULL CHECK(clinicSite IN (${sqlList(CLINIC_SITES)})),
        floor TEXT DEFAULT 'Ground Floor',
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN (${sqlList(ROOM_STATUSES)})),
        tokenPrefix TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `,
    indexes: [
      {
        keys: { clinicSite: 1, name: 1 },
        options: { unique: true, name: 'rooms_site_name_unique' },
        sql: 'CREATE UNIQUE INDEX IF NOT EXISTS rooms_site_name_unique ON rooms(clinicSite, name);',
      },
    ],
  },
  {
    name: 'clinicians',
    ddl: `
      CREATE TABLE IF NOT EXISTS clinicians (
        _id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK(length(trim(name)) >= 1),
        title TEXT NOT NULL,
        specialty TEXT NOT NULL,
        roomId TEXT NOT NULL REFERENCES rooms(_id),
        clinicSite TEXT NOT NULL CHECK(clinicSite IN (${sqlList(CLINIC_SITES)})),
        available INTEGER NOT NULL DEFAULT 1,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `,
    indexes: [
      {
        keys: { clinicSite: 1, available: 1 },
        options: { name: 'clinicians_site_available' },
        sql: 'CREATE INDEX IF NOT EXISTS clinicians_site_available ON clinicians(clinicSite, available);',
      },
      {
        keys: { roomId: 1 },
        options: { name: 'clinicians_room' },
        sql: 'CREATE INDEX IF NOT EXISTS clinicians_room ON clinicians(roomId);',
      },
    ],
  },
  {
    name: 'time_slots',
    ddl: `
      CREATE TABLE IF NOT EXISTS time_slots (
        _id TEXT PRIMARY KEY,
        clinicianId TEXT NOT NULL REFERENCES clinicians(_id),
        roomId TEXT NOT NULL REFERENCES rooms(_id),
        clinicSite TEXT NOT NULL CHECK(clinicSite IN (${sqlList(CLINIC_SITES)})),
        date TEXT NOT NULL,
        startTime TEXT NOT NULL,
        endTime TEXT NOT NULL,
        durationMinutes INTEGER NOT NULL DEFAULT 30 CHECK(durationMinutes BETWEEN 5 AND 180),
        isBooked INTEGER NOT NULL DEFAULT 0,
        appointmentId TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `,
    indexes: [
      {
        keys: { clinicianId: 1, date: 1, startTime: 1 },
        options: { unique: true, name: 'timeslots_clinician_datetime_unique' },
        sql: 'CREATE UNIQUE INDEX IF NOT EXISTS timeslots_clinician_datetime_unique ON time_slots(clinicianId, date, startTime);',
      },
      {
        keys: { roomId: 1, date: 1, startTime: 1 },
        options: { unique: true, name: 'timeslots_room_datetime_unique' },
        sql: 'CREATE UNIQUE INDEX IF NOT EXISTS timeslots_room_datetime_unique ON time_slots(roomId, date, startTime);',
      },
      {
        keys: { date: 1, clinicSite: 1, isBooked: 1 },
        options: { name: 'timeslots_day_availability' },
        sql: 'CREATE INDEX IF NOT EXISTS timeslots_day_availability ON time_slots(date, clinicSite, isBooked);',
      },
    ],
  },
  {
    name: 'appointments',
    ddl: `
      CREATE TABLE IF NOT EXISTS appointments (
        _id TEXT PRIMARY KEY,
        referenceCode TEXT NOT NULL,
        patientId TEXT NOT NULL REFERENCES patients(_id),
        clinicianId TEXT NOT NULL REFERENCES clinicians(_id),
        roomId TEXT NOT NULL REFERENCES rooms(_id),
        timeSlotId TEXT REFERENCES time_slots(_id),
        clinicSite TEXT NOT NULL CHECK(clinicSite IN (${sqlList(CLINIC_SITES)})),
        visitType TEXT NOT NULL CHECK(visitType IN (${sqlList(VISIT_TYPES)})),
        bookingType TEXT NOT NULL DEFAULT 'BOOKED' CHECK(bookingType IN (${sqlList(BOOKING_TYPES)})),
        status TEXT NOT NULL DEFAULT 'BOOKED' CHECK(status IN (${sqlList(APPOINTMENT_STATUSES)})),
        appointmentDate TEXT NOT NULL,
        appointmentTime TEXT NOT NULL,
        queueToken TEXT,
        queueDate TEXT,
        queueSequence INTEGER,
        estimatedWaitMinutes INTEGER NOT NULL DEFAULT 0,
        checkInTime TEXT,
        calledTime TEXT,
        completedTime TEXT,
        cancelledTime TEXT,
        cancelReason TEXT,
        staffChangeReason TEXT,
        staffChangedTime TEXT,
        reminderSentAt TEXT,
        notes TEXT,
        verificationStatus TEXT NOT NULL DEFAULT 'PENDING' CHECK(verificationStatus IN (${sqlList(VERIFICATION_STATUSES)})),
        verifiedAt TEXT,
        verifiedBy TEXT,
        verifiedByStaffId TEXT,
        verificationMethod TEXT CHECK(verificationMethod IS NULL OR verificationMethod IN (${sqlList(VERIFICATION_METHODS)})),
        verificationFailureReason TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `,
    indexes: [
      {
        keys: { referenceCode: 1 },
        options: { unique: true, name: 'appointments_reference_unique' },
        sql: 'CREATE UNIQUE INDEX IF NOT EXISTS appointments_reference_unique ON appointments(referenceCode);',
      },
      {
        keys: { clinicianId: 1, appointmentDate: 1, appointmentTime: 1 },
        options: {
          unique: true,
          name: 'appointments_clinician_active_slot_unique',
          partialFilterExpression: {
            status: { $in: ['BOOKED', 'CHECKED_IN', 'WAITING', 'CALLED', 'COMPLETED'] },
          },
        },
        sql: "CREATE UNIQUE INDEX IF NOT EXISTS appointments_clinician_active_slot_unique ON appointments(clinicianId, appointmentDate, appointmentTime) WHERE status IN ('BOOKED', 'CHECKED_IN', 'WAITING', 'CALLED', 'COMPLETED');",
      },
      {
        keys: { appointmentDate: 1, clinicSite: 1, status: 1 },
        options: { name: 'appointments_day_site_status' },
        sql: 'CREATE INDEX IF NOT EXISTS appointments_day_site_status ON appointments(appointmentDate, clinicSite, status);',
      },
      {
        keys: { patientId: 1, appointmentDate: -1 },
        options: { name: 'appointments_patient_date' },
        sql: 'CREATE INDEX IF NOT EXISTS appointments_patient_date ON appointments(patientId, appointmentDate DESC);',
      },
      {
        keys: { clinicianId: 1, appointmentDate: 1 },
        options: { name: 'appointments_clinician_date' },
        sql: 'CREATE INDEX IF NOT EXISTS appointments_clinician_date ON appointments(clinicianId, appointmentDate);',
      },
      {
        keys: { timeSlotId: 1 },
        options: { sparse: true, name: 'appointments_timeslot' },
        sql: 'CREATE INDEX IF NOT EXISTS appointments_timeslot ON appointments(timeSlotId) WHERE timeSlotId IS NOT NULL;',
      },
      {
        keys: { roomId: 1, queueDate: 1, queueSequence: 1 },
        options: {
          unique: true,
          name: 'appointments_room_day_queue_sequence_unique',
        },
        sql: 'CREATE UNIQUE INDEX IF NOT EXISTS appointments_room_day_queue_sequence_unique ON appointments(roomId, queueDate, queueSequence) WHERE queueDate IS NOT NULL AND queueSequence IS NOT NULL;',
      },
      {
        keys: { roomId: 1, appointmentDate: 1, status: 1 },
        options: { name: 'appointments_room_date_status' },
        sql: 'CREATE INDEX IF NOT EXISTS appointments_room_date_status ON appointments(roomId, appointmentDate, status);',
      },
      {
        keys: { verificationStatus: 1 },
        options: { name: 'appointments_verification_status' },
        sql: 'CREATE INDEX IF NOT EXISTS appointments_verification_status ON appointments(verificationStatus);',
      },
    ],
  },
  {
    name: 'staff_users',
    ddl: `
      CREATE TABLE IF NOT EXISTS staff_users (
        _id TEXT PRIMARY KEY,
        staffId TEXT NOT NULL CHECK(length(trim(staffId)) >= 3),
        email TEXT NOT NULL CHECK(length(trim(email)) >= 5),
        passwordHash TEXT NOT NULL CHECK(length(passwordHash) >= 10),
        name TEXT NOT NULL CHECK(length(trim(name)) >= 2),
        role TEXT NOT NULL CHECK(role IN (${sqlList(STAFF_ROLES)})),
        assignedRoom TEXT,
        clinicSite TEXT NOT NULL DEFAULT 'students-clinic' CHECK(clinicSite IN (${sqlList(CLINIC_SITES)})),
        clinicianId TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `,
    indexes: [
      {
        keys: { email: 1 },
        options: { unique: true, name: 'staff_users_email_unique' },
        sql: 'CREATE UNIQUE INDEX IF NOT EXISTS staff_users_email_unique ON staff_users(email);',
      },
      {
        keys: { staffId: 1 },
        options: { unique: true, name: 'staff_users_staffId_unique' },
        sql: 'CREATE UNIQUE INDEX IF NOT EXISTS staff_users_staffId_unique ON staff_users(staffId);',
      },
      {
        keys: { role: 1, clinicSite: 1 },
        options: { name: 'staff_users_role_site' },
        sql: 'CREATE INDEX IF NOT EXISTS staff_users_role_site ON staff_users(role, clinicSite);',
      },
    ],
  },
];

/**
 * Operational / telemetry tables created alongside the 6 core tables.
 */
export const EXTRA_TABLE_SPECS = [
  {
    name: 'queue_counters',
    ddl: `
      CREATE TABLE IF NOT EXISTS queue_counters (
        _id TEXT PRIMARY KEY,
        roomId TEXT NOT NULL REFERENCES rooms(_id),
        queueDate TEXT NOT NULL,
        nextSequence INTEGER NOT NULL DEFAULT 0 CHECK(nextSequence >= 0),
        activeAppointmentId TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `,
    indexes: [
      {
        keys: { roomId: 1, queueDate: 1 },
        options: { unique: true, name: 'queue_counters_room_day_unique' },
        sql: 'CREATE UNIQUE INDEX IF NOT EXISTS queue_counters_room_day_unique ON queue_counters(roomId, queueDate);',
      },
    ],
  },
  {
    name: 'appointment_otps',
    ddl: `
      CREATE TABLE IF NOT EXISTS appointment_otps (
        _id TEXT PRIMARY KEY,
        appointmentId TEXT NOT NULL,
        referenceCode TEXT,
        action TEXT NOT NULL DEFAULT 'CANCEL' CHECK(action IN ('CANCEL', 'RESCHEDULE')),
        phone TEXT NOT NULL,
        code TEXT NOT NULL,
        expiresAt TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        consumed INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `,
    indexes: [
      {
        keys: { appointmentId: 1 },
        options: { name: 'appointment_otps_appointment' },
        sql: 'CREATE INDEX IF NOT EXISTS appointment_otps_appointment ON appointment_otps(appointmentId);',
      },
      {
        keys: { referenceCode: 1 },
        options: { name: 'appointment_otps_reference' },
        sql: 'CREATE INDEX IF NOT EXISTS appointment_otps_reference ON appointment_otps(referenceCode);',
      },
      {
        keys: { expiresAt: 1 },
        options: { name: 'appointment_otps_expires' },
        sql: 'CREATE INDEX IF NOT EXISTS appointment_otps_expires ON appointment_otps(expiresAt);',
      },
    ],
  },
  {
    name: 'audit_logs',
    ddl: `
      CREATE TABLE IF NOT EXISTS audit_logs (
        _id TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        appointmentId TEXT NOT NULL,
        actorType TEXT NOT NULL DEFAULT 'PATIENT' CHECK(actorType IN ('PATIENT', 'STAFF')),
        actorId TEXT,
        actingUserId TEXT,
        oldDate TEXT,
        oldTime TEXT,
        newDate TEXT,
        newTime TEXT,
        reason TEXT,
        changeReason TEXT,
        oldSlotId TEXT,
        newSlotId TEXT,
        cancelledTime TEXT,
        cancelReason TEXT,
        rescheduledTime TEXT,
        performedBy TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `,
    indexes: [
      {
        keys: { appointmentId: 1, createdAt: -1 },
        options: { name: 'audit_logs_appointment_created' },
        sql: 'CREATE INDEX IF NOT EXISTS audit_logs_appointment_created ON audit_logs(appointmentId, createdAt DESC);',
      },
      {
        keys: { actorType: 1, createdAt: -1 },
        options: { name: 'audit_logs_actor_created' },
        sql: 'CREATE INDEX IF NOT EXISTS audit_logs_actor_created ON audit_logs(actorType, createdAt DESC);',
      },
    ],
  },
];

export const ALL_TABLE_SPECS = [...TABLE_SPECS, ...EXTRA_TABLE_SPECS];

/**
 * Ensures every SQLite table and index in `ALL_TABLE_SPECS` exists.
 *
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function ensureAllTables(db) {
  for (const spec of ALL_TABLE_SPECS) {
    db.exec(spec.ddl);
    for (const idx of spec.indexes) {
      db.exec(idx.sql);
    }
  }
}

export function findConflictingIndexes(specs = TABLE_SPECS) {
  const conflicts = [];
  for (const spec of specs) {
    const names = new Set();
    const keySignatures = new Set();
    for (const index of spec.indexes) {
      if (names.has(index.options.name)) {
        conflicts.push(`${spec.name}: duplicate index name ${index.options.name}`);
      }
      names.add(index.options.name);
      const signature = JSON.stringify(index.keys);
      if (keySignatures.has(signature)) {
        conflicts.push(`${spec.name}: duplicate index keys ${signature}`);
      }
      keySignatures.add(signature);
    }
  }
  return conflicts;
}

