/**
 * Blocks Feature Module
 *
 * Block confirmation and tracking functionality.
 */

// Domain
export {
  Block,
  type BlockProps,
  BlockStatus,
  BlockStatusVO,
  BlockConfirmedEvent,
  BlockOrphanedEvent,
  BlockRejectedEvent,
  BlockConfirmationService,
  type IBlockRepository,
  type IBlockReader,
  type IBlockWriter,
  type INetworkAdapter,
  type ConfirmationResult,
  type BlockConfirmationConfig,
} from './domain';

// Infrastructure
export {
  PrismaBlockRepository,
  BlockMapper,
} from './infrastructure';

// Application
export {
  BlockConfirmationJob,
  type BlockConfirmationJobConfig,
  OnBlockConfirmedHandler,
  OnBlockOrphanedHandler,
  OnBlockRejectedHandler,
} from './application';
