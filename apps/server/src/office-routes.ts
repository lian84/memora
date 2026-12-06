import type { FastifyInstance, FastifyReply } from 'fastify';
import { AgentServiceError, OFFICE_PM_PROFILE_ID, type OfficeBotPatch, type OfficeTaskInput } from '@memora/shared';
import type { AgentService } from '@memora/agent';
import type { OfficeEventStore } from './office-events.js';
import { OfficeDeliveryError, type OfficeDeliveryStore } from './office-deliveries.js';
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
  deliveries: OfficeDeliveryStore;
}

function sendOfficeError(reply: FastifyReply, error: unknown): unknown {
  if (error instanceof OfficeStoreError || error instanceof OfficeRunnerError || error instanceof OfficeDeliveryError) {
    return reply.status(error.statusCode).send({ error: error.code, message: error.message });
  }
  return null;
}

export function registerOfficeRoutes(app: FastifyInstance, deps: OfficeRoutesDeps): void {
  app.post<{ Body: { projectId?: string | null } | undefined }>('/api/office/pm/session', async (request, reply) => {
    try {
      const projectId = request.body?.projectId === undefined || request.body.projectId === null || request.body.projectId === ''
        ? undefined
        : request.body.projectId;
      if (projectId !== undefined && (typeof projectId !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(projectId))) {
        return reply.status(400).send({ error: 'invalid_project_id' });
      }
      const project = projectId ? await deps.projects.get(projectId) : undefined;
      if (projectId && !project) return reply.status(404).send({ error: 'project_not_found' });
      if (project?.status === 'archived') return reply.status(409).send({ error: 'project_archived' });
      const existing = deps.store.getPmSessionId(projectId);
      if (existing) {
        try {
          const resumed = await deps.agentService.resumeSession(existing);
          return reply.send({ sessionId: resumed.sessionId, ...(projectId ? { projectId } : {}) });
        } catch (error) {
          if (!(error instanceof AgentServiceError && error.code === 'session_not_found')) throw error;
          await deps.store.clearPmSessionId(projectId);
        }
      }
      const pm = deps.store.getBot('pm');
      if (!pm) return reply.status(404).send({ error: 'office_pm_not_found' });
      if (pm.status !== 'active') return reply.status(409).send({ error: 'office_bot_paused' });
      const created = await deps.agentService.createSession(
        pm.modelId,
        pm.provider,
        pm.reasoningLevel,
        projectId,
        pm.agentProfileId ?? OFFICE_PM_PROFILE_ID,
        { autoTitle: false, officePm: true, ...(projectId ? { officeProjectId: projectId } : {}) },
      );
      await deps.store.setPmSessionId(created.sessionId, projectId);
      const title = project ? `Project Manager · ${project.name}` : 'Project Manager · Regia';
      await deps.agentService.renameSession(created.sessionId, title).catch(() => undefined);
      return reply.status(201).send({ sessionId: created.sessionId, ...(projectId ? { projectId } : {}) });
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

  app.get<{ Querystring: { projectId?: string } }>('/api/office/deliveries', async (request, reply) => {
    const projectId = request.query.projectId;
    if (projectId !== undefined && (typeof projectId !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(projectId))) {
      return reply.status(400).send({ error: 'invalid_project_id' });
    }
    if (projectId && !(await deps.projects.get(projectId))) return reply.status(404).send({ error: 'project_not_found' });
    return reply.send({ deliveries: deps.deliveries.list(projectId) });
  });

  app.get<{ Params: { id: string } }>('/api/office/deliveries/:id', async (request, reply) => {
    const delivery = deps.deliveries.get(request.params.id);
    if (!delivery) return reply.status(404).send({ error: 'office_delivery_not_found' });
    return reply.send({ delivery });
  });

  app.post<{ Params: { id: string }; Body: { answer?: string } | undefined }>('/api/office/questions/:id/answer', async (request, reply) => {
    try {
      if (!request.body?.answer) return reply.status(400).send({ error: 'invalid_office_question_answer' });
      return reply.send({ question: await deps.store.answerQuestion(request.params.id, request.body.answer) });
    } catch (error) {
      const handled = sendOfficeError(reply, error);
      if (handled !== null) return handled;
      app.log.error(error);
      return reply.status(500).send({ error: 'office_question_answer_failed' });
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

  app.post<{ Params: { id: string }; Body: { archived?: boolean } | undefined }>('/api/office/tasks/:id/archive', async (request, reply) => {
    try {
      const task = await deps.store.setTaskArchived(request.params.id, request.body?.archived !== false);
      return reply.send({ task });
    } catch (error) {
      const handled = sendOfficeError(reply, error);
      if (handled !== null) return handled;
      app.log.error(error);
      return reply.status(500).send({ error: 'office_task_archive_failed' });
    }
  });

  app.delete<{ Params: { id: string } }>('/api/office/tasks/:id', async (request, reply) => {
    try {
      const task = await deps.store.deleteTask(request.params.id);
      if (task.sessionId) {
        await deps.agentService.deleteSession(task.sessionId).catch(error => {
          if (!(error instanceof AgentServiceError && error.code === 'session_not_found')) throw error;
        });
        await deps.agentService.removeArtifacts(task.sessionId).catch(() => undefined);
      }
      return reply.send({ task, deleted: true });
    } catch (error) {
      const handled = sendOfficeError(reply, error);
      if (handled !== null) return handled;
      app.log.error(error);
      return reply.status(500).send({ error: 'office_task_delete_failed' });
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
