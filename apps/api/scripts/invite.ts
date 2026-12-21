// Invites a user: they can log in with MiData afterwards. Usage (from apps/api, or in the
// container with `docker compose exec api node scripts/invite.ts ...`):
//
//   node scripts/invite.ts --midata-id 12345 --email vorname@example.ch --name "Pfadiname" \
//     [--stufe woelfe] [--stufe biber] [--admin]
//
// Same logic as POST /api/admin/users (inviteUser in src/users.ts).
//
// Uses DATABASE_PATH (default data/waegwiiser.db). Safe while the API is running.
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { openDb } from '../src/db/client.ts';
import { inviteUser, UserError } from '../src/users.ts';

const { values } = parseArgs({
  options: {
    'midata-id': { type: 'string' },
    email: { type: 'string' },
    name: { type: 'string' },
    admin: { type: 'boolean', default: false },
    stufe: { type: 'string', multiple: true, default: [] },
  },
});

const input = z
  .object({
    'midata-id': z.string().regex(/^\d+$/, 'MiData person ID (digits only)'),
    email: z.email(),
    name: z.string().trim().min(1),
    admin: z.boolean(),
    stufe: z.array(z.string()),
  })
  .safeParse(values);

if (!input.success) {
  console.error(z.prettifyError(input.error));
  console.error(
    '\nUsage: node scripts/invite.ts --midata-id <id> --email <e-mail> --name <name> [--stufe <slug>]... [--admin]',
  );
  process.exit(2);
}

const db = openDb(process.env.DATABASE_PATH ?? 'data/waegwiiser.db');
try {
  const role = input.data.admin ? 'admin' : 'leader';
  inviteUser(db, {
    midataId: input.data['midata-id'],
    email: input.data.email,
    name: input.data.name,
    role,
    stufen: input.data.stufe,
  });
  console.log(`Invited ${input.data.name} <${input.data.email}> as ${role}.`);
} catch (err) {
  if (!(err instanceof UserError)) throw err;
  console.error(err.message);
  process.exitCode = 1;
} finally {
  db.$client.close();
}
