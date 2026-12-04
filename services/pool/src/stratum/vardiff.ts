/**
 * Variable Difficulty (Vardiff) Module
 *
 * Adjusts mining difficulty based on miner's hashrate
 * to maintain consistent share submission rate.
 */

export interface VardiffOptions {
  initialDifficulty: number;
  targetSharesPerMinute: number;
  minDifficulty: number;
  maxDifficulty: number;
  variancePercent?: number;
  retargetInterval?: number;
}

export class VariableDifficulty {
  private difficulty: number;
  private shareTimes: number[] = [];
  private readonly options: Required<VardiffOptions>;

  constructor(options: VardiffOptions) {
    this.options = {
      variancePercent: 30,
      retargetInterval: 60000, // 1 minute
      ...options,
    };
    this.difficulty = options.initialDifficulty;
  }

  /**
   * Get current difficulty
   */
  getDifficulty(): number {
    return this.difficulty;
  }

  /**
   * Set difficulty directly
   */
  setDifficulty(difficulty: number): void {
    this.difficulty = this.clampDifficulty(difficulty);
  }

  /**
   * Record a share and potentially adjust difficulty
   * @returns New difficulty if changed, current difficulty otherwise
   */
  recordShare(): number {
    const now = Date.now();
    this.shareTimes.push(now);

    // Keep only last 2 minutes of shares
    const cutoff = now - 120000;
    this.shareTimes = this.shareTimes.filter((t) => t > cutoff);

    // Need at least 5 shares to calculate
    if (this.shareTimes.length < 5) {
      return this.difficulty;
    }

    // Calculate shares per minute
    const oldestShare = this.shareTimes[0];
    const timeSpan = (now - oldestShare) / 60000; // minutes

    // Prevent division by zero or near-zero
    if (timeSpan < 0.001) {
      return this.difficulty;
    }

    const sharesPerMinute = this.shareTimes.length / timeSpan;

    // Calculate target range with variance
    const targetMin = this.options.targetSharesPerMinute *
      (1 - this.options.variancePercent / 100);
    const targetMax = this.options.targetSharesPerMinute *
      (1 + this.options.variancePercent / 100);

    // Adjust if outside range
    if (sharesPerMinute > targetMax) {
      // Too many shares, increase difficulty
      const factor = sharesPerMinute / this.options.targetSharesPerMinute;
      this.difficulty = this.clampDifficulty(this.difficulty * factor);
    } else if (sharesPerMinute < targetMin) {
      // Too few shares, decrease difficulty
      const factor = this.options.targetSharesPerMinute / sharesPerMinute;
      this.difficulty = this.clampDifficulty(this.difficulty / factor);
    }

    return this.difficulty;
  }

  /**
   * Get estimated hashrate based on current difficulty and share rate
   */
  getEstimatedHashrate(): number {
    if (this.shareTimes.length < 2) {
      return 0;
    }

    const now = Date.now();
    const oldestShare = this.shareTimes[0];
    const timeSpan = (now - oldestShare) / 1000; // seconds

    if (timeSpan === 0) {
      return 0;
    }

    const sharesPerSecond = this.shareTimes.length / timeSpan;

    // Hashrate = difficulty * shares_per_second * 2^32
    // Simplified: difficulty * sharesPerSecond gives relative hashrate
    return this.difficulty * sharesPerSecond;
  }

  /**
   * Reset share history
   */
  reset(): void {
    this.shareTimes = [];
  }

  private clampDifficulty(diff: number): number {
    return Math.max(
      this.options.minDifficulty,
      Math.min(this.options.maxDifficulty, Math.round(diff))
    );
  }
}
