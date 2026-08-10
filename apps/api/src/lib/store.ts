import { generateHistoricalBatch, generateTransaction, type GeneratedTransaction } from './transactionGenerator.js';
import { logger } from './logger.js';

/**
 * In-memory transaction store.
 *
 * There is deliberately no database here - this dashboard's data comes
 * from your company's existing dashboard/API, not from a store this
 * service owns. Until that integration is wired up (see the comment at
 * the top of `transactionGenerator.ts`), this holds fake data generated
 * at boot plus whatever the live simulator appends, capped at
 * MAX_STORE_SIZE so a long-running process doesn't grow memory forever.
 *
 * Kept newest-first so "list latest transactions" (the common case) never
 * has to sort. Filtered/aggregated reads still sort/scan in JS - fine at
 * this scale (tens of thousands of rows in memory); if this ever needs to
 * hold millions of rows, that's the signal to go back to a real datastore.
 */
const MAX_STORE_SIZE = 50_000;

class TransactionStore {
  private transactions: GeneratedTransaction[] = [];

  // daysBack reaches 62 days so the "MTD vs LMTD" adoption-rate comparison
  // always has data to compare against (worst case: today is day 31 of the
  // month and last month also had 31 days, so LMTD needs data back to the
  // start of last month - up to 62 days ago). Volume tapers off for the
  // older days (via taper below) purely so total seeded rows stay under
  // MAX_STORE_SIZE - the last 7 days keep full detail for the transaction
  // table/live feed, older days only need to be dense enough for a
  // meaningful daily adoption-rate aggregate.
  seed(daysBack = 62, txnsPerDay = 3000) {
    const historical = generateHistoricalBatch(daysBack, txnsPerDay, { afterDays: 7, txnsPerDay: 300 });
    this.transactions = historical.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    logger.info({ count: this.transactions.length }, 'In-memory transaction store seeded with fake data');
  }

  addLive(): GeneratedTransaction {
    const txn = generateTransaction(new Date());
    this.transactions.unshift(txn);
    if (this.transactions.length > MAX_STORE_SIZE) {
      this.transactions.length = MAX_STORE_SIZE;
    }
    return txn;
  }

  /** Newest-first snapshot. Callers should treat this as read-only. */
  getAll(): readonly GeneratedTransaction[] {
    return this.transactions;
  }
}

export const transactionStore = new TransactionStore();
