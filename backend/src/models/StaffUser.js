import { CLINIC_SITES, STAFF_ROLES } from '../db/constants.js';
import { createSqliteModel } from '../db/sqliteModel.js';
import { TABLE_SPECS } from '../db/tables.js';

const staffTable = TABLE_SPECS.find((t) => t.name === 'staff_users');

export const StaffUser = createSqliteModel({
  name: 'StaffUser',
  tableName: 'staff_users',
  fields: {
    staffId: {
      type: 'string',
      required: [true, 'staffId is required'],
      trim: true,
    },
    email: {
      type: 'string',
      required: [true, 'email is required'],
      trim: true,
      lowercase: true,
    },
    passwordHash: {
      type: 'string',
      required: [true, 'passwordHash is required'],
    },
    name: {
      type: 'string',
      required: [true, 'name is required'],
      trim: true,
    },
    role: {
      type: 'string',
      required: [true, 'role is required'],
      enum: STAFF_ROLES,
    },
    assignedRoom: {
      type: 'string',
      trim: true,
      default: null,
    },
    clinicSite: {
      type: 'string',
      required: [true, 'clinicSite is required'],
      enum: CLINIC_SITES,
      default: 'students-clinic',
    },
    clinicianId: {
      type: 'id',
      ref: 'Clinician',
      default: null,
    },
    active: {
      type: 'boolean',
      default: true,
    },
  },
  indexes: staffTable.indexes.map((idx) => [idx.keys, idx.options]),
  toJSONTransform(_doc, ret) {
    ret.id = String(ret._id);
    delete ret.passwordHash;
    return ret;
  },
});
