import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Clears fixtures left behind by a crashed E2E run once before any worker starts.
 */
export default async function globalSetup() {
  const dbPath = process.env.E2E_SQLITE_DB_PATH;
  if (!dbPath || dbPath === ':memory:') return;

  const resolved = path.resolve(dbPath);
  if (!/e2e|test/i.test(resolved)) {
    throw new Error(
      `Refusing to sweep fixtures in "${resolved}": filename must contain "e2e" or "test"`,
    );
  }

  if (!fs.existsSync(resolved)) return;

  const db = new DatabaseSync(resolved);
  try {
    const hasFixtureTable = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'e2e_fixtures'")
      .get();
    if (!hasFixtureTable) return;

    const apptRows = db
      .prepare("SELECT recordId FROM e2e_fixtures WHERE tableName = 'appointments'")
      .all();
    const ids = apptRows.map((r) => r.recordId);

    if (ids.length > 0) {
      const ph = ids.map(() => '?').join(', ');
      db.prepare(`UPDATE queue_counters SET activeAppointmentId = NULL WHERE activeAppointmentId IN (${ph})`).run(...ids);
      db.prepare(`DELETE FROM appointments WHERE _id IN (${ph})`).run(...ids);
    }

    const slotRows = db
      .prepare("SELECT recordId FROM e2e_fixtures WHERE tableName = 'time_slots'")
      .all();
    const slotIds = slotRows.map((r) => r.recordId);
    if (slotIds.length > 0) {
      const ph = slotIds.map(() => '?').join(', ');
      db.prepare(`DELETE FROM time_slots WHERE _id IN (${ph})`).run(...slotIds);
    }

    db.prepare('DELETE FROM e2e_fixtures').run();

    if (ids.length > 0) {
      console.log(`[e2e] swept ${ids.length} stale fixture appointment(s)`);
    }
  } finally {
    db.close();
  }
}
