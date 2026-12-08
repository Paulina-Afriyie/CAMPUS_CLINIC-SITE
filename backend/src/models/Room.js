import { CLINIC_SITES, ROOM_STATUSES } from '../db/constants.js';
import { createSqliteModel } from '../db/sqliteModel.js';
import { TABLE_SPECS } from '../db/tables.js';

const roomTable = TABLE_SPECS.find((t) => t.name === 'rooms');

export const Room = createSqliteModel({
  name: 'Room',
  tableName: 'rooms',
  fields: {
    name: {
      type: 'string',
      required: [true, 'name is required'],
      trim: true,
    },
    clinicSite: {
      type: 'string',
      required: [true, 'clinicSite is required'],
      enum: CLINIC_SITES,
    },
    floor: {
      type: 'string',
      trim: true,
      default: 'Ground Floor',
    },
    status: {
      type: 'string',
      enum: ROOM_STATUSES,
      default: 'active',
    },
    tokenPrefix: {
      type: 'string',
      trim: true,
      uppercase: true,
    },
  },
  indexes: roomTable.indexes.map((idx) => [idx.keys, idx.options]),
});
