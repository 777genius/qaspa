/**
 * Stealth Address Value Object
 *
 * Represents a stealth address with scan and spend public keys.
 * Uses Buffer for storage (compatible with Prisma Bytes type).
 */

export interface StealthAddressProps {
  scanPubkey: Buffer;
  spendPubkey: Buffer;
}

export class StealthAddressVO {
  private readonly scanPubkey: Buffer;
  private readonly spendPubkey: Buffer;

  private constructor(props: StealthAddressProps) {
    this.scanPubkey = props.scanPubkey;
    this.spendPubkey = props.spendPubkey;
  }

  /**
   * Create from Buffer keys (from database)
   */
  static fromBuffers(scanPubkey: Buffer, spendPubkey: Buffer): StealthAddressVO {
    StealthAddressVO.validatePubkey(scanPubkey, 'scan');
    StealthAddressVO.validatePubkey(spendPubkey, 'spend');

    return new StealthAddressVO({ scanPubkey, spendPubkey });
  }

  /**
   * Create from hex strings
   */
  static fromHex(scanPubkeyHex: string, spendPubkeyHex: string): StealthAddressVO {
    const scanPubkey = Buffer.from(scanPubkeyHex, 'hex');
    const spendPubkey = Buffer.from(spendPubkeyHex, 'hex');

    return StealthAddressVO.fromBuffers(scanPubkey, spendPubkey);
  }

  /**
   * Validate pubkey format (33 bytes for compressed, 65 for uncompressed)
   */
  private static validatePubkey(pubkey: Buffer, name: string): void {
    if (pubkey.length !== 33 && pubkey.length !== 65) {
      throw new Error(
        `Invalid ${name} pubkey length: ${String(pubkey.length)}. Expected 33 (compressed) or 65 (uncompressed) bytes.`
      );
    }
  }

  // Getters
  getScanPubkey(): Buffer {
    return this.scanPubkey;
  }

  getSpendPubkey(): Buffer {
    return this.spendPubkey;
  }

  getScanPubkeyHex(): string {
    return this.scanPubkey.toString('hex');
  }

  getSpendPubkeyHex(): string {
    return this.spendPubkey.toString('hex');
  }

  /**
   * Check equality with another stealth address
   */
  equals(other: StealthAddressVO): boolean {
    return (
      this.scanPubkey.equals(other.scanPubkey) &&
      this.spendPubkey.equals(other.spendPubkey)
    );
  }

  /**
   * Returns string representation for logging
   */
  toString(): string {
    return `StealthAddress(scan=${this.getScanPubkeyHex().slice(0, 16)}..., spend=${this.getSpendPubkeyHex().slice(0, 16)}...)`;
  }
}
