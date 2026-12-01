import { spawnSync } from 'node:child_process';

const args = ['audit', '--omit=dev', '--audit-level=high'];
const audit = process.platform === 'win32'
  ? spawnSync(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', 'npm', ...args], { stdio: 'inherit' })
  : spawnSync('npm', args, { stdio: 'inherit' });

if (audit.error) console.error('Runtime dependency audit could not start:', audit.error.message);
process.exitCode = audit.status ?? 1;
