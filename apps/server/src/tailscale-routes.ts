import type { FastifyInstance } from 'fastify';
import type { TailscaleRemoteService } from './tailscale-remote.js';

export function registerTailscaleRoutes(app: FastifyInstance, service: TailscaleRemoteService): void {
  app.get('/api/admin/tailscale', async (_request, reply) => {
    try {
      return reply.send(await service.status());
    } catch (error) {
      app.log.error(error);
      return reply.status(500).send({ error: 'tailscale_status_failed' });
    }
  });

  app.post<{ Body: { confirm?: unknown } | undefined }>('/api/admin/tailscale/enable', async (request, reply) => {
    if (request.body?.confirm !== true) return reply.status(400).send({ error: 'confirmation_required' });
    try {
      const result = await service.enable();
      return reply.status(result.ok ? 200 : 409).send(result);
    } catch (error) {
      app.log.error(error);
      return reply.status(500).send({ error: 'tailscale_enable_failed' });
    }
  });
}
