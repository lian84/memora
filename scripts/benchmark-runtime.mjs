#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverEntry = path.join(repoRoot, 'apps', 'server', 'dist', 'index.js');
const password = 'benchmark-password-123';

function option(name, fallback) {
  const prefix = `--${name}=`;
  const value = process.argv.find(argument => argument.startsWith(prefix))?.slice(prefix.length);
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) throw new Error(`${name} deve essere un intero non negativo`);
  return parsed;
}

const sessionCount = option('sessions', 50);
const searchCount = option('searches', 20);
const memoryFiles = option('memory-files', 200);

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  await new Promise(resolve => server.close(resolve));
  return port;
}

function nowMs() {
  return Number(process.hrtime.bigint() / 1_000_000n);
}

function percentile(values, p) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
}

async function waitForHealth(baseUrl, child, logs) {
  for (let attempt = 0; attempt < 300; attempt++) {
    if (child.exitCode !== null) throw new Error(`Server terminato (exit ${child.exitCode}).\n${logs()}`);
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch { /* not ready */ }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error(`Server non pronto.\n${logs()}`);
}

async function shutdown(child) {
  if (child.exitCode !== null) return;
  const exited = new Promise(resolve => child.once('exit', resolve));
  child.kill('SIGTERM');
  await Promise.race([exited, new Promise(resolve => setTimeout(resolve, 10_000))]);
  if (child.exitCode === null) child.kill('SIGKILL');
}

async function rssKb(pid) {
  try {
    const status = await fs.readFile(`/proc/${pid}/status`, 'utf8');
    return Number(/VmRSS:\s+(\d+)\s+kB/.exec(status)?.[1] ?? 0) || null;
  } catch {
    return null;
  }
}

async function main() {
  await fs.access(serverEntry).catch(() => {
    throw new Error('Build production mancante: esegui pnpm build.');
  });
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'memora-benchmark-'));
  const dataDir = path.join(root, 'data');
  const memoryDir = path.join(dataDir, 'memory', 'benchmark');
  await fs.mkdir(memoryDir, { recursive: true });
  for (let index = 0; index < memoryFiles; index++) {
    await fs.writeFile(
      path.join(memoryDir, `note-${index}.md`),
      `# Benchmark note ${index}\n\nbenchmarktoken source ${index}. This synthetic note measures full-text retrieval without personal data.\n`,
    );
  }

  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let logs = '';
  const startedAt = nowMs();
  const child = spawn(process.execPath, [serverEntry], {
    cwd: repoRoot,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      MEMORA_HOST: '127.0.0.1',
      MEMORA_PORT: String(port),
      MEMORA_DATA_DIR: dataDir,
      MEMORA_BACKUP_DIR: path.join(dataDir, 'backups'),
      MEMORA_CWD: repoRoot,
      MEMORA_MEMORY_WRITER_ENABLED: 'false',
      MEMORA_EMBEDDINGS_ENABLED: 'false',
      OPENROUTER_API_KEY: '',
      OPENCODE_API_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', chunk => { logs += chunk.toString(); });
  child.stderr.on('data', chunk => { logs += chunk.toString(); });

  try {
    await waitForHealth(baseUrl, child, () => logs);
    const startupMs = nowMs() - startedAt;

    const setup = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (!setup.ok) throw new Error(`Setup auth fallito: ${setup.status}`);
    const cookie = String(setup.headers.get('set-cookie')).split(';')[0];
    const authFetch = (url, init = {}) => fetch(url, { ...init, headers: { ...(init.headers ?? {}), cookie } });

    const created = [];
    for (let index = 0; index < sessionCount; index++) {
      const response = await authFetch(`${baseUrl}/api/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!response.ok) throw new Error(`Creazione sessione fallita: ${response.status}`);
      created.push((await response.json()).sessionId);
    }

    const listLatencies = [];
    for (let index = 0; index < 5; index++) {
      const start = nowMs();
      const response = await authFetch(`${baseUrl}/api/sessions`);
      if (!response.ok) throw new Error(`Lista sessioni fallita: ${response.status}`);
      await response.json();
      listLatencies.push(nowMs() - start);
    }

    const searchLatencies = [];
    for (let index = 0; index < searchCount; index++) {
      const start = nowMs();
      const response = await authFetch(`${baseUrl}/api/memory/search?q=benchmarktoken&mode=lexical&topK=5`);
      if (!response.ok) throw new Error(`Ricerca memoria fallita: ${response.status}`);
      await response.json();
      searchLatencies.push(nowMs() - start);
    }

    const statusStart = nowMs();
    const status = await authFetch(`${baseUrl}/api/admin/status`);
    const statusLatencyMs = nowMs() - statusStart;
    if (!status.ok) throw new Error(`Admin status fallito: ${status.status}`);

    console.log(JSON.stringify({
      sessions: created.length,
      memoryFiles,
      startupMs,
      rssKb: await rssKb(child.pid ?? 0),
      sessionListMs: {
        samples: listLatencies.length,
        min: listLatencies.length ? Math.min(...listLatencies) : null,
        p50: percentile(listLatencies, 0.5),
        p95: percentile(listLatencies, 0.95),
        max: listLatencies.length ? Math.max(...listLatencies) : null,
      },
      memorySearchMs: {
        samples: searchLatencies.length,
        min: searchLatencies.length ? Math.min(...searchLatencies) : null,
        p50: percentile(searchLatencies, 0.5),
        p95: percentile(searchLatencies, 0.95),
        max: searchLatencies.length ? Math.max(...searchLatencies) : null,
      },
      adminStatusMs: statusLatencyMs,
    }, null, 2));
  } finally {
    await shutdown(child);
    await fs.rm(root, { recursive: true, force: true }).catch(() => undefined);
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
