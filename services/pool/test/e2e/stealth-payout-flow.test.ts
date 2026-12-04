/**
 * Stealth Payout Flow E2E Tests
 *
 * Tests the complete payout flow from miner registration to payment confirmation.
 * Uses mocks for database operations.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  createStealthOutput,
  buildStealthScript,
  verifyStealthPayment,
  deriveSharedSecret,
  deriveSpendingKey,
  getPublicKey,
  parseEphemeralFromScript,
  STEALTH_SCRIPT_VERSION,
  type StealthAddress,
  type EphemeralOutput,
} from '../../src/stealth';
import { generateTestStealthAddress, bytesToHex } from '../helpers/stealth-crypto';

/**
 * Mock stealth miner record
 */
interface MockStealthMiner {
  address: string;
  scanPubkey: Uint8Array;
  spendPubkey: Uint8Array;
  balance: bigint;
  createdAt: Date;
}

/**
 * Mock stealth payout record
 */
interface MockStealthPayout {
  id: string;
  minerAddress: string;
  amount: bigint;
  ephemeralPubkey: Uint8Array;
  viewTag: number;
  destinationPubkey: Uint8Array;
  scriptHex: string;
  status: 'PENDING' | 'BROADCASTING' | 'CONFIRMED' | 'FAILED';
  txId?: string;
  createdAt: Date;
  confirmedAt?: Date;
}

/**
 * In-memory mock database
 */
class MockStealthDatabase {
  private miners = new Map<string, MockStealthMiner>();
  private payouts = new Map<string, MockStealthPayout>();
  private payoutCounter = 0;

  // Miner operations
  async upsertMiner(
    address: string,
    scanPubkey: Uint8Array,
    spendPubkey: Uint8Array
  ): Promise<MockStealthMiner> {
    const existing = this.miners.get(address);
    if (existing) {
      existing.scanPubkey = scanPubkey;
      existing.spendPubkey = spendPubkey;
      return existing;
    }

    const miner: MockStealthMiner = {
      address,
      scanPubkey,
      spendPubkey,
      balance: BigInt(0),
      createdAt: new Date(),
    };
    this.miners.set(address, miner);
    return miner;
  }

  async getMiner(address: string): Promise<MockStealthMiner | null> {
    return this.miners.get(address) || null;
  }

  async updateBalance(address: string, amount: bigint): Promise<void> {
    const miner = this.miners.get(address);
    if (!miner) throw new Error('Miner not found');
    miner.balance += amount;
  }

  async getMinersWithBalance(minBalance: bigint): Promise<MockStealthMiner[]> {
    return Array.from(this.miners.values()).filter(
      (m) => m.balance >= minBalance
    );
  }

  // Payout operations
  async createPayout(
    minerAddress: string,
    amount: bigint,
    ephemeral: EphemeralOutput,
    scriptHex: string
  ): Promise<MockStealthPayout> {
    const payout: MockStealthPayout = {
      id: `payout_${++this.payoutCounter}`,
      minerAddress,
      amount,
      ephemeralPubkey: ephemeral.ephemeralPubkey,
      viewTag: ephemeral.viewTag,
      destinationPubkey: ephemeral.destinationPubkey,
      scriptHex,
      status: 'PENDING',
      createdAt: new Date(),
    };
    this.payouts.set(payout.id, payout);
    return payout;
  }

  async getPayout(id: string): Promise<MockStealthPayout | null> {
    return this.payouts.get(id) || null;
  }

  async getPendingPayouts(): Promise<MockStealthPayout[]> {
    return Array.from(this.payouts.values()).filter(
      (p) => p.status === 'PENDING'
    );
  }

  async markBroadcasting(id: string, txId: string): Promise<void> {
    const payout = this.payouts.get(id);
    if (!payout) throw new Error('Payout not found');
    payout.status = 'BROADCASTING';
    payout.txId = txId;
  }

  async confirmPayout(id: string): Promise<void> {
    const payout = this.payouts.get(id);
    if (!payout) throw new Error('Payout not found');

    // Deduct from miner balance
    const miner = this.miners.get(payout.minerAddress);
    if (miner) {
      miner.balance -= payout.amount;
    }

    payout.status = 'CONFIRMED';
    payout.confirmedAt = new Date();
  }

  async failPayout(id: string): Promise<void> {
    const payout = this.payouts.get(id);
    if (!payout) throw new Error('Payout not found');
    payout.status = 'FAILED';
  }

  // Reset for testing
  reset(): void {
    this.miners.clear();
    this.payouts.clear();
    this.payoutCounter = 0;
  }
}

