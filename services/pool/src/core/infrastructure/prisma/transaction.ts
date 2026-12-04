/**
 * Prisma Transaction Helper
 *
 * Provides utilities for running database operations in transactions.
 * Ensures atomicity and consistency for multi-step operations.
 */

import { PrismaClient, Prisma } from '@prisma/client';
import { prisma } from './prisma.client';

/**
 * Transaction client type - PrismaClient without connection management methods
 * This is the type passed to transaction callbacks
 */
export type TransactionClient = Omit<
  PrismaClient,
  | '$connect'
  | '$disconnect'
  | '$on'
  | '$transaction'
  | '$use'
  | '$extends'
  | '$executeRaw'
  | '$queryRaw'
  | '$executeRawUnsafe'
  | '$queryRawUnsafe'
>;

/**
 * Transaction options
 */
export interface TransactionOptions {
  /** Maximum time to wait to acquire a transaction slot */
  maxWait?: number;
  /** Maximum time the transaction can run */
  timeout?: number;
  /** Transaction isolation level */
  isolationLevel?: Prisma.TransactionIsolationLevel;
}

/**
 * Run operations in a database transaction
 *
 * @param fn - Function containing transaction operations
 * @param options - Optional transaction configuration
 * @returns Result of the transaction function
 *
 * @example
 * await withTransaction(async (tx) => {
 *   await tx.miner.update({ where: { id: 1 }, data: { balance: { decrement: 100n } } });
 *   await tx.payout.create({ data: { minerId: 'miner1', amount: 100n, status: 'PENDING' } });
 * });
 */
export async function withTransaction<T>(
  fn: (tx: TransactionClient) => Promise<T>,
  options?: TransactionOptions
): Promise<T> {
  return prisma.$transaction(fn, options);
}

/**
 * Run multiple independent operations in a single transaction batch
 * All operations succeed or fail together
 *
 * @param operations - Array of Prisma operation promises
 * @returns Array of results in the same order as input
 *
 * @example
 * const [miner, block] = await batchTransaction([
 *   prisma.miner.create({ data: { minerId: 'miner1' } }),
 *   prisma.block.create({ data: { blockHash: 'hash1', ... } }),
 * ]);
 */
export async function batchTransaction(
  operations: Prisma.PrismaPromise<unknown>[]
): Promise<unknown[]> {
  return prisma.$transaction(operations);
}
