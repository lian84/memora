#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverEntry = path.join(repoRoot, 'apps', 'server', 'dist', 'index.js');
const port = process.env.MEMORA_E2E_PORT ?? '4173';
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'memora-e2e-'));

const child = spawn(process.execPath, [serverEntry], {
  cwd: repoRoot,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    MEMORA_HOST: '127.0.0.1',
    MEMORA_PORT: port,
    MEMORA_DATA_DIR: path.join(root, 'data'),
    MEMORA_BACKUP_DIR: path.join(root, 'backups'),
    MEMORA_EXPORT_DIR: path.join(root, 'exports'),
    MEMORA_CWD: repoRoot,
    MEMORA_VERSION: 'e2e',
    MEMORA_MEMORY_WRITER_ENABLED: 'false',
    MEMORA_EMBEDDINGS_ENABLED: 'false',
    OPENROUTER_API_KEY: '',
    OPENCODE_API_KEY: '',
  },
  stdio: ['ignore', 'inherit', 'inherit'],
});

let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  if (child.exitCode === null) child.kill('SIGTERM');
  await Promise.race([
    new Promise(resolve => child.once('exit', resolve)),
    new Promise(resolve => setTimeout(resolve, 5_000)),
  ]);
  if (child.exitCode === null) child.kill('SIGKILL');
  await fs.rm(root, { recursive: true, force: true }).catch(() => undefined);
  process.exit(code);
}

child.once('exit', (code, signal) => {
  if (stopping) return;
  void fs.rm(root, { recursive: true, force: true }).finally(() => {
    process.exit(code ?? (signal ? 1 : 0));
  });
});
process.once('SIGTERM', () => { void stop(0); });
process.once('SIGINT', () => { void stop(0); });
