import { STUDENT_INDEX_PATTERN } from '../db/constants.js';
import { createSqliteModel } from '../db/sqliteModel.js';
import { TABLE_SPECS } from '../db/tables.js';
import { normalizeGhanaPhone } from '../sms/normalizePhone.js';

function emptyToUndefined(value) {
  if (value == null) return undefined;
  const trimmed = String(value).trim();
  return trimmed === '' ? undefined : trimmed;
}

const patientTable = TABLE_SPECS.find((t) => t.name === 'patients');

export const Patient = createSqliteModel({
  name: 'Patient',
  tableName: 'patients',
  fields: {
    fullName: {
      type: 'string',
      required: [true, 'fullName is required'],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    phone: {
      type: 'string',
      required: [true, 'phone is required'],
      set(value) {
        try {
          return normalizeGhanaPhone(value);
        } catch {
          return value;
        }
      },
      validate: {
        validator(value) {
          try {
            normalizeGhanaPhone(value);
            return true;
          } catch {
            return false;
          }
        },
        message: (props) => `Invalid Ghana phone: ${props.value}`,
      },
    },
    studentIndex: {
      type: 'string',
      trim: true,
      set: emptyToUndefined,
      validate: {
        validator(value) {
          return value == null || STUDENT_INDEX_PATTERN.test(value);
        },
        message: 'studentIndex must be 10 digits',
      },
    },
    nhisNumber: {
      type: 'string',
      trim: true,
      set: emptyToUndefined,
    },
  },
  indexes: patientTable.indexes.map((idx) => [idx.keys, idx.options]),
  toJSONTransform(_doc, ret) {
    ret.id = String(ret._id);
    // Aliases so HTTP clients and populate() consumers agree.
    ret.phoneNumber = ret.phone ?? ret.phoneNumber ?? null;
    ret.nhis = ret.nhisNumber ?? ret.nhis ?? null;
    return ret;
  },
});
