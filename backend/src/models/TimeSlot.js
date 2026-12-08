import {
  CLINIC_SITES,
  DATE_PATTERN,
  TIME_PATTERN,
  minutesBetween,
} from '../db/constants.js';
import { createSqliteModel } from '../db/sqliteModel.js';
import { TABLE_SPECS } from '../db/tables.js';

const timeSlotTable = TABLE_SPECS.find((t) => t.name === 'time_slots');

export const TimeSlot = createSqliteModel({
  name: 'TimeSlot',
  tableName: 'time_slots',
  fields: {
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
    clinicSite: {
      type: 'string',
      required: [true, 'clinicSite is required'],
      enum: CLINIC_SITES,
    },
    date: {
      type: 'string',
      required: [true, 'date is required'],
      match: [DATE_PATTERN, 'date must be YYYY-MM-DD'],
    },
    startTime: {
      type: 'string',
      required: [true, 'startTime is required'],
      match: [TIME_PATTERN, 'startTime must be HH:mm'],
    },
    endTime: {
      type: 'string',
      required: [true, 'endTime is required'],
      match: [TIME_PATTERN, 'endTime must be HH:mm'],
    },
    durationMinutes: {
      type: 'number',
      default: 30,
      min: 5,
      max: 180,
    },
    isBooked: {
      type: 'boolean',
      default: false,
    },
    appointmentId: {
      type: 'id',
      ref: 'Appointment',
      default: null,
    },
  },
  indexes: timeSlotTable.indexes.map((idx) => [idx.keys, idx.options]),
});

TimeSlot.pre('validate', async function syncDuration() {
  if (!this.startTime || !this.endTime) {
    return;
  }

  const minutes = minutesBetween(this.startTime, this.endTime);
  if (minutes <= 0) {
    throw new Error('endTime must be after startTime');
  }

  this.durationMinutes = minutes;
});

TimeSlot.pre('save', async function syncBookedFlag() {
  this.isBooked = Boolean(this.appointmentId);
});
