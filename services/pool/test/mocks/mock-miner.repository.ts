/**
 * Mock Miner Repository
 *
 * In-memory implementation for testing.
 */

import type { IMinerRepository } from '../../src/features/miners/domain/repositories';
import { Miner } from '../../src/features/miners/domain/entities';

export class MockMinerRepository implements IMinerRepository {
  private miners: Miner[] = [];

  async findById(minerId: string): Promise<Miner | null> {
    return this.miners.find((m) => m.minerId === minerId) ?? null;
  }

  async findByPayoutAddress(address: string): Promise<Miner | null> {
    return this.miners.find((m) => m.payoutAddress === address) ?? null;
  }

  async findStealthMiners(limit?: number): Promise<Miner[]> {
    const stealth = this.miners.filter((m) => m.isStealth);
    return limit ? stealth.slice(0, limit) : stealth;
  }

  async findWithMinBalance(minBalance: bigint, limit?: number): Promise<Miner[]> {
    const filtered = this.miners.filter((m) => m.balance >= minBalance);
    return limit ? filtered.slice(0, limit) : filtered;
  }

  async findOnline(limit?: number): Promise<Miner[]> {
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const online = this.miners.filter(
      (m) => m.lastShareAt && m.lastShareAt > tenMinutesAgo
    );
    return limit ? online.slice(0, limit) : online;
  }

  async save(miner: Miner): Promise<void> {
    const index = this.miners.findIndex((m) => m.minerId === miner.minerId);
    if (index >= 0) {
      this.miners[index] = miner;
    }
  }

  async insert(miner: Miner): Promise<Miner> {
    this.miners.push(miner);
    return miner;
  }

  async upsert(miner: Miner): Promise<Miner> {
    const index = this.miners.findIndex((m) => m.minerId === miner.minerId);
    if (index >= 0) {
      this.miners[index] = miner;
    } else {
      this.miners.push(miner);
    }
    return miner;
  }

  async count(): Promise<number> {
    return this.miners.length;
  }

  async getTotalBalance(): Promise<bigint> {
    return this.miners.reduce((sum, m) => sum + m.balance, BigInt(0));
  }

  async addReward(minerId: string, amount: bigint): Promise<void> {
    const miner = this.miners.find((m) => m.minerId === minerId);
    if (miner) {
      miner.addReward(amount);
    }
  }

  async deductBalance(minerId: string, amount: bigint): Promise<void> {
    const miner = this.miners.find((m) => m.minerId === minerId);
    if (miner) {
      miner.deductPayout(amount);
    }
  }

  // Test helpers
  clear(): void {
    this.miners = [];
  }

  seed(miners: Miner[]): void {
    this.miners = miners;
  }

  getAll(): Miner[] {
    return [...this.miners];
  }
}
