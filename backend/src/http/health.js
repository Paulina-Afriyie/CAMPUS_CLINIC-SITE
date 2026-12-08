import { sqliteConnection } from '../db/connection.js';

const READY_STATE = {
  0: 'disconnected',
  1: 'connected',
};

const PING_TIMEOUT_MS = 2500;

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('health ping timed out')), ms);
  });

  return Promise.race([promise, timeout]).finally(() => {
    clearTimeout(timer);
  });
}

async function pingSqlite() {
  if (sqliteConnection.readyState !== 1 || !sqliteConnection.db) {
    throw new Error('SQLite is not connected');
  }

  sqliteConnection.db.prepare('SELECT 1').get();
}

/**
 * Readiness probe: process is up, plus SQLite query latency.
 *
 * @param {{ ping?: () => Promise<unknown> }} [deps]
 */
export async function getHealthStatus({ ping } = {}) {
  const started = Date.now();
  const readyState = sqliteConnection.readyState;
  let db = READY_STATE[readyState] || 'disconnected';

  try {
    await withTimeout(Promise.resolve((ping || pingSqlite)()), PING_TIMEOUT_MS);
    db = 'connected';
  } catch {
    if (readyState === 1) db = 'unhealthy';
  }

  const latencyMs = Date.now() - started;

  return {
    ok: db === 'connected',
    service: 'yencare-api',
    engine: 'sqlite',
    db,
    readyState,
    latencyMs,
  };
}
