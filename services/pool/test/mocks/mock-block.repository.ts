/**
 * Mock Block Repository
 *
 * In-memory implementation for testing.
 */

import type {
  IBlockRepository,
  BlockStatus,
} from '../../src/features/blocks/domain/repositories';
import { Block } from '../../src/features/blocks/domain/entities';

export class MockBlockRepository implements IBlockRepository {
  private blocks: Block[] = [];
  private idCounter = 1;

  async findById(id: number): Promise<Block | null> {
    return this.blocks.find((b) => b.id === id) ?? null;
  }

  async findByHash(hash: string): Promise<Block | null> {
    return this.blocks.find((b) => b.blockHash === hash) ?? null;
  }

  async findPending(limit?: number): Promise<Block[]> {
    const pending = this.blocks.filter((b) => b.getStatus() === 'PENDING');
    return limit ? pending.slice(0, limit) : pending;
  }

  async findByStatus(status: BlockStatus, limit?: number): Promise<Block[]> {
    const filtered = this.blocks.filter((b) => b.getStatus() === status);
    return limit ? filtered.slice(0, limit) : filtered;
  }

  async save(block: Block): Promise<void> {
    const index = this.blocks.findIndex((b) => b.id === block.id);
    if (index >= 0) {
      this.blocks[index] = block;
    }
  }

  async insert(block: Block): Promise<Block> {
    const newBlock = new Block({
      ...block,
      id: this.idCounter++,
    });
    this.blocks.push(newBlock);
    return newBlock;
  }

  async countByStatus(status: BlockStatus): Promise<number> {
    return this.blocks.filter((b) => b.getStatus() === status).length;
  }

  async getStats(): Promise<{
    total: number;
    pending: number;
    confirmed: number;
    orphaned: number;
    rejected: number;
  }> {
    return {
      total: this.blocks.length,
      pending: this.blocks.filter((b) => b.getStatus() === 'PENDING').length,
      confirmed: this.blocks.filter((b) => b.getStatus() === 'CONFIRMED').length,
      orphaned: this.blocks.filter((b) => b.getStatus() === 'ORPHANED').length,
      rejected: this.blocks.filter((b) => b.getStatus() === 'REJECTED').length,
    };
  }

  // Test helpers
  clear(): void {
    this.blocks = [];
    this.idCounter = 1;
  }

  seed(blocks: Block[]): void {
    this.blocks = blocks;
  }

  getAll(): Block[] {
    return [...this.blocks];
  }
}
