/**
 * Stealth Transactions E2E Tests
 *
 * End-to-end tests verifying the complete stealth address cryptography.
 * Tests the full cycle: address creation -> output creation -> verification -> spending.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import {
  // Address functions
  parseStealthAddress,
  encodeStealthAddress,
  isStealthAddress,
  validateStealthAddress,
  MAINNET_PREFIX,
  TESTNET_PREFIX,
  // Output functions
  createEphemeralOutput,
  createStealthOutput,
  createStealthOutputBatch,
  buildStealthScript,
  parseEphemeralFromScript,
  validateEphemeralOutput,
  STEALTH_SCRIPT_VERSION,
  // Derivation functions
  deriveSharedSecret,
  computeViewTag,
  deriveDestination,
  deriveSpendingKey,
  verifyStealthPayment,
  generateKeypair,
  getPublicKey,
  // Types
  type StealthAddress,
  type EphemeralOutput,
} from '../../src/stealth';
import {
  generateTestStealthAddress,
  bytesToHex,
  hexToBytes,
} from '../helpers/stealth-crypto';

describe('Stealth Address Cryptography', () => {
  describe('Address Round-Trip', () => {
    it('should encode and decode mainnet stealth address correctly', () => {
      const { address, addressString } = generateTestStealthAddress('mainnet');

      // Should start with mainnet prefix
      expect(addressString).toMatch(/^qs1/);

      // Parse back
      const parsed = parseStealthAddress(addressString);

      // Verify pubkeys match
      expect(bytesToHex(parsed.scanPubkey)).toBe(bytesToHex(address.scanPubkey));
      expect(bytesToHex(parsed.spendPubkey)).toBe(bytesToHex(address.spendPubkey));
      expect(parsed.prefix).toBe(MAINNET_PREFIX);
    });

    it('should encode and decode testnet stealth address correctly', () => {
      const { address, addressString } = generateTestStealthAddress('testnet');

      // Should start with testnet prefix
      expect(addressString).toMatch(/^qstest1/);

      // Parse back
      const parsed = parseStealthAddress(addressString);

      // Verify pubkeys match
      expect(bytesToHex(parsed.scanPubkey)).toBe(bytesToHex(address.scanPubkey));
      expect(bytesToHex(parsed.spendPubkey)).toBe(bytesToHex(address.spendPubkey));
      expect(parsed.prefix).toBe(TESTNET_PREFIX);
    });

    it('should validate stealth address format', () => {
      const { addressString } = generateTestStealthAddress('mainnet');

      expect(isStealthAddress(addressString)).toBe(true);
      expect(validateStealthAddress(addressString).isValid).toBe(true);
    });

    it('should reject invalid addresses', () => {
      // Not a stealth address
      expect(isStealthAddress('qaspa:abcd1234')).toBe(false);
      expect(isStealthAddress('')).toBe(false);
      expect(isStealthAddress('random string')).toBe(false);

      // Invalid checksum (corrupted)
      const { addressString } = generateTestStealthAddress('mainnet');
      const corrupted = addressString.slice(0, -5) + 'xxxxx';
      expect(validateStealthAddress(corrupted).isValid).toBe(false);
    });
  });

  describe('Ephemeral Output Creation', () => {
    it('should create valid ephemeral output structure', () => {
      const { address } = generateTestStealthAddress('mainnet');

      const ephemeral = createEphemeralOutput(address);

      // Check structure
      expect(ephemeral.ephemeralPubkey).toHaveLength(33);
      expect(ephemeral.destinationPubkey).toHaveLength(32);
      expect(ephemeral.viewTag).toBeGreaterThanOrEqual(0);
      expect(ephemeral.viewTag).toBeLessThanOrEqual(255);

      // Ephemeral pubkey should be valid compressed format
      expect([0x02, 0x03]).toContain(ephemeral.ephemeralPubkey[0]);

      // Validate structure
      expect(validateEphemeralOutput(ephemeral)).toBe(true);
    });

    it('should create unique outputs for same address', () => {
      const { address } = generateTestStealthAddress('mainnet');

      // Create multiple outputs
      const output1 = createEphemeralOutput(address);
      const output2 = createEphemeralOutput(address);
      const output3 = createEphemeralOutput(address);

      // All ephemeral pubkeys should be unique
      const keys = new Set([
        bytesToHex(output1.ephemeralPubkey),
        bytesToHex(output2.ephemeralPubkey),
        bytesToHex(output3.ephemeralPubkey),
      ]);
      expect(keys.size).toBe(3);

      // All destinations should be unique
      const dests = new Set([
        bytesToHex(output1.destinationPubkey),
        bytesToHex(output2.destinationPubkey),
        bytesToHex(output3.destinationPubkey),
      ]);
      expect(dests.size).toBe(3);
    });

    it('should create complete stealth output with amount', () => {
      const { address } = generateTestStealthAddress('mainnet');
      const amount = BigInt('100000000'); // 1 QAS

      const stealthOutput = createStealthOutput(address, amount);

      expect(stealthOutput.amount).toBe(amount);
      expect(stealthOutput.scriptPublicKey.version).toBe(STEALTH_SCRIPT_VERSION);
      expect(stealthOutput.scriptPublicKey.script).toHaveLength(132); // 66 bytes * 2 hex chars
      expect(validateEphemeralOutput(stealthOutput.ephemeral)).toBe(true);
    });
  });

  describe('ECDH Verification', () => {
    it('should verify payment belongs to recipient', () => {
      const { address, scanPrivkey, spendPrivkey } = generateTestStealthAddress('mainnet');

      // Sender creates ephemeral output
      const ephemeral = createEphemeralOutput(address);

      // Recipient verifies
      const result = verifyStealthPayment(ephemeral, scanPrivkey, address.spendPubkey);

      expect(result.isForMe).toBe(true);
      expect(result.viewTagMatch).toBe(true);
      expect(result.destinationMatch).toBe(true);
    });

    it('should reject payment with wrong scan key', () => {
      const { address } = generateTestStealthAddress('mainnet');
      const { scanPrivkey: wrongScanPrivkey } = generateTestStealthAddress('mainnet');

      // Create output for original address
      const ephemeral = createEphemeralOutput(address);

      // Try to verify with wrong key
      const result = verifyStealthPayment(ephemeral, wrongScanPrivkey, address.spendPubkey);

      // View tag might accidentally match (1/256 chance), but destination won't
      expect(result.destinationMatch).toBe(false);
      expect(result.isForMe).toBe(false);
    });

    it('should reject payment with wrong spend key', () => {
      const { address, scanPrivkey } = generateTestStealthAddress('mainnet');
      const { address: wrongAddress } = generateTestStealthAddress('mainnet');

      // Create output for original address
      const ephemeral = createEphemeralOutput(address);

      // Verify with correct scan but wrong spend
      const result = verifyStealthPayment(ephemeral, scanPrivkey, wrongAddress.spendPubkey);

      // View tag will match (correct scan key), but destination won't
      expect(result.viewTagMatch).toBe(true);
      expect(result.destinationMatch).toBe(false);
      expect(result.isForMe).toBe(false);
    });

    it('should derive matching shared secrets on both sides', () => {
      const { address, scanPrivkey } = generateTestStealthAddress('mainnet');

      // Create ephemeral output (sender side)
      const ephemeral = createEphemeralOutput(address);

      // Recipient derives shared secret
      const recipientSharedSecret = deriveSharedSecret(ephemeral.ephemeralPubkey, scanPrivkey);

      // View tag should match
      const derivedViewTag = computeViewTag(recipientSharedSecret);
      expect(derivedViewTag).toBe(ephemeral.viewTag);

      // Destination should match
      const derivedDestination = deriveDestination(recipientSharedSecret, address.spendPubkey);
      expect(bytesToHex(derivedDestination)).toBe(bytesToHex(ephemeral.destinationPubkey));
    });
  });

  describe('One-Time Address Derivation', () => {
    it('should derive valid spending key', () => {
      const { address, scanPrivkey, spendPrivkey } = generateTestStealthAddress('mainnet');

      // Create output
      const ephemeral = createEphemeralOutput(address);

      // Derive shared secret
      const sharedSecret = deriveSharedSecret(ephemeral.ephemeralPubkey, scanPrivkey);

      // Derive spending key
      const spendingKey = deriveSpendingKey(sharedSecret, spendPrivkey);

      // The spending key should derive the destination pubkey
      const derivedPubkey = getPublicKey(spendingKey);

      expect(bytesToHex(derivedPubkey)).toBe(bytesToHex(ephemeral.destinationPubkey));
    });

    it('should derive different spending keys for different outputs', () => {
      const { address, scanPrivkey, spendPrivkey } = generateTestStealthAddress('mainnet');

      // Create two outputs
      const ephemeral1 = createEphemeralOutput(address);
      const ephemeral2 = createEphemeralOutput(address);

      // Derive spending keys
      const sharedSecret1 = deriveSharedSecret(ephemeral1.ephemeralPubkey, scanPrivkey);
      const spendingKey1 = deriveSpendingKey(sharedSecret1, spendPrivkey);

      const sharedSecret2 = deriveSharedSecret(ephemeral2.ephemeralPubkey, scanPrivkey);
      const spendingKey2 = deriveSpendingKey(sharedSecret2, spendPrivkey);

      // Keys should be different
      expect(bytesToHex(spendingKey1)).not.toBe(bytesToHex(spendingKey2));

      // But both should derive correct destination
      expect(bytesToHex(getPublicKey(spendingKey1))).toBe(bytesToHex(ephemeral1.destinationPubkey));
      expect(bytesToHex(getPublicKey(spendingKey2))).toBe(bytesToHex(ephemeral2.destinationPubkey));
    });
  });

  describe('Script Format', () => {
    it('should build 66-byte stealth script', () => {
      const { address } = generateTestStealthAddress('mainnet');
      const ephemeral = createEphemeralOutput(address);

      const script = buildStealthScript(ephemeral);

      expect(script.version).toBe(STEALTH_SCRIPT_VERSION);
      expect(script.script).toHaveLength(132); // 66 bytes = 132 hex chars

      // Verify internal structure
      const scriptBytes = hexToBytes(script.script);
      expect(scriptBytes).toHaveLength(66);

      // [0:33] ephemeral pubkey
      expect(bytesToHex(scriptBytes.slice(0, 33))).toBe(bytesToHex(ephemeral.ephemeralPubkey));

      // [33] view tag
      expect(scriptBytes[33]).toBe(ephemeral.viewTag);

      // [34:66] destination pubkey
      expect(bytesToHex(scriptBytes.slice(34, 66))).toBe(bytesToHex(ephemeral.destinationPubkey));
    });

    it('should round-trip parse ephemeral from script', () => {
      const { address } = generateTestStealthAddress('mainnet');
      const originalEphemeral = createEphemeralOutput(address);

      // Build script
      const script = buildStealthScript(originalEphemeral);

      // Parse back
      const parsedEphemeral = parseEphemeralFromScript(script.script);

      expect(parsedEphemeral).not.toBeNull();
      expect(bytesToHex(parsedEphemeral!.ephemeralPubkey)).toBe(
        bytesToHex(originalEphemeral.ephemeralPubkey)
      );
      expect(parsedEphemeral!.viewTag).toBe(originalEphemeral.viewTag);
      expect(bytesToHex(parsedEphemeral!.destinationPubkey)).toBe(
        bytesToHex(originalEphemeral.destinationPubkey)
      );
    });

    it('should reject invalid script lengths', () => {
      // Too short
      expect(parseEphemeralFromScript('aabb')).toBeNull();

      // Too long
      expect(parseEphemeralFromScript('aa'.repeat(100))).toBeNull();

      // Empty
      expect(parseEphemeralFromScript('')).toBeNull();
    });
  });

  describe('Batch Output Creation', () => {
    it('should create batch of stealth outputs', () => {
      // Generate multiple addresses
      const addresses = Array.from({ length: 5 }, () => generateTestStealthAddress('mainnet'));

      const payments = addresses.map(({ address }, index) => ({
        address,
        amount: BigInt((index + 1) * 100000000),
      }));

      const outputs = createStealthOutputBatch(payments);

      expect(outputs).toHaveLength(5);

      // Each output should be valid and unique
      const destinations = new Set<string>();
      outputs.forEach((output, index) => {
        expect(output.amount).toBe(payments[index].amount);
        expect(validateEphemeralOutput(output.ephemeral)).toBe(true);
        destinations.add(bytesToHex(output.ephemeral.destinationPubkey));
      });

      expect(destinations.size).toBe(5);
    });
  });

  describe('Network Isolation', () => {
    it('should distinguish mainnet and testnet addresses', () => {
      const mainnetAddr = generateTestStealthAddress('mainnet');
      const testnetAddr = generateTestStealthAddress('testnet');

      expect(mainnetAddr.addressString).toMatch(/^qs1/);
      expect(testnetAddr.addressString).toMatch(/^qstest1/);

      // Both should be valid stealth addresses
      expect(isStealthAddress(mainnetAddr.addressString)).toBe(true);
      expect(isStealthAddress(testnetAddr.addressString)).toBe(true);
    });
  });

  describe('Edge Cases', () => {
    it('should handle minimum amount (1 sompi)', () => {
      const { address } = generateTestStealthAddress('mainnet');

      const output = createStealthOutput(address, BigInt(1));

      expect(output.amount).toBe(BigInt(1));
      expect(validateEphemeralOutput(output.ephemeral)).toBe(true);
    });

    it('should handle maximum typical amount (10M QAS)', () => {
      const { address } = generateTestStealthAddress('mainnet');
      const tenMillionQAS = BigInt('10000000') * BigInt('100000000'); // 10M * 1 QAS

      const output = createStealthOutput(address, tenMillionQAS);

      expect(output.amount).toBe(tenMillionQAS);
      expect(validateEphemeralOutput(output.ephemeral)).toBe(true);
    });

    it('should generate valid keypairs', () => {
      const keypair = generateKeypair();

      expect(keypair.privateKey).toHaveLength(32);
      expect(keypair.publicKey).toHaveLength(32);

      // Public key should match private key
      const derivedPubkey = getPublicKey(keypair.privateKey);
      expect(bytesToHex(derivedPubkey)).toBe(bytesToHex(keypair.publicKey));
    });

    it('should validate ephemeral output structure strictly', () => {
      // Invalid ephemeral pubkey length
      expect(
        validateEphemeralOutput({
          ephemeralPubkey: new Uint8Array(32),
          viewTag: 0,
          destinationPubkey: new Uint8Array(32),
        })
      ).toBe(false);

      // Invalid ephemeral pubkey prefix
      const badPrefix = new Uint8Array(33);
      badPrefix[0] = 0x00; // Invalid prefix
      expect(
        validateEphemeralOutput({
          ephemeralPubkey: badPrefix,
          viewTag: 0,
          destinationPubkey: new Uint8Array(32),
        })
      ).toBe(false);

      // Invalid destination length
      expect(
        validateEphemeralOutput({
          ephemeralPubkey: new Uint8Array([0x02, ...new Array(32).fill(0)]),
          viewTag: 0,
          destinationPubkey: new Uint8Array(31),
        })
      ).toBe(false);

      // Invalid view tag
      expect(
        validateEphemeralOutput({
          ephemeralPubkey: new Uint8Array([0x02, ...new Array(32).fill(0)]),
          viewTag: 256,
          destinationPubkey: new Uint8Array(32),
        })
      ).toBe(false);
    });
  });

  describe('View Tag Optimization', () => {
    it('should use view tag for fast rejection', () => {
      const { address, scanPrivkey } = generateTestStealthAddress('mainnet');
      const { address: otherAddress } = generateTestStealthAddress('mainnet');

      // Create output for other address
      const ephemeral = createEphemeralOutput(otherAddress);

      // Verify against wrong recipient
      const result = verifyStealthPayment(ephemeral, scanPrivkey, address.spendPubkey);

      // Most of the time view tag won't match (255/256 chance)
      // Even if it does, destination won't match
      expect(result.isForMe).toBe(false);
    });

    it('should have uniform view tag distribution', () => {
      const { address } = generateTestStealthAddress('mainnet');

      // Generate many outputs and check view tag distribution
      const viewTags: number[] = [];
      for (let i = 0; i < 1000; i++) {
        const ephemeral = createEphemeralOutput(address);
        viewTags.push(ephemeral.viewTag);
      }

      // Check distribution is roughly uniform
      const counts = new Map<number, number>();
      viewTags.forEach((tag) => {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      });

      // Should have used a significant number of different view tags
      expect(counts.size).toBeGreaterThan(200); // Out of 256 possible

      // No single tag should appear more than 2% of time (with high probability)
      const maxCount = Math.max(...counts.values());
      expect(maxCount).toBeLessThan(50); // Less than 5% of 1000
    });
  });
});
