#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.resolve(process.env.MEMORA_DATA_DIR ?? './data');
const apply = process.argv.includes('--apply');
const rawDays = process.argv.find(argument => argument.startsWith('--older-than-days='))?.split('=')[1];
const olderThanDays = rawDays === undefined ? 30 : Number(rawDays);

if (!Number.isInteger(olderThanDays) || olderThanDays < 1 || olderThanDays > 3650) {
  console.error('Usa --older-than-days=<1..3650>. Default: 30.');
  process.exitCode = 1;
} else {
  const { cleanupOrphanAttachments } = await import(path.join(repoRoot, 'apps', 'server', 'dist', 'attachment-cleanup.js'));
  const result = await cleanupOrphanAttachments({ dataDir, olderThanDays, apply });
  console.log(JSON.stringify({ dataDir, ...result }, null, 2));
  if (!apply) console.log('Dry-run: nessun file rimosso. Usa --apply per applicare.');
}
