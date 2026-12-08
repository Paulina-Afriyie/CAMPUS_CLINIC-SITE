import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { connectDb, disconnectDb } from '../src/db/connection.js';
import { Patient, Room, Clinician, TimeSlot, Appointment, StaffUser } from '../src/models/index.js';
import { DEMO_STAFF, DEMO_STAFF_PASSWORD } from '../src/auth/staffAuth.js';
import {
  accraTodayIso,
  CLINIC_CONFIG,
  upcomingCalendarDays,
  upcomingWeekdays,
} from '../src/lib/accraTime.js';
import bcrypt from 'bcryptjs';

const backendRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(backendRoot, '.env') });

const DEMO_DATE = process.env.DEMO_DATE || accraTodayIso();


const ROOMS = [
  { name: 'Room 1', clinicSite: 'students-clinic', floor: 'Ground Floor', status: 'active', tokenPrefix: 'A' },
  { name: 'Room 2', clinicSite: 'students-clinic', floor: 'Ground Floor', status: 'active', tokenPrefix: 'B' },
  { name: 'OPD Room 1', clinicSite: 'knust-hospital', floor: 'Ground Floor', status: 'active', tokenPrefix: 'H' },
  { name: 'OPD Room 2', clinicSite: 'knust-hospital', floor: 'Ground Floor', status: 'active', tokenPrefix: 'J' },
];

const CLINICIANS = [
  {
    name: 'Dr. Kwame Boateng',
    title: 'Senior Medical Officer',
    specialty: 'General Practice & Outpatient',
    roomName: 'Room 1',
    clinicSite: 'students-clinic',
    available: true,
  },
  {
    name: 'Dr. Ama Serwaa',
    title: 'Medical Officer',
    specialty: 'General Practice & Outpatient',
    roomName: 'Room 2',
    clinicSite: 'students-clinic',
    available: true,
  },
  {
    name: 'Dr. Kwame Boateng',
    title: 'Senior Medical Officer',
    specialty: 'Hospital General OPD',
    roomName: 'OPD Room 1',
    clinicSite: 'knust-hospital',
    available: true,
  },
  {
    name: 'Dr. Ama Serwaa',
    title: 'Medical Officer',
    specialty: 'Hospital General OPD',
    roomName: 'OPD Room 2',
    clinicSite: 'knust-hospital',
    available: true,
  },
];

const PATIENTS = [
  { fullName: 'Akosua Boateng', phone: '+233241234567', studentIndex: '2061234500' },
  { fullName: 'Yaw Boateng', phone: '+233245550000', studentIndex: '2061550000' },
  { fullName: 'Kweku Mensah', phone: '+233244441122', studentIndex: '2061902200' },
  { fullName: 'Ama Agyei', phone: '+233207778899', studentIndex: '2061771100' },
  { fullName: 'Kojo Asante', phone: '+233501112233', studentIndex: '2061880000' },
];

function roomForClinician(clinician, roomsByKey) {
  const roomName =
    clinician.roomName ||
    (clinician.name === 'Dr. Ama Serwaa'
      ? (clinician.clinicSite === 'knust-hospital' ? 'OPD Room 2' : 'Room 2')
      : (clinician.clinicSite === 'knust-hospital' ? 'OPD Room 1' : 'Room 1'));
  return roomsByKey.get(`${clinician.clinicSite}:${roomName}`);
}

