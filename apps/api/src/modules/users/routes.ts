import type { FastifyInstance } from 'fastify';
import { computeUserCollections } from './service.js';

function parseFilters(query: Record<string, unknown>) {
  return {
    dateStart: (query.dateStart as string) || undefined,
    dateEnd: (query.dateEnd as string) || undefined,
    company: (query.company as string) || 'all',
    distributor: (query.distributor as string) || 'all',
    paymentMethod: (query.paymentMethod as string) || 'all',
    region: (query.region as string) || 'all',
    // Substring search on employeeId - lets the UI drill down to a single
    // rep without having to fetch the full (capped) user list client-side.
    employeeId: (query.employeeId as string) || undefined,
  };
}

export async function userRoutes(app: FastifyInstance) {
  app.get('/users/collections', async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const filters = parseFilters(query);
    const sort = query.sort === 'asc' ? 'asc' : 'desc';

    if (!filters.dateStart || !filters.dateEnd) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: 'dateStart and dateEnd are required' } });
    }

    return reply.send(computeUserCollections(filters, sort));
  });
}
