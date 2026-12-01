import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanupOrphanAttachments } from './attachment-cleanup.js';

const roots: string[] = [];
const referencedId = '11111111-1111-4111-8111-111111111111';
const orphanId = '22222222-2222-4222-8222-222222222222';
const recentId = '33333333-3333-4333-8333-333333333333';
const otherId = '44444444-4444-4444-8444-444444444444';

async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'memora-attachment-cleanup-'));
  roots.push(root);
  const dataDir = path.join(root, 'data');
  const sessionA = path.join(dataDir, 'chat-attachments', 'session-a');
  const sessionB = path.join(dataDir, 'chat-attachments', 'session-b');
  const sessions = path.join(dataDir, 'pi-sessions');
  await fs.mkdir(sessionA, { recursive: true });
  await fs.mkdir(sessionB, { recursive: true });
  await fs.mkdir(sessions, { recursive: true });
  await fs.writeFile(path.join(sessions, 'session-a.jsonl'), JSON.stringify({ attachment: referencedId }) + '\n');
  const old = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  for (const [directory, id, name] of [
    [sessionA, referencedId, 'referenced.txt'],
    [sessionA, orphanId, 'orphan.txt'],
    [sessionA, recentId, 'recent.txt'],
    [sessionB, otherId, 'other.txt'],
  ] as const) {
    const file = path.join(directory, `${id}__${name}`);
    await fs.writeFile(file, name);
    if (id !== recentId) await fs.utimes(file, old, old);
  }
  return { dataDir, sessionA, sessionB };
}

afterEach(async () => { await Promise.all(roots.splice(0).map(root => fs.rm(root, { recursive: true, force: true }))); });

describe('cleanupOrphanAttachments', () => {
  it('fa dry-run e applica solo gli allegati vecchi e non referenziati', async () => {
    const { dataDir, sessionA, sessionB } = await fixture();
    const dryRun = await cleanupOrphanAttachments({ dataDir, olderThanDays: 30 });
    expect(dryRun).toMatchObject({ apply: false, scanned: 4, referenced: 1, recent: 1, orphaned: 2, removed: 0 });
    expect(await fs.stat(path.join(sessionA, `${orphanId}__orphan.txt`))).toBeDefined();
    expect(await fs.stat(path.join(sessionB, `${otherId}__other.txt`))).toBeDefined();

    const applied = await cleanupOrphanAttachments({ dataDir, olderThanDays: 30, apply: true });
    expect(applied).toMatchObject({ apply: true, orphaned: 2, removed: 2 });
    expect(await fs.stat(path.join(sessionA, `${referencedId}__referenced.txt`))).toBeDefined();
    expect(await fs.stat(path.join(sessionA, `${recentId}__recent.txt`))).toBeDefined();
    await expect(fs.access(path.join(sessionA, `${orphanId}__orphan.txt`))).rejects.toThrow();
    await expect(fs.access(path.join(sessionB, `${otherId}__other.txt`))).rejects.toThrow();
    await expect(fs.access(sessionB)).rejects.toThrow();
  });

  it('rifiuta una soglia non valida', async () => {
    const { dataDir } = await fixture();
    await expect(cleanupOrphanAttachments({ dataDir, olderThanDays: 0 })).rejects.toThrow(/1 e 3650/);
  });
});
