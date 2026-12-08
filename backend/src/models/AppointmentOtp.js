import { createSqliteModel } from '../db/sqliteModel.js';
import { EXTRA_TABLE_SPECS } from '../db/tables.js';

const otpTable = EXTRA_TABLE_SPECS.find((t) => t.name === 'appointment_otps');

export const AppointmentOtp = createSqliteModel({
  name: 'AppointmentOtp',
  tableName: 'appointment_otps',
  fields: {
    appointmentId: {
      type: 'id',
      ref: 'Appointment',
      required: true,
    },
    referenceCode: {
      type: 'string',
      uppercase: true,
    },
    action: {
      type: 'string',
      enum: ['CANCEL', 'RESCHEDULE'],
      default: 'CANCEL',
    },
    phone: {
      type: 'string',
      required: true,
    },
    code: {
      type: 'string',
      required: true,
      match: [/^\d{4}$/, 'OTP code must be 4 digits'],
    },
    expiresAt: {
      type: 'date',
      required: true,
    },
    attempts: {
      type: 'number',
      default: 0,
    },
    consumed: {
      type: 'boolean',
      default: false,
    },
  },
  indexes: otpTable.indexes.map((idx) => [idx.keys, idx.options]),
});
