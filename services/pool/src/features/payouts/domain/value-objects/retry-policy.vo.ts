/**
 * Retry Policy Value Object
 *
 * Encapsulates retry logic with exponential backoff.
 */

export interface RetryPolicyConfig {
  /**
   * Maximum number of retry attempts
   */
  maxRetries: number;

  /**
   * Base delay in milliseconds (doubles with each retry)
   */
  baseDelayMs: number;

  /**
   * Maximum delay in milliseconds
   */
  maxDelayMs: number;
}

const DEFAULT_CONFIG: RetryPolicyConfig = {
  maxRetries: 5,
  baseDelayMs: 60_000, // 1 minute
  maxDelayMs: 3_600_000, // 1 hour
};

export class RetryPolicy {
  private readonly maxRetries: number;
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;

  constructor(config?: Partial<RetryPolicyConfig>) {
    const merged = { ...DEFAULT_CONFIG, ...config };
    this.maxRetries = merged.maxRetries;
    this.baseDelayMs = merged.baseDelayMs;
    this.maxDelayMs = merged.maxDelayMs;
  }

  /**
   * Calculate delay before next retry using exponential backoff
   */
  calculateDelay(retryCount: number): number {
    const delay = this.baseDelayMs * Math.pow(2, retryCount);
    return Math.min(delay, this.maxDelayMs);
  }

  /**
   * Check if more retries are allowed
   */
  canRetry(retryCount: number): boolean {
    return retryCount < this.maxRetries;
  }

  /**
   * Check if retry should happen now based on last update time
   */
  shouldRetryNow(retryCount: number, lastUpdatedAt: Date): boolean {
    if (!this.canRetry(retryCount)) {
      return false;
    }

    const delay = this.calculateDelay(retryCount);
    const nextRetryTime = lastUpdatedAt.getTime() + delay;
    return Date.now() >= nextRetryTime;
  }

  getMaxRetries(): number {
    return this.maxRetries;
  }

  getBaseDelayMs(): number {
    return this.baseDelayMs;
  }

  getMaxDelayMs(): number {
    return this.maxDelayMs;
  }
}

/**
 * Permanent error patterns - errors that should not be retried.
 */
const PERMANENT_ERROR_PATTERNS = [
  'invalid address',
  'invalid stealth keys',
  'insufficient funds',
  'malformed transaction',
  'dust output',
];

/**
 * Check if error message indicates a permanent failure
 */
export function isPermanentError(errorMessage: string | null): boolean {
  if (!errorMessage) {
    return false;
  }

  const lowerError = errorMessage.toLowerCase();
  return PERMANENT_ERROR_PATTERNS.some((e) => lowerError.includes(e));
}
