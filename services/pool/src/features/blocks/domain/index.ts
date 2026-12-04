/**
 * Blocks Domain Module
 */

// Entities
export { Block, type BlockProps } from './entities';

// Value Objects
export { BlockStatus, BlockStatusVO } from './value-objects';

// Events
export { BlockConfirmedEvent, BlockOrphanedEvent, BlockRejectedEvent } from './events';

// Repositories
export type { IBlockReader, IBlockWriter, IBlockRepository } from './repositories';

// Services
export {
  BlockConfirmationService,
  type INetworkAdapter,
  type ConfirmationResult,
  type BlockConfirmationConfig,
} from './services';
