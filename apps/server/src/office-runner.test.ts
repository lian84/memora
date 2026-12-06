import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgentService } from '@memora/agent';
import { OfficeStore } from './office-store.js';
import { OfficeRunner } from './office-runner.js';

const roots: string[] = [];
async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'memora-office-runner-'));
  roots.push(root);
  const store = new OfficeStore({ dataDir: root });
  await store.load();
  return { store };
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

async function waitForTask(store: OfficeStore, taskId: string) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const task = store.getTask(taskId);
    if (task && task.status !== 'running') return task;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('task did not finish');
}

function fakeAgent(overrides: Partial<AgentService> = {}) {
  return {
    createSession: vi.fn(async () => ({
      sessionId: 'sess_office',
      modelId: 'model',
      provider: 'openrouter',
      reasoningLevel: 'medium',
    })),
    setSessionWebEnabled: vi.fn(async () => true),
    setSessionMcp: vi.fn(async () => undefined),
    sendMessage: vi.fn(async () => undefined),
    abort: vi.fn(async () => undefined),
    dispose: vi.fn(),
    getSessionMessages: vi.fn(async () => [
      { role: 'assistant', content: 'Risultato del bot', reasoning: 'Ho ragionato.' },
    ]),
    listArtifacts: vi.fn(async () => [
      {
        id: 'art_1',
        sessionId: 'sess_office',
        name: 'brief.pdf',
        kind: 'pdf',
        mimeType: 'application/pdf',
        size: 10,
        createdAt: 1,
        updatedAt: 1,
        version: 1,
      },
    ]),
    ...overrides,
  } as unknown as AgentService;
}

describe('OfficeRunner', () => {
  it('executes a task through AgentService and records output, session and artifacts', async () => {
    const { store } = await fixture();
    const agent = fakeAgent();
    const runner = new OfficeRunner({ store, agentService: agent });
    const task = await store.createTask({ botId: 'scout', objective: 'Cerca fonti' });
    const started = await runner.start(task.id);
    expect(started.status).toBe('running');
    const finished = await waitForTask(store, task.id);
    expect(finished).toMatchObject({
      status: 'completed',
      sessionId: 'sess_office',
      output: 'Risultato del bot',
    });
    expect(finished.artifacts).toEqual([
      { id: 'art_1', name: 'brief.pdf', kind: 'pdf', version: 1 },
    ]);
    expect(agent.createSession).toHaveBeenCalledWith(
      undefined,
      undefined,
      'medium',
      undefined,
      'ricercatore',
      expect.objectContaining({ autoTitle: false, taskId: task.id, extraSystemPrompt: expect.stringContaining('MISSIONE DEL BOT') })
    );
    expect(agent.setSessionWebEnabled).toHaveBeenCalledWith('sess_office', true);
    expect(agent.dispose).toHaveBeenCalledWith('sess_office');
  });

  it('injects the shared request brief into every task prompt', async () => {
    const { store } = await fixture();
    const agent = fakeAgent();
    const runner = new OfficeRunner({ store, agentService: agent });
    await store.saveRequestBrief({
      requestId: 'req-1',
      title: 'Due PDF coerenti',
      objective: 'Due canzoni',
      format: 'PDF A4',
      style: 'Font Inter, blu #1e3a8a',
      layout: 'Copertina e footer comuni',
      templatePath: 'files/templates/canzoni.html',
      acceptanceCriteria: 'Stesso template',
    });
    const task = await store.createTask({ botId: 'scout', requestId: 'req-1', objective: 'Cerca fonti' });
    await runner.start(task.id);
    await waitForTask(store, task.id);
    expect(agent.sendMessage).toHaveBeenCalledWith(
      'sess_office',
      expect.stringContaining('BRIEF CONDIVISO DELLA RICHIESTA'),
      expect.any(Function),
    );
    expect(agent.sendMessage).toHaveBeenCalledWith(
      'sess_office',
      expect.stringContaining('Template: files/templates/canzoni.html'),
      expect.any(Function),
    );
  });

  it('moves a successful task to waiting_approval when the bot requires approval', async () => {
    const { store } = await fixture();
    const agent = fakeAgent();
    const runner = new OfficeRunner({ store, agentService: agent });
    const task = await store.createTask({ botId: 'sentinel', objective: 'Controlla i backup' });
    expect(task.approvalRequired).toBe(true);
    await runner.start(task.id);
    const finished = await waitForTask(store, task.id);
    expect(finished).toMatchObject({ status: 'waiting_approval', output: 'Risultato del bot' });
    expect(finished.approval?.status).toBe('pending');
    const approved = await store.approveTask(task.id);
    expect(approved.status).toBe('completed');
  });

  it('marks a failing run as failed and does not leave it running', async () => {
    const { store } = await fixture();
    const agent = fakeAgent({
      sendMessage: vi.fn(async () => {
        throw new Error('provider down');
      }),
    });
    const runner = new OfficeRunner({ store, agentService: agent });
    const task = await store.createTask({ botId: 'pm', objective: 'Piano' });
    await runner.start(task.id);
    const finished = await waitForTask(store, task.id);
    expect(finished.status).toBe('failed');
    expect(finished.error).toContain('provider down');
  });
});
