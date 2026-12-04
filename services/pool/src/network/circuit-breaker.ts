/**
 * Circuit Breaker
 *
 * Protects against cascading failures when RPC becomes unavailable.
 * States: CLOSED (normal) -> OPEN (failing) -> HALF_OPEN (testing recovery)
 *
 * Integrates with existing reconnect logic in QaspaNetworkAdapter,
 * does not replace it.
 */

import logger from '../utils/logger';

// =============================================================================
// TYPES
// =============================================================================

export type CircuitState = 'closed' | 'open' | 'half-open';

export interface CircuitBreakerConfig {
  /** Failures before opening circuit */
  failureThreshold: number;
  /** Time before attempting recovery (ms) */
  resetTimeoutMs: number;
  /** Successful calls in half-open before closing */
  halfOpenMaxCalls: number;
  /** Name for logging */
  name: string;
}

export interface CircuitBreakerStats {
  state: CircuitState;
  failures: number;
  successes: number;
  lastFailureTime: number;
  totalFailures: number;
  totalSuccesses: number;
}

// =============================================================================
// DEFAULT CONFIG
// =============================================================================

const DEFAULT_CONFIG: CircuitBreakerConfig = {
  failureThreshold: 5,
  resetTimeoutMs: 30000,
  halfOpenMaxCalls: 3,
  name: 'circuit-breaker',
};

// =============================================================================
// CIRCUIT BREAKER
// =============================================================================

export class CircuitBreaker {
  private failures = 0;
  private successes = 0;
  private state: CircuitState = 'closed';
  private lastFailureTime = 0;
  private totalFailures = 0;
  private totalSuccesses = 0;
  private readonly config: CircuitBreakerConfig;

  constructor(config?: Partial<CircuitBreakerConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Execute function with circuit breaker protection
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    // Check if circuit should transition from open to half-open
    if (this.state === 'open') {
      if (Date.now() - this.lastFailureTime >= this.config.resetTimeoutMs) {
        this.transitionTo('half-open');
      } else {
        throw new CircuitBreakerOpenError(
          `Circuit breaker ${this.config.name} is OPEN - requests blocked`,
          this.config.name
        );
      }
    }

    // In half-open state, limit concurrent calls
    if (this.state === 'half-open' && this.successes >= this.config.halfOpenMaxCalls) {
      throw new CircuitBreakerOpenError(
        `Circuit breaker ${this.config.name} is HALF_OPEN - waiting for recovery test`,
        this.config.name
      );
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  /**
   * Check if request can proceed (without executing)
   */
  canExecute(): boolean {
    if (this.state === 'closed') {
      return true;
    }

    if (this.state === 'open') {
      if (Date.now() - this.lastFailureTime >= this.config.resetTimeoutMs) {
        return true; // Will transition to half-open
      }
      return false;
    }

    // Half-open: allow limited calls
    return this.successes < this.config.halfOpenMaxCalls;
  }

  private onSuccess(): void {
    this.totalSuccesses++;

    if (this.state === 'half-open') {
      this.successes++;
      if (this.successes >= this.config.halfOpenMaxCalls) {
        this.transitionTo('closed');
      }
    } else {
      // Reset failure count on success in closed state
      this.failures = 0;
    }
  }

  private onFailure(): void {
    this.failures++;
    this.totalFailures++;
    this.lastFailureTime = Date.now();

    if (this.state === 'half-open') {
      // Any failure in half-open reopens the circuit
      this.transitionTo('open');
    } else if (this.failures >= this.config.failureThreshold) {
      this.transitionTo('open');
    }
  }

  private transitionTo(newState: CircuitState): void {
    const oldState = this.state;
    this.state = newState;

    if (newState === 'closed') {
      this.failures = 0;
      this.successes = 0;
      logger.info(`Circuit breaker ${this.config.name}: ${oldState} -> CLOSED (recovered)`);
    } else if (newState === 'open') {
      this.successes = 0;
      logger.warn(`Circuit breaker ${this.config.name}: ${oldState} -> OPEN (${String(this.failures)} failures)`);
    } else {
      // half-open
      this.successes = 0;
      logger.info(`Circuit breaker ${this.config.name}: ${oldState} -> HALF_OPEN (testing recovery)`);
    }
  }

  // ===========================================================================
  // GETTERS
  // ===========================================================================

  getState(): CircuitState {
    return this.state;
  }

  getFailures(): number {
    return this.failures;
  }

  getStats(): CircuitBreakerStats {
    return {
      state: this.state,
      failures: this.failures,
      successes: this.successes,
      lastFailureTime: this.lastFailureTime,
      totalFailures: this.totalFailures,
      totalSuccesses: this.totalSuccesses,
    };
  }

  /**
   * Manually reset the circuit breaker
   */
  reset(): void {
    this.transitionTo('closed');
    this.totalFailures = 0;
    this.totalSuccesses = 0;
    logger.info(`Circuit breaker ${this.config.name}: manually reset`);
  }

  /**
   * Force open the circuit (for testing/maintenance)
   */
  forceOpen(): void {
    this.transitionTo('open');
    logger.warn(`Circuit breaker ${this.config.name}: force opened`);
  }
}

// =============================================================================
// ERROR
// =============================================================================

export class CircuitBreakerOpenError extends Error {
  readonly circuitName: string;

  constructor(message: string, circuitName: string) {
    super(message);
    this.name = 'CircuitBreakerOpenError';
    this.circuitName = circuitName;
  }
}