async function upsertRoom(data) {
  return Room.findOneAndUpdate(
    { clinicSite: data.clinicSite, name: data.name },
    { $set: data },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

async function upsertPatient(data) {
  return Patient.findOneAndUpdate(
    { phone: data.phone },
    { $set: data },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

async function upsertClinician(data, roomsByKey) {
  const room = roomsByKey.get(`${data.clinicSite}:${data.roomName}`);
  if (!room) throw new Error(`Seed room missing for ${data.name}`);
  const { roomName, ...rest } = data;
  void roomName;
  return Clinician.findOneAndUpdate(
    { name: data.name, clinicSite: data.clinicSite },
    { $set: { ...rest, roomId: room._id } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

async function upsertSlot({ clinician, room, clinicSite, date, startTime, endTime, appointmentId = null }) {
  const existing = await TimeSlot.findOne({
    $or: [
      { clinicianId: clinician._id, date, startTime },
      { roomId: room._id, date, startTime },
    ],
  });

  if (existing) {
    existing.clinicianId = clinician._id;
    existing.roomId = room._id;
    existing.clinicSite = clinicSite;
    existing.date = date;
    existing.startTime = startTime;
    existing.endTime = endTime;
    existing.appointmentId = appointmentId;
    existing.isBooked = Boolean(appointmentId);
    return existing.save();
  }

  return TimeSlot.create({
    clinicianId: clinician._id,
    roomId: room._id,
    clinicSite,
    date,
    startTime,
    endTime,
    appointmentId,
    isBooked: Boolean(appointmentId),
  });
}

async function upsertAppointment(data) {
  return Appointment.findOneAndUpdate(
    { referenceCode: data.referenceCode },
    { $set: data },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

export async function seed({ dryRun = false, quiet = false } = {}) {
  const log = (...args) => {
    if (!quiet) console.log(...args);
  };
  if (dryRun) {
    log('[seed] dry-run: would upsert USTED rooms, clinicians, slots, and demo appointments');
    return { ok: true, dryRun: true };
  }

  await connectDb();
  const { migrate } = await import('./migrate.js');
  await migrate({ quiet: true });

  const roomsByKey = new Map();
  for (const room of ROOMS) {
    const doc = await upsertRoom(room);
    roomsByKey.set(`${doc.clinicSite}:${doc.name}`, doc);
    log(`[seed] room ${doc.name} @ ${doc.clinicSite}`);
  }

  const cliniciansByKey = new Map();
  const allClinicians = [];
  for (const clinician of CLINICIANS) {
    const doc = await upsertClinician(clinician, roomsByKey);
    cliniciansByKey.set(`${doc.clinicSite}:${doc.name}`, doc);
    allClinicians.push(doc);
    log(`[seed] clinician ${doc.name} @ ${doc.clinicSite}`);
  }

  const patientsByIndex = new Map();
  for (const patient of PATIENTS) {
    const doc = await upsertPatient(patient);
    patientsByIndex.set(doc.studentIndex, doc);
    log(`[seed] patient ${doc.fullName}`);
  }

  const kwame = cliniciansByKey.get('students-clinic:Dr. Kwame Boateng');
  const ama = cliniciansByKey.get('students-clinic:Dr. Ama Serwaa');
  const room1 = roomsByKey.get('students-clinic:Room 1');
  const room2 = roomsByKey.get('students-clinic:Room 2');

  const booked = [
    {
      referenceCode: 'YC-2001',
      patient: patientsByIndex.get('2061902200'),
      clinician: kwame,
      room: room1,
      startTime: '09:00',
      endTime: '09:30',
      status: 'CALLED',
      visitType: 'general-opd',
      queueToken: '#2',
      notes: 'In consultation Room 1',
    },
    {
      referenceCode: 'YC-4821',
      patient: patientsByIndex.get('2061234500'),
      clinician: kwame,
      room: room1,
      startTime: '09:30',
      endTime: '10:00',
      status: 'BOOKED',
      visitType: 'general-opd',
      notes: 'General consultation',
    },
    {
      referenceCode: 'YC-2002',
      patient: patientsByIndex.get('2061771100'),
      clinician: ama,
      room: room2,
      startTime: '08:30',
      endTime: '09:00',
      status: 'CALLED',
      visitType: 'follow-up',
      queueToken: '#1',
      notes: 'In consultation Room 2',
    },
    {
      referenceCode: 'YC-4822',
      patient: patientsByIndex.get('2061550000'),
      clinician: ama,
      room: room2,
      startTime: '10:00',
      endTime: '10:30',
      status: 'BOOKED',
      visitType: 'general-opd',
      notes: 'Demo no-show candidate',
    },
    {
      referenceCode: 'YC-3104',
      patient: patientsByIndex.get('2061880000'),
      clinician: kwame,
      room: room1,
      startTime: '10:30',
      endTime: '11:00',
      status: 'WAITING',
      visitType: 'dressing',
      bookingType: 'WALK_IN',
      queueToken: 'W-024',
      notes: 'Walk-in dressing',
    },
  ];

  for (const row of booked) {
    const isWalkIn = row.bookingType === 'WALK_IN';
    const slot = isWalkIn
      ? null
      : await upsertSlot({
          clinician: row.clinician,
          room: row.room,
          clinicSite: 'students-clinic',
          date: DEMO_DATE,
          startTime: row.startTime,
          endTime: row.endTime,
        });

    const isAlreadyAdmitted = ['WAITING', 'CALLED', 'COMPLETED'].includes(row.status);
    const appointment = await upsertAppointment({
      referenceCode: row.referenceCode,
      patientId: row.patient._id,
      clinicianId: row.clinician._id,
      roomId: row.room._id,
      timeSlotId: slot?._id ?? null,
      clinicSite: 'students-clinic',
      visitType: row.visitType,
      bookingType: row.bookingType ?? 'BOOKED',
      status: row.status,
      verificationStatus: isAlreadyAdmitted ? 'VERIFIED' : 'PENDING',
      verifiedAt: isAlreadyAdmitted ? new Date() : null,
      verifiedBy: isAlreadyAdmitted ? 'Abena Osei' : null,
      verificationMethod: isAlreadyAdmitted ? 'STUDENT_ID_CARD' : null,
      appointmentDate: DEMO_DATE,
      appointmentTime: row.startTime,
      queueToken: row.queueToken,
      notes: row.notes,
      estimatedWaitMinutes: row.status === 'BOOKED' ? 30 : 0,
    });

    if (slot) {
      await TimeSlot.updateOne(
        { _id: slot._id },
        { $set: { appointmentId: appointment._id, isBooked: true } },
      );
    }
    log(`[seed] appointment ${appointment.referenceCode}`);
  }

  for (const clinician of allClinicians) {
    const room = roomForClinician(clinician, roomsByKey);
    if (!room) continue;

    const site = clinician.clinicSite || 'students-clinic';
    const config = CLINIC_CONFIG[site] || CLINIC_CONFIG['students-clinic'];
    const dates = config.allDay
      ? upcomingCalendarDays(DEMO_DATE, 5)
      : upcomingWeekdays(DEMO_DATE, 5);

    for (const date of dates) {
      for (const time of config.slotTimes) {
        const existing = await TimeSlot.findOne({
          $or: [
            { clinicianId: clinician._id, date, startTime: time.startTime },
            { roomId: room._id, date, startTime: time.startTime },
          ],
        });
        if (existing?.isBooked) continue;

        await upsertSlot({
          clinician,
          room,
          clinicSite: clinician.clinicSite,
          date,
          startTime: time.startTime,
          endTime: time.endTime,
        });
      }
      log(`[seed] open slots ${clinician.name} ${date}`);
    }
  }

  const { ensureOpenSlots } = await import('../src/services/generateSlots.js');
  const rolling = await ensureOpenSlots({ days: 14 });
  log(`[seed] rolling slots created=${rolling.created} skipped=${rolling.skipped}`);

  const passwordHash = bcrypt.hashSync(DEMO_STAFF_PASSWORD, 8);
  for (const person of DEMO_STAFF) {
    const clinicianDoc = cliniciansByKey.get(`${person.clinicSite}:${person.name}`);
    await StaffUser.findOneAndUpdate(
      { email: person.email },
      {
        $set: {
          ...person,
          clinicianId: clinicianDoc?._id || person.clinicianId || null,
          passwordHash,
          active: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    log(`[seed] staff ${person.name} (${person.role})`);
  }

  return { ok: true, dryRun: false };
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const dryRun = process.argv.includes('--dry-run');
  try {
    const result = await seed({ dryRun });
    console.log('[seed] done', result);
    if (!dryRun) await disconnectDb();
    process.exit(0);
  } catch (err) {
    console.error('[seed] failed', err);
    if (!dryRun) await disconnectDb();
    process.exit(1);
  }
}
