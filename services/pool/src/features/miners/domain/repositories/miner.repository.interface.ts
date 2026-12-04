/**
 * Miner Repository Interface
 *
 * Combined read/write interface for miner operations.
 */

import type { IMinerReader } from './miner-reader.interface';
import type { IMinerWriter } from './miner-writer.interface';

export interface IMinerRepository extends IMinerReader, IMinerWriter {}
