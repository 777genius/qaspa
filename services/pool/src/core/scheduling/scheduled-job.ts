/**
 * Scheduled Job Base
 *
 * Abstract base class for scheduled background jobs.
 * Provides common start/stop logic and prevents overlapping executions.
 */

import { getErrorMessage } from '../../utils/errors';
import logger from '../../utils/logger';

export interface ILogger {
  debug(message: string): void;
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export abstract class ScheduledJob {
  protected isRunning = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private isExecuting = false;

  /**
   * Job execution interval in milliseconds
   */
  abstract readonly intervalMs: number;

  /**
   * Job name for logging
   */
  abstract readonly jobName: string;

  /**
   * Execute the job logic
   */
  protected abstract execute(): Promise<void>;

  /**
   * Start the scheduled job
   */
  start(): void {
    if (this.isRunning) {
      logger.warn(`${this.jobName}: Already running`);
      return;
    }

    this.isRunning = true;
    logger.info(`${this.jobName}: Started (interval: ${String(this.intervalMs)}ms)`);

    // Execute immediately on start
    void this.runExecution();

    // Schedule periodic execution
    this.timer = setInterval(() => {
      void this.runExecution();
    }, this.intervalMs);
  }

  /**
   * Stop the scheduled job
   */
  stop(): void {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;

    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    logger.info(`${this.jobName}: Stopped`);
  }

  /**
   * Run a single execution with overlap protection
   */
  private async runExecution(): Promise<void> {
    if (this.isExecuting) {
      logger.debug(`${this.jobName}: Skipping (previous execution still running)`);
      return;
    }

    this.isExecuting = true;

    try {
      await this.execute();
    } catch (error) {
      const errMsg = getErrorMessage(error);
      logger.error(`${this.jobName}: Execution failed: ${errMsg}`);
    } finally {
      this.isExecuting = false;
    }
  }

  /**
   * Manually trigger execution (for testing)
   */
  async triggerExecution(): Promise<void> {
    await this.runExecution();
  }

  /**
   * Check if job is currently running
   */
  getIsRunning(): boolean {
    return this.isRunning;
  }
}
