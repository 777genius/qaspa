/**
 * Prisma Infrastructure Module
 *
 * Centralized exports for all Prisma-related utilities.
 */

// Client
export { prisma, disconnectPrisma, checkDatabaseConnection } from './prisma.client';
export type { PrismaClient } from './prisma.client';

// Base Repository
export { PrismaBaseRepository } from './base.repository';

// Transaction
export { withTransaction, batchTransaction } from './transaction';
export type { TransactionClient, TransactionOptions } from './transaction';

// BigInt Utilities
export {
  toBigInt,
  bigIntToNumber,
  bigIntToString,
  addBigInt,
  subtractBigInt,
  percentOfBigInt,
  distributeBigInt,
  formatBigIntCurrency,
} from './bigint-utils';
