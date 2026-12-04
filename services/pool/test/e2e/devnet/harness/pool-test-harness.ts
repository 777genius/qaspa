/**
 * Pool Test Harness (Prisma)
 *
 * Creates real Jobs and Services with mock Network for E2E integration testing.
 * Tests the actual component interaction flow without real kaspad.
 */

import { MockNetworkAdapter, MockEventCollector } from '../../../mocks';
import { DomainEventEmitter } from '../../../../src/core/events/event-emitter';
import {
  BlockConfirmationService,
  type ConfirmationResult,
  type INetworkAdapter,
} from '../../../../src/features/blocks/domain/services/block-confirmation.service';
import { BlockConfirmationJob } from '../../../../src/features/blocks/application/block-confirmation.job';
import { PrismaBlockRepository } from '../../../../src/features/blocks/infrastructure/repositories/prisma-block.repository';
import { PrismaShareRepository } from '../../../../src/features/rewards/infrastructure/repositories/prisma-share.repository';
import { PrismaRewardRepository } from '../../../../src/features/rewards/infrastructure/repositories/prisma-reward.repository';
import { RewardService } from '../../../../src/features/rewards/application/reward.service';
import { createStrategyFactory } from '../../../../src/features/rewards/strategies/strategy.factory';
import { OnBlockConfirmedRewardHandler } from '../../../../src/features/rewards/application/handlers/on-block-confirmed.handler';
import type { RewardsConfig } from '../../../../src/config/schema';
import type { E2EDatabase } from '../setup';

// =============================================================================
// HARNESS CONFIG
// =============================================================================

export interface HarnessConfig {
  confirmationsRequired?: number;
  batchSize?: number;
  poolFeePercent?: number;
  pplnsWindowSize?: number;
  minSharesForPplns?: number;
}

const DEFAULT_HARNESS_CONFIG: Required<HarnessConfig> = {
  confirmationsRequired: 10,
  batchSize: 50,
  poolFeePercent: 1,
  pplnsWindowSize: 1000,
  minSharesForPplns: 10,
};

// =============================================================================
// POOL TEST HARNESS
// =============================================================================

export interface BlockFoundResult {
  id: number;
  blockHash: string;
  daaScore: bigint;
  minerId: string;
  rewardAmount: bigint;
}

export class PoolTestHarness {
  // Public for test assertions
  readonly network: MockNetworkAdapter;
  readonly eventEmitter: DomainEventEmitter;
  readonly eventCollector: MockEventCollector;
  readonly blockConfirmationService: BlockConfirmationService;
  readonly rewardService: RewardService;
  readonly blockConfirmationJob: BlockConfirmationJob;

  private readonly db: E2EDatabase;
  readonly config: Required<HarnessConfig>;
  private blockCounter = 0;

  private constructor(
    db: E2EDatabase,
    network: MockNetworkAdapter,
    eventEmitter: DomainEventEmitter,
    eventCollector: MockEventCollector,
    blockConfirmationService: BlockConfirmationService,
    rewardService: RewardService,
    blockConfirmationJob: BlockConfirmationJob,
    config: Required<HarnessConfig>
  ) {
    this.db = db;
    this.network = network;
    this.eventEmitter = eventEmitter;
    this.eventCollector = eventCollector;
    this.blockConfirmationService = blockConfirmationService;
    this.rewardService = rewardService;
    this.blockConfirmationJob = blockConfirmationJob;
    this.config = config;
  }

  /**
   * Create a new harness instance
   */
  static async create(
    db: E2EDatabase,
    config?: HarnessConfig
  ): Promise<PoolTestHarness> {
    const finalConfig = { ...DEFAULT_HARNESS_CONFIG, ...config };

    // Create mock network
    const network = new MockNetworkAdapter();

    // Create event system with collector
    const eventEmitter = new DomainEventEmitter();
    const eventCollector = new MockEventCollector();

    // Subscribe collector to all events
    eventEmitter.on('block.confirmed', eventCollector.createHandler());
    eventEmitter.on('block.orphaned', eventCollector.createHandler());
    eventEmitter.on('block.rejected', eventCollector.createHandler());
    eventEmitter.on('reward.distributed', eventCollector.createHandler());

    // Create Prisma repositories
    const blockRepository = new PrismaBlockRepository();
    const shareRepository = new PrismaShareRepository();
    const rewardRepository = new PrismaRewardRepository();

    // Create block confirmation service
    const blockConfirmationService = new BlockConfirmationService(
      blockRepository,
      network as INetworkAdapter,
      eventEmitter,
      {
        confirmationsRequired: finalConfig.confirmationsRequired,
        batchSize: finalConfig.batchSize,
      }
    );

    // Create reward service
    const rewardsConfig: RewardsConfig = {
      strategy: 'PPLNS',
      poolFeePercent: finalConfig.poolFeePercent,
      pplnsWindowSize: finalConfig.pplnsWindowSize,
      minSharesForPplns: finalConfig.minSharesForPplns,
    };
    const strategyFactory = createStrategyFactory(rewardsConfig, shareRepository);
    const rewardService = new RewardService(
      strategyFactory,
      shareRepository,
      rewardRepository,
      eventEmitter,
      rewardsConfig
    );

    // Register reward handler
    const rewardHandler = new OnBlockConfirmedRewardHandler(rewardService);
    eventEmitter.on('block.confirmed', rewardHandler);

    // Create job (without starting)
    const blockConfirmationJob = new BlockConfirmationJob(
      blockConfirmationService,
      { intervalMs: 5000 }
    );

    return new PoolTestHarness(
      db,
      network,
      eventEmitter,
      eventCollector,
      blockConfirmationService,
      rewardService,
      blockConfirmationJob,
      finalConfig
    );
  }

  // ===========================================================================
  // TEST HELPERS
  // ===========================================================================

  /**
   * Trigger block confirmation job manually
   */
  async triggerBlockConfirmation(): Promise<ConfirmationResult> {
    return this.blockConfirmationService.confirmMatureBlocks();
  }

  /**
   * Simulate a block being found (inserts PENDING block into DB)
   */
  async simulateBlockFound(
    minerId: string,
    rewardAmount: bigint,
    options?: {
      feeAmount?: bigint;
      workerName?: string;
      daaScore?: bigint;
    }
  ): Promise<BlockFoundResult> {
    this.blockCounter++;
    const blockHash = `test_block_${Date.now()}_${this.blockCounter}`;
    const daaScore = options?.daaScore ?? this.network.getCurrentDaaScore();
    const feeAmount = options?.feeAmount ?? rewardAmount / 100n; // 1% fee

    // Insert block using E2EDatabase
    const blockRecord = await this.db.insertBlock({
      blockHash,
      daaScore,
      minerId,
      workerName: options?.workerName ?? 'test-worker',
      rewardAmount,
      feeAmount,
    });

    return {
      id: blockRecord.id,
      blockHash,
      daaScore,
      minerId,
      rewardAmount,
    };
  }

  /**
   * Advance mock network DAA score
   */
  async advanceDaaScore(delta: bigint): Promise<void> {
    this.network.advanceDaaScore(delta);
  }

  /**
   * Get current mock DAA score
   */
  getCurrentDaaScore(): bigint {
    return this.network.getCurrentDaaScore();
  }

  /**
   * Clear event collector
   */
  clearEvents(): void {
    this.eventCollector.clear();
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    this.blockConfirmationJob.stop();
    this.eventCollector.clear();
    this.network.reset();
  }
}
