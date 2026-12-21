// Writes a consistent snapshot of the live database (SQLite online backup API, safe while the
// API is running) and verifies it. Usage: node scripts/backup-db.ts <target-file>
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';

const target = process.argv[2];
if (!target) {
  console.error('Usage: node scripts/backup-db.ts <target-file>');
  process.exit(2);
}
const source = process.env.DATABASE_PATH ?? 'data/waegwiiser.db';
const partial = `${target}.partial`;

mkdirSync(dirname(target), { recursive: true });
rmSync(partial, { force: true });
const db = new Database(source, { readonly: true, fileMustExist: true });
try {
  await db.backup(partial);
} finally {
  db.close();
}

const copy = new Database(partial, { readonly: true });
const check = copy.pragma('integrity_check', { simple: true });
const users = (copy.prepare('select count(*) as n from user').get() as { n: number }).n;
copy.close();
if (check !== 'ok') {
  rmSync(partial, { force: true });
  throw new Error(`Snapshot failed the integrity check: ${String(check)}`);
}
renameSync(partial, target);
console.log(`Snapshot ${target} ok (${users} users)`);
