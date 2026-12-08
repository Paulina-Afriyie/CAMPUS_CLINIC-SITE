import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(backendRoot, '.env'), quiet: true });

// Run Express against a fast isolated in-memory SQLite database.
process.env.SQLITE_DB_PATH = ':memory:';

// Default to mock SMS locally when no live mNotify API key is configured.
if (!process.env.MNOTIFY_API_KEY && (!process.env.SMS_PROVIDER || process.env.SMS_PROVIDER === 'mnotify')) {
  process.env.SMS_PROVIDER = 'mock';
}

console.log('[dev-memory] Booting SQLite in-memory API (:memory:)...');
await import('../src/server.js');
