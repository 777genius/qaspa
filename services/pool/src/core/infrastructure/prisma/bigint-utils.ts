/**
 * BigInt Utilities for Prisma
 *
 * Helpers for working with BigInt values in Prisma.
 * Prisma uses native BigInt for BIGINT/BIGSERIAL columns.
 */

/**
 * Safely convert value to BigInt
 * Handles null, undefined, number, string, and BigInt inputs
 */
export function toBigInt(value: bigint | number | string | null | undefined): bigint {
  if (value === null || value === undefined) return 0n;
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') return BigInt(Math.floor(value));
  return BigInt(value);
}

/**
 * Convert BigInt to number (with precision loss warning for large values)
 * Use only when you know the value fits in a JavaScript number
 */
export function bigIntToNumber(value: bigint | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

/**
 * Convert BigInt to string for display or serialization
 */
export function bigIntToString(value: bigint | null | undefined): string {
  if (value === null || value === undefined) return '0';
  return value.toString();
}

/**
 * Safely add two BigInt values with null handling
 */
export function addBigInt(
  a: bigint | null | undefined,
  b: bigint | null | undefined
): bigint {
  return toBigInt(a) + toBigInt(b);
}

/**
 * Safely subtract two BigInt values with null handling
 */
export function subtractBigInt(
  a: bigint | null | undefined,
  b: bigint | null | undefined
): bigint {
  return toBigInt(a) - toBigInt(b);
}

/**
 * Calculate percentage of a BigInt amount
 * Returns a BigInt rounded down
 *
 * @param amount - The total amount
 * @param percentage - The percentage (0-100)
 * @returns BigInt amount representing the percentage
 *
 * @example
 * percentOfBigInt(1000n, 1.5) // Returns 15n (1.5% of 1000)
 */
export function percentOfBigInt(
  amount: bigint,
  percentage: number
): bigint {
  // Multiply by 10000 to preserve 4 decimal places, then divide
  const multiplier = Math.floor(percentage * 10000);
  return (amount * BigInt(multiplier)) / 1000000n;
}

/**
 * Divide amount proportionally among recipients based on shares
 * Returns array of BigInt amounts that sum to total (handles rounding)
 *
 * @param total - Total amount to distribute
 * @param shares - Array of share proportions
 * @returns Array of BigInt amounts in same order as shares
 */
export function distributeBigInt(total: bigint, shares: number[]): bigint[] {
  const totalShares = shares.reduce((sum, s) => sum + s, 0);
  if (totalShares === 0) return shares.map(() => 0n);

  const results: bigint[] = [];
  let distributed = 0n;

  for (let i = 0; i < shares.length; i++) {
    if (i === shares.length - 1) {
      // Last recipient gets remainder to ensure exact total
      results.push(total - distributed);
    } else {
      const amount = (total * BigInt(Math.floor(shares[i] * 1e8))) /
        BigInt(Math.floor(totalShares * 1e8));
      results.push(amount);
      distributed += amount;
    }
  }

  return results;
}

/**
 * Format BigInt as currency with decimal places
 * For display purposes only
 *
 * @param value - BigInt value in smallest unit (e.g., satoshi)
 * @param decimals - Number of decimal places
 * @returns Formatted string
 *
 * @example
 * formatBigIntCurrency(123456789n, 8) // Returns "1.23456789"
 */
export function formatBigIntCurrency(value: bigint, decimals: number): string {
  const str = value.toString().padStart(decimals + 1, '0');
  const intPart = str.slice(0, -decimals) || '0';
  const decPart = str.slice(-decimals);
  return `${intPart}.${decPart}`;
}
