import { transactionStore } from '../../lib/store.js';
import { transactionEventBus } from '../../lib/eventBus.js';
import { toDto } from '../transactions/service.js';
import { logger } from '../../lib/logger.js';
import { env } from '../../config/env.js';
import { evaluateTransaction } from '../alerts/engine.js';

/**
 * Stands in for a real payment-provider webhook receiver / your company's
 * dashboard data feed. In production this file is deleted and replaced by
 * whatever ingests real settlement events - the important part is that
 * everything downstream (store write -> event bus publish -> WebSocket
 * fanout) is identical either way, so swapping the source is a small,
 * isolated change.
 */
let intervalHandle: NodeJS.Timeout | null = null;

export function startLiveSimulator() {
  if (!env.LIVE_SIMULATOR_ENABLED) {
    logger.info('Live simulator disabled (LIVE_SIMULATOR_ENABLED=false)');
    return;
  }
  if (intervalHandle) return;

  const intervalMs = Math.max(1000 / env.LIVE_SIMULATOR_TPS, 50);

  intervalHandle = setInterval(() => {
    try {
      const txn = transactionStore.addLive();
      transactionEventBus.publishTransaction(toDto(txn));
      evaluateTransaction(txn);
    } catch (err) {
      logger.error({ err }, 'Live simulator failed to emit transaction');
    }
  }, intervalMs);

  logger.info({ tps: env.LIVE_SIMULATOR_TPS }, 'Live transaction simulator started');
}

export function stopLiveSimulator() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
