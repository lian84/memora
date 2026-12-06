import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import fastify from 'fastify';
import { OfficeStore } from './office-store.js';
import { registerOfficeRoutes } from './office-routes.js';
import type { OfficeRunner } from './office-runner.js';
import type { AgentService } from '@memora/agent';
import type { OfficeEventStore } from './office-events.js';
import type { ProjectStore } from './projects.js';

const roots: string[] = [];
async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'memora-office-routes-'));
  roots.push(root);
  const store = new OfficeStore({ dataDir: root });
  await store.load();
  return { store };
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

describe('office routes', () => {
  it('returns bots and tasks and validates project scope', async () => {
    const { store } = await fixture();
    const runner = { start: vi.fn() } as unknown as OfficeRunner;
    const projects = {
      get: vi.fn(async (id: string) => (id === 'alpha' ? { id: 'alpha', status: 'active' } : null)),
    } as unknown as ProjectStore;
    const agentService = { resumeSession: vi.fn(), createSession: vi.fn(), renameSession: vi.fn(async () => ({ sessionId: 'pm_session', name: 'Project Manager' })) } as unknown as AgentService;
    const app = fastify();
    registerOfficeRoutes(app, { store, runner, projects, agentService, deliveries: { list: vi.fn(() => []), get: vi.fn() } as never, events: { enqueue: vi.fn(async () => ({})), complete: vi.fn(), fail: vi.fn() } as unknown as OfficeEventStore });
    try {
      const snapshot = await app.inject({ method: 'GET', url: '/api/office' });
      expect(snapshot.statusCode).toBe(200);
      expect(snapshot.json().bots).toHaveLength(5);
      const created = await app.inject({
        method: 'POST',
        url: '/api/office/tasks',
        payload: { botId: 'pm', objective: 'Piano', projectId: 'alpha' },
      });
      expect(created.statusCode).toBe(201);
      expect(created.json().task).toMatchObject({
        botId: 'pm',
        status: 'queued',
        projectId: 'alpha',
      });
      const missingProject = await app.inject({
        method: 'POST',
        url: '/api/office/tasks',
        payload: { botId: 'pm', objective: 'Piano', projectId: 'missing' },
      });
      expect(missingProject.statusCode).toBe(404);
      const patched = await app.inject({
        method: 'PATCH',
        url: '/api/office/bots/scout',
        payload: { modelId: 'gpt-5-mini' },
      });
      expect(patched.statusCode).toBe(200);
      expect(patched.json().bot.modelId).toBe('gpt-5-mini');
    } finally {
      await app.close();
    }
  });

  it('approves and rejects a task waiting for approval', async () => {
    const { store } = await fixture();
    const runner = { start: vi.fn() } as unknown as OfficeRunner;
    const projects = { get: vi.fn(async () => null) } as unknown as ProjectStore;
    const agentService = { resumeSession: vi.fn(), createSession: vi.fn(), renameSession: vi.fn() } as unknown as AgentService;
    const app = fastify();
    registerOfficeRoutes(app, { store, runner, projects, agentService, deliveries: { list: vi.fn(() => []), get: vi.fn() } as never, events: { enqueue: vi.fn(async () => ({})), complete: vi.fn(), fail: vi.fn() } as unknown as OfficeEventStore });
    try {
      const task = await store.createTask({ botId: 'sentinel', objective: 'Backup check' });
      await store.startTask(task.id);
      await store.finishTask(task.id, { status: 'waiting_approval', output: 'ok', approval: { status: 'pending', requestedAt: Date.now() } });
      const approved = await app.inject({ method: 'POST', url: `/api/office/tasks/${task.id}/approve`, payload: { note: 'ok' } });
      expect(approved.statusCode).toBe(200);
      expect(approved.json().task).toMatchObject({ status: 'completed', approval: { status: 'approved', note: 'ok' } });

      const rejectedTask = await store.createTask({ botId: 'sentinel', objective: 'Backup check 2' });
      await store.startTask(rejectedTask.id);
      await store.finishTask(rejectedTask.id, { status: 'waiting_approval', output: 'ok', approval: { status: 'pending', requestedAt: Date.now() } });
      const rejected = await app.inject({ method: 'POST', url: `/api/office/tasks/${rejectedTask.id}/reject`, payload: { note: 'no' } });
      expect(rejected.statusCode).toBe(200);
      expect(rejected.json().task).toMatchObject({ status: 'revision_requested', approval: { status: 'rejected', note: 'no' } });
      expect(rejected.json().revision).toMatchObject({ status: 'queued', revisionOf: rejectedTask.id });
    } finally { await app.close(); }
  });

  it('creates and reuses the dedicated PM session', async () => {
    const { store } = await fixture();
    const runner = { start: vi.fn() } as unknown as OfficeRunner;
    const projects = { get: vi.fn(async () => null) } as unknown as ProjectStore;
    const agentService = {
      createSession: vi.fn(async () => ({ sessionId: 'pm_session', modelId: 'model', provider: 'openrouter', reasoningLevel: 'medium' })),
      renameSession: vi.fn(async () => ({ sessionId: 'pm_session', name: 'Project Manager' })),
      resumeSession: vi.fn(async () => ({ sessionId: 'pm_session', modelId: 'model' })),
    } as unknown as AgentService;
    const app = fastify();
    registerOfficeRoutes(app, { store, runner, projects, agentService, deliveries: { list: vi.fn(() => []), get: vi.fn() } as never, events: { enqueue: vi.fn(async () => ({})), complete: vi.fn(), fail: vi.fn() } as unknown as OfficeEventStore });
    try {
      const created = await app.inject({ method: 'POST', url: '/api/office/pm/session' });
      expect(created.statusCode).toBe(201);
      expect(created.json().sessionId).toBe('pm_session');
      expect(agentService.createSession).toHaveBeenCalledWith(undefined, undefined, 'high', undefined, 'project-manager', expect.objectContaining({ autoTitle: false, officePm: true }));
      const again = await app.inject({ method: 'POST', url: '/api/office/pm/session' });
      expect(again.statusCode).toBe(200);
      expect(agentService.resumeSession).toHaveBeenCalledWith('pm_session');
      expect(agentService.createSession).toHaveBeenCalledTimes(1);
    } finally { await app.close(); }
  });

  it('deletes a queued task and its linked session', async () => {
    const { store } = await fixture();
    const task = await store.createTask({ botId: 'scout', objective: 'Da cancellare' });
    await store.setTaskSession(task.id, 'task_session');
    const runner = { start: vi.fn() } as unknown as OfficeRunner;
    const projects = { get: vi.fn(async () => null) } as unknown as ProjectStore;
    const agentService = { deleteSession: vi.fn(async () => ({ sessionId: 'task_session' })), removeArtifacts: vi.fn(async () => undefined) } as unknown as AgentService;
    const app = fastify();
    registerOfficeRoutes(app, { store, runner, projects, agentService, deliveries: { list: vi.fn(() => []), get: vi.fn() } as never, events: { enqueue: vi.fn(async () => ({})), complete: vi.fn(), fail: vi.fn() } as unknown as OfficeEventStore });
    try {
      const deleted = await app.inject({ method: 'DELETE', url: `/api/office/tasks/${task.id}` });
      expect(deleted.statusCode).toBe(200);
      expect(deleted.json()).toMatchObject({ deleted: true, task: { id: task.id } });
      expect(agentService.deleteSession).toHaveBeenCalledWith('task_session');
      expect(agentService.removeArtifacts).toHaveBeenCalledWith('task_session');
      expect(store.getTask(task.id)).toBeUndefined();
    } finally { await app.close(); }
  });

  it('creates one PM session per project and returns project deliveries', async () => {
    const { store } = await fixture();
    const runner = { start: vi.fn() } as unknown as OfficeRunner;
    const projects = { get: vi.fn(async (id: string) => id === 'alpha' ? { id: 'alpha', name: 'Alfa', status: 'active' } : null) } as unknown as ProjectStore;
    const agentService = {
      createSession: vi.fn(async () => ({ sessionId: 'pm_alpha', modelId: 'model', provider: 'openrouter', reasoningLevel: 'medium' })),
      renameSession: vi.fn(async () => ({ sessionId: 'pm_alpha', name: 'Project Manager · Alfa' })),
      resumeSession: vi.fn(async () => ({ sessionId: 'pm_alpha', modelId: 'model' })),
    } as unknown as AgentService;
    const delivery = { id: 'delivery_1', projectId: 'alpha', requestId: 'req-1', title: 'Report', summary: 'Fatto', artifacts: [], taskIds: [], notePaths: [], createdAt: 1, updatedAt: 1 };
    const deliveries = { list: vi.fn(() => [delivery]), get: vi.fn(() => delivery) } as never;
    const app = fastify();
    registerOfficeRoutes(app, { store, runner, projects, agentService, deliveries, events: { enqueue: vi.fn(async () => ({})), complete: vi.fn(), fail: vi.fn() } as unknown as OfficeEventStore });
    try {
      const created = await app.inject({ method: 'POST', url: '/api/office/pm/session', payload: { projectId: 'alpha' } });
      expect(created.statusCode).toBe(201);
      expect(created.json()).toMatchObject({ sessionId: 'pm_alpha', projectId: 'alpha' });
      expect(agentService.createSession).toHaveBeenCalledWith(undefined, undefined, 'high', 'alpha', 'project-manager', expect.objectContaining({ autoTitle: false, officePm: true, officeProjectId: 'alpha' }));
      expect(store.getPmSessionId('alpha')).toBe('pm_alpha');
      expect(store.getPmSessionId()).toBeUndefined();
      const again = await app.inject({ method: 'POST', url: '/api/office/pm/session', payload: { projectId: 'alpha' } });
      expect(again.statusCode).toBe(200);
      expect(agentService.resumeSession).toHaveBeenCalledWith('pm_alpha');
      const listed = await app.inject({ method: 'GET', url: '/api/office/deliveries?projectId=alpha' });
      expect(listed.statusCode).toBe(200);
      expect(listed.json().deliveries).toEqual([delivery]);
    } finally { await app.close(); }
  });
});
