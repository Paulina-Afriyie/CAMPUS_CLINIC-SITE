import { DATE_PATTERN } from '../db/constants.js';
import { createSqliteModel } from '../db/sqliteModel.js';
import { EXTRA_TABLE_SPECS } from '../db/tables.js';

const counterTable = EXTRA_TABLE_SPECS.find((t) => t.name === 'queue_counters');

export const QueueCounter = createSqliteModel({
  name: 'QueueCounter',
  tableName: 'queue_counters',
  fields: {
    roomId: {
      type: 'id',
      ref: 'Room',
      required: true,
    },
    queueDate: {
      type: 'string',
      required: true,
      match: [DATE_PATTERN, 'queueDate must be YYYY-MM-DD'],
    },
    nextSequence: {
      type: 'number',
      default: 0,
      min: 0,
    },
    activeAppointmentId: {
      type: 'id',
      ref: 'Appointment',
      default: null,
    },
  },
  indexes: counterTable.indexes.map((idx) => [idx.keys, idx.options]),
});
