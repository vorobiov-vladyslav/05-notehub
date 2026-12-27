import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

process.env.TMPDIR = resolve('.tmp');
await mkdir(process.env.TMPDIR, { recursive: true });
const { default: chromium } = await import('@sparticuz/chromium');
process.env.NOTEHUB_TEST_BROWSER = await chromium.executablePath();
process.env.NOTEHUB_TEST_BROWSER_ARGS = JSON.stringify([
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
]);
const result = spawnSync(
  process.execPath,
  ['node_modules/@playwright/test/cli.js', 'test', ...process.argv.slice(2)],
  { stdio: 'inherit', env: process.env },
);
process.exit(result.status ?? 1);
