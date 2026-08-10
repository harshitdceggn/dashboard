import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserRole } from '@payflow/shared';

export interface JwtPayload {
  sub: string;
  role: UserRole;
}

/**
 * Attach to any route via { preHandler: authenticate } to require a valid
 * access token. Populates request.user for downstream handlers.
 */
export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Missing or invalid access token' } });
  }
}

/**
 * Role-gate a route on top of authenticate, e.g.
 *   { preHandler: [authenticate, requireRole('ADMIN')] }
 * Financial dashboards need this on anything that mutates alert config,
 * triggers exports of PII-adjacent data, etc.
 */
export function requireRole(...allowed: UserRole[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.user as JwtPayload;
    if (!user || !allowed.includes(user.role)) {
      return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Insufficient role for this action' } });
    }
  };
}
