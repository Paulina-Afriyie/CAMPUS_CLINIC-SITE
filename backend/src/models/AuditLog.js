import { sqliteConnection } from '../db/connection.js';
import { createSqliteModel } from '../db/sqliteModel.js';
import { EXTRA_TABLE_SPECS } from '../db/tables.js';

const auditTable = EXTRA_TABLE_SPECS.find((t) => t.name === 'audit_logs');

export const AuditLog = createSqliteModel({
  name: 'AuditLog',
  tableName: 'audit_logs',
  fields: {
    action: {
      type: 'string',
      required: true,
      trim: true,
    },
    appointmentId: {
      type: 'id',
      ref: 'Appointment',
      required: true,
    },
    actorType: {
      type: 'string',
      enum: ['PATIENT', 'STAFF'],
      required: true,
      default: 'PATIENT',
    },
    actorId: {
      type: 'string',
      trim: true,
      default: null,
    },
    actingUserId: {
      type: 'string',
      trim: true,
      default: null,
    },
    oldDate: {
      type: 'string',
      trim: true,
      default: null,
    },
    oldTime: {
      type: 'string',
      trim: true,
      default: null,
    },
    newDate: {
      type: 'string',
      trim: true,
      default: null,
    },
    newTime: {
      type: 'string',
      trim: true,
      default: null,
    },
    reason: {
      type: 'string',
      trim: true,
      default: null,
    },
    changeReason: {
      type: 'string',
      trim: true,
      default: null,
    },
    oldSlotId: {
      type: 'id',
      ref: 'TimeSlot',
      default: null,
    },
    newSlotId: {
      type: 'id',
      ref: 'TimeSlot',
      default: null,
    },
    cancelledTime: {
      type: 'date',
      default: null,
    },
    cancelReason: {
      type: 'string',
      trim: true,
      default: null,
    },
    rescheduledTime: {
      type: 'date',
      default: null,
    },
    performedBy: {
      type: 'mixed',
      default: null,
    },
  },
  indexes: auditTable.indexes.map((idx) => [idx.keys, idx.options]),
});

// In-memory buffer for testing, fast verification, and offline unit tests.
const memoryAuditLogs = [];

/**
 * Record an audit log entry to memory and SQLite (if connected).
 *
 * @param {object} data
 * @param {unknown} [_tx=null]
 * @returns {Promise<object>}
 */
export async function recordAuditLog(data, _tx = null) {
  const entry = {
    action: data.action,
    appointmentId: data.appointmentId,
    actorType: data.actorType || 'PATIENT',
    actorId: data.actorId || data.actingUserId || null,
    actingUserId: data.actingUserId || data.actorId || null,
    oldDate: data.oldDate || null,
    oldTime: data.oldTime || null,
    newDate: data.newDate || null,
    newTime: data.newTime || null,
    reason: data.reason || data.changeReason || data.cancelReason || null,
    changeReason: data.changeReason || data.reason || null,
    cancelReason: data.cancelReason || data.reason || null,
    oldSlotId: data.oldSlotId || null,
    newSlotId: data.newSlotId || null,
    cancelledTime: data.cancelledTime || null,
    rescheduledTime: data.rescheduledTime || null,
    performedBy: data.performedBy || data.actorId || null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  memoryAuditLogs.unshift(entry);
  if (memoryAuditLogs.length > 500) {
    memoryAuditLogs.pop();
  }

  if (sqliteConnection.readyState === 1 && AuditLog) {
    try {
      await AuditLog.create(entry);
    } catch {
      /* fallback to memory store */
    }
  }

  return entry;
}

/**
 * Retrieve recent audit logs matching query options.
 *
 * @param {{ appointmentId?: unknown, action?: string, actorType?: string }} [filter]
 * @returns {object[]}
 */
export function getRecentAuditLogs({ appointmentId = null, action = null, actorType = null } = {}) {
  let logs = [...memoryAuditLogs];
  if (appointmentId) {
    const idStr = String(appointmentId);
    logs = logs.filter((l) => String(l.appointmentId) === idStr);
  }
  if (action) {
    logs = logs.filter((l) => l.action === action);
  }
  if (actorType) {
    logs = logs.filter((l) => l.actorType === actorType);
  }
  return logs;
}

/**
 * Clear recent audit logs buffer (primarily for test cleanup).
 */
export function clearAuditLogs() {
  memoryAuditLogs.length = 0;
}
