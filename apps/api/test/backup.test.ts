import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/db/client.ts';
import { inviteUser } from '../src/users.ts';

test('the backup snapshot is consistent while the database is open and restores cleanly', () => {
  const dir = mkdtempSync(join(tmpdir(), 'waegwiiser-backup-'));
  const live = join(dir, 'live.db');
  const snapshot = join(dir, 'backup', 'snapshot.db');
  const script = fileURLToPath(new URL('../scripts/backup-db.ts', import.meta.url));
  const db = openDb(live);
  try {
    inviteUser(db, { midataId: '1', email: 'a@example.ch', name: 'A', role: 'admin' });
    // An open write transaction in WAL mode: the snapshot must contain only committed data.
    db.$client.exec('begin immediate');
    db.$client.exec(
      "insert into user (id, name, email, email_verified, created_at, updated_at, role, status) values ('x', 'X', 'x@example.ch', 0, 0, 0, 'leader', 'invited')",
    );
    const out = execFileSync(process.execPath, [script, snapshot], {
      env: { ...process.env, DATABASE_PATH: live },
      encoding: 'utf8',
    });
    db.$client.exec('rollback');
    assert.match(out, /ok \(1 users\)/);
    assert.ok(!existsSync(`${snapshot}.partial`));

    // Restore = use the snapshot as the database file: it opens, migrates and has the data.
    const restored = openDb(snapshot);
    const emails = restored.$client.prepare('select email from user').all();
    assert.deepEqual(emails, [{ email: 'a@example.ch' }]);
    restored.$client.close();
  } finally {
    db.$client.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
