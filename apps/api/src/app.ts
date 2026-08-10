import Fastify, { type FastifyError } from 'fastify';
import websocket from '@fastify/websocket';
import { logger } from './lib/logger.js';
import securityPlugin from './plugins/security.js';
import { transactionRoutes } from './modules/transactions/routes.js';
import { analyticsRoutes } from './modules/analytics/routes.js';
import { settingsRoutes } from './modules/settings/routes.js';
import { liveRoutes } from './modules/live/ws.js';
import { userRoutes } from './modules/users/routes.js';

export async function buildApp() {
  const app = Fastify({
    loggerInstance: logger,
    trustProxy: true, // required to get real client IPs behind a load balancer for rate limiting/logging
    requestIdHeader: 'x-request-id',
    genReqId: () => crypto.randomUUID(),
  });

  await app.register(securityPlugin);
  await app.register(websocket);

  // Health/readiness endpoints for load balancer + orchestrator probes.
  // No external dependencies (DB/Redis) to check anymore - the process
  // being up means the in-memory store is ready.
  app.get('/healthz', async () => ({ status: 'ok' }));
  app.get('/readyz', async () => ({ status: 'ready' }));

  await app.register(transactionRoutes, { prefix: '/api' });
  await app.register(analyticsRoutes, { prefix: '/api' });
  await app.register(settingsRoutes, { prefix: '/api' });
  await app.register(liveRoutes, { prefix: '/api' });
  await app.register(userRoutes, { prefix: '/api' });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    request.log.error({ err: error }, 'Unhandled request error');
    const statusCode = error.statusCode ?? 500;
    reply.code(statusCode).send({
      error: {
        code: statusCode === 500 ? 'INTERNAL_ERROR' : (error.code ?? 'ERROR'),
        message: statusCode === 500 ? 'Something went wrong' : error.message,
      },
    });
  });

  return app;
}
