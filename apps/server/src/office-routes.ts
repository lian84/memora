import type { FastifyInstance, FastifyReply } from 'fastify';
import type { OfficeBotPatch, OfficeTaskInput } from '@memora/shared';
import type { OfficeRunner } from './office-runner.js';
import { OfficeRunnerError } from './office-runner.js';
import type { OfficeStore } from './office-store.js';
import { OfficeStoreError } from './office-store.js';
import type { ProjectStore } from './projects.js';

export interface OfficeRoutesDeps {
  store: OfficeStore;
  runner: OfficeRunner;
  projects: ProjectStore;
}

function sendOfficeError(reply: FastifyReply, error: unknown): unknown {
  if (error instanceof OfficeStoreError || error instanceof OfficeRunnerError) {
    return reply.status(error.statusCode).send({ error: error.code, message: error.message });
  }
  return null;
}

export function registerOfficeRoutes(app: FastifyInstance, deps: OfficeRoutesDeps): void {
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
