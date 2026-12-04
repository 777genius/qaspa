/**
 * Instance Identity
 *
 * Provides unique identifiers for multi-instance deployments.
 * Each instance gets a unique ID used for:
 * - Globally unique connection IDs
 * - Extranonce1 collision prevention
 * - Distributed lock ownership
 */

import { randomBytes } from 'crypto';
import logger from './utils/logger';

// =============================================================================
// STATE
// =============================================================================

let instanceId: string | null = null;
let connectionCounter = 0;
let extranonce1Counter = 0;

// =============================================================================
// INITIALIZATION
// =============================================================================

/**
 * Initialize instance identity
 * Priority: configId > INSTANCE_ID env var > random
 */
export function initInstanceId(configId?: string): string {
  if (instanceId !== null) {
    logger.debug(`Instance ID already initialized: ${instanceId}`);
    return instanceId;
  }

  instanceId = configId ?? process.env.INSTANCE_ID ?? randomBytes(1).toString('hex');
  logger.info(`Instance ID initialized: ${instanceId}`);
  return instanceId;
}

/**
 * Get current instance ID
 * Throws if not initialized
 */
export function getInstanceId(): string {
  if (instanceId === null) {
    throw new Error('Instance ID not initialized. Call initInstanceId() first.');
  }
  return instanceId;
}

/**
 * Check if instance ID is initialized
 */
export function isInstanceIdInitialized(): boolean {
  return instanceId !== null;
}

// =============================================================================
// CONNECTION ID
// =============================================================================

/**
 * Generate globally unique connection ID
 * Format: {instanceId}:conn_{counter}
 *
 * This ensures no collision between instances even with same counter values
 */
export function generateConnectionId(): string {
  if (instanceId === null) {
    throw new Error('Instance ID not initialized. Call initInstanceId() first.');
  }
  connectionCounter++;
  return `${instanceId}:conn_${String(connectionCounter)}`;
}

// =============================================================================
// EXTRANONCE1
// =============================================================================

/**
 * Generate instance-prefixed extranonce1
 * Format: {instanceId}{localCounter} = 8 hex chars (4 bytes)
 *
 * Instance ID: 2 hex chars (00-ff) = 256 instances
 * Counter: 6 hex chars (000000-ffffff) = 16M connections per instance
 *
 * This prevents extranonce1 collisions between instances.
 * Total extranonce1 space: 256 * 16M = 4B unique values
 */
export function generateExtranonce1(): string {
  if (instanceId === null) {
    throw new Error('Instance ID not initialized. Call initInstanceId() first.');
  }
  // Wrap at 16M (0xFFFFFF) to fit in 6 hex chars
  extranonce1Counter = (extranonce1Counter + 1) % 0xFFFFFF;
  const counterHex = extranonce1Counter.toString(16).padStart(6, '0');
  return `${instanceId}${counterHex}`;
}

// =============================================================================
// RESET (for testing)
// =============================================================================

/**
 * Reset instance identity (for testing only)
 */
export function resetInstanceId(): void {
  instanceId = null;
  connectionCounter = 0;
  extranonce1Counter = 0;
}
