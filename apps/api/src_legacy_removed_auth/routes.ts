import type { FastifyInstance } from 'fastify';
import { loginRequestSchema } from '@payflow/shared';
import { AuthError, issueTokens, revokeRefreshToken, rotateRefreshToken, toAuthUser, verifyCredentials } from './service.js';
import { authenticate } from '../../middleware/authenticate.js';

export async function authRoutes(app: FastifyInstance) {
  // Tighter rate limit on login specifically - this is the endpoint brute
  // force / credential stuffing attacks target.
  app.post(
    '/auth/login',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = loginRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Invalid request body', details: parsed.error.flatten() } });
      }

      try {
        const user = await verifyCredentials(parsed.data.email, parsed.data.password);
        const tokens = await issueTokens(app, user.id, user.role);
        return reply.send({ ...tokens, user: toAuthUser(user) });
      } catch (err) {
        if (err instanceof AuthError) {
          return reply.code(401).send({ error: { code: 'INVALID_CREDENTIALS', message: err.message } });
        }
        throw err;
      }
    }
  );

  app.post('/auth/refresh', async (request, reply) => {
    const body = request.body as { refreshToken?: string };
    if (!body?.refreshToken) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: 'refreshToken is required' } });
    }
    try {
      const result = await rotateRefreshToken(app, body.refreshToken);
      return reply.send(result);
    } catch (err) {
      if (err instanceof AuthError) {
        return reply.code(401).send({ error: { code: 'INVALID_REFRESH_TOKEN', message: err.message } });
      }
      throw err;
    }
  });

  app.post('/auth/logout', async (request, reply) => {
    const body = request.body as { refreshToken?: string };
    if (body?.refreshToken) await revokeRefreshToken(body.refreshToken);
    return reply.code(204).send();
  });

  app.get('/auth/me', { preHandler: authenticate }, async (request, reply) => {
    const payload = request.user as { sub: string; role: string };
    return reply.send({ id: payload.sub, role: payload.role });
  });
}
