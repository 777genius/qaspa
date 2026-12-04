import { test, expect } from '@playwright/test';

test.describe('Transactions Page', () => {
  test('should load transactions page without JS errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/transactions');
    await page.waitForTimeout(3000);

    if (errors.length > 0) {
      console.log('JavaScript errors:', errors);
    }
    expect(errors.length).toBe(0);
  });

  test('should not have failed API calls', async ({ page }) => {
    const failedCalls: string[] = [];

    page.on('response', (response) => {
      const url = response.url();
      const status = response.status();
      const isApiCall = url.includes('localhost:8080') || url.includes('api.qaspa');
      // Only count 404 and 500+ as real errors (skip 429 rate limit)
      if (isApiCall && (status === 404 || status >= 500)) {
        failedCalls.push(`${status} ${url}`);
      }
    });

    await page.goto('/transactions');
    await page.waitForTimeout(3000);

    if (failedCalls.length > 0) {
      console.log('Failed API calls:', failedCalls);
    }
    expect(failedCalls.length).toBe(0);
  });
});

test.describe('Transaction Details Page', () => {
  test('should show error for invalid transaction ID', async ({ page }) => {
    await page.goto('/transactions/invalid-tx-id');
    await page.waitForTimeout(2000);

    const pageContent = await page.textContent('body');
    const hasError = /error|not found|invalid/i.test(pageContent || '');
    expect(hasError).toBe(true);
  });
});
