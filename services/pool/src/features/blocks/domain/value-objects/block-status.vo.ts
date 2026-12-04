/**
 * Block Status Value Object
 *
 * Encapsulates block status and transition rules.
 */

export enum BlockStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  ORPHANED = 'ORPHANED',
  REJECTED = 'REJECTED',
}

export class BlockStatusVO {
  private constructor(private readonly value: BlockStatus) {}

  static pending(): BlockStatusVO {
    return new BlockStatusVO(BlockStatus.PENDING);
  }

  static confirmed(): BlockStatusVO {
    return new BlockStatusVO(BlockStatus.CONFIRMED);
  }

  static orphaned(): BlockStatusVO {
    return new BlockStatusVO(BlockStatus.ORPHANED);
  }

  static rejected(): BlockStatusVO {
    return new BlockStatusVO(BlockStatus.REJECTED);
  }

  static fromString(status: string): BlockStatusVO {
    switch (status as BlockStatus) {
      case BlockStatus.PENDING:
        return BlockStatusVO.pending();
      case BlockStatus.CONFIRMED:
        return BlockStatusVO.confirmed();
      case BlockStatus.ORPHANED:
        return BlockStatusVO.orphaned();
      case BlockStatus.REJECTED:
        return BlockStatusVO.rejected();
      default:
        throw new Error(`Unknown block status: ${status}`);
    }
  }

  isPending(): boolean {
    return this.value === BlockStatus.PENDING;
  }

  isConfirmed(): boolean {
    return this.value === BlockStatus.CONFIRMED;
  }

  isOrphaned(): boolean {
    return this.value === BlockStatus.ORPHANED;
  }

  isRejected(): boolean {
    return this.value === BlockStatus.REJECTED;
  }

  isFinal(): boolean {
    return this.value !== BlockStatus.PENDING;
  }

  canTransitionTo(targetStatus: BlockStatus): boolean {
    // Only pending blocks can transition
    if (!this.isPending()) {
      return false;
    }

    // Pending can transition to any final state
    return targetStatus !== BlockStatus.PENDING;
  }

  toString(): string {
    return this.value;
  }

  equals(other: BlockStatusVO): boolean {
    return this.value === other.value;
  }
}
