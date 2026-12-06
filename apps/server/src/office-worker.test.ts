import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgentService } from '@memora/agent';
import { OfficeEventStore } from './office-events.js';
import { OfficeStore } from './office-store.js';
import { OfficeWorker } from './office-worker.js';
import type { TurnManager } from './turn-manager.js';

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => fs.rm(root, { recursive: true, force: true }))); });

async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'memora-office-worker-'));
  roots.push(root);
  const store = new OfficeStore({ dataDir: root });
  await store.load();
  await store.setPmSessionId('pm-session');
  await store.setPmSessionId('pm-alpha', 'alpha');
  await store.setPmControlSessionId('pm-control');
  await store.setPmControlSessionId('pm-control-alpha', 'alpha');
  const events = new OfficeEventStore(root);
  await events.load();
  return { store, events };
}

describe('OfficeWorker', () => {
  it('wakes the PM for one task event and marks it done', async () => {
    const { store, events } = await fixture();
    const task = await store.createTask({ botId: 'scout', projectId: 'alpha', requestId: 'req-1', noteRequired: true, objective: 'Ricerca' });
    await store.startTask(task.id);
    const finished = await store.finishTask(task.id, { status: 'completed', output: 'Nota di ricerca' });
    await events.enqueue('task.completed', finished);
    const turns = {
      start: vi.fn(() => ({ turnId: 'turn-1' })),
      getTurn: vi.fn(() => ({ turnId: 'turn-1', status: 'completed' })),
    } as unknown as TurnManager;
    const agent = { resumeSession: vi.fn(async () => ({ sessionId: 'pm-session', modelId: 'm' })), createSession: vi.fn() } as unknown as AgentService;
    const worker = new OfficeWorker({ store, events, agentService: agent, turns, intervalMs: 5 });
    worker.start();
    try {
      await vi.waitFor(() => expect(turns.start).toHaveBeenCalled());
      expect(turns.start).toHaveBeenCalledWith('pm-control-alpha', expect.stringContaining('Evento Office'));
      await vi.waitFor(() => expect(events.countPending()).toBe(0));
    } finally { worker.stop(); }
  });
});
