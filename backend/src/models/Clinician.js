import { CLINIC_SITES } from '../db/constants.js';
import { createSqliteModel } from '../db/sqliteModel.js';
import { TABLE_SPECS } from '../db/tables.js';

const clinicianTable = TABLE_SPECS.find((t) => t.name === 'clinicians');

export const Clinician = createSqliteModel({
  name: 'Clinician',
  tableName: 'clinicians',
  fields: {
    name: {
      type: 'string',
      required: [true, 'name is required'],
      trim: true,
    },
    title: {
      type: 'string',
      required: [true, 'title is required'],
      trim: true,
    },
    specialty: {
      type: 'string',
      required: [true, 'specialty is required'],
      trim: true,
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
    available: {
      type: 'boolean',
      default: true,
    },
  },
  indexes: clinicianTable.indexes.map((idx) => [idx.keys, idx.options]),
});
