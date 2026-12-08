import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDb, disconnectDb } from '../src/db/connection.js';
import { ACTIVE_SLOT_STATUSES } from '../src/db/constants.js';
import {
  EXTRA_TABLE_SPECS,
  TABLE_SPECS,
  findConflictingIndexes,
} from '../src/db/tables.js';

const SLOT_STATUS_RANK = Object.freeze({
  CALLED: 4,
  WAITING: 3,
  CHECKED_IN: 2,
  BOOKED: 1,
  COMPLETED: 0,
});

const DUPLICATE_SLOT_CANCEL_REASON = 'Duplicate clinician slot resolved by migration';

export function pickActiveSlotKeeper(docs) {
  return [...docs].sort((a, b) => {
    const rankDiff = (SLOT_STATUS_RANK[b.status] ?? -1) - (SLOT_STATUS_RANK[a.status] ?? -1);
    if (rankDiff !== 0) return rankDiff;
    const createdDiff = new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
    if (createdDiff !== 0) return createdDiff;
    return String(a._id).localeCompare(String(b._id));
  })[0];
}

const backendRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(backendRoot, '.env'), quiet: true });

export { TABLE_SPECS, EXTRA_TABLE_SPECS, findConflictingIndexes };

function tableExists(db, tableName) {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName);
  return Boolean(row);
}

export async function resolveDuplicateActiveSlots(db, { dryRun = false, quiet = false } = {}) {
  if (!tableExists(db, 'appointments')) {
    return { groups: 0, cancelled: 0 };
  }

  const placeholders = ACTIVE_SLOT_STATUSES.map(() => '?').join(', ');
  const activeRows = db
    .prepare(
      `SELECT _id, referenceCode, status, createdAt, clinicianId, appointmentDate, appointmentTime
       FROM appointments
       WHERE status IN (${placeholders})`,
    )
    .all(...ACTIVE_SLOT_STATUSES);

  const bySlot = new Map();
  for (const row of activeRows) {
    const key = `${row.clinicianId}|${row.appointmentDate}|${row.appointmentTime}`;
    if (!bySlot.has(key)) bySlot.set(key, []);
    bySlot.get(key).push(row);
  }

  const groups = [...bySlot.values()].filter((docs) => docs.length > 1);
  if (groups.length === 0) {
    return { groups: 0, cancelled: 0 };
  }

  let cancelled = 0;
  const nowIso = new Date().toISOString();

  for (const docs of groups) {
    const keeper = pickActiveSlotKeeper(docs);
    const extras = docs.filter((doc) => String(doc._id) !== String(keeper._id));
    const extraIds = extras.map((doc) => doc._id);
    const extraRefs = extras.map((doc) => doc.referenceCode || String(doc._id)).join(', ');

    if (dryRun) {
      if (!quiet) {
        console.log(
          `[migrate] would cancel duplicate slots ${extraRefs} (kept ${keeper.referenceCode || keeper._id})`,
        );
      }
      cancelled += extraIds.length;
      continue;
    }

    const idPlaceholders = extraIds.map(() => '?').join(', ');
    const info = db
      .prepare(
        `UPDATE appointments
         SET status = 'CANCELLED', cancelReason = ?, cancelledTime = ?, updatedAt = ?
         WHERE _id IN (${idPlaceholders}) AND status IN (${placeholders})`,
      )
      .run(
        DUPLICATE_SLOT_CANCEL_REASON,
        nowIso,
        nowIso,
        ...extraIds,
        ...ACTIVE_SLOT_STATUSES,
      );
    const count = Number(info.changes || 0);
    cancelled += count;
    if (!quiet) {
      console.log(
        `[migrate] cancelled ${count} duplicate slot(s) ${extraRefs} (kept ${keeper.referenceCode || keeper._id})`,
      );
    }
  }

  return { groups: groups.length, cancelled };
}

export async function migrate({ dryRun = false, quiet = false } = {}) {
  const allSpecs = [...TABLE_SPECS, ...EXTRA_TABLE_SPECS];
  const conflicts = findConflictingIndexes(TABLE_SPECS);
  if (conflicts.length > 0) {
    throw new Error(`Index conflicts:\n${conflicts.join('\n')}`);
  }

  if (dryRun) {
    for (const spec of TABLE_SPECS) {
      if (!quiet) console.log(`[migrate] dry-run ${spec.name} (${spec.indexes.length} indexes)`);
      for (const { options } of spec.indexes) {
        if (!quiet) console.log(`[migrate] would ensure index ${options.name} on ${spec.name}`);
      }
    }
    return { ok: true, dryRun: true, tables: TABLE_SPECS.map((s) => s.name) };
  }

  const connection = await connectDb();
  const db = connection.db;

  const duplicates = await resolveDuplicateActiveSlots(db, { dryRun: false, quiet });
  if (duplicates.cancelled > 0 && !quiet) {
    console.log(
      `[migrate] resolved ${duplicates.cancelled} duplicate active slot(s) across ${duplicates.groups} group(s)`,
    );
  }

  for (const spec of allSpecs) {
    const existed = tableExists(db, spec.name);
    db.exec(spec.ddl);
    if (!quiet) {
      console.log(`[migrate] ${existed ? 'verified' : 'created'} table ${spec.name}`);
    }
    for (const idx of spec.indexes) {
      db.exec(idx.sql);
      if (!quiet) {
        console.log(`[migrate] ensured index ${idx.options.name} on ${spec.name}`);
      }
    }
  }

  return { ok: true, dryRun: false, tables: TABLE_SPECS.map((s) => s.name) };
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const dryRun = process.argv.includes('--dry-run');
  try {
    const result = await migrate({ dryRun });
    console.log('[migrate] done', result);
    if (!dryRun) await disconnectDb();
    process.exit(0);
  } catch (err) {
    console.error('[migrate] failed', err);
    if (!dryRun) await disconnectDb();
    process.exit(1);
  }
}
