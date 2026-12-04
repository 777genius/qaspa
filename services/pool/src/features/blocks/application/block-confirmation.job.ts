/**
 * Block Confirmation Job
 *
 * Scheduled job that periodically checks pending blocks
 * and confirms/orphans them based on network state.
 */

import { ScheduledJob } from '../../../core';
import type { BlockConfirmationService, ConfirmationResult } from '../domain';
import logger from '../../../utils/logger';

export interface BlockConfirmationJobConfig {
  /**
   * Job execution interval in milliseconds
   * Default: 30 seconds
   */
  intervalMs: number;
}

const DEFAULT_CONFIG: BlockConfirmationJobConfig = {
  intervalMs: 30_000,
};

export class BlockConfirmationJob extends ScheduledJob {
  readonly jobName = 'BlockConfirmationJob';
  readonly intervalMs: number;

  private lastResult: ConfirmationResult | null = null;

  constructor(
    private readonly confirmationService: BlockConfirmationService,
    config?: Partial<BlockConfirmationJobConfig>
  ) {
    super();
    const mergedConfig = { ...DEFAULT_CONFIG, ...config };
    this.intervalMs = mergedConfig.intervalMs;
  }

  /**
   * Execute confirmation check
   */
  protected async execute(): Promise<void> {
    logger.debug('Running block confirmation check');

    const result = await this.confirmationService.confirmMatureBlocks();
    this.lastResult = result;

    // Log only if there were changes
    if (result.confirmed > 0 || result.orphaned > 0) {
      logger.info(
        `Block confirmation: ${String(result.confirmed)} confirmed, ${String(result.orphaned)} orphaned, ${String(result.updated)} updated`
      );
    }

    if (result.errors > 0) {
      logger.warn(`Block confirmation had ${String(result.errors)} errors`);
    }
  }

  /**
   * Get last execution result
   */
  getLastResult(): ConfirmationResult | null {
    return this.lastResult;
  }
}
