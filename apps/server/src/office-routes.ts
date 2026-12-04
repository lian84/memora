import type { FastifyInstance, FastifyReply } from 'fastify';
import { AgentServiceError, OFFICE_PM_PROFILE_ID, type OfficeBotPatch, type OfficeTaskInput } from '@memora/shared';
import type { AgentService } from '@memora/agent';
import type { OfficeEventStore } from './office-events.js';
import type { OfficeRunner } from './office-runner.js';
import { OfficeRunnerError } from './office-runner.js';
import type { OfficeStore } from './office-store.js';
import { OfficeStoreError } from './office-store.js';
import type { ProjectStore } from './projects.js';

export interface OfficeRoutesDeps {
  store: OfficeStore;
  runner: OfficeRunner;
  projects: ProjectStore;
  agentService: AgentService;
  events: OfficeEventStore;
}

function sendOfficeError(reply: FastifyReply, error: unknown): unknown {
  if (error instanceof OfficeStoreError || error instanceof OfficeRunnerError) {
    return reply.status(error.statusCode).send({ error: error.code, message: error.message });
  }
  return null;
}

export function registerOfficeRoutes(app: FastifyInstance, deps: OfficeRoutesDeps): void {
  app.post('/api/office/pm/session', async (_request, reply) => {
    try {
      const existing = deps.store.getPmSessionId();
      if (existing) {
        try {
          const resumed = await deps.agentService.resumeSession(existing);
          return reply.send({ sessionId: resumed.sessionId });
        } catch (error) {
          if (!(error instanceof AgentServiceError && error.code === 'session_not_found')) throw error;
          await deps.store.clearPmSessionId();
        }
      }
      const pm = deps.store.getBot('pm');
      if (!pm) return reply.status(404).send({ error: 'office_pm_not_found' });
      if (pm.status !== 'active') return reply.status(409).send({ error: 'office_bot_paused' });
      const created = await deps.agentService.createSession(
        pm.modelId,
        pm.provider,
        pm.reasoningLevel,
        undefined,
        pm.agentProfileId ?? OFFICE_PM_PROFILE_ID,
        { autoTitle: false },
      );
      await deps.store.setPmSessionId(created.sessionId);
      await deps.agentService.renameSession(created.sessionId, 'Project Manager').catch(() => undefined);
      return reply.status(201).send({ sessionId: created.sessionId });
    } catch (error) {
      if (error instanceof AgentServiceError) {
        return reply.status(400).send({ error: error.code, message: error.message });
      }
      const handled = sendOfficeError(reply, error);
      if (handled !== null) return handled;
      app.log.error(error);
      return reply.status(500).send({ error: 'office_pm_session_failed' });
    }
  });

  app.post<{ Params: { id: string } }>('/api/office/bots/:id/chat', async (request, reply) => {
    try {
      const bot = deps.store.getBot(request.params.id);
      if (!bot) return reply.status(404).send({ error: 'office_bot_not_found' });
      if (bot.role === 'manager') return reply.status(400).send({ error: 'office_manager_direct_chat' });
      if (bot.status !== 'active') return reply.status(409).send({ error: 'office_bot_paused' });
      const created = await deps.agentService.createSession(bot.modelId, bot.provider, bot.reasoningLevel, undefined, bot.agentProfileId, { autoTitle: false });
      const session = await deps.store.addDirectSession(bot.id, created.sessionId, bot.name);
      return reply.status(201).send({ session });
    } catch (error) {
      if (error instanceof AgentServiceError) return reply.status(400).send({ error: error.code, message: error.message });
      const handled = sendOfficeError(reply, error);
      if (handled !== null) return handled;
      app.log.error(error);
      return reply.status(500).send({ error: 'office_direct_chat_failed' });
    }
  });

  app.get('/api/office', async (_request, reply) => {
    return reply.send(deps.store.snapshot());
  });

  app.get<{ Params: { id: string } }>('/api/office/bots/:id', async (request, reply) => {
    const bot = deps.store.getBot(request.params.id);
    if (!bot) return reply.status(404).send({ error: 'office_bot_not_found' });
    return reply.send({ bot });
  });

  app.patch<{ Params: { id: string }; Body: OfficeBotPatch }>(
    '/api/office/bots/:id',
    async (request, reply) => {
      try {
        return reply.send({
          bot: await deps.store.updateBot(request.params.id, request.body ?? {}),
        });
      } catch (error) {
        const handled = sendOfficeError(reply, error);
        if (handled !== null) return handled;
        app.log.error(error);
        return reply.status(500).send({ error: 'office_bot_update_failed' });
      }
    }
  );

  app.get<{ Params: { id: string } }>('/api/office/tasks/:id', async (request, reply) => {
    const task = deps.store.getTask(request.params.id);
    if (!task) return reply.status(404).send({ error: 'office_task_not_found' });
    return reply.send({ task });
  });

  app.post<{ Body: OfficeTaskInput }>('/api/office/tasks', async (request, reply) => {
    try {
      const body = request.body;
      if (!body || typeof body !== 'object')
        return reply.status(400).send({ error: 'invalid_office_task' });
      if (body.projectId) {
        const project = await deps.projects.get(body.projectId);
        if (!project) return reply.status(404).send({ error: 'project_not_found' });
        if (project.status === 'archived')
          return reply.status(409).send({ error: 'project_archived' });
      }
      return reply.status(201).send({ task: await deps.store.createTask(body) });
    } catch (error) {
      const handled = sendOfficeError(reply, error);
      if (handled !== null) return handled;
      app.log.error(error);
      return reply.status(500).send({ error: 'office_task_create_failed' });
    }
  });

  app.post<{ Params: { id: string }; Body: { note?: string } | undefined }>('/api/office/tasks/:id/approve', async (request, reply) => {
    try {
      const task = await deps.store.approveTask(request.params.id, request.body?.note);
      await deps.events.enqueue('task.approved', task);
      return reply.send({ task });
    } catch (error) {
      const handled = sendOfficeError(reply, error);
      if (handled !== null) return handled;
      app.log.error(error);
      return reply.status(500).send({ error: 'office_task_approve_failed' });
    }
  });

  app.post<{ Params: { id: string }; Body: { note?: string } | undefined }>('/api/office/tasks/:id/reject', async (request, reply) => {
    try {
      const task = await deps.store.rejectTask(request.params.id, request.body?.note);
      const revision = await deps.store.createRevision(task.id, request.body?.note);
      await deps.events.enqueue('task.revision_requested', task);
      return reply.send({ task, revision });
    } catch (error) {
      const handled = sendOfficeError(reply, error);
      if (handled !== null) return handled;
      app.log.error(error);
      return reply.status(500).send({ error: 'office_task_reject_failed' });
    }
  });

  app.post<{ Params: { id: string }; Body: { note?: string } | undefined }>('/api/office/tasks/:id/close', async (request, reply) => {
    try {
      const task = await deps.store.closeTask(request.params.id, request.body?.note);
      await deps.events.enqueue('task.closed', task);
      return reply.send({ task });
    } catch (error) {
      const handled = sendOfficeError(reply, error);
      if (handled !== null) return handled;
      app.log.error(error);
      return reply.status(500).send({ error: 'office_task_close_failed' });
    }
  });

  app.post<{ Params: { id: string } }>('/api/office/tasks/:id/run', async (request, reply) => {
    try {
      return reply.status(202).send({ task: await deps.runner.start(request.params.id) });
    } catch (error) {
      const handled = sendOfficeError(reply, error);
      if (handled !== null) return handled;
      app.log.error(error);
      return reply.status(500).send({ error: 'office_task_run_failed' });
    }
  });
}
