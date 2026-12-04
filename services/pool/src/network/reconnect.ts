/**
 * Reconnection utilities
 *
 * Provides exponential backoff reconnection logic
 */

import { getErrorMessage } from '../utils/errors';
import logger from '../utils/logger';

export interface ReconnectOptions {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
}

const DEFAULT_OPTIONS: ReconnectOptions = {
  maxRetries: 10,
  initialDelay: 1000,
  maxDelay: 30000,
  backoffMultiplier: 2,
};

/**
 * Sleep for specified milliseconds
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Execute operation with automatic reconnection on failure
 *
 * @param operation - The operation to execute
 * @param onReconnect - Called before each retry to re-establish connection
 * @param options - Reconnection options
 */
export async function withReconnect<T>(
  operation: () => Promise<T>,
  onReconnect: () => Promise<void>,
  options: Partial<ReconnectOptions> = {}
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let retries = 0;
  let delay = opts.initialDelay;

  for (;;) {
    try {
      return await operation();
    } catch (error) {
      retries++;

      if (retries > opts.maxRetries) {
        const message = getErrorMessage(error);
        logger.error(`Max retries (${String(opts.maxRetries)}) exceeded: ${message}`);
        throw error;
      }

      const message = getErrorMessage(error);
      logger.warn(`Operation failed (attempt ${String(retries)}/${String(opts.maxRetries)}): ${message}`);
      logger.info(`Retrying in ${String(delay)}ms...`);

      await sleep(delay);
      delay = Math.min(delay * opts.backoffMultiplier, opts.maxDelay);

      try {
        await onReconnect();
        logger.info('Reconnection successful');
      } catch (reconnectError) {
        const reconnectMessage = reconnectError instanceof Error ? reconnectError.message : String(reconnectError);
        logger.error(`Reconnection failed: ${reconnectMessage}`);
        // Continue to next retry
      }
    }
  }
}

/**
 * Create a retry wrapper with pre-configured options
 */
export function createRetryWrapper(
  options: Partial<ReconnectOptions> = {}
): <T>(operation: () => Promise<T>, onReconnect: () => Promise<void>) => Promise<T> {
  return <T>(operation: () => Promise<T>, onReconnect: () => Promise<void>) =>
    withReconnect(operation, onReconnect, options);
}
