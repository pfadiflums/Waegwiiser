// Starts the web dev server and the API together; Ctrl+C stops both.
import { spawn } from 'node:child_process';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
// API, web, and the API's route types for the web's RPC client (re-emitted on change).
const commands = [
  ['run', 'dev', '-w', 'apps/api'],
  ['run', 'start', '-w', 'apps/web'],
  [
    'exec',
    '-w',
    'apps/api',
    '--',
    'tsc',
    '-p',
    'tsconfig.rpc.json',
    '--watch',
    '--preserveWatchOutput',
  ],
];
const children = commands.map((args) =>
  spawn(npm, args, { stdio: 'inherit', shell: process.platform === 'win32' }),
);

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
  process.exitCode = code;
}
for (const child of children) child.on('exit', (code) => stop(code ?? 0));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