describe('Stealth Payout Flow', () => {
  let db: MockStealthDatabase;

  beforeEach(() => {
    db = new MockStealthDatabase();
  });

  describe('Miner Registration', () => {
    it('should register new stealth miner', async () => {
      const { address, addressString } = generateTestStealthAddress('mainnet');

      const miner = await db.upsertMiner(
        addressString,
        address.scanPubkey,
        address.spendPubkey
      );

      expect(miner.address).toBe(addressString);
      expect(bytesToHex(miner.scanPubkey)).toBe(bytesToHex(address.scanPubkey));
      expect(bytesToHex(miner.spendPubkey)).toBe(bytesToHex(address.spendPubkey));
      expect(miner.balance).toBe(BigInt(0));
    });

    it('should update existing miner on re-registration', async () => {
      const { address: address1, addressString } = generateTestStealthAddress('mainnet');
      const { address: address2 } = generateTestStealthAddress('mainnet');

      // Initial registration
      await db.upsertMiner(addressString, address1.scanPubkey, address1.spendPubkey);

      // Update with new keys (same address string)
      await db.upsertMiner(addressString, address2.scanPubkey, address2.spendPubkey);

      const miner = await db.getMiner(addressString);
      expect(miner).not.toBeNull();
      expect(bytesToHex(miner!.spendPubkey)).toBe(bytesToHex(address2.spendPubkey));
    });

    it('should retrieve miner by address', async () => {
      const { address, addressString } = generateTestStealthAddress('mainnet');

      await db.upsertMiner(addressString, address.scanPubkey, address.spendPubkey);

      const retrieved = await db.getMiner(addressString);

      expect(retrieved).not.toBeNull();
      expect(retrieved!.address).toBe(addressString);
    });

    it('should return null for non-existent miner', async () => {
      const retrieved = await db.getMiner('nonexistent');
      expect(retrieved).toBeNull();
    });
  });

  describe('Balance Updates', () => {
    it('should update miner balance correctly', async () => {
      const { address, addressString } = generateTestStealthAddress('mainnet');

      await db.upsertMiner(addressString, address.scanPubkey, address.spendPubkey);

      // Add balance
      await db.updateBalance(addressString, BigInt('100000000')); // 1 QAS
      await db.updateBalance(addressString, BigInt('50000000')); // 0.5 QAS

      const miner = await db.getMiner(addressString);
      expect(miner!.balance).toBe(BigInt('150000000'));
    });

    it('should handle bigint amounts correctly', async () => {
      const { address, addressString } = generateTestStealthAddress('mainnet');

      await db.upsertMiner(addressString, address.scanPubkey, address.spendPubkey);

      // Large amount
      const largeAmount = BigInt('1000000000000000'); // 10M QAS in sompi
      await db.updateBalance(addressString, largeAmount);

      const miner = await db.getMiner(addressString);
      expect(miner!.balance).toBe(largeAmount);
    });

    it('should find miners with sufficient balance', async () => {
      // Register multiple miners
      const miners = Array.from({ length: 5 }, () => generateTestStealthAddress('mainnet'));

      for (let i = 0; i < miners.length; i++) {
        const { address, addressString } = miners[i];
        await db.upsertMiner(addressString, address.scanPubkey, address.spendPubkey);
        await db.updateBalance(addressString, BigInt((i + 1) * 100000000)); // 1, 2, 3, 4, 5 QAS
      }

      // Find miners with at least 3 QAS
      const eligible = await db.getMinersWithBalance(BigInt('300000000'));

      expect(eligible).toHaveLength(3); // 3, 4, 5 QAS
    });
  });

  describe('Payout Creation', () => {
    it('should create payout with ephemeral data', async () => {
      const { address, addressString, scanPrivkey, spendPrivkey } =
        generateTestStealthAddress('mainnet');

      await db.upsertMiner(addressString, address.scanPubkey, address.spendPubkey);
      await db.updateBalance(addressString, BigInt('100000000'));

      // Create stealth output
      const amount = BigInt('50000000');
      const stealthOutput = createStealthOutput(address, amount);

      // Store payout
      const payout = await db.createPayout(
        addressString,
        amount,
        stealthOutput.ephemeral,
        stealthOutput.scriptPublicKey.script
      );

      expect(payout.status).toBe('PENDING');
      expect(payout.amount).toBe(amount);
      expect(payout.viewTag).toBe(stealthOutput.ephemeral.viewTag);
      expect(bytesToHex(payout.ephemeralPubkey)).toBe(
        bytesToHex(stealthOutput.ephemeral.ephemeralPubkey)
      );
    });

    it('should allow recipient to verify stored payout', async () => {
      const { address, addressString, scanPrivkey } = generateTestStealthAddress('mainnet');

      await db.upsertMiner(addressString, address.scanPubkey, address.spendPubkey);

      // Create payout
      const stealthOutput = createStealthOutput(address, BigInt('100000000'));
      const payout = await db.createPayout(
        addressString,
        BigInt('100000000'),
        stealthOutput.ephemeral,
        stealthOutput.scriptPublicKey.script
      );

      // Recipient verifies
      const result = verifyStealthPayment(
        {
          ephemeralPubkey: payout.ephemeralPubkey,
          viewTag: payout.viewTag,
          destinationPubkey: payout.destinationPubkey,
        },
        scanPrivkey,
        address.spendPubkey
      );

      expect(result.isForMe).toBe(true);
    });

    it('should store script that can be parsed back', async () => {
      const { address, addressString } = generateTestStealthAddress('mainnet');

      await db.upsertMiner(addressString, address.scanPubkey, address.spendPubkey);

      const stealthOutput = createStealthOutput(address, BigInt('100000000'));
      const payout = await db.createPayout(
        addressString,
        BigInt('100000000'),
        stealthOutput.ephemeral,
        stealthOutput.scriptPublicKey.script
      );

      // Parse script back
      const parsed = parseEphemeralFromScript(payout.scriptHex);

      expect(parsed).not.toBeNull();
      expect(bytesToHex(parsed!.ephemeralPubkey)).toBe(bytesToHex(payout.ephemeralPubkey));
      expect(parsed!.viewTag).toBe(payout.viewTag);
      expect(bytesToHex(parsed!.destinationPubkey)).toBe(bytesToHex(payout.destinationPubkey));
    });
  });

  describe('Payout Lifecycle', () => {
    it('should transition through PENDING -> BROADCASTING -> CONFIRMED', async () => {
      const { address, addressString } = generateTestStealthAddress('mainnet');

      await db.upsertMiner(addressString, address.scanPubkey, address.spendPubkey);
      await db.updateBalance(addressString, BigInt('100000000'));

      const stealthOutput = createStealthOutput(address, BigInt('100000000'));
      const payout = await db.createPayout(
        addressString,
        BigInt('100000000'),
        stealthOutput.ephemeral,
        stealthOutput.scriptPublicKey.script
      );

      // Initial state
      expect(payout.status).toBe('PENDING');

      // Mark as broadcasting
      await db.markBroadcasting(payout.id, 'txid_123');
      const broadcasting = await db.getPayout(payout.id);
      expect(broadcasting!.status).toBe('BROADCASTING');
      expect(broadcasting!.txId).toBe('txid_123');

      // Confirm
      await db.confirmPayout(payout.id);
      const confirmed = await db.getPayout(payout.id);
      expect(confirmed!.status).toBe('CONFIRMED');
      expect(confirmed!.confirmedAt).toBeDefined();
    });

    it('should deduct balance on confirmation', async () => {
      const { address, addressString } = generateTestStealthAddress('mainnet');

      await db.upsertMiner(addressString, address.scanPubkey, address.spendPubkey);
      await db.updateBalance(addressString, BigInt('200000000'));

      const stealthOutput = createStealthOutput(address, BigInt('100000000'));
      const payout = await db.createPayout(
        addressString,
        BigInt('100000000'),
        stealthOutput.ephemeral,
        stealthOutput.scriptPublicKey.script
      );

      // Balance before confirmation
      const before = await db.getMiner(addressString);
      expect(before!.balance).toBe(BigInt('200000000'));

      await db.markBroadcasting(payout.id, 'txid_123');
      await db.confirmPayout(payout.id);

      // Balance after confirmation
      const after = await db.getMiner(addressString);
      expect(after!.balance).toBe(BigInt('100000000'));
    });

    it('should handle failed payouts', async () => {
      const { address, addressString } = generateTestStealthAddress('mainnet');

      await db.upsertMiner(addressString, address.scanPubkey, address.spendPubkey);
      await db.updateBalance(addressString, BigInt('100000000'));

      const stealthOutput = createStealthOutput(address, BigInt('100000000'));
      const payout = await db.createPayout(
        addressString,
        BigInt('100000000'),
        stealthOutput.ephemeral,
        stealthOutput.scriptPublicKey.script
      );

      await db.failPayout(payout.id);

      const failed = await db.getPayout(payout.id);
      expect(failed!.status).toBe('FAILED');

      // Balance should not be deducted
      const miner = await db.getMiner(addressString);
      expect(miner!.balance).toBe(BigInt('100000000'));
    });

    it('should list pending payouts', async () => {
      const { address, addressString } = generateTestStealthAddress('mainnet');

      await db.upsertMiner(addressString, address.scanPubkey, address.spendPubkey);

      // Create multiple payouts
      for (let i = 0; i < 3; i++) {
        const stealthOutput = createStealthOutput(address, BigInt('10000000'));
        await db.createPayout(
          addressString,
          BigInt('10000000'),
          stealthOutput.ephemeral,
          stealthOutput.scriptPublicKey.script
        );
      }

      const pending = await db.getPendingPayouts();
      expect(pending).toHaveLength(3);
      expect(pending.every((p) => p.status === 'PENDING')).toBe(true);
    });
  });

  describe('Full Payout Flow Integration', () => {
    it('should complete full payout cycle with recipient verification', async () => {
      // 1. Miner registers with stealth address
      const { address, addressString, scanPrivkey, spendPrivkey } =
        generateTestStealthAddress('mainnet');

      await db.upsertMiner(addressString, address.scanPubkey, address.spendPubkey);

      // 2. Miner earns rewards
      await db.updateBalance(addressString, BigInt('500000000')); // 5 QAS

      // 3. Pool creates payout
      const payoutAmount = BigInt('500000000');
      const stealthOutput = createStealthOutput(address, payoutAmount);

      const payout = await db.createPayout(
        addressString,
        payoutAmount,
        stealthOutput.ephemeral,
        stealthOutput.scriptPublicKey.script
      );

      // 4. Verify script format
      expect(stealthOutput.scriptPublicKey.version).toBe(STEALTH_SCRIPT_VERSION);

      // 5. Recipient verifies payment is for them
      const verification = verifyStealthPayment(
        stealthOutput.ephemeral,
        scanPrivkey,
        address.spendPubkey
      );
      expect(verification.isForMe).toBe(true);

      // 6. Recipient derives spending key
      const sharedSecret = deriveSharedSecret(
        stealthOutput.ephemeral.ephemeralPubkey,
        scanPrivkey
      );
      const spendingKey = deriveSpendingKey(sharedSecret, spendPrivkey);

      // 7. Verify spending key matches destination
      const derivedPubkey = getPublicKey(spendingKey);
      expect(bytesToHex(derivedPubkey)).toBe(
        bytesToHex(stealthOutput.ephemeral.destinationPubkey)
      );

      // 8. Pool broadcasts and confirms
      await db.markBroadcasting(payout.id, 'confirmed_txid');
      await db.confirmPayout(payout.id);

      // 9. Verify final state
      const finalMiner = await db.getMiner(addressString);
      expect(finalMiner!.balance).toBe(BigInt(0));

      const finalPayout = await db.getPayout(payout.id);
      expect(finalPayout!.status).toBe('CONFIRMED');
    });

    it('should handle multiple miners with different balances', async () => {
      // Register 3 miners
      const minerData = [
        { ...generateTestStealthAddress('mainnet'), initialBalance: BigInt('100000000') },
        { ...generateTestStealthAddress('mainnet'), initialBalance: BigInt('200000000') },
        { ...generateTestStealthAddress('mainnet'), initialBalance: BigInt('300000000') },
      ];

      for (const data of minerData) {
        await db.upsertMiner(
          data.addressString,
          data.address.scanPubkey,
          data.address.spendPubkey
        );
        await db.updateBalance(data.addressString, data.initialBalance);
      }

      // Create payouts for miners with >= 200000000 balance
      const eligibleMiners = await db.getMinersWithBalance(BigInt('200000000'));
      expect(eligibleMiners).toHaveLength(2);

      const payouts = [];
      for (const miner of eligibleMiners) {
        // Reconstruct StealthAddress from stored data
        const stealthAddress: StealthAddress = {
          prefix: 'qs',
          scanPubkey: miner.scanPubkey,
          spendPubkey: miner.spendPubkey,
        };

        const stealthOutput = createStealthOutput(stealthAddress, miner.balance);
        const payout = await db.createPayout(
          miner.address,
          miner.balance,
          stealthOutput.ephemeral,
          stealthOutput.scriptPublicKey.script
        );
        payouts.push(payout);
      }

      expect(payouts).toHaveLength(2);

      // Each recipient can verify their payment
      for (let i = 0; i < eligibleMiners.length; i++) {
        const minerInfo = minerData.find(
          (m) => m.addressString === eligibleMiners[i].address
        )!;

        const verification = verifyStealthPayment(
          {
            ephemeralPubkey: payouts[i].ephemeralPubkey,
            viewTag: payouts[i].viewTag,
            destinationPubkey: payouts[i].destinationPubkey,
          },
          minerInfo.scanPrivkey,
          minerInfo.address.spendPubkey
        );

        expect(verification.isForMe).toBe(true);
      }
    });
  });
});
