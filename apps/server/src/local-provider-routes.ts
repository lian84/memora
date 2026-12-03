import type { FastifyInstance } from 'fastify';
import type { LocalProviderInput } from '@memora/shared';
import { LocalProviderError, type LocalProviderStore } from './local-provider.js';

function sendError(reply: { status: (code: number) => { send: (body: unknown) => unknown } }, error: unknown): unknown {
  if (error instanceof LocalProviderError) return reply.status(error.statusCode).send({ error: error.code, message: error.message });
  return reply.status(500).send({ error: 'local_provider_failed' });
}

export function registerLocalProviderRoutes(app: FastifyInstance, deps: { store: LocalProviderStore }): void {
  app.get('/api/admin/local-provider', async (_request, reply) => {
    return reply.send({ status: await deps.store.getStatus() });
  });

  app.put<{ Body: LocalProviderInput }>('/api/admin/local-provider', async (request, reply) => {
    try {
      return reply.send({ status: await deps.store.save(request.body) });
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
