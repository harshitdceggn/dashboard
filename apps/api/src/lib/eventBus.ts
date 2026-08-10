import { EventEmitter } from 'node:events';
import type { Transaction } from '@payflow/shared';

/**
 * In-process pub/sub for the live transaction feed. This replaces Redis
 * pub/sub now that the API runs as a single instance with no external
 * infra. If this ever needs to run as multiple replicas behind a load
 * balancer again, swap this module for a Redis (or similar) backed
 * implementation - `modules/live/ws.ts` only depends on the `on`/`emit`
 * shape below, so that's a small, isolated change.
 */
class TransactionEventBus extends EventEmitter {
  publishTransaction(transaction: Transaction) {
    this.emit('transaction', transaction);
  }

  onTransaction(listener: (transaction: Transaction) => void) {
    this.on('transaction', listener);
    return () => this.off('transaction', listener);
  }
}

export const transactionEventBus = new TransactionEventBus();
transactionEventBus.setMaxListeners(1000); // one per connected WebSocket client
