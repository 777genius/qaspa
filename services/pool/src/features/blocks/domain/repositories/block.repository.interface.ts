/**
 * Block Repository Interface
 *
 * Defines persistence operations for Block aggregate.
 * Combines read and write operations through ISP interfaces.
 */

import type { IBlockReader } from './block-reader.interface';
import type { IBlockWriter } from './block-writer.interface';

/**
 * Full repository interface combining read and write operations
 */
export interface IBlockRepository extends IBlockReader, IBlockWriter {}
