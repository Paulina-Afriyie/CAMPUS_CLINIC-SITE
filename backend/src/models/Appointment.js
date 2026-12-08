import {
  APPOINTMENT_STATUSES,
  BOOKING_TYPES,
  CLINIC_SITES,
  DATE_PATTERN,
  REFERENCE_CODE_PATTERN,
  TIME_PATTERN,
  VERIFICATION_METHODS,
  VERIFICATION_STATUSES,
  VISIT_TYPES,
  isAllowedStatusTransition,
} from '../db/constants.js';
import { createSqliteModel } from '../db/sqliteModel.js';
import { TABLE_SPECS } from '../db/tables.js';
import { allocateReferenceCode, normalizeReferenceInput } from '../utils/referenceCode.js';

const appointmentTable = TABLE_SPECS.find((t) => t.name === 'appointments');

export const Appointment = createSqliteModel({
  name: 'Appointment',
  tableName: 'appointments',
  fields: {
    referenceCode: {
      type: 'string',
      uppercase: true,
      match: [REFERENCE_CODE_PATTERN, 'referenceCode must look like YC-4821'],
    },
    patientId: {
      type: 'id',
      ref: 'Patient',
      required: [true, 'patientId is required'],
    },
    clinicianId: {
      type: 'id',
      ref: 'Clinician',
      required: [true, 'clinicianId is required'],
    },
    roomId: {
      type: 'id',
      ref: 'Room',
      required: [true, 'roomId is required'],
    },
    timeSlotId: {
      type: 'id',
      ref: 'TimeSlot',
      default: null,
    },
    clinicSite: {
      type: 'string',
      required: [true, 'clinicSite is required'],
      enum: CLINIC_SITES,
    },
    visitType: {
      type: 'string',
      required: [true, 'visitType is required'],
      enum: VISIT_TYPES,
    },
    bookingType: {
      type: 'string',
      enum: BOOKING_TYPES,
      default: 'BOOKED',
    },
    status: {
      type: 'string',
      enum: APPOINTMENT_STATUSES,
      default: 'BOOKED',
    },
    appointmentDate: {
      type: 'string',
      required: [true, 'appointmentDate is required'],
      match: [DATE_PATTERN, 'appointmentDate must be YYYY-MM-DD'],
    },
    appointmentTime: {
      type: 'string',
      required: [true, 'appointmentTime is required'],
      match: [TIME_PATTERN, 'appointmentTime must be HH:mm'],
    },
    queueToken: {
      type: 'string',
      trim: true,
    },
    queueDate: {
      type: 'string',
      match: [DATE_PATTERN, 'queueDate must be YYYY-MM-DD'],
    },
    queueSequence: {
      type: 'number',
      min: 1,
    },
    estimatedWaitMinutes: {
      type: 'number',
      default: 0,
      min: 0,
    },
    checkInTime: { type: 'date', default: null },
    calledTime: { type: 'date', default: null },
    completedTime: { type: 'date', default: null },
    cancelledTime: { type: 'date', default: null },
    cancelReason: { type: 'string', trim: true },
    staffChangeReason: { type: 'string', trim: true },
    staffChangedTime: { type: 'string', trim: true },
    reminderSentAt: { type: 'date', default: null },
    notes: { type: 'string', trim: true },
    verificationStatus: {
      type: 'string',
      enum: VERIFICATION_STATUSES,
      default: 'PENDING',
    },
    verifiedAt: { type: 'date', default: null },
    verifiedBy: { type: 'string', trim: true, default: null },
    verifiedByStaffId: {
      type: 'id',
      ref: 'StaffUser',
      default: null,
    },
    verificationMethod: {
      type: 'string',
      enum: VERIFICATION_METHODS,
      default: null,
    },
    verificationFailureReason: { type: 'string', trim: true, default: null },
  },
  indexes: appointmentTable.indexes.map((idx) => [idx.keys, idx.options]),
});

