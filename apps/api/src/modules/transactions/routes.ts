import type { FastifyInstance } from 'fastify';
import { paginationQuerySchema } from '@payflow/shared';
import { computeAdoptionMtd, computeMetrics, getFilteredRaw, listTransactions, toDto } from './service.js';
import { subDays, differenceInCalendarDays, startOfDay, endOfDay, parseISO } from 'date-fns';

function parseFilters(query: Record<string, unknown>) {
  return {
    dateStart: (query.dateStart as string) || undefined,
    dateEnd: (query.dateEnd as string) || undefined,
    company: (query.company as string) || 'all',
    distributor: (query.distributor as string) || 'all',
    paymentMethod: (query.paymentMethod as string) || 'all',
    status: (query.status as string) || 'all',
    region: (query.region as string) || 'all',
    employeeId: (query.employeeId as string) || undefined,
    outletErpId: (query.outletErpId as string) || undefined,
    txnId: (query.txnId as string) || undefined,
    reason: (query.reason as string) || undefined,
  };
}

export async function transactionRoutes(app: FastifyInstance) {
  app.get('/transactions', async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const pagination = paginationQuerySchema.safeParse(query);
    if (!pagination.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Invalid pagination params' } });
    }
    const filters = parseFilters(query);
    const result = listTransactions(filters, pagination.data.cursor, pagination.data.limit);
    return reply.send(result);
  });

  app.get('/transactions/stats', async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const filters = parseFilters(query);

    if (!filters.dateStart || !filters.dateEnd) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: 'dateStart and dateEnd are required' } });
    }

    const rangeStart = startOfDay(parseISO(filters.dateStart));
    const rangeEnd = endOfDay(parseISO(filters.dateEnd));
    const days = differenceInCalendarDays(rangeEnd, rangeStart) + 1;
    const prevEnd = endOfDay(subDays(rangeStart, 1));
    const prevStart = startOfDay(subDays(rangeStart, days));

    const current = computeMetrics(filters);
    const previous = computeMetrics({
      ...filters,
      dateStart: prevStart.toISOString().slice(0, 10),
      dateEnd: prevEnd.toISOString().slice(0, 10),
    });

    return reply.send({ current, previous });
  });

  // Month-to-Date vs Last-Month-to-Date digital adoption comparison.
  // Deliberately ignores any dateStart/dateEnd on the request - the MTD/
  // LMTD windows are always computed from the actual current date, not
  // whatever range is selected in the dashboard's date filter. Other
  // filters (company, distributor, payment method, etc.) still apply.
  app.get('/transactions/adoption-mtd', async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const filters = parseFilters(query);
    return reply.send(computeAdoptionMtd(filters));
  });

  // CSV export - no role-gating since there's no auth. Bounded by the
  // in-memory store's own cap (MAX_STORE_SIZE in lib/store.ts), so this
  // never has to worry about unbounded result sets the way a real DB-backed
  // export would.
  app.get('/transactions/export', async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const filters = parseFilters(query);
    const rows = getFilteredRaw(filters);

    const header = 'Date,Employee ID,Outlet ERP ID,Mode of Payment,Reference ID,Amount,Currency,Status,Response Code\n';
    const body = rows
      .map((t) => {
        const dto = toDto(t);
        return `${dto.timestamp},${dto.employeeId},${dto.outletErpId ?? ''},${dto.paymentMethod},${dto.id},${dto.amount},${dto.currency},${dto.status},${dto.responseCode}`;
      })
      .join('\n');

    reply.header('Content-Type', 'text/csv');
    reply.header('Content-Disposition', `attachment; filename="transactions_export_${Date.now()}.csv"`);
    return reply.send(header + body);
  });
}
