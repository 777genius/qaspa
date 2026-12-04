/**
 * Block Template Manager
 *
 * Manages block templates from the Qaspa node.
 * CRITICAL: Validates mass field for Crescendo compatibility.
 */

import { Mutex } from 'async-mutex';
import type { NetworkAdapter, BlockTemplate } from '../network/types';
import type { Config } from '../config/schema';
import { getErrorMessage } from '../utils/errors';
import logger from '../utils/logger';

export class TemplateManager {
  private currentTemplate: BlockTemplate | null = null;
  private readonly templateMutex = new Mutex();
  private readonly subscribers: Set<(template: BlockTemplate) => void> = new Set();
  private unsubscribeFromNode: (() => void) | null = null;

  constructor(
    private readonly network: NetworkAdapter,
    private readonly config: Config
  ) {}

  /**
   * Start fetching templates
   */
  async start(): Promise<void> {
    // Subscribe to new block templates from node
    this.unsubscribeFromNode = this.network.subscribeBlockTemplates((template) => {
      void this.handleNewTemplate(template);
    });

    // Fetch initial template
    await this.refreshTemplate();

    logger.info('TemplateManager started');
  }

  /**
   * Stop template manager
   */
  stop(): void {
    if (this.unsubscribeFromNode) {
      this.unsubscribeFromNode();
      this.unsubscribeFromNode = null;
    }
    this.subscribers.clear();
    logger.info('TemplateManager stopped');
  }

  /**
   * Get current template
   */
  getCurrentTemplate(): BlockTemplate | null {
    return this.currentTemplate;
  }

  /**
   * Force refresh template
   */
  async refreshTemplate(): Promise<BlockTemplate> {
    const release = await this.templateMutex.acquire();

    try {
      const template = await this.network.getBlockTemplate(
        this.config.pool.address,
        this.config.pool.extraData
      );

      // Validate template
      this.validateTemplate(template);

      this.currentTemplate = template;

      // Notify subscribers about the new template
      for (const subscriber of this.subscribers) {
        try {
          subscriber(template);
        } catch (error) {
          const message = getErrorMessage(error);
          logger.error(`Template subscriber error: ${message}`);
        }
      }

      return template;
    } finally {
      release();
    }
  }

  /**
   * Subscribe to template updates
   */
  subscribe(callback: (template: BlockTemplate) => void): () => void {
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  /**
   * Handle new template from node
   */
  private async handleNewTemplate(template: BlockTemplate): Promise<void> {
    const release = await this.templateMutex.acquire();

    try {
      this.validateTemplate(template);
      this.currentTemplate = template;

      // Notify subscribers
      for (const subscriber of this.subscribers) {
        try {
          subscriber(template);
        } catch (error) {
          const message = getErrorMessage(error);
          logger.error(`Template subscriber error: ${message}`);
        }
      }

      logger.debug(
        `New block template received (daaScore: ${template.block.header.daaScore.toString()}, txCount: ${String(template.block.transactions.length)})`
      );
    } finally {
      release();
    }
  }

  /**
   * Validate template - CRITICAL for Crescendo!
   */
  private validateTemplate(template: BlockTemplate): void {
    // Check if synced
    if (!template.isSynced) {
      logger.warn('Node is not synced, template may be stale');
    }

    // CRITICAL: Verify all transactions have mass
    for (let i = 0; i < template.block.transactions.length; i++) {
      const tx = template.block.transactions[i];

      if (typeof tx.mass !== 'bigint') {
        throw new Error(
          `Transaction ${String(i)} missing mass field - CRITICAL for Crescendo!`
        );
      }

      if (tx.mass === 0n && i > 0) {
        // Coinbase (index 0) can have mass 0, others should not
        logger.warn(
          `Non-coinbase transaction ${String(i)} has zero mass - may be rejected after Crescendo`
        );
      }
    }

    // Validate header
    if (template.block.header.parentsByLevel.length === 0) {
      throw new Error('Block template has no parents');
    }
  }
}