function stampStatusTimes(doc) {
  const now = new Date();
  switch (doc.status) {
    case 'CHECKED_IN':
    case 'WAITING':
      if (!doc.checkInTime) doc.checkInTime = now;
      break;
    case 'CALLED':
      if (!doc.calledTime) doc.calledTime = now;
      if (!doc.checkInTime) doc.checkInTime = now;
      break;
    case 'COMPLETED':
      if (!doc.completedTime) doc.completedTime = now;
      break;
    case 'CANCELLED':
    case 'NO_SHOW':
      if (!doc.cancelledTime) doc.cancelledTime = now;
      break;
    default:
      break;
  }
}

async function assertRefsExist(doc) {
  if (Appointment.db?.readyState !== 1) return;

  const { Patient } = await import('./Patient.js');
  const { Clinician } = await import('./Clinician.js');
  const { Room } = await import('./Room.js');
  const { TimeSlot } = await import('./TimeSlot.js');

  const checks = [
    [Patient, doc.patientId, 'Patient'],
    [Clinician, doc.clinicianId, 'Clinician'],
    [Room, doc.roomId, 'Room'],
  ];

  if (doc.timeSlotId) {
    checks.push([TimeSlot, doc.timeSlotId, 'TimeSlot']);
  }

  for (const [Model, id, label] of checks) {
    const found = await Model.exists({ _id: id });
    if (!found) {
      throw new Error(`${label} not found: ${id}`);
    }
  }
}

Appointment.pre('validate', async function allocateCode() {
  if (!this.referenceCode) {
    this.referenceCode = await allocateReferenceCode(Appointment);
  }
});

Appointment.pre('save', async function enforceIntegrity() {
  if (!this._isNew && this.isModified('status') && this._originalStatus) {
    if (!isAllowedStatusTransition(this._originalStatus, this.status)) {
      throw new Error(`Illegal status transition: ${this._originalStatus} → ${this.status}`);
    }
  }

  stampStatusTimes(this);
  await assertRefsExist(this);
});

Appointment.post('init', function rememberStatus() {
  this._originalStatus = this.status;
});

Appointment.post('save', async function syncSlot(doc) {
  if (Appointment.db?.readyState !== 1 || !doc.timeSlotId) return;

  const { TimeSlot } = await import('./TimeSlot.js');
  const released = doc.status === 'CANCELLED' || doc.status === 'NO_SHOW';

  await TimeSlot.updateOne(
    { _id: doc.timeSlotId },
    released
      ? { $set: { isBooked: false, appointmentId: null } }
      : { $set: { isBooked: true, appointmentId: doc._id } },
  );
});

async function releaseLinkedSlot() {
  if (this.timeSlotId && Appointment.db?.readyState === 1) {
    const { TimeSlot } = await import('./TimeSlot.js');
    await TimeSlot.updateOne(
      { _id: this.timeSlotId },
      { $set: { isBooked: false, appointmentId: null } },
    );
  }
}

Appointment.pre('deleteOne', releaseLinkedSlot);
Appointment.pre('findOneAndDelete', async function releaseFromQuery() {
  if (Appointment.db?.readyState !== 1) return;
  const doc = await Appointment.findOne(this.getFilter()).lean();
  if (!doc?.timeSlotId) return;
  const { TimeSlot } = await import('./TimeSlot.js');
  await TimeSlot.updateOne(
    { _id: doc.timeSlotId },
    { $set: { isBooked: false, appointmentId: null } },
  );
});

Appointment.findByReference = function findByReference(referenceCode) {
  return this.findOne({ referenceCode: normalizeReferenceInput(referenceCode) })
    .populate('patientId')
    .populate({ path: 'clinicianId', populate: { path: 'roomId' } })
    .populate('roomId')
    .populate('timeSlotId');
};

Appointment.populateQueue = function populateQueue(query) {
  return this.find(query)
    .populate('patientId', 'fullName phone studentIndex')
    .populate('clinicianId', 'name title specialty roomId')
    .populate('roomId', 'name clinicSite')
    .sort({ appointmentTime: 1, createdAt: 1 });
};
