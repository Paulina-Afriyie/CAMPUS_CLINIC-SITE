import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import { logger } from '../lib/logger.js';

const backendRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEFAULT_SQLITE_DB_PATH = path.join(backendRoot, 'data', 'yencare.sqlite');

export const sqliteConnection = {
  readyState: 0,
  db: null,
  dbPath: null,
  databaseName: 'yencare',
};

let shutdownBound = false;
let txMutex = Promise.resolve();

/**
 * Generates a 24-character lowercase hexadecimal record ID.
 *
 * @returns {string}
 */
export function generateRecordId() {
  return randomBytes(12).toString('hex');
}

/**
 * Checks whether a value is a valid YɛnCare database record ID (24-hex or UUID).
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidRecordId(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return false;
  const s = String(value).trim();
  return /^[a-f0-9]{24}$/i.test(s) || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

/**
 * Resolves the target SQLite database path from explicit argument, environment, or default.
 *
 * @param {string} [dbPath]
 * @returns {string}
 */
export function resolveSqliteDbPath(dbPath = process.env.SQLITE_DB_PATH || process.env.DATABASE_URL || DEFAULT_SQLITE_DB_PATH) {
  const raw = String(dbPath || '').trim();
  if (!raw) return DEFAULT_SQLITE_DB_PATH;
  if (raw === ':memory:' || raw.startsWith('file:')) return raw;
  return path.isAbsolute(raw) ? raw : path.resolve(backendRoot, raw);
}

function deriveDatabaseName(resolvedPath) {
  if (resolvedPath === ':memory:') return 'memory';
  return path.basename(resolvedPath, path.extname(resolvedPath)) || 'yencare';
}

/**
 * Returns SQLite pragmas applied on connection startup.
 *
 * @param {string} resolvedPath
 */
export function sqlitePragmas(resolvedPath) {
  const isMemory = resolvedPath === ':memory:';
  return {
    journalMode: isMemory ? 'MEMORY' : 'WAL',
    foreignKeys: 'ON',
    busyTimeoutMs: 5000,
  };
}

/**
 * Connects to the configured SQLite database file or `:memory:`.
 * Safe to call more than once — returns the active connection when ready.
 *
 * @param {string} [dbPath]
 */
export async function connectDb(dbPath) {
  const targetPath = resolveSqliteDbPath(dbPath);
  if (sqliteConnection.readyState === 1 && sqliteConnection.db && sqliteConnection.dbPath === targetPath) {
    return sqliteConnection;
  }

  if (sqliteConnection.readyState === 1 && sqliteConnection.db) {
    await disconnectDb();
  }

  if (targetPath !== ':memory:' && !targetPath.startsWith('file:')) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  const pragmas = sqlitePragmas(targetPath);
  db.exec(`PRAGMA busy_timeout = ${pragmas.busyTimeoutMs};`);
  db.exec(`PRAGMA foreign_keys = ${pragmas.foreignKeys};`);
  db.exec(`PRAGMA journal_mode = ${pragmas.journalMode};`);

  sqliteConnection.db = db;
  sqliteConnection.dbPath = targetPath;
  sqliteConnection.databaseName = deriveDatabaseName(targetPath);
  sqliteConnection.readyState = 1;

  logger.info('sqlite connected', {
    subsystem: 'db',
    dbPath: targetPath === ':memory:' ? ':memory:' : path.basename(targetPath),
  });

  return sqliteConnection;
}

/**
 * Closes the active SQLite connection if open.
 */
export async function disconnectDb() {
  if (sqliteConnection.db) {
    try {
      sqliteConnection.db.close();
    } catch {
      // Ignore already-closed handle errors on shutdown
    }
  }
  sqliteConnection.db = null;
  sqliteConnection.dbPath = null;
  sqliteConnection.readyState = 0;
}

/**
 * Returns the active `DatabaseSync` handle, throwing if disconnected.
 *
 * @returns {import('node:sqlite').DatabaseSync}
 */
export function getDb() {
  if (sqliteConnection.readyState !== 1 || !sqliteConnection.db) {
    throw new Error('SQLite database is not connected');
  }
  return sqliteConnection.db;
}

/**
 * Returns the reactive SQLite connection state object.
 */
export function getConnectionState() {
  return sqliteConnection;
}

/**
 * Serializes and runs an async operation inside an atomic SQLite `BEGIN IMMEDIATE` transaction.
 *
 * @template T
 * @param {(db: import('node:sqlite').DatabaseSync) => Promise<T> | T} work
 * @returns {Promise<T>}
 */
export async function runInTransaction(work) {
  const db = getDb();

  let release;
  const previous = txMutex;
  txMutex = new Promise((resolve) => {
    release = resolve;
  });

  await previous;
  try {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = await work(db);
      db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Ignore rollback failures if transaction was already aborted by SQLite
      }
      throw err;
    }
  } finally {
    release();
  }
}

export function registerShutdownHooks() {
  if (shutdownBound) return;
  shutdownBound = true;

  const shutdown = async (signal) => {
    logger.info('closing SQLite connection', { subsystem: 'db', signal });
    try {
      await disconnectDb();
    } finally {
      process.exit(0);
    }
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}
