import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { OfficeEventStore } from './office-events.js';
import type { OfficeTask } from '@memora/shared';

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => fs.rm(root, { recursive: true, force: true }))); });

function task(): OfficeTask {
  return {
    id: 'task-1', botId: 'scout', requestId: 'req-1', projectId: 'alpha', objective: 'Ricerca',
    status: 'completed', attempts: 1, maxAttempts: 2, approvalRequired: false, artifacts: [],
    createdAt: 1, updatedAt: 1,
  };
}

describe('OfficeEventStore', () => {
  it('deduplicates, claims and recovers events', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'memora-office-events-'));
    roots.push(root);
    const store = new OfficeEventStore(root);
    await store.load();
    const first = await store.enqueue('task.completed', task());
    const duplicate = await store.enqueue('task.completed', task());
    expect(duplicate.id).toBe(first.id);
    expect(store.listPending()).toHaveLength(1);
    const claimed = await store.claim(first.id);
    expect(claimed?.status).toBe('processing');
    await store.complete(first.id);
    expect(store.listPending()).toHaveLength(0);
    const again = await store.enqueue('task.failed', { ...task(), status: 'failed' });
    await store.claim(again.id);
    const reloaded = new OfficeEventStore(root);
    await reloaded.load();
    expect(reloaded.listPending()[0]).toMatchObject({ id: again.id, status: 'pending' });
  });
});
