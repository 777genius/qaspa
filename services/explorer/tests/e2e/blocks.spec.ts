import { test, expect } from '@playwright/test';

test.describe('Blocks Page', () => {
  test('should load blocks list page', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/blocks');
    await page.waitForLoadState('networkidle');

    // Check page loaded
    await expect(page).toHaveURL(/blocks/);

    // Report JS errors
    if (errors.length > 0) {
      console.log('JavaScript errors:', errors);
    }
    expect(errors.length).toBe(0);
  });

  test('should display blocks page content', async ({ page }) => {
    await page.goto('/blocks');
    await page.waitForTimeout(3000);

    // Check page has meaningful content
    const pageContent = await page.textContent('body');

    // Should have blocks-related content or show empty state/error
    const hasBlocksContent = /blocks|hash|height|DAA|empty|loading|error/i.test(pageContent || '');
    expect(hasBlocksContent).toBe(true);
  });

  test('should handle API errors gracefully', async ({ page }) => {
    const apiErrors: string[] = [];

    page.on('response', (response) => {
      const url = response.url();
      const status = response.status();
      const isApiCall = url.includes('localhost:8080') || url.includes('api.qaspa');
      // Only count 404 and 500+ as real errors (skip 429 rate limit)
      if (isApiCall && (status === 404 || status >= 500)) {
        apiErrors.push(`${status} ${url}`);
      }
    });

    await page.goto('/blocks');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    if (apiErrors.length > 0) {
      console.log('API Errors found:', apiErrors);
    }
    // This will fail if there are API errors - which is what we want to detect
    expect(apiErrors.length).toBe(0);
  });

  test('blocks should be clickable and navigate to details', async ({ page }) => {
    await page.goto('/blocks');
    await page.waitForTimeout(3000);

    // Find first block link
    const blockLink = page.locator('a[href*="/blocks/"]').first();

    if (await blockLink.isVisible()) {
      const href = await blockLink.getAttribute('href');
      await blockLink.click();

      // Should navigate to block details
      await expect(page).toHaveURL(/\/blocks\/[a-f0-9]+/i);
    }
  });
});

test.describe('Block Details Page', () => {
  test('should show error page for invalid block hash', async ({ page }) => {
    await page.goto('/blocks/invalid-hash-123');
    await page.waitForLoadState('networkidle');

    // Should show error or not found message
    const pageContent = await page.textContent('body');
    const hasError = /error|not found|invalid/i.test(pageContent || '');
    expect(hasError).toBe(true);
  });
});
