/**
 * Custom assertions for pool testing
 */

import { expect } from 'vitest';

export function expectValidStealthAddress(address: string): void {
  expect(address).toMatch(/^(qs1|qstest1)/);
  expect(address.length).toBeGreaterThan(50);
}

export function expectValidBlockTemplate(template: unknown): void {
  expect(template).toHaveProperty('block.header');
  expect(template).toHaveProperty('block.transactions');

  const tx = (template as { block: { transactions: Array<{ mass?: unknown }> } }).block.transactions[0];
  expect(tx).toHaveProperty('mass');
  expect(typeof tx.mass === 'bigint' || typeof tx.mass === 'number').toBe(true);
}

export function expectDurationWithin(
  startTime: number,
  endTime: number,
  expectedMs: number,
  tolerancePercent: number = 20
): void {
  const actual = endTime - startTime;
  const tolerance = expectedMs * (tolerancePercent / 100);

  expect(actual).toBeGreaterThanOrEqual(expectedMs - tolerance);
  expect(actual).toBeLessThanOrEqual(expectedMs + tolerance);
}
