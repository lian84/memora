#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backupScript = path.join(repoRoot, 'scripts', 'backup-now.mjs');
const restoreScript = path.join(repoRoot, 'scripts', 'restore-backup.mjs');
const serverDist = path.join(repoRoot, 'apps', 'server', 'dist', 'backup.js');
const password = 'smoke-backup-password-123';

function run(script, args, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: repoRoot,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk.toString(); });
    child.stderr.on('data', chunk => { stderr += chunk.toString(); });
    child.once('error', error => resolve({ code: null, stdout, stderr: `${stderr}${error.message}` }));
    child.once('close', code => resolve({ code, stdout, stderr }));
  });
}

async function writeFixture(dataDir) {
  await fs.mkdir(path.join(dataDir, 'config'), { recursive: true, mode: 0o700 });
  await fs.mkdir(path.join(dataDir, 'memory'), { recursive: true });
  await fs.mkdir(path.join(dataDir, 'pi-sessions'), { recursive: true });
  await fs.mkdir(path.join(dataDir, 'artifacts', 'session-1'), { recursive: true });
  await fs.mkdir(path.join(dataDir, 'models'), { recursive: true });
  await fs.mkdir(path.join(dataDir, 'runtime', 'assistant'), { recursive: true });
  await fs.writeFile(path.join(dataDir, 'config', 'auth.json'), '{"version":1,"synthetic":true}\n', { mode: 0o600 });
  await fs.writeFile(path.join(dataDir, 'memory', 'note.md'), '# Synthetic note\n');
  await fs.writeFile(path.join(dataDir, 'pi-sessions', 'session-1.jsonl'), '{"type":"session"}\n');
  await fs.writeFile(path.join(dataDir, 'artifacts', 'session-1', 'report.txt'), 'artifact\n');
  await fs.writeFile(path.join(dataDir, 'models', 'large.bin'), 'excluded from backup');
  await fs.writeFile(path.join(dataDir, 'runtime', 'assistant', 'volatile.txt'), 'excluded from backup');
}

async function main() {
  for (const file of [backupScript, restoreScript, serverDist]) {
    try { await fs.access(file); } catch {
      throw new Error(`File mancante: ${file}. Esegui pnpm build prima dello smoke test.`);
    }
  }

  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'memora-backup-restore-smoke-'));
  const dataDir = path.join(root, 'data');
  const backupDir = path.join(root, 'backups');
  const target = path.join(root, 'restored');
  const targetWrongPassword = path.join(root, 'restored-wrong-password');
  try {
    await writeFixture(dataDir);

    const backup = await run(backupScript, [], {
      MEMORA_DATA_DIR: dataDir,
      MEMORA_BACKUP_DIR: backupDir,
      MEMORA_BACKUP_PASSWORD: password,
      MEMORA_VERSION: 'smoke',
    });
    assert.equal(backup.code, 0, `backup fallito:\n${backup.stderr}`);
    const record = JSON.parse(backup.stdout);
    assert.equal(record.ok, true);
    assert.match(record.archive, /\.mbackup$/);
    assert.equal((await fs.stat(record.archive)).mode & 0o777, 0o600);

    await fs.mkdir(target, { recursive: true });
    await fs.writeFile(path.join(target, 'old.txt'), 'previous data\n');

    const restored = await run(restoreScript, [
      '--file', record.archive,
      '--data-dir', target,
      '--yes',
      '--force',
    ], { MEMORA_BACKUP_PASSWORD: password });
    assert.equal(restored.code, 0, `restore fallito:\n${restored.stderr}`);

    assert.equal(await fs.readFile(path.join(target, 'memory', 'note.md'), 'utf8'), '# Synthetic note\n');
    assert.equal(await fs.readFile(path.join(target, 'pi-sessions', 'session-1.jsonl'), 'utf8'), '{"type":"session"}\n');
    assert.equal(await fs.readFile(path.join(target, 'artifacts', 'session-1', 'report.txt'), 'utf8'), 'artifact\n');
    assert.equal(await fs.readFile(path.join(target, 'config', 'auth.json'), 'utf8'), '{"version":1,"synthetic":true}\n');
    assert.equal((await fs.stat(path.join(target, 'config', 'auth.json'))).mode & 0o777, 0o600);
    await assert.rejects(fs.access(path.join(target, 'models', 'large.bin')));
    await assert.rejects(fs.access(path.join(target, 'runtime', 'assistant', 'volatile.txt')));
    await assert.rejects(fs.access(path.join(target, 'old.txt')));

    const safetyCopies = (await fs.readdir(root)).filter(name => name.startsWith(`${path.basename(target)}.restore-backup-`));
    assert.equal(safetyCopies.length, 1, 'il restore deve conservare una copia di sicurezza della directory precedente');
    assert.equal(await fs.readFile(path.join(root, safetyCopies[0], 'old.txt'), 'utf8'), 'previous data\n');

    const wrong = await run(restoreScript, [
      '--file', record.archive,
      '--data-dir', targetWrongPassword,
      '--yes',
      '--force',
    ], { MEMORA_BACKUP_PASSWORD: 'wrong-password-123' });
    assert.notEqual(wrong.code, 0, 'il restore con password errata deve fallire');
    assert.match(wrong.stderr, /RESTORE FALLITO/);
    await assert.rejects(fs.access(targetWrongPassword));

    console.log('BACKUP/RESTORE SMOKE OK');
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
