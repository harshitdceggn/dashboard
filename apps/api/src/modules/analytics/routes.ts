import type { FastifyInstance } from 'fastify';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import {
  getAmountDistribution,
  getErrorTypeBreakdown,
  getLatencyPercentiles,
  getPaymentMethodBreakdown,
  getProviderFailureTrend,
  getTopErrorCodes,
  getVolumeTrend,
} from './service.js';

function parseFilters(query: Record<string, unknown>) {
  return {
    dateStart: (query.dateStart as string) || undefined,
    dateEnd: (query.dateEnd as string) || undefined,
    company: (query.company as string) || 'all',
    paymentMethod: (query.paymentMethod as string) || 'all',
    distributor: (query.distributor as string) || 'all',
    region: (query.region as string) || 'all',
  };
}

export async function analyticsRoutes(app: FastifyInstance) {
  app.get('/analytics', async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const filters = parseFilters(query);

    if (!filters.dateStart || !filters.dateEnd) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: 'dateStart and dateEnd are required' } });
    }

    const rangeDays = differenceInCalendarDays(parseISO(filters.dateEnd), parseISO(filters.dateStart)) + 1;
    const bucketByHour = rangeDays <= 1;

    const body = {
      volumeTrend: getVolumeTrend(filters, bucketByHour),
      paymentMethodBreakdown: getPaymentMethodBreakdown(filters),
      topErrorCodes: getTopErrorCodes(filters),
      amountDistribution: getAmountDistribution(filters),
      providerFailureTrend: getProviderFailureTrend(filters),
      latencyPercentiles: getLatencyPercentiles(filters),
      errorTypeBreakdown: getErrorTypeBreakdown(filters),
    };

    return reply.send(body);
  });
}
