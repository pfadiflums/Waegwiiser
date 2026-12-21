// Starts the web dev server and the API together; Ctrl+C stops both.
import { spawn } from 'node:child_process';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const children = ['apps/api', 'apps/web'].map((ws) => {
  const script = ws === 'apps/web' ? 'start' : 'dev';
  return spawn(npm, ['run', script, '-w', ws], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
});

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
