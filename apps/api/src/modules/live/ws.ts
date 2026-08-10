import type { FastifyInstance } from 'fastify';
import { transactionEventBus } from '../../lib/eventBus.js';
import type { LiveFeedClientMessage, LiveFeedServerMessage, Transaction } from '@payflow/shared';

export async function liveRoutes(app: FastifyInstance) {
  app.get('/live', { websocket: true }, (socket, request) => {
    let paymentMethodFilter: string | undefined;
    let companyFilter: string | undefined;

    const unsubscribe = transactionEventBus.onTransaction((transaction: Transaction) => {
      if (socket.readyState !== socket.OPEN) return;
      if (paymentMethodFilter && paymentMethodFilter !== 'all' && transaction.paymentMethod !== paymentMethodFilter) return;
      if (companyFilter && companyFilter !== 'all' && transaction.companyId !== companyFilter) return;
      const msg: LiveFeedServerMessage = { type: 'transaction', payload: transaction };
      socket.send(JSON.stringify(msg));
    });

    request.log.info('WebSocket client connected to live feed');

    const heartbeat = setInterval(() => {
      if (socket.readyState === socket.OPEN) {
        const msg: LiveFeedServerMessage = { type: 'heartbeat', payload: { serverTime: new Date().toISOString() } };
        socket.send(JSON.stringify(msg));
      }
    }, 25_000);

    socket.on('message', (raw: Buffer) => {
      try {
        const parsed: LiveFeedClientMessage = JSON.parse(raw.toString());
        if (parsed.type === 'subscribe') {
          paymentMethodFilter = parsed.payload.paymentMethod;
          companyFilter = parsed.payload.companyId;
        }
      } catch {
        // ignore malformed client messages
      }
    });

    socket.on('close', () => {
      unsubscribe();
      clearInterval(heartbeat);
      request.log.info('WebSocket client disconnected');
    });

    socket.on('error', (err: Error) => {
      request.log.error({ err }, 'WebSocket client error');
    });
  });
}
